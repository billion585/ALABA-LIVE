import { usable } from './evidence';
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * ZACKS XAUUSD PAPER TRADING BOT & EXECUTION ENGINE
 * Multi-target scaling (TP1 50% -> BE, TP2 30%, TP3 20%), trailing stop, and drawdown tracking.
 */

import {
  AccountRiskConfig,
  AuraTradeCard,
  Candle,
  M1LiveSetupBlueprint,
  MarketQuote,
  Position,
  SetupLevels,
  ValidatedCandidate,
} from '../types/trading';
import { calculateATR, roundToTick } from './indicators';
import { computeCascadingBreakevenStop, evaluateEarlyAdverseStallExit } from './apexRegimeEngine';
import { DEFAULT_GOLD_SPECS } from './riskEngine';

export interface BotState {
  enabled: boolean;
  isLiveMode: boolean; // False = Paper, True = Live
  balance: number;
  equity: number;
  equityOffset?: number;
  dailyRealizedPnL: number;
  positions: Position[];
  closedTrades: Position[];
  lastTradeTimestamp: number;
  executionLogs: string[];
}

export function createInitialBotState(initialBalance: number = 10000, initialEquity = initialBalance): BotState {
  return {
    enabled: true,
    isLiveMode: false,
    balance: initialBalance,
    equity: initialEquity, equityOffset: initialEquity-initialBalance,
    dailyRealizedPnL: 0,
    positions: [],
    closedTrades: [],
    lastTradeTimestamp: 0,
    executionLogs: [
      `[${new Date().toISOString()}] GOLDX Active TP-Shield Bot initialized in PAPER TRADING mode. Account Balance: $${initialBalance.toFixed(2)}`,
    ],
  };
}

/**
 * Checks if a validated setup qualifies for bot execution and opens paper position
 */
function affordableLots(request:number, distance:number, quote:MarketQuote, state:BotState, risk:AccountRiskConfig,spec=DEFAULT_GOLD_SPECS) {
  if (!usable(quote) || quote.spread>risk.maxAllowedSpreadUSD || !(distance>0)) return 0;
  const budget=Math.min(state.balance,state.equity,risk.equity??state.equity,risk.balance)*risk.maxRiskPerTradePercent/100;
  const cost=(distance+quote.spread+spec.defaultSlippage)*spec.contractSize+spec.commissionPerLot;
  const cap=Math.min(request,risk.lotCap??spec.maxLotSize,spec.maxLotSize,budget/cost,Math.min(state.equity,state.balance)*risk.leverage/(quote.ask*spec.contractSize));
  const lots=Number((Math.floor(cap/spec.lotStep+1e-9)*spec.lotStep).toFixed(6));
  return lots>=spec.minLotSize ? lots : 0;
}

export function processCandidateForExecution(
  botState: BotState,
  candidate: ValidatedCandidate,
  riskConfig: AccountRiskConfig,
  externalOpenPositionsCount: number = 0,
  spec=DEFAULT_GOLD_SPECS
): BotState {
  if (!botState.enabled) return botState;

  // STRICT ENFORCEMENT: Only execute if status is strictly BUY QUALIFIED or SELL QUALIFIED!
  if (candidate.status !== 'BUY QUALIFIED' && candidate.status !== 'SELL QUALIFIED') {
    return botState;
  }

  if (!candidate.levels) return botState;

  // Global max open positions guardrail across all engines
  if (botState.positions.length + externalOpenPositionsCount >= riskConfig.maxOpenPositions) {
    return botState;
  }

  // Daily drawdown guardrail
  const dailyDrawdownPercent = Math.abs(Math.min(0, botState.dailyRealizedPnL)) / botState.balance * 100;
  if (dailyDrawdownPercent >= riskConfig.maxDailyDrawdownPercent) {
    return botState;
  }

  // Cooldown check: prevent re-entering within 60 seconds
  if (Date.now() - botState.lastTradeTimestamp < 60000) {
    return botState;
  }

  const levels: SetupLevels = candidate.levels;
  const lots=affordableLots(levels.positionSizeLots,Math.abs(levels.entryPrice-levels.stopLossPrice),candidate.quoteSnapshot,botState,riskConfig,spec);
  if (!lots) return botState;
  const newPosition: Position = {
    id: `POS_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    setupId: candidate.id,
    symbol: candidate.quoteSnapshot.symbol,entrySpread:candidate.quoteSnapshot.spread,contractAtEntry:spec.contractSize,
    direction: levels.direction,
    openTime: Date.now(),
    entryPrice: levels.entryPrice,
    currentPrice: levels.entryPrice,
    stopLoss: levels.stopLossPrice,
    originalStopLoss: levels.stopLossPrice,
    tp1: levels.tp1Price,
    tp2: levels.tp2Price,
    tp3: levels.tp3Price,
    initialLots: lots,
    remainingLots: lots,
    tp1Hit: false,
    tp2Hit: false,
    tp3Hit: false,
    isBreakevenMoved: false,
    earlyBreakevenLocked: false,
    dynamicTrailingActive: false,
    m1ReversalGuardTriggered: false,
    tp1ProgressPercent: 0,
    activeShieldNote: 'Cascading TP1 BE armed (50%->20% Initial TP1 · Entry Point last BE)',
    realizedPnL: 0,
    unrealizedPnL: 0,
    status: 'OPEN',
  };

  const logMsg = `[${new Date().toISOString()}] EXECUTE ${levels.direction} ${lots} lots at $${levels.entryPrice.toFixed(2)} | SL: $${levels.stopLossPrice.toFixed(2)} | TP1: $${levels.tp1Price.toFixed(2)} (Net RR: ${levels.netRR.toFixed(2)}R)`;

  return {
    ...botState,
    positions: [...botState.positions, newPosition],
    lastTradeTimestamp: Date.now(),
    executionLogs: [logMsg, ...botState.executionLogs.slice(0, 49)],
  };
}

/**
 * Opens a verified 1-minute (M1) live BUY or SELL blueprint setup in Paper mode with full risk guardrails.
 */
export function executeM1BlueprintPosition(
  botState: BotState,
  blueprint: M1LiveSetupBlueprint,
  quote: MarketQuote,
  riskConfig: AccountRiskConfig,
  externalOpenPositionsCount: number = 0
): BotState {
  if (blueprint.readiness !== 'TRIGGERED_LIVE') return botState;
  if (botState.positions.length + externalOpenPositionsCount >= riskConfig.maxOpenPositions) return botState;

  const dailyDrawdownPercent = (Math.abs(Math.min(0, botState.dailyRealizedPnL)) / botState.balance) * 100;
  if (dailyDrawdownPercent >= riskConfig.maxDailyDrawdownPercent) return botState;

  const liveFill = blueprint.direction === 'BUY' ? quote.ask : quote.bid;
  const entryPrice = liveFill > 500 ? roundToTick(liveFill) : blueprint.entryPrice;
  const isBuy = blueprint.direction === 'BUY';

  // Preserve exact structural risk and barrier-aware First-Passage TP1 distance
  const riskDist = Math.max(0.80, Math.abs(blueprint.entryPrice - blueprint.stopLossPrice));
  const blueprintTp1Dist = Math.abs(blueprint.tp1Price - blueprint.entryPrice);
  const tp1Dist = blueprintTp1Dist >= riskDist * 0.92 ? blueprintTp1Dist : riskDist * 0.98;

  const rawBpSlDist = isBuy ? entryPrice - blueprint.stopLossPrice : blueprint.stopLossPrice - entryPrice;
  const clampedSlDist =
    rawBpSlDist >= riskDist * 0.85 && rawBpSlDist <= riskDist * 1.35
      ? rawBpSlDist
      : riskDist;
  const stopLoss = isBuy
    ? roundToTick(entryPrice - clampedSlDist)
    : roundToTick(entryPrice + clampedSlDist);
  const actualRiskDist = Math.max(0.80, Math.abs(entryPrice - stopLoss));
  const lots=affordableLots(blueprint.positionSizeLots,actualRiskDist,quote,botState,riskConfig);
  if (!lots) return botState;
  const tp1 = isBuy
    ? roundToTick(entryPrice + tp1Dist)
    : roundToTick(entryPrice - tp1Dist);
  const tp2 = isBuy
    ? roundToTick(tp1 + actualRiskDist * 0.72)
    : roundToTick(tp1 - actualRiskDist * 0.72);
  const tp3 = isBuy
    ? roundToTick(tp2 + actualRiskDist * 0.72)
    : roundToTick(tp2 - actualRiskDist * 0.72);
  const beTrigger = isBuy
    ? roundToTick(entryPrice + tp1Dist * 0.50)
    : roundToTick(entryPrice - tp1Dist * 0.50);

  const newPosition: Position = {
    id: `M1_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    setupId: blueprint.setupKey,
    symbol: quote.symbol,entrySpread:quote.spread,contractAtEntry:DEFAULT_GOLD_SPECS.contractSize,
    direction: blueprint.direction,
    openTime: Date.now(),
    entryPrice,
    currentPrice: entryPrice,
    stopLoss,
    originalStopLoss: stopLoss,
    tp1,
    tp2,
    tp3,
    initialLots: lots,
    remainingLots: lots,
    tp1Hit: false,
    tp2Hit: false,
    tp3Hit: false,
    isBreakevenMoved: false,
    earlyBreakevenLocked: false,
    dynamicTrailingActive: false,
    m1ReversalGuardTriggered: false,
    tp1ProgressPercent: 0,
    activeShieldNote: `M1 Cascading BE armed (50%-20% TP1 @ $${beTrigger.toFixed(2)}, Entry fallback, TP1 @ $${tp1.toFixed(2)})`,
    realizedPnL: 0,
    unrealizedPnL: 0,
    status: 'OPEN',
  };

  const logMsg = `[${new Date().toISOString()}] M1 SNIPER ${blueprint.direction} ${lots} lots @ $${entryPrice.toFixed(2)} | SL: $${stopLoss.toFixed(2)} | TP1: $${tp1.toFixed(2)} | Score: ${blueprint.confluenceScore}/100`;

  return {
    ...botState,
    positions: [...botState.positions, newPosition],
    lastTradeTimestamp: Date.now(),
    executionLogs: [logMsg, ...botState.executionLogs.slice(0, 99)],
  };
}

/**
 * Opens a verified AURA-CORE v5 institutional setup in the unified Execution Bot with active TP-Shield.
 */
export function executeAuraTradeCardPosition(
  botState: BotState,
  tradeCard: AuraTradeCard,
  quote: MarketQuote,
  riskConfig: AccountRiskConfig,
  externalOpenPositionsCount: number = 0
): BotState {
  if (botState.positions.length + externalOpenPositionsCount >= riskConfig.maxOpenPositions) {
    return botState;
  }
  const dailyDrawdownPercent = (Math.abs(Math.min(0, botState.dailyRealizedPnL)) / Math.max(1, botState.balance)) * 100;
  if (dailyDrawdownPercent >= riskConfig.maxDailyDrawdownPercent) {
    return botState;
  }

  const isBuy = tradeCard.action === 'BUY';
  const liveFill = isBuy ? quote.ask : quote.bid;
  const entryPrice = liveFill > 500 ? roundToTick(liveFill) : tradeCard.verified_entry;
  const rawRisk = Math.max(0.80, Math.abs(tradeCard.verified_entry - tradeCard.structural_stop_loss));
  const stopLoss = isBuy
    ? roundToTick(entryPrice - rawRisk)
    : roundToTick(entryPrice + rawRisk);
  const tp1Dist = Math.max(rawRisk * 0.94, Math.abs(tradeCard.scalp_take_profit_1 - tradeCard.verified_entry));
  const tp2Dist = Math.max(tp1Dist + rawRisk * 0.65, Math.abs(tradeCard.runner_take_profit_2 - tradeCard.verified_entry));
  const tp1 = isBuy ? roundToTick(entryPrice + tp1Dist) : roundToTick(entryPrice - tp1Dist);
  const tp2 = isBuy ? roundToTick(entryPrice + tp2Dist) : roundToTick(entryPrice - tp2Dist);
  const tp3 = isBuy ? roundToTick(tp2 + rawRisk * 0.72) : roundToTick(tp2 - rawRisk * 0.72);

  const lots=affordableLots(2,rawRisk,quote,botState,riskConfig);
  if (!lots) return botState;

  const newPosition: Position = {
    id: `AURA_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    setupId: tradeCard.trade_id,
    symbol: quote.symbol,entrySpread:quote.spread,contractAtEntry:DEFAULT_GOLD_SPECS.contractSize,
    direction: tradeCard.action,
    openTime: Date.now(),
    entryPrice,
    currentPrice: entryPrice,
    stopLoss,
    originalStopLoss: stopLoss,
    tp1,
    tp2,
    tp3,
    initialLots: lots,
    remainingLots: lots,
    tp1Hit: false,
    tp2Hit: false,
    tp3Hit: false,
    isBreakevenMoved: false,
    earlyBreakevenLocked: false,
    dynamicTrailingActive: false,
    m1ReversalGuardTriggered: false,
    tp1ProgressPercent: 0,
    activeShieldNote: `AURA-CORE v5 Cascading BE armed (50%->20% Initial TP1 · Entry Point last BE)`,
    realizedPnL: 0,
    unrealizedPnL: 0,
    status: 'OPEN',
  };

  const logMsg = `[${new Date().toISOString()}] AURA EXECUTE ${tradeCard.action} ${lots.toFixed(2)} lots @ $${entryPrice.toFixed(2)} | SL: $${stopLoss.toFixed(2)} | TP1: $${tp1.toFixed(2)}`;
  return {
    ...botState,
    positions: [...botState.positions, newPosition],
    lastTradeTimestamp: Date.now(),
    executionLogs: [logMsg, ...botState.executionLogs.slice(0, 99)],
  };
}

/**
 * Reconciles an externally closed trade (from Gemini-Neon v2.0 or 8-Daemon Pipeline)
 * into unified Bot accounting, closed trade history, and execution logs idempotently.
 */
export function reconcileExternalClosedTrade(
  botState: BotState,
  external: {
    id: string;
    setupId: string;
    symbol: string;
    direction: 'BUY' | 'SELL';
    entryPrice: number;
    exitPrice: number;
    stopLoss: number;
    tp1: number;
    tp2: number;
    lots: number;
    realizedPnL: number;
    openedAt: number;
    closedAt: number;
    closeReason: string;
    tp1Hit: boolean;
    tp2Hit: boolean;
    sourceEngineLabel: string;
  }
): BotState {
  if (botState.closedTrades.some((t) => t.id === external.id)) {
    return botState;
  }

  const safeLots = Math.max(DEFAULT_GOLD_SPECS.minLotSize, Math.min(50, Number(external.lots.toFixed(2)) || 0.01));
  const safePnL = roundToTick(external.realizedPnL);
  const newBalance = roundToTick(botState.balance + safePnL);
  const totalUnrealized = botState.positions.reduce((sum, p) => sum + p.unrealizedPnL, 0);

  const closedEntry: Position = {
    id: external.id,
    setupId: external.setupId,
    symbol: external.symbol,
    direction: external.direction,
    openTime: external.openedAt,
    entryPrice: external.entryPrice,
    currentPrice: external.exitPrice,
    stopLoss: external.stopLoss,
    originalStopLoss: external.stopLoss,
    tp1: external.tp1,
    tp2: external.tp2,
    tp3: external.tp2,
    initialLots: safeLots,
    remainingLots: 0,
    tp1Hit: external.tp1Hit,
    tp2Hit: external.tp2Hit,
    tp3Hit: false,
    isBreakevenMoved: external.realizedPnL >= 0,
    realizedPnL: safePnL,
    unrealizedPnL: 0,
    status: safePnL >= 0 ? 'CLOSED_TP1' : 'CLOSED_SL',
    closeTime: external.closedAt,
    closeReason: external.closeReason,
  };

  const logMsg = `[${new Date().toISOString()}] [${external.sourceEngineLabel}] CLOSED ${external.direction} ${safeLots.toFixed(2)}L @ $${external.exitPrice.toFixed(2)} | PnL: ${safePnL >= 0 ? '+' : ''}$${safePnL.toFixed(2)} (${external.closeReason})`;

  return {
    ...botState,
    balance: newBalance,
    equity: roundToTick(newBalance + (botState.equityOffset??0) + totalUnrealized),
    dailyRealizedPnL: roundToTick(botState.dailyRealizedPnL + safePnL),
    closedTrades: [closedEntry, ...botState.closedTrades].slice(0, 100),
    executionLogs: [logMsg, ...botState.executionLogs.slice(0, 99)],
  };
}

/**
 * Manually locks an open winning position's Stop Loss to Breakeven (+ spread buffer).
 */
export function lockPositionBreakeven(
  botState: BotState,
  positionId: string,
  quote: MarketQuote
): BotState {
  if (!usable(quote)) return botState;
  const newLogs: string[] = [];
  const positions = botState.positions.map(pos => {
    if (pos.symbol!==quote.symbol || pos.id !== positionId) return pos;
    const isBuy = pos.direction === 'BUY';
    const currentPrice = isBuy ? quote.bid : quote.ask;
    const beStop = pos.entryPrice;
    const canLock = isBuy ? currentPrice > beStop && beStop > pos.stopLoss : currentPrice < beStop && beStop < pos.stopLoss;
    if (!canLock) return pos;

    newLogs.push(`[${new Date().toISOString()}] MANUAL BE SHIELD: Locked ${pos.direction} SL to $${beStop.toFixed(2)} before costs.`);
    return {
      ...pos,
      stopLoss: beStop,
      isBreakevenMoved: true,
      earlyBreakevenLocked: true,
      activeShieldNote: `Breakeven locked @ $${beStop.toFixed(2)} — before costs`,
    };
  });

  return {
    ...botState,
    positions,
    executionLogs: [...newLogs, ...botState.executionLogs].slice(0, 100),
  };
}

/**
 * Manually secures 50% partial profit immediately and locks remaining runner to Breakeven.
 */
export function securePartialProfit(
  botState: BotState,
  positionId: string,
  quote: MarketQuote,
  specs = DEFAULT_GOLD_SPECS
): BotState {
  if (!usable(quote)) return botState;
  let addedRealizedPnL = 0;
  const newLogs: string[] = [];

  const positions = botState.positions.map(pos => {
    if (pos.symbol!==quote.symbol || pos.id !== positionId || pos.remainingLots <= specs.minLotSize) return pos;
    const isBuy = pos.direction === 'BUY';
    const currentPrice = isBuy ? quote.bid : quote.ask;
    const closedLots = Math.max(specs.minLotSize, roundToTick(pos.remainingLots * 0.5, specs.lotStep));
    const remainingLots = roundToTick(Math.max(0, pos.remainingLots - closedLots), specs.lotStep);
    const priceDiff = isBuy ? currentPrice - pos.entryPrice : pos.entryPrice - currentPrice;
    const partialPnL = priceDiff * specs.contractSize * closedLots - specs.commissionPerLot * closedLots;

    if(partialPnL<=0||remainingLots<specs.minLotSize)return pos;
    const beStop = isBuy
      ? roundToTick(pos.entryPrice + Math.max(0.10, quote.spread))
      : roundToTick(pos.entryPrice - Math.max(0.10, quote.spread));
    const improvedSl = isBuy
      ? currentPrice > beStop ? Math.max(pos.stopLoss, beStop) : pos.stopLoss
      : currentPrice < beStop ? Math.min(pos.stopLoss, beStop) : pos.stopLoss;

    addedRealizedPnL += partialPnL;
    newLogs.push(
      `[${new Date().toISOString()}] PARTIAL PROFIT LOCKED: Closed ${closedLots} lots ${pos.direction} @ $${currentPrice.toFixed(2)} (${partialPnL >= 0 ? '+' : ''}$${partialPnL.toFixed(2)}). SL moved to $${improvedSl.toFixed(2)}.`
    );

    return {
      ...pos,
      remainingLots,
      unrealizedPnL:roundToTick(priceDiff*specs.contractSize*remainingLots),
      realizedPnL: roundToTick(pos.realizedPnL + partialPnL),
      stopLoss: improvedSl,
      isBreakevenMoved: improvedSl !== pos.originalStopLoss,
      activeShieldNote: `50% profit banked @ $${currentPrice.toFixed(2)} · Runner protected @ $${improvedSl.toFixed(2)}`,
    };
  });

  const newBalance = roundToTick(botState.balance + addedRealizedPnL);
  const totalUnrealized = positions.reduce((s, p) => s + p.unrealizedPnL, 0);

  return {
    ...botState,
    balance: newBalance,
    equity: roundToTick(newBalance + (botState.equityOffset??0) + totalUnrealized),
    dailyRealizedPnL: roundToTick(botState.dailyRealizedPnL + addedRealizedPnL),
    positions: positions.filter(p => p.remainingLots > 0),
    executionLogs: [...newLogs, ...botState.executionLogs].slice(0, 100),
  };
}

/**
 * Updates all open positions against incoming live market quotes & M1 candles.
 * Active TP-Protection Layers:
 *  1. Early Breakeven Shield at +0.65R (eliminates snapback losses before TP1)
 *  2. Dynamic Profit-Lock Trailing at +1.15R (locks +0.45R profit before TP1)
 *  3. Live M1 Opposing Reversal / Engulfing Guard (tightens SL when in >= +0.50R profit)
 *  4. Multi-target scaling (TP1 50% -> BE, TP2 30% -> SL to TP1, TP3 20% runner)
 */
export function updatePositionsWithQuote(
  botState: BotState,
  quote: MarketQuote,
  specs = DEFAULT_GOLD_SPECS,
  m1Candles: Candle[] = []
): BotState {
  if (!usable(quote)) return botState;
  if (botState.positions.length === 0) {
    if (botState.equity === roundToTick(botState.balance+(botState.equityOffset??0))) return botState;
    return {
      ...botState,
      equity: roundToTick(botState.balance+(botState.equityOffset??0)),
    };
  }

  // Evaluate live M1 reversal signature once per tick if M1 candles are available
  const lastM1 = m1Candles.length >= 2 ? m1Candles[m1Candles.length - 1] : null;
  const prevM1 = m1Candles.length >= 2 ? m1Candles[m1Candles.length - 2] : null;
  const m1AtrArr = m1Candles.length >= 15 ? calculateATR(m1Candles, 14) : [];
  const m1Atr = m1AtrArr.length > 0 ? Math.max(0.65, m1AtrArr[m1AtrArr.length - 1]) : 1.25;

  const isBearishM1Reversal = Boolean(
    lastM1 &&
      prevM1 &&
      lastM1.close < lastM1.open &&
      Math.abs(lastM1.close - lastM1.open) >= m1Atr * 0.75 &&
      lastM1.close < prevM1.open
  );
  const isBullishM1Reversal = Boolean(
    lastM1 &&
      prevM1 &&
      lastM1.close > lastM1.open &&
      Math.abs(lastM1.close - lastM1.open) >= m1Atr * 0.75 &&
      lastM1.close > prevM1.open
  );

  const updatedPositions: Position[] = [];
  const newlyClosedTrades: Position[] = [];
  let addedRealizedPnL = 0;
  const newLogs: string[] = [];

  for (const pos of botState.positions) {
    if(pos.symbol!==quote.symbol){updatedPositions.push(pos);continue}
    const isBuy = pos.direction === 'BUY';
    const exitPrice = isBuy ? quote.bid : quote.ask;
    const currentPrice = exitPrice;

    // Check Stop Loss Breach
    const isSlHit = isBuy ? currentPrice <= pos.stopLoss : currentPrice >= pos.stopLoss;

    if (isSlHit) {
      const priceDiff = isBuy ? exitPrice - pos.entryPrice : pos.entryPrice - exitPrice;
      const lossDollars = priceDiff * specs.contractSize * pos.remainingLots - (specs.commissionPerLot * pos.remainingLots);
      const totalTradePnL = pos.realizedPnL + lossDollars;

      const isProfitStop = priceDiff > 0;
      const closedTrade: Position = {
        ...pos,
        currentPrice: exitPrice,
        remainingLots: 0,
        status: pos.isBreakevenMoved || isProfitStop ? 'PROTECTED_EXIT' : 'CLOSED_SL',
        realizedPnL: roundToTick(totalTradePnL),
        unrealizedPnL: 0,
        closeTime: Date.now(),
        closeReason: pos.m1ReversalGuardTriggered
          ? 'M1_REVERSAL_PROFIT_LOCK_HIT'
          : pos.dynamicTrailingActive
            ? 'DYNAMIC_PROFIT_TRAIL_HIT'
            : pos.isBreakevenMoved
              ? 'BREAKEVEN_SHIELD_HIT'
              : 'STOP_LOSS_HIT',
      };

      addedRealizedPnL += lossDollars;
      newlyClosedTrades.push(closedTrade);
      newLogs.push(
        `[${new Date().toISOString()}] CLOSED ${pos.direction} at observed price ${exitPrice.toFixed(2)} | Net PnL: ${lossDollars >= 0 ? '+' : ''}$${lossDollars.toFixed(2)} (${closedTrade.closeReason})`
      );
      continue;
    }

    let p = { ...pos, currentPrice };
    const initialRiskDist = Math.max(0.50, Math.abs(p.entryPrice - p.originalStopLoss));
    const favorableMove = isBuy ? currentPrice - p.entryPrice : p.entryPrice - currentPrice;
    const currentR = favorableMove / initialRiskDist;
    const tp1Dist = Math.max(0.50, Math.abs(p.tp1 - p.entryPrice));
    p.tp1ProgressPercent = Math.max(0, Math.min(100, Math.round((favorableMove / tp1Dist) * 100)));

    // ACTIVE SHIELD LAYER 3C: 3-Bar Adverse Momentum Stall Early Exit (cuts losers at ~-0.35R instead of -1.00R SL)
    if (!p.isBreakevenMoved && !p.tp1Hit && m1Candles.length >= 5) {
      const stallCheck = evaluateEarlyAdverseStallExit({
        direction: p.direction,
        entryPrice: p.entryPrice,
        currentPrice,
        slDistUsd: initialRiskDist,
        m1Candles,
        breakevenLocked: p.isBreakevenMoved,
        openedAtMs: p.openTime,
      });
      if (stallCheck.shouldExitEarly) {
        const priceDiff = isBuy ? currentPrice - p.entryPrice : p.entryPrice - currentPrice;
        const earlyPnL = priceDiff * specs.contractSize * p.remainingLots - specs.commissionPerLot * p.remainingLots;
        const totalTradePnL = p.realizedPnL + earlyPnL;
        const closedTrade: Position = {
          ...p,
          currentPrice,
          remainingLots: 0,
          status: 'STALL_EXIT',
          realizedPnL: roundToTick(totalTradePnL),
          unrealizedPnL: 0,
          closeTime: Date.now(),
          closeReason: 'EARLY_STALL_SHIELD_EXIT',
          activeShieldNote: stallCheck.reason || '3-Bar Adverse Stall Early Exit triggered',
        };
        addedRealizedPnL += earlyPnL;
        newlyClosedTrades.push(closedTrade);
        newLogs.push(
          `[${new Date().toISOString()}] EARLY STALL SHIELD: Closed ${p.direction} @ $${currentPrice.toFixed(2)} (${stallCheck.currentR.toFixed(2)}R / ${earlyPnL >= 0 ? '+' : ''}$${earlyPnL.toFixed(2)}) — avoided full -1.00R SL.`
        );
        continue;
      }
    }

    // CASCADING BREAKEVEN ENGINE (50% -> 20% of Initial TP1, Entry Point as Last Breakeven fallback)
    // Preserves full recalculated structural SL before BE triggers — ZERO premature -0.45R SL choke!
    const beEval = computeCascadingBreakevenStop({
      direction: p.direction,
      entryPrice: p.entryPrice,
      currentPrice,
      tp1Price: p.tp1, tp2Price: p.tp2, tp3Price: p.tp3,
      currentStopLoss: p.stopLoss,
      spreadUsd: quote.spread,
      tp1Hit: p.tp1Hit,
    });
    if (beEval.stopImproved) {
      p = {
        ...p,
        stopLoss: beEval.nextStopLoss,
        isBreakevenMoved: true,
        earlyBreakevenLocked: true,
        dynamicTrailingActive: beEval.lockedTp1Pct > 0,
        activeShieldNote:
          beEval.tier === 'ENTRY_FALLBACK_BE'
            ? `Last BE Point armed at Entry $${beEval.nextStopLoss.toFixed(2)} (${beEval.tp1ProgressPct}% TP1)`
            : `BE Locked at ${beEval.lockedTp1Pct}% of Initial TP1 @ $${beEval.nextStopLoss.toFixed(2)}`,
      };
      newLogs.push(
        `[${new Date().toISOString()}] ${beEval.reason || `BE updated to $${beEval.nextStopLoss.toFixed(2)}`}`
      );
    }

    // ACTIVE SHIELD LAYER 3B: 45-Minute Scalp Time-Stop (prevents overnight zombie holds if TP1 stalls)
    const holdElapsedMs = Date.now() - p.openTime;
    if (!p.tp1Hit && holdElapsedMs >= 45 * 60 * 1000) {
      const priceDiff = isBuy ? currentPrice - p.entryPrice : p.entryPrice - currentPrice;
      const closePnL = priceDiff * specs.contractSize * p.remainingLots - specs.commissionPerLot * p.remainingLots;
      const totalTradePnL = p.realizedPnL + closePnL;
      const closedTrade: Position = {
        ...p,
        currentPrice,
        remainingLots: 0,
        status: 'TIME_EXIT',
        realizedPnL: roundToTick(totalTradePnL),
        unrealizedPnL: 0,
        closeTime: Date.now(),
        closeReason: 'SCALP_45M_TIME_STOP',
      };
      addedRealizedPnL += closePnL;
      newlyClosedTrades.push(closedTrade);
      newLogs.push(
        `[${new Date().toISOString()}] 45M SCALP TIME-STOP: Closed stalled ${p.direction} @ $${currentPrice.toFixed(2)} | Net PnL: ${closePnL >= 0 ? '+' : ''}$${closePnL.toFixed(2)}.`
      );
      continue;
    }

    // ACTIVE SHIELD LAYER 4: Live M1 Opposing Reversal Guard when already in >= +0.35R profit
    if (currentR >= 0.35 && ((isBuy && isBearishM1Reversal) || (!isBuy && isBullishM1Reversal))) {
      const tightTrail = isBuy
        ? roundToTick(currentPrice - Math.max(0.35, m1Atr * 0.30))
        : roundToTick(currentPrice + Math.max(0.35, m1Atr * 0.30));
      const improvesSl = isBuy
        ? tightTrail > p.stopLoss && tightTrail >= p.entryPrice && currentPrice > tightTrail
        : tightTrail < p.stopLoss && tightTrail <= p.entryPrice && currentPrice < tightTrail;
      if (improvesSl) {
        p = {
          ...p,
          stopLoss: tightTrail,
          isBreakevenMoved: true,
          m1ReversalGuardTriggered: true,
          activeShieldNote: `M1 Reversal Guard tightened SL to $${tightTrail.toFixed(2)} to protect gains`,
        };
        newLogs.push(
          `[${new Date().toISOString()}] M1 REVERSAL SHIELD: Opposing M1 impulse detected while +${currentR.toFixed(2)}R in profit — tightened SL to $${tightTrail.toFixed(2)}.`
        );
      }
    }

    // Check Target 1 (50% scale out -> Move SL to BE)
    if (!p.tp1Hit) {
      const isTp1Triggered = isBuy ? currentPrice >= p.tp1 : currentPrice <= p.tp1;
      if (isTp1Triggered) {
        const closedLots = Math.max(0, Math.min(roundToTick(p.remainingLots - specs.minLotSize, specs.lotStep), roundToTick(p.initialLots * 0.5, specs.lotStep)));
        const gainPerOz = Math.abs(p.tp1 - p.entryPrice);
        const profitDollars = gainPerOz * specs.contractSize * closedLots - (specs.commissionPerLot * closedLots);

        const tp1Be50 = isBuy
          ? roundToTick(p.entryPrice + tp1Dist * 0.50)
          : roundToTick(p.entryPrice - tp1Dist * 0.50);
        const beStop = isBuy
          ? roundToTick(Math.max(p.stopLoss, tp1Be50))
          : roundToTick(Math.min(p.stopLoss, tp1Be50));

        p = {
          ...p,
          tp1Hit: true,
          tp1ProgressPercent: 100,
          remainingLots: roundToTick(p.remainingLots - closedLots, specs.lotStep),
          realizedPnL: roundToTick(p.realizedPnL + profitDollars),
          stopLoss: beStop,
          isBreakevenMoved: true,
          activeShieldNote: `TP1 HIT (+$${profitDollars.toFixed(2)}) · Runner stop ($${beStop.toFixed(2)})`,
        };

        addedRealizedPnL += profitDollars;
        newLogs.push(
          `[${new Date().toISOString()}] TP1 HIT at $${p.tp1.toFixed(2)}! Scaled out 50% (${closedLots} lots) +$${profitDollars.toFixed(2)}. Runner stop ($${beStop.toFixed(2)}).`
        );
      }
    }

    // Check Target 2 (30% scale out)
    if (p.tp1Hit && !p.tp2Hit) {
      const isTp2Triggered = isBuy ? currentPrice >= p.tp2 : currentPrice <= p.tp2;
      if (isTp2Triggered) {
        const closedLots = Math.max(0, Math.min(roundToTick(p.remainingLots - specs.minLotSize, specs.lotStep), roundToTick(p.initialLots * 0.3, specs.lotStep)));
        const gainPerOz = Math.abs(p.tp2 - p.entryPrice);
        const profitDollars = gainPerOz * specs.contractSize * closedLots - (specs.commissionPerLot * closedLots);

        p = {
          ...p,
          tp2Hit: true,
          remainingLots: roundToTick(p.remainingLots - closedLots, specs.lotStep),
          realizedPnL: roundToTick(p.realizedPnL + profitDollars),
          stopLoss: isBuy ? Math.max(p.stopLoss,p.tp1) : Math.min(p.stopLoss,p.tp1),
          dynamicTrailingActive: true,
          activeShieldNote: `TP2 HIT (+$${profitDollars.toFixed(2)}) · SL locked at TP1 $${p.tp1.toFixed(2)}`,
        };

        addedRealizedPnL += profitDollars;
        newLogs.push(
          `[${new Date().toISOString()}] TP2 HIT at $${p.tp2.toFixed(2)}! Scaled out 30% (${closedLots} lots) +$${profitDollars.toFixed(2)}. SL trailed to TP1 ($${p.tp1.toFixed(2)}).`
        );
      }
    }

    // Check Target 3 (Remaining runner 20% close)
    if (p.tp2Hit && !p.tp3Hit) {
      const isTp3Triggered = isBuy ? currentPrice >= p.tp3 : currentPrice <= p.tp3;
      if (isTp3Triggered) {
        const closedLots = p.remainingLots;
        const gainPerOz = Math.abs(p.tp3 - p.entryPrice);
        const profitDollars = gainPerOz * specs.contractSize * closedLots - (specs.commissionPerLot * closedLots);

        const closedTrade: Position = {
          ...p,
          tp3Hit: true,
          remainingLots: 0,
          status: 'CLOSED_TP3',
          realizedPnL: roundToTick(p.realizedPnL + profitDollars),
          unrealizedPnL: 0,
          closeTime: Date.now(),
          closeReason: 'TARGET_3_RUNNER_COMPLETED',
        };

        addedRealizedPnL += profitDollars;
        newlyClosedTrades.push(closedTrade);
        newLogs.push(
          `[${new Date().toISOString()}] FULL RUNNER TP3 HIT at $${p.tp3.toFixed(2)}! Closed final ${closedLots} lots +$${profitDollars.toFixed(2)}. Total Trade PnL: $${closedTrade.realizedPnL.toFixed(2)}`
        );
        continue;
      }
    }

    // Calculate open unrealized PnL on remaining lots
    const unrealizedPriceDiff = isBuy ? currentPrice - p.entryPrice : p.entryPrice - currentPrice;
    p.unrealizedPnL = roundToTick(unrealizedPriceDiff * specs.contractSize * p.remainingLots);

    updatedPositions.push(p);
  }

  const newBalance = roundToTick(botState.balance + addedRealizedPnL);
  const totalUnrealized = updatedPositions.reduce((sum, p) => sum + p.unrealizedPnL, 0);
  const newEquity = roundToTick(newBalance + (botState.equityOffset??0) + totalUnrealized);

  return {
    ...botState,
    balance: newBalance,
    equity: newEquity,
    dailyRealizedPnL: roundToTick(botState.dailyRealizedPnL + addedRealizedPnL),
    positions: updatedPositions,
    closedTrades: [...newlyClosedTrades, ...botState.closedTrades],
    executionLogs: [...newLogs, ...botState.executionLogs].slice(0, 100),
  };
}
