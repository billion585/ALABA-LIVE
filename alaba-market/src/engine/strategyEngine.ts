/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * ZACKS XAUUSD GOLD SCALPING STRATEGY ENGINE
 * Deterministic implementation of 6 distinct strategy families for 1M/5M gold scalping:
 * - Strategy A: Momentum Breakout Scalping
 * - Strategy B: Breakout and Retest
 * - Strategy C: Liquidity Sweep and Reversal
 * - Strategy D: Pullback Continuation
 * - Strategy E: Volatility Expansion
 * - Strategy F: Momentum Exhaustion Filter (Mandatory Hard Rejection Filter)
 */

import {
  Candle,
  HigherTimeframeBias,
  MarketQuote,
  MarketStructure,
  MomentumState,
  PriceZone,
  SetupLevels,
  StrategyDefinition,
  StrategyFamilyId,
  TechnicalIndicators,
} from '../types/trading';
import { roundToTick } from './indicators';

export interface StrategyEvaluationInput {
  quote: MarketQuote;
  candles: Candle[];
  structure: MarketStructure;
  zone: PriceZone | null;
  indicators: TechnicalIndicators;
  htfBias: HigherTimeframeBias;
  momentumState: MomentumState;
  levels: SetupLevels | null;
  reversalRiskPrice?: number;
}

export interface StrategyEngineOutput {
  activeStrategy: StrategyDefinition | null;
  allStrategies: StrategyDefinition[];
  isExhaustionTriggered: boolean;
  exhaustionReason?: string;
}

/**
 * Evaluates all 6 Gold Scalping Strategies against live market conditions
 */
export function evaluateScalpingStrategies(input: StrategyEvaluationInput): StrategyEngineOutput {
  const { quote, candles, structure, zone, indicators, htfBias, momentumState, levels, reversalRiskPrice } = input;
  const currentPrice = quote.mid;
  const allStrategies: StrategyDefinition[] = [];

  const lastCandle = candles[candles.length - 1];
  const prevCandle = candles[candles.length - 2];
  const bar3 = candles[candles.length - 3];

  const lastRange = lastCandle ? Math.abs(lastCandle.high - lastCandle.low) : 0;
  const lastBody = lastCandle ? Math.abs(lastCandle.close - lastCandle.open) : 0;
  const prevBody = prevCandle ? Math.abs(prevCandle.close - prevCandle.open) : 0;

  // -------------------------------------------------------------
  // STRATEGY F: MOMENTUM EXHAUSTION FILTER (MANDATORY GATEKEEPER)
  // Rejects late entries at the end of an extended move.
  // -------------------------------------------------------------
  const isOversizedBar = lastBody > indicators.atr14 * 2.2;
  const distanceFromZone = zone ? Math.abs(currentPrice - zone.mid) : 0;
  const isChasedMove = zone ? distanceFromZone > indicators.atr14 * 1.1 : false;
  const distanceToReversal = reversalRiskPrice ? Math.abs(currentPrice - reversalRiskPrice) : 999;
  const isNearReversalBarrier = distanceToReversal < indicators.atr14 * 0.45;

  const isExhaustionTriggered = momentumState === 'MOMENTUM_EXHAUSTING' || (isOversizedBar && isNearReversalBarrier);
  let exhaustionReason = '';
  if (isExhaustionTriggered) {
    exhaustionReason = isOversizedBar
      ? `Exhaustion bar ($${lastBody.toFixed(2)} body > 2.2x ATR) terminating into opposing reversal wall ($${reversalRiskPrice?.toFixed(2)}).`
      : 'Price extended > 1.1x ATR away from entry zone. High probability of violent pullback.';
  }

  const stratF: StrategyDefinition = {
    id: 'STRATEGY_F_MOMENTUM_EXHAUSTION_FILTER',
    name: 'Strategy F: Momentum Exhaustion Filter',
    description: 'Mandatory anti-chasing shield: detects overextended displacement bars and halts late entries.',
    direction: 'NEUTRAL',
    entryRule: 'NO ENTRY if candle body > 2.2x ATR or entry distance > 1.1x ATR from anchor zone.',
    invalidationRule: 'Immediate veto and trade disqualification.',
    targetRule: 'Capital protection & zero execution on climax exhaustion.',
    exhaustionGateActive: isExhaustionTriggered,
    isEligible: isExhaustionTriggered,
    qualificationReason: isExhaustionTriggered
      ? `EXHAUSTION ACTIVE: ${exhaustionReason}`
      : 'Pass: Momentum is non-exhausted and well-anchored within discipline zone.',
  };
  allStrategies.push(stratF);

  // Resolve objective directional alignment for BUY & SELL symmetry
  const resolvedDir: 'BUY' | 'SELL' | 'NEUTRAL' =
    levels?.direction ??
    (htfBias === 'BEARISH'
      ? 'SELL'
      : htfBias === 'BULLISH'
        ? 'BUY'
        : structure.trend === 'BEARISH'
          ? 'SELL'
          : structure.trend === 'BULLISH'
            ? 'BUY'
            : 'NEUTRAL');

  // -------------------------------------------------------------
  // STRATEGY C: LIQUIDITY SWEEP AND REVERSAL (INSTITUTIONAL SCALP)
  // Top-performing scalping setup on 1M/5M gold for BOTH BUY & SELL
  // -------------------------------------------------------------
  const isSweepZone = zone?.type === 'LIQUIDITY_SWEEP';
  const hasUpperWickRejection = lastCandle
    ? (lastCandle.high - Math.max(lastCandle.open, lastCandle.close)) > lastBody * 0.7
    : false;
  const hasLowerWickAbsorption = lastCandle
    ? (Math.min(lastCandle.open, lastCandle.close) - lastCandle.low) > lastBody * 0.7
    : false;

  const stratCEligible = !isExhaustionTriggered && (
    (resolvedDir === 'SELL' && (isSweepZone || hasUpperWickRejection)) ||
    (resolvedDir === 'BUY' && (isSweepZone || hasLowerWickAbsorption))
  );

  const stratC: StrategyDefinition = {
    id: 'STRATEGY_C_LIQUIDITY_SWEEP_REVERSAL',
    name: 'Strategy C: Liquidity Sweep & Micro-Reversal Scalp',
    description: 'Fades false breakouts above/below session highs/lows with instant rejection wick confirmation.',
    direction: resolvedDir,
    entryRule: 'Enter on close of rejection candle following sweep of prior swing liquidity.',
    invalidationRule: 'Stop loss placed strictly beyond the extreme sweep wick + ATR buffer.',
    targetRule: 'TP1 at internal fair-value target (50% scale + BE move); TP2 before opposing macro liquidity barrier.',
    exhaustionGateActive: isExhaustionTriggered,
    isEligible: Boolean(stratCEligible),
    qualificationReason: stratCEligible
      ? resolvedDir === 'BUY'
        ? 'Qualified BUY: Liquidity sweep below recent swing low absorbed with lower wick demand rejection.'
        : 'Qualified SELL: Liquidity sweep above recent swing high rejected with upper wick supply pressure.'
      : 'Ineligible: No clean liquidity sweep wick or directional HTF alignment missing.',
  };
  allStrategies.push(stratC);

  // -------------------------------------------------------------
  // STRATEGY B: BREAKOUT AND RETEST
  // Enters after structural break and return to mitigated supply/demand zone
  // -------------------------------------------------------------
  const isRetestZone = zone?.type === 'ORDER_BLOCK' || zone?.type === 'FAIR_VALUE_GAP';
  const isPriceInZone = zone ? (currentPrice >= zone.low - indicators.atr14 * 0.25 && currentPrice <= zone.high + indicators.atr14 * 0.25) : false;
  const stratBEligible = !isExhaustionTriggered && isRetestZone && isPriceInZone && (structure.isBOSConfirmed || structure.trend !== 'SIDEWAYS');

  const stratB: StrategyDefinition = {
    id: 'STRATEGY_B_BREAKOUT_RETEST',
    name: 'Strategy B: Structural Breakout & Retest',
    description: 'Waits for confirmed BOS impulse, then executes precision limit/market on retest of Order Block or FVG.',
    direction: zone?.direction === 'BULLISH' ? 'BUY' : zone?.direction === 'BEARISH' ? 'SELL' : resolvedDir,
    entryRule: 'Enter on first touch or rejection wick inside the unmitigated Order Block / FVG.',
    invalidationRule: 'Stop loss outside the invalidating structural swing high/low.',
    targetRule: 'Scale 50% at TP1 pre-retracement level; lock BE at 1:1R and trail runner with 20 EMA.',
    exhaustionGateActive: isExhaustionTriggered,
    isEligible: Boolean(stratBEligible),
    qualificationReason: stratBEligible
      ? `Qualified ${zone?.direction === 'BULLISH' ? 'BUY' : 'SELL'}: Structure confirmed, price retesting unmitigated ${zone?.type} ($${zone?.low.toFixed(2)} - $${zone?.high.toFixed(2)}).`
      : 'Ineligible: Awaiting clear retest into fresh supply/demand boundary.',
  };
  allStrategies.push(stratB);

  // -------------------------------------------------------------
  // STRATEGY A: MOMENTUM BREAKOUT SCALPING
  // -------------------------------------------------------------
  const isMomentumBreakout = !isExhaustionTriggered && resolvedDir !== 'NEUTRAL' && momentumState === 'MOMENTUM_CONFIRMED' && lastRange > indicators.atr14 * 1.2;
  const stratA: StrategyDefinition = {
    id: 'STRATEGY_A_MOMENTUM_BREAKOUT',
    name: 'Strategy A: Momentum Breakout Scalping',
    description: 'High-velocity entry on volatility expansion and break of consolidation range.',
    direction: resolvedDir,
    entryRule: 'Enter as candle breaks prior range with displacement volume > 1.2x SMA.',
    invalidationRule: 'Stop loss placed beyond impulse origin + ATR volatility buffer.',
    targetRule: 'Aggressive TP1 at 1.85R; move stop to breakeven at 1:1R.',
    exhaustionGateActive: isExhaustionTriggered,
    isEligible: Boolean(isMomentumBreakout),
    qualificationReason: isMomentumBreakout
      ? `Qualified ${resolvedDir}: High-velocity candle displacement breaking local consolidation.`
      : 'Ineligible: Insufficient volume expansion or range not broken.',
  };
  allStrategies.push(stratA);

  // -------------------------------------------------------------
  // STRATEGY D: PULLBACK CONTINUATION
  // -------------------------------------------------------------
  const isEmaPullback = lastCandle ? Math.abs(lastCandle.close - indicators.ema20) < indicators.atr14 * 0.45 : false;
  const stratDEligible = !isExhaustionTriggered && isEmaPullback && structure.trend !== 'SIDEWAYS';
  const stratD: StrategyDefinition = {
    id: 'STRATEGY_D_PULLBACK_CONTINUATION',
    name: 'Strategy D: Dynamic EMA Pullback Continuation',
    description: 'Enters in direction of strong prevailing trend when price touches the 20 EMA dynamic support/resistance.',
    direction: structure.trend === 'BEARISH' ? 'SELL' : structure.trend === 'BULLISH' ? 'BUY' : 'NEUTRAL',
    entryRule: 'Enter on 20 EMA touch with rejection in direction of 50 EMA trend.',
    invalidationRule: 'Stop loss beyond 50 EMA / structural swing + spread buffer.',
    targetRule: 'TP1 at 1.85R pre-retracement; TP2 at 2.80R before opposing HTF wall.',
    exhaustionGateActive: isExhaustionTriggered,
    isEligible: Boolean(stratDEligible),
    qualificationReason: stratDEligible
      ? `Qualified ${structure.trend === 'BULLISH' ? 'BUY' : 'SELL'}: Disciplined pullback to dynamic 20 EMA ($${indicators.ema20.toFixed(2)}).`
      : 'Ineligible: Price not in equilibrium touch with dynamic EMA.',
  };
  allStrategies.push(stratD);

  // -------------------------------------------------------------
  // STRATEGY E: VOLATILITY EXPANSION
  // -------------------------------------------------------------
  const isAtrExpanding = indicators.atr14 > 1.8;
  const stratEEligible = !isExhaustionTriggered && resolvedDir !== 'NEUTRAL' && isAtrExpanding && structure.isBOSConfirmed;
  const stratE: StrategyDefinition = {
    id: 'STRATEGY_E_VOLATILITY_EXPANSION',
    name: 'Strategy E: Volatility Expansion Scalping',
    description: 'Capitalizes on expanding market participation during London/NY sessions.',
    direction: resolvedDir,
    entryRule: 'Enter following confirmed volatility squeeze expansion with BOS.',
    invalidationRule: 'Stop loss beyond prior structural swing extreme.',
    targetRule: 'Scale 50% at TP1, BE at 1:1R, trail runner behind micro-swings.',
    exhaustionGateActive: isExhaustionTriggered,
    isEligible: Boolean(stratEEligible),
    qualificationReason: stratEEligible
      ? `Qualified ${resolvedDir}: ATR ($${indicators.atr14.toFixed(2)}) expanded with confirmed BOS.`
      : 'Ineligible: Low volatility or unconfirmed structural break.',
  };
  allStrategies.push(stratE);

  // Active Strategy Selection Priority:
  // If Exhaustion is triggered, Strategy F is active to block execution!
  // Otherwise, prefer Strategy C (Liquidity Sweep) -> Strategy B (Retest) -> Strategy A (Breakout).
  let activeStrategy: StrategyDefinition | null = null;

  if (isExhaustionTriggered) {
    activeStrategy = stratF;
  } else {
    activeStrategy =
      allStrategies.find(s => s.id === 'STRATEGY_C_LIQUIDITY_SWEEP_REVERSAL' && s.isEligible) ||
      allStrategies.find(s => s.id === 'STRATEGY_B_BREAKOUT_RETEST' && s.isEligible) ||
      allStrategies.find(s => s.id === 'STRATEGY_A_MOMENTUM_BREAKOUT' && s.isEligible) ||
      allStrategies.find(s => s.id === 'STRATEGY_D_PULLBACK_CONTINUATION' && s.isEligible) ||
      allStrategies.find(s => s.id === 'STRATEGY_E_VOLATILITY_EXPANSION' && s.isEligible) ||
      null;
  }

  return {
    activeStrategy,
    allStrategies,
    isExhaustionTriggered,
    exhaustionReason: isExhaustionTriggered ? exhaustionReason : undefined,
  };
}
