import {entryQuality} from './impulse';
import {momentumGate} from './impulse';
import {spot} from './archive';
import {DEFAULT_GOLD_SPECS as specs} from './riskEngine';
import { usable, blended } from './evidence';
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * GENERATED SETUP & TRUE TRADE OUTCOME TRACKING ENGINE
 *
 * Automatically records every verified setup generated across M1 10-Stage, AURA-CORE v5,
 * 14-Gate Decision Engine, and Gemini-Neon v2.0, then audits each setup tick-by-tick
 * against real live market prices to log its TRUE FINAL OUTCOME (TP1/TP2/TP3, BE Saved, or SL Hit).
 */

import {
  AlertEventType,
  Candle,
  MarketQuote,
  SetupOutcomeEngineSource,
  SetupOutcomeRecord,
  SetupOutcomeStats,
} from '../types/trading';
import { roundToTick } from './indicators';
import { computeCascadingBreakevenStop, evaluateEarlyAdverseStallExit } from './apexRegimeEngine';

const STORAGE_KEY = 'zacks_setup_outcome_ledger_v4';
const MAX_STORED_RECORDS = 200;
const DEDUPE_WINDOW_MS = 15 * 60 * 1000; // Prevent re-logging the same setup/price cluster within 15 minutes
const SCALP_TIME_STOP_MS = 45 * 60 * 1000; // 45-minute scalp stagnation time-stop (no 7-11h overnight zombies)

export interface RegisterSetupOutcomeInput {
  review?: {bars:import('../types/trading').Candle[];live:boolean;maxSpread:number};
  setupFingerprint: string;
  engineSource: SetupOutcomeEngineSource;
  symbol: string;
  direction: 'BUY' | 'SELL';
  grade: string;
  confidenceScore: number;
  zoneLabel: string;
  marketRegime: string;
  spreadAtSignal: number;
  entryPrice: number;
  stopLossPrice: number;
  breakevenTriggerPrice?: number;
  tp1Price: number;
  tp2Price: number;
  tp3Price?: number;
  plannedNetRR: number;
  riskUsd?: number;
  generatedAt?: number;
  quote?: MarketQuote;
  contract?:typeof specs;
  regimeAtSignal?: string;
}

export interface SetupOutcomeAlertEvent {
  recordId: string;
  dedupeKey: string;
  eventType: AlertEventType;
  title: string;
  body: string;
}

export function loadSetupOutcomeRecords(): SetupOutcomeRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(r=>r && spot(r.symbol) && (!r.feedSymbol||spot(r.feedSymbol))).slice(0,MAX_STORED_RECORDS) : [];
  } catch {
    return [];
  }
}

export function saveSetupOutcomeRecords(records: SetupOutcomeRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records.slice(0, MAX_STORED_RECORDS).map(({path,importedPath,...row})=>({...row,path:path?.slice(-1),truncated:true}))));
  } catch (error) { console.error("Outcome ledger save failed",error); }
}

/**
 * Registers a newly generated verified setup into the Outcome Ledger (deduplicated).
 * Returns `{ records, created }` where `created` is non-null if a new record was added.
 */
export function registerGeneratedSetup(
  existing: SetupOutcomeRecord[],
  input: RegisterSetupOutcomeInput
): { records: SetupOutcomeRecord[]; created: SetupOutcomeRecord | null } {
  const contract=input.contract??specs;
  const q = input.quote;
  if (!q || !usable(q) || (input.review && (!input.review.live || q.symbol!==input.symbol ||
    !(q.spread<=input.review.maxSpread) || entryQuality(input.review.bars,input.direction,Date.now(),q,input.stopLossPrice,contract.defaultSlippage+contract.commissionPerLot/contract.contractSize)))) return { records: existing, created: null };
  const now = input.generatedAt ?? q?.timestamp ?? Date.now();
  const isBuy = input.direction === 'BUY';
  const executable=isBuy?q.ask:q.bid;
  if(input.zoneLabel?.includes('LIMIT')&&(isBuy?executable>input.entryPrice:executable<input.entryPrice))return {records:existing,created:null};
  if(input.regimeAtSignal && Math.abs(input.entryPrice-executable)<=q.spread) input={...input,entryPrice:executable};

  if(input.regimeAtSignal && Math.abs(input.entryPrice-executable)>=.005)return {records:existing,created:null};
  // Basic coordinate integrity check — never record corrupted or zero prices
  if (
    !Number.isFinite(input.entryPrice) ||
    !Number.isFinite(input.stopLossPrice) ||
    !Number.isFinite(input.tp1Price) ||
    input.entryPrice <= 500 ||
    input.stopLossPrice <= 500 ||
    input.tp1Price <= 500
  ) {
    return { records: existing, created: null };
  }

  const riskPoints = roundToTick(Math.abs(roundToTick(input.entryPrice) - roundToTick(input.stopLossPrice)));

  // STRICT ANTI-SPAM DEDUPLICATION:
  // 1. Exact fingerprint match while live or within 15-min cooldown
  // 2. Same (engineSource, symbol, direction) already TRACKING_LIVE (eliminates 1-second tick spam!)
  // 3. Same (engineSource, symbol, direction) within 15 minutes and within 1.5x riskPoints price cluster
  const alreadyExists = existing.some((r) => {
    if (r.provider !== q.provider || r.feedSymbol !== q.symbol) return false;
    if (
      r.engineSource === input.engineSource && r.setupFingerprint === input.setupFingerprint &&
      (r.status === 'TRACKING_LIVE' || now - r.generatedAt < DEDUPE_WINDOW_MS)
    ) {
      return true;
    }
    const sameStream =
      r.engineSource === input.engineSource &&
      r.symbol === input.symbol &&
      r.direction === input.direction;
    if (!sameStream) return false;
    // A long-running losing setup also needs a cooldown measured from exit.
    if(r.resolvedAt && r.realizedR<0 && now>=r.resolvedAt && now-r.resolvedAt<DEDUPE_WINDOW_MS)return true;
    if (r.status === 'TRACKING_LIVE') return true;
    const withinCooldown = now - r.generatedAt < DEDUPE_WINDOW_MS;
    const withinPriceCluster = Math.abs(r.entryPrice - input.entryPrice) <= Math.max(2.0, riskPoints * 1.5);
    return withinCooldown && withinPriceCluster;
  });
  if (alreadyExists) {
    return { records: existing, created: null };
  }

  const tp1Dist = Math.max(0.5, Math.abs(input.tp1Price - input.entryPrice));
  const breakevenTriggerPrice = roundToTick(
    input.breakevenTriggerPrice && input.breakevenTriggerPrice > 500
      ? input.breakevenTriggerPrice
      : isBuy
        ? input.entryPrice + tp1Dist * 0.50
        : input.entryPrice - tp1Dist * 0.50
  );
  const tp2Price = roundToTick(
    input.tp2Price > 500
      ? input.tp2Price
      : isBuy
        ? input.entryPrice + riskPoints * 1.70
        : input.entryPrice - riskPoints * 1.70
  );
  const tp3Price = roundToTick(
    input.tp3Price && input.tp3Price > 500
      ? input.tp3Price
      : isBuy
        ? input.entryPrice + riskPoints * 2.45
        : input.entryPrice - riskPoints * 2.45
  );

  const levels = [input.stopLossPrice,input.entryPrice,input.tp1Price,tp2Price,tp3Price].map(n=>roundToTick(n));
  if (!levels.every((v,i)=> Number.isFinite(v) && (!i || (v-levels[i-1])*(isBuy?1:-1)>0)))
    return {records:existing,created:null};
  const timeTag = new Date(now).toISOString().slice(11, 19) + 'Z';
  const record: SetupOutcomeRecord = {
    observedFill: Math.abs((isBuy?q.ask:q.bid)-input.entryPrice)<0.005,
    costR: (contract.defaultSlippage+contract.commissionPerLot/contract.contractSize)/riskPoints,
    provider: q?.provider, feedSymbol: q?.symbol, riskUsd: input.riskUsd,
    regimeAtSignal: input.regimeAtSignal,
    path: q ? [[now,q.bid,q.ask]] : undefined,
    id: `OUT_${now}_${Math.floor(Math.random() * 10000)}`,
    setupFingerprint: input.setupFingerprint,
    engineSource: input.engineSource,
    symbol: input.symbol,
    direction: input.direction,
    grade: input.grade,
    confidenceScore: Math.round(input.confidenceScore),
    zoneLabel: input.zoneLabel,
    marketRegime: input.marketRegime,
    spreadAtSignal: roundToTick(input.spreadAtSignal),
    generatedAt: now,
    entryPrice: roundToTick(input.entryPrice),
    stopLossPrice: roundToTick(input.stopLossPrice),
    activeStopLossPrice: roundToTick(input.stopLossPrice),
    breakevenTriggerPrice,
    tp1Price: roundToTick(input.tp1Price),
    tp2Price,
    tp3Price,
    riskPoints,
    plannedNetRR: Number(input.plannedNetRR.toFixed(2)),
    status: 'TRACKING_LIVE',
    lastTrackedPrice: roundToTick(input.entryPrice),
    highestFavorablePrice: roundToTick(input.entryPrice),
    worstAdversePrice: roundToTick(input.entryPrice),
    mfePoints: 0,
    maePoints: 0,
    mfeR: 0,
    maeR: 0,
    breakevenLocked: false,
    tp1Hit: false,
    tp2Hit: false,
    tp3Hit: false,
    exitPrice: null,
    resolvedAt: null,
    realizedR: 0,
    estimatedPnlUsd: 0,
    outcomeSummary: `Tracking live from $${input.entryPrice.toFixed(2)} toward TP1 $${input.tp1Price.toFixed(2)} (SL $${input.stopLossPrice.toFixed(2)})`,
    auditTrail: [
      `[${timeTag}] GENERATED (${input.engineSource} · Grade ${input.grade}): ${input.direction} ${input.symbol} @ $${input.entryPrice.toFixed(2)} | SL $${input.stopLossPrice.toFixed(2)} | TP1 $${input.tp1Price.toFixed(2)} | TP2 $${tp2Price.toFixed(2)}`,
    ],
  };

  return {
    records: [record, ...existing].slice(0, MAX_STORED_RECORDS),
    created: record,
  };
}

/**
 * Evaluates every active TRACKING_LIVE setup against the current live quote.
 * Automatically tracks MFE/MAE, +0.45R Early BE Lock, TP1/TP2/TP3 hits, and SL hits.
 * Returns updated records + any newly triggered push-alert events.
 */
export function updateSetupOutcomesWithLiveTick(
  records: SetupOutcomeRecord[],
  quote: MarketQuote,
  standardRiskUsd: number = 100,
  m1Candles?: Candle[]
): { records: SetupOutcomeRecord[]; events: SetupOutcomeAlertEvent[]; changed: boolean } {
  if (!usable(quote) || records.length === 0) {
    return { records, events: [], changed: false };
  }

  const now = quote.timestamp;
  const timeTag = new Date(now).toISOString().slice(11, 19) + 'Z';
  const events: SetupOutcomeAlertEvent[] = [];
  let changed = false;

  const nextRecords = records.map((rec) => {
    if (rec.status !== 'TRACKING_LIVE') return rec;


    if (rec.provider !== quote.provider || rec.feedSymbol !== quote.symbol ||
        now <= (rec.path?.at(-1)?.[0] ?? rec.generatedAt)) return rec;
    const isBuy = rec.direction === 'BUY';
    const evalPrice = isBuy ? quote.bid : quote.ask;
    if (!Number.isFinite(evalPrice) || evalPrice <= 500) return rec;

    const riskPts = rec.riskPoints;

    // Preserve adverse gaps in the result. Incomplete paths are excluded from training.
    const boundedEvalForMae = evalPrice;
    const favDist = isBuy ? evalPrice - rec.entryPrice : rec.entryPrice - evalPrice;
    const advDist = isBuy ? rec.entryPrice - boundedEvalForMae : boundedEvalForMae - rec.entryPrice;

    const highestFavorablePrice = isBuy
      ? Math.max(rec.highestFavorablePrice, evalPrice)
      : Math.min(rec.highestFavorablePrice, evalPrice);
    const worstAdversePrice = isBuy
      ? Math.min(rec.worstAdversePrice, boundedEvalForMae)
      : Math.max(rec.worstAdversePrice, boundedEvalForMae);

    const mfePoints = roundToTick(Math.max(rec.mfePoints, Math.max(0, favDist)));
    const maePoints = roundToTick(Math.max(rec.maePoints, Math.max(0, advDist)));
    const mfeR = Number((mfePoints / riskPts).toFixed(2));
    const maeR = Number((maePoints / riskPts).toFixed(2));

    let activeStopLossPrice = rec.activeStopLossPrice;
    let breakevenLocked = rec.breakevenLocked;
    let tp1Hit = rec.tp1Hit;
    let tp2Hit = rec.tp2Hit;
    let tp3Hit = rec.tp3Hit;
    let status: SetupOutcomeRecord['status'] = rec.status;
    let exitPrice = rec.exitPrice;
    let resolvedAt = rec.resolvedAt;
    let realizedR = Number((favDist / riskPts).toFixed(2));
    let outcomeSummary = rec.outcomeSummary;
    const auditTrail = [...rec.auditTrail];

    const tp1Dist = Math.max(0.5, Math.abs(rec.tp1Price - rec.entryPrice));

    // 1. Cascading Breakeven Ladder (50% -> 20% of Initial TP1, with Entry Point as Last Breakeven Point)
    // Preserves full recalculated structural SL until BE triggers (ZERO premature -0.45R SL choke!)
    const beEval = computeCascadingBreakevenStop({
      direction: rec.direction,
      entryPrice: rec.entryPrice,
      currentPrice: evalPrice,
      tp1Price: rec.tp1Price, tp2Price: rec.tp2Price, tp3Price: rec.tp3Price,
      currentStopLoss: activeStopLossPrice,
      spreadUsd: rec.spreadAtSignal,
      tp1Hit,
    });
    if (beEval.stopImproved) {
      const firstBeLock = !breakevenLocked;
      activeStopLossPrice = beEval.nextStopLoss;
      breakevenLocked = true;
      auditTrail.push(
        `[${timeTag}] ${beEval.reason || `BE updated @ $${activeStopLossPrice.toFixed(2)}`}`
      );
      if (firstBeLock) {
        events.push({
          recordId: rec.id,
          dedupeKey: `OUTCOME_BE_${rec.id}`,
          eventType: 'BE_LOCKED',
          title:
            beEval.tier === 'ENTRY_FALLBACK_BE'
              ? `Last BE Armed at Entry · ${rec.direction} ${rec.symbol}`
              : `BE Locked (${beEval.lockedTp1Pct}% TP1) · ${rec.direction} ${rec.symbol}`,
          body:
            beEval.reason ||
            `Stop protected at $${activeStopLossPrice.toFixed(2)} (${beEval.tp1ProgressPct}% of Initial TP1).`,
        });
      }
    }

    // 2. Check TP1 Hit (50% banked, runner trailed to 50% of Initial TP1 via cascading BE)
    const hitTp1Now = isBuy ? evalPrice >= rec.tp1Price : evalPrice <= rec.tp1Price;
    if (!tp1Hit && hitTp1Now) {
      tp1Hit = true;
      breakevenLocked = true;
      const tp1TrailFloor = roundToTick(
        isBuy ? rec.entryPrice + tp1Dist * 0.50 : rec.entryPrice - tp1Dist * 0.50
      );
      activeStopLossPrice = isBuy
        ? Math.max(activeStopLossPrice, tp1TrailFloor)
        : Math.min(activeStopLossPrice, tp1TrailFloor);
      auditTrail.push(
        `[${timeTag}] TP1 HIT @ $${evalPrice.toFixed(2)} (+${(tp1Dist / riskPts).toFixed(2)}R). Runner stop ${activeStopLossPrice.toFixed(2)}.`
      );
      events.push({
        recordId: rec.id,
        dedupeKey: `OUTCOME_TP1_${rec.id}`,
        eventType: 'TP_HIT',
        title: `TP1 HIT · ${rec.direction} ${rec.symbol} (Grade ${rec.grade})`,
        body: `Target 1 reached at $${evalPrice.toFixed(2)}! 50% profit secured & runner stop ${activeStopLossPrice.toFixed(2)}.`,
      });
    }

    // 3. Check TP2 Hit (30% banked, runner trailed to TP1)
    const hitTp2Now = isBuy ? evalPrice >= rec.tp2Price : evalPrice <= rec.tp2Price;
    if (!tp2Hit && hitTp2Now) {
      tp2Hit = true;
      tp1Hit = true;
      breakevenLocked = true;
      activeStopLossPrice = isBuy
        ? Math.max(activeStopLossPrice, rec.tp1Price)
        : Math.min(activeStopLossPrice, rec.tp1Price);
      auditTrail.push(
        `[${timeTag}] TP2 HIT @ $${evalPrice.toFixed(2)} (+${((Math.abs(rec.tp2Price - rec.entryPrice)) / riskPts).toFixed(2)}R). Runner SL $${activeStopLossPrice.toFixed(2)}.`
      );
      events.push({
        recordId: rec.id,
        dedupeKey: `OUTCOME_TP2_${rec.id}`,
        eventType: 'TP_HIT',
        title: `TP2 HIT · ${rec.direction} ${rec.symbol}`,
        body: `Pre-reversal TP2 reached at $${evalPrice.toFixed(2)}! Runner stop ($${activeStopLossPrice.toFixed(2)}).`,
      });
    }

    // 4. Check Full TP3 Runner Completion
    const hitTp3Now = isBuy ? evalPrice >= rec.tp3Price : evalPrice <= rec.tp3Price;
    if (hitTp3Now) {
      tp3Hit = true;
      tp2Hit = true;
      tp1Hit = true;
      breakevenLocked = true;
      status = 'HIT_TP3';
      exitPrice = roundToTick(rec.tp3Price);
      resolvedAt = now;
      const tp1R = Math.abs(rec.tp1Price - rec.entryPrice) / riskPts;
      const tp2R = Math.abs(rec.tp2Price - rec.entryPrice) / riskPts;
      const tp3R = Math.abs(rec.tp3Price - rec.entryPrice) / riskPts;
      // Blended scaling outcome: 50% TP1 + 30% TP2 + 20% TP3
      realizedR = Number((tp1R * 0.5 + tp2R * 0.3 + tp3R * 0.2).toFixed(2));
      outcomeSummary = `FULL TP3 HIT at $${exitPrice.toFixed(2)} (+${realizedR.toFixed(2)}R blended · MFE +${mfeR.toFixed(2)}R)`;
      auditTrail.push(`[${timeTag}] RESOLVED — ${outcomeSummary}`);
      events.push({
        recordId: rec.id,
        dedupeKey: `OUTCOME_TP3_${rec.id}`,
        eventType: 'TP_HIT',
        title: `FULL TP3 HIT · ${rec.direction} ${rec.symbol}`,
        body: `Full target completed at $${exitPrice.toFixed(2)} (+${realizedR.toFixed(2)}R blended outcome).`,
      });
    } else {
      // 5. Check Stop-Loss / Protected Trailing Stop Breach + 3-Bar Adverse Momentum Stall Shield
      const slBreached = isBuy
        ? evalPrice <= activeStopLossPrice
        : evalPrice >= activeStopLossPrice;
      const timeStopExpired = !tp1Hit && now - rec.generatedAt >= SCALP_TIME_STOP_MS;
      const stallCheck =
        !slBreached && !tp1Hit && !breakevenLocked && m1Candles && m1Candles.length >= 2
          ? evaluateEarlyAdverseStallExit({
              direction: rec.direction,
              entryPrice: rec.entryPrice,
              currentPrice: evalPrice,
              slDistUsd: riskPts,
              m1Candles,
              breakevenLocked,
              openedAtMs: rec.generatedAt,
            })
          : null;

      if (stallCheck?.shouldExitEarly) {
        exitPrice = roundToTick(evalPrice);
        resolvedAt = now;
        realizedR = Number((favDist / riskPts).toFixed(2));
        status = 'STALL_EXIT';
        outcomeSummary = `3-BAR STALL SHIELD EARLY EXIT at $${exitPrice.toFixed(2)} (${realizedR.toFixed(2)}R saved vs -1.00R SL · MFE +${mfeR.toFixed(2)}R)`;
        auditTrail.push(`[${timeTag}] RESOLVED [STALL SHIELD] — ${outcomeSummary}`);
      } else if (slBreached) {
        exitPrice = roundToTick(evalPrice);
        resolvedAt = now;
        const exitLockedR = Number(
          (((isBuy ? exitPrice - rec.entryPrice : rec.entryPrice - exitPrice) / riskPts)).toFixed(2)
        );
        const exitLockedPts = isBuy ? exitPrice - rec.entryPrice : rec.entryPrice - exitPrice;
        const exitLockedTp1Pct = Math.round((exitLockedPts / tp1Dist) * 100);
        if (tp2Hit) {
          status = 'HIT_TP2';
          const tp1R = Math.abs(rec.tp1Price - rec.entryPrice) / riskPts;
          const tp2R = Math.abs(rec.tp2Price - rec.entryPrice) / riskPts;
          realizedR = Number((tp1R * 0.5 + tp2R * 0.3 + exitLockedR * 0.2).toFixed(2));
          outcomeSummary = `TP2 hit + runner closed at $${exitPrice.toFixed(2)} (${realizedR.toFixed(2)}R blended)`;
        } else if (tp1Hit) {
          status = 'HIT_TP1_BE';
          const tp1R = Math.abs(rec.tp1Price - rec.entryPrice) / riskPts;
          realizedR = Number((tp1R * 0.5 + exitLockedR * 0.5).toFixed(2));
          outcomeSummary = `TP1 hit + runner exited at $${exitPrice.toFixed(2)} (${realizedR.toFixed(2)}R blended)`;
        } else if (breakevenLocked && exitLockedR > 0) {
          // 20%-50% Initial TP1 Profit BE Lock Hit!
          status = 'PROFIT_LOCK';
          realizedR = exitLockedR;
          outcomeSummary = `BE LOCK WIN (${exitLockedTp1Pct}% of Initial TP1) at $${exitPrice.toFixed(2)} (+${realizedR.toFixed(2)}R · MFE +${mfeR.toFixed(2)}R)`;
          events.push({
            recordId: rec.id,
            dedupeKey: `OUTCOME_RATCHET_${rec.id}`,
            eventType: 'BE_LOCKED',
            title: `BE Profit Lock (${exitLockedTp1Pct}% TP1) · ${rec.direction} ${rec.symbol}`,
            body: `Locked +${realizedR.toFixed(2)}R (${exitLockedTp1Pct}% of Initial TP1) at $${exitPrice.toFixed(2)} after +${mfeR.toFixed(2)}R peak.`,
          });
        } else if (breakevenLocked && exitLockedR === 0) {
          status = 'BREAKEVEN_SAVED';
          realizedR = exitLockedR;
          outcomeSummary = `LAST BREAKEVEN SAVED AT ENTRY $${exitPrice.toFixed(2)} (${realizedR >= 0 ? '+' : ''}${realizedR.toFixed(2)}R · MFE +${mfeR.toFixed(2)}R)`;
          events.push({
            recordId: rec.id,
            dedupeKey: `OUTCOME_BESAVED_${rec.id}`,
            eventType: 'BE_LOCKED',
            title: `Capital Saved at Entry (Last BE) · ${rec.direction} ${rec.symbol}`,
            body: `Trade reversed after +${mfeR.toFixed(2)}R peak and exited safely at Entry Point ($${exitPrice.toFixed(2)}).`,
          });
        } else {
          status = breakevenLocked&&exitLockedR>-1?'BE_SLIPPAGE':'HIT_SL';
          realizedR = exitLockedR;
          outcomeSummary = `${breakevenLocked?'PROTECTED STOP FILLED BELOW BREAK-EVEN':'STOP LOSS HIT'} at $${exitPrice.toFixed(2)} (${realizedR.toFixed(2)}R · Peak MFE +${mfeR.toFixed(2)}R)`;
          events.push({
            recordId: rec.id,
            dedupeKey: `OUTCOME_SL_${rec.id}`,
            eventType: 'SL_HIT',
            title: `Stop Loss Hit · ${rec.direction} ${rec.symbol}`,
            body: `Setup resolved at SL $${exitPrice.toFixed(2)} (${realizedR.toFixed(2)}R). Logged in Outcome Ledger for audit.`,
          });
        }
        auditTrail.push(`[${timeTag}] RESOLVED — ${outcomeSummary}`);
      } else if (timeStopExpired) {
        // 45-Minute Scalp Stagnation Time-Stop — resolves cleanly instead of holding overnight
        exitPrice = roundToTick(evalPrice);
        resolvedAt = now;
        realizedR = Number((favDist / riskPts).toFixed(2));
        status = 'TIME_EXIT';
        outcomeSummary = `SCALP 45M TIME-STOP at $${exitPrice.toFixed(2)} (${realizedR >= 0 ? '+' : ''}${realizedR.toFixed(2)}R · MFE +${mfeR.toFixed(2)}R)`;
        auditTrail.push(`[${timeTag}] RESOLVED [TIME-STOP 45m] — ${outcomeSummary}`);
      } else {
        outcomeSummary = `Live @ $${evalPrice.toFixed(2)} (${realizedR >= 0 ? '+' : ''}${realizedR.toFixed(2)}R · MFE +${mfeR.toFixed(2)}R / MAE -${maeR.toFixed(2)}R)`;
      }
    }

    if (status === 'TRACKING_LIVE') realizedR = blended({...rec,tp1Hit,tp2Hit},evalPrice);
    if (status === 'TRACKING_LIVE') {
      outcomeSummary = 'Open at '+evalPrice.toFixed(2)+' | blended mark '+realizedR.toFixed(2)+'R';
    }
    const estimatedPnlUsd = Number((realizedR * (rec.riskUsd ?? standardRiskUsd)).toFixed(2));
    changed = true;
    const path = [...(rec.path ?? [])];
    path.push([now,quote.bid,quote.ask]);
    return {
      ...rec, path, truncated: rec.truncated || now-(rec.path?.at(-1)?.[0]??rec.generatedAt)>5000,
      activeStopLossPrice,
      breakevenLocked,
      tp1Hit,
      tp2Hit,
      tp3Hit,
      status,
      lastTrackedPrice: roundToTick(evalPrice),
      highestFavorablePrice: roundToTick(highestFavorablePrice),
      worstAdversePrice: roundToTick(worstAdversePrice),
      mfePoints,
      maePoints,
      mfeR,
      maeR,
      exitPrice,
      resolvedAt,
      realizedR,
      estimatedPnlUsd,
      outcomeSummary,
      auditTrail: auditTrail.slice(-20),
    };
  });

  return { records: nextRecords, events, changed };
}

export function computeSetupOutcomeStats(records: SetupOutcomeRecord[]): SetupOutcomeStats {
  records=records.filter(r=>!!r.provider);
  const totalGenerated = records.length;
  const liveTracking = records.filter((r) => r.status === 'TRACKING_LIVE').length;
  const resolved = records.filter((r) => r.status !== 'TRACKING_LIVE' && Number.isFinite(r.realizedR));
  const resolvedCount = resolved.length;

  const tpWins = resolved.filter(r=>r.realizedR>0).length;
  const beSaves = resolved.filter(r=>r.realizedR===0).length;
  const slLosses = resolved.filter(r=>r.realizedR<0).length;
  const manualCloses = resolved.filter((r) => r.status === 'CLOSED_MANUAL').length;

  const trueWinRatePct = resolvedCount > 0 ? Number(((tpWins / resolvedCount) * 100).toFixed(1)) : 0;
  const nonLossRatePct =
    resolvedCount > 0 ? Number((((tpWins + beSaves) / resolvedCount) * 100).toFixed(1)) : 0;
  const netExpectancyR =
    resolvedCount > 0
      ? Number((resolved.reduce((sum, r) => sum + r.realizedR, 0) / resolvedCount).toFixed(2))
      : 0;
  const totalEstimatedPnlUsd = Number(
    resolved.reduce((sum, r) => sum + r.estimatedPnlUsd, 0).toFixed(2)
  );
  const avgMfeR =
    totalGenerated > 0
      ? Number((records.reduce((sum, r) => sum + r.mfeR, 0) / totalGenerated).toFixed(2))
      : 0;
  const avgMaeR =
    totalGenerated > 0
      ? Number((records.reduce((sum, r) => sum + r.maeR, 0) / totalGenerated).toFixed(2))
      : 0;

  return {
    totalGenerated,
    liveTracking,
    resolvedCount,
    tpWins,
    beSaves,
    slLosses,
    manualCloses,
    trueWinRatePct,
    nonLossRatePct,
    netExpectancyR,
    totalEstimatedPnlUsd,
    avgMfeR,
    avgMaeR,
  };
}
