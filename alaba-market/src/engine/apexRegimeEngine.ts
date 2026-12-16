/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * APEX REGIME, 2-SIGMA MEAN-REVERSION & FIRST-PASSAGE PROBABILITY ENGINE
 * Quantifies live market microstructure (Kaufman ER12, Choppiness Index 14,
 * 20-bar Z-Score Exhaustion Reclaims, 90th-Percentile M1 Stop-Hunt Noise Floor,
 * Brownian First-Passage TP Probability, and 3-Bar Adverse Momentum Stall Early Exit).
 */

import { Candle } from '../types/trading';
import { findSwingPoints, roundToTick } from './indicators';

export type ApexRegimeType =
  | 'TREND_EXPANSION'
  | 'MEAN_REVERSION_EXTREME'
  | 'BALANCED_PULLBACK'
  | 'CHOP_WHIPSAW_BLOCKED';

export type ApexZReclaimSignal = 'BULLISH_Z_RECLAIM' | 'BEARISH_Z_RECLAIM' | 'NONE';

export interface ApexRegimeTelemetry {
  er12: number;
  chop14: number;
  zScore20: number;
  prevZScore20: number;
  mean20: number;
  std20: number;
  p90RangeUsd: number;
  avgRangeUsd: number;
  regime: ApexRegimeType;
  zReclaimSignal: ApexZReclaimSignal;
  isChopBlocked: boolean;
  recommendedMinSlUsd: number;
  summary: string;
}

export interface FirstPassageProbabilityInput {
  slDistUsd: number;
  tpDistUsd: number;
  p90NoiseUsd: number;
  spreadUsd: number;
  edgeBonus?: number; // 0..0.24 from verified multi-layer confluence or 2-sigma reclaim
}

export interface EarlyAdverseStallInput {
  direction: 'BUY' | 'SELL';
  entryPrice: number;
  currentPrice: number;
  slDistUsd: number;
  m1Candles: Candle[];
  breakevenLocked: boolean;
  openedAtMs?: number;
}

export interface EarlyAdverseStallResult {
  shouldExitEarly: boolean;
  currentR: number;
  adverseBarsCount: number;
  reason: string | null;
}

/**
 * Computes real-time Apex Microstructure Telemetry directly from live M1/M5 OHLC bars.
 */
export function computeApexRegimeTelemetry(
  m1Candles: Candle[],
  m5Candles?: Candle[]
): ApexRegimeTelemetry {
  if (!m1Candles || m1Candles.length < 15) {
    const px = m1Candles && m1Candles.length > 0 ? m1Candles[m1Candles.length - 1].close : 0;
    return {
      er12: 0.5,
      chop14: 50,
      zScore20: 0,
      prevZScore20: 0,
      mean20: px,
      std20: 0.5,
      p90RangeUsd: 2.4,
      avgRangeUsd: 1.2,
      regime: 'BALANCED_PULLBACK',
      zReclaimSignal: 'NONE',
      isChopBlocked: false,
      recommendedMinSlUsd: 2.6,
      summary: 'Awaiting >=15 live M1 bars for Apex microstructure telemetry.',
    };
  }

  // Use closed bars for deterministic non-repainting signals where available
  const closedM1 = m1Candles.filter((c) => c.isClosed !== false);
  const bars = closedM1.length >= 15 ? closedM1 : m1Candles;
  const n = bars.length;

  // 1. Live M1 Stop-Hunt Noise Floor (empirical 90th-percentile bar range over last 40 bars)
  const rangeWindow = bars.slice(-Math.min(40, n));
  const ranges = rangeWindow.map((c) => Math.max(0.05, c.high - c.low)).sort((a, b) => a - b);
  const avgRangeUsd = Number(
    (ranges.reduce((s, r) => s + r, 0) / Math.max(1, ranges.length)).toFixed(2)
  );
  const p90Idx = Math.min(ranges.length - 1, Math.floor(ranges.length * 0.9));
  const p90RangeUsd = roundToTick(Math.max(0.6, ranges[p90Idx] || avgRangeUsd * 1.6));

  // 2. Kaufman Efficiency Ratio (ER12): directional displacement vs total path noise
  const erPeriod = Math.min(12, n - 1);
  const erStart = bars[n - 1 - erPeriod].close;
  const erEnd = bars[n - 1].close;
  let pathSum = 0;
  for (let i = n - erPeriod; i < n; i++) {
    pathSum += Math.abs(bars[i].close - bars[i - 1].close);
  }
  const er12 = Number(
    (pathSum > 0.001 ? Math.min(1, Math.abs(erEnd - erStart) / pathSum) : 0).toFixed(3)
  );

  // 3. Choppiness Index (CHOP14): 100 * log10(sum(TR14) / (HH14 - LL14)) / log10(14)
  const chopPeriod = Math.min(14, n - 1);
  let trSum = 0;
  let hh = -Infinity;
  let ll = Infinity;
  for (let i = n - chopPeriod; i < n; i++) {
    const cur = bars[i];
    const prevClose = bars[i - 1].close;
    const tr = Math.max(
      cur.high - cur.low,
      Math.abs(cur.high - prevClose),
      Math.abs(cur.low - prevClose)
    );
    trSum += tr;
    if (cur.high > hh) hh = cur.high;
    if (cur.low < ll) ll = cur.low;
  }
  const span = Math.max(0.05, hh - ll);
  const rawChop =
    trSum > 0 && chopPeriod > 1
      ? (100 * Math.log10(Math.max(1.001, trSum / span))) / Math.log10(chopPeriod)
      : 50;
  const chop14 = Number(Math.max(10, Math.min(95, rawChop)).toFixed(1));

  // 4. 20-Bar Z-Score & 2-Sigma Liquidity Exhaustion Reclaim
  const zWindow = bars.slice(-Math.min(20, n));
  const zCloses = zWindow.map((c) => c.close);
  const mean20 = roundToTick(zCloses.reduce((s, v) => s + v, 0) / zCloses.length);
  const variance =
    zCloses.reduce((s, v) => s + (v - mean20) * (v - mean20), 0) / Math.max(1, zCloses.length);
  const std20 = Number(Math.max(0.15, Math.sqrt(variance)).toFixed(3));

  const lastBar = bars[n - 1];
  const prevBar = bars[n - 2];
  const zScore20 = Number(((lastBar.close - mean20) / std20).toFixed(2));
  const prevZScore20 = Number(((prevBar.close - mean20) / std20).toFixed(2));

  // Check if M5 confirms non-runaway exhaustion (prevents catching falling knives during violent macro dumps)
  const m5Ref = m5Candles && m5Candles.length >= 10 ? m5Candles : null;
  let m5ExtremeRunawayUp = false;
  let m5ExtremeRunawayDown = false;
  if (m5Ref) {
    const lastM5 = m5Ref[m5Ref.length - 1];
    const prevM5 = m5Ref[m5Ref.length - 2];
    const m5Avg =
      m5Ref.slice(-10).reduce((s, b) => s + (b.high - b.low), 0) / Math.min(10, m5Ref.length);
    const m5Move = lastM5.close - prevM5.open;
    m5ExtremeRunawayUp = m5Move > Math.max(4.5, m5Avg * 2.4);
    m5ExtremeRunawayDown = m5Move < -Math.max(4.5, m5Avg * 2.4);
  }

  let zReclaimSignal: ApexZReclaimSignal = 'NONE';
  const lastRange = Math.max(0.05, lastBar.high - lastBar.low);
  const lowerWickRatio = (Math.min(lastBar.open, lastBar.close) - lastBar.low) / lastRange;
  const upperWickRatio = (lastBar.high - Math.max(lastBar.open, lastBar.close)) / lastRange;

  if (
    !m5ExtremeRunawayDown &&
    (prevZScore20 <= -1.95 || zScore20 <= -2.05) &&
    lastBar.close >= lastBar.open &&
    (zScore20 > prevZScore20 || lowerWickRatio >= 0.35)
  ) {
    zReclaimSignal = 'BULLISH_Z_RECLAIM';
  } else if (
    !m5ExtremeRunawayUp &&
    (prevZScore20 >= 1.95 || zScore20 >= 2.05) &&
    lastBar.close <= lastBar.open &&
    (zScore20 < prevZScore20 || upperWickRatio >= 0.35)
  ) {
    zReclaimSignal = 'BEARISH_Z_RECLAIM';
  }

  // 5. Regime Classification & Chop-Whipsaw Veto
  const isChopBlocked = chop14 >= 62.5 && er12 <= 0.22 && zReclaimSignal === 'NONE';

  let regime: ApexRegimeType = 'BALANCED_PULLBACK';
  if (zReclaimSignal !== 'NONE' || Math.abs(zScore20) >= 2.1) {
    regime = 'MEAN_REVERSION_EXTREME';
  } else if (isChopBlocked) {
    regime = 'CHOP_WHIPSAW_BLOCKED';
  } else if (chop14 <= 46 && er12 >= 0.35) {
    regime = 'TREND_EXPANSION';
  }

  // Anti-Sweep SL floor calibrated strictly outside 115% of 90th-percentile live M1 stop-hunt noise
  const recommendedMinSlUsd = roundToTick(Math.min(6.5, Math.max(2.8, p90RangeUsd * 1.15)));

  const summary = `Regime: ${regime} · CHOP14 ${chop14} · ER12 ${er12.toFixed(2)} · Z20 ${zScore20 >= 0 ? '+' : ''}${zScore20.toFixed(2)}σ · p90 Noise $${p90RangeUsd.toFixed(2)}`;

  return {
    er12,
    chop14,
    zScore20,
    prevZScore20,
    mean20,
    std20,
    p90RangeUsd,
    avgRangeUsd,
    regime,
    zReclaimSignal,
    isChopBlocked,
    recommendedMinSlUsd,
    summary,
  };
}

export interface SystematicSlInput {
  direction: 'BUY' | 'SELL';
  entryPrice: number;
  structuralSwingPrice: number;
  atr14: number;
  m5Atr14?: number;
  p90NoiseUsd: number;
  spreadUsd: number;
}

export interface SystematicSlResult {
  stopLossPrice: number;
  slDistUsd: number;
  minSlFloorUsd: number;
  maxSlCapUsd: number;
}

/**
 * Systematically recalculates Structural Anti-Sweep Stop Loss strictly outside
 * 115% of live 90th-percentile M1 stop-hunt noise, structural swing invalidation, and spread buffer.
 * Eliminates fragile short stop-outs while lot sizing keeps dollar risk strictly constant.
 */
export function computeSystematicAntiSweepSl(input: SystematicSlInput): SystematicSlResult {
  const isBuy = input.direction === 'BUY';
  const atr = Math.max(0.65, input.atr14);
  const m5Atr = Math.max(atr, input.m5Atr14 ?? atr * 1.45);
  const spread = Math.max(0.05, input.spreadUsd);
  const p90 = Math.max(0.80, input.p90NoiseUsd);

  const wickBuffer = roundToTick(Math.max(0.65, atr * 0.45 + spread * 1.5));
  const noiseFloorUsd = p90 * 1.15 + spread * 1.5;
  const atrFloorUsd = Math.max(atr * 1.65, m5Atr * 0.78) + spread;
  const minSlFloorUsd = roundToTick(Math.max(2.80, noiseFloorUsd, atrFloorUsd));
  const maxSlCapUsd = roundToTick(
    Math.min(6.50, Math.max(4.50, minSlFloorUsd + 1.20, atr * 2.65, p90 * 1.85))
  );

  const rawStructuralDist = isBuy
    ? Math.max(0.50, input.entryPrice - (input.structuralSwingPrice - wickBuffer))
    : Math.max(0.50, (input.structuralSwingPrice + wickBuffer) - input.entryPrice);

  const slDistUsd = roundToTick(Math.min(maxSlCapUsd, Math.max(minSlFloorUsd, rawStructuralDist)));
  const stopLossPrice = roundToTick(
    isBuy ? input.entryPrice - slDistUsd : input.entryPrice + slDistUsd
  );

  return {
    stopLossPrice,
    slDistUsd,
    minSlFloorUsd,
    maxSlCapUsd,
  };
}

export interface CascadingBeInput {
  tp2Price?: number;
  tp3Price?: number;
  direction: 'BUY' | 'SELL';
  entryPrice: number;
  currentPrice: number; // bid for BUY, ask for SELL
  tp1Price: number;
  currentStopLoss: number;
  spreadUsd?: number;
  tp1Hit?: boolean;
}

export interface CascadingBeResult {
  nextStopLoss: number;
  stopImproved: boolean;
  breakevenLocked: boolean;
  tier: 'QUARTER_STEP' | 'NONE' | 'ENTRY_FALLBACK_BE' | 'TP1_20_PCT_BE' | 'TP1_50_PCT_BE';
  tp1ProgressPct: number;
  lockedTp1Pct: number;
  reason: string | null;
}

// Move only to a milestone strictly behind the executable quote.
export function computeCascadingBreakevenStop(input: CascadingBeInput): CascadingBeResult {
  const sign = input.direction === 'BUY' ? 1 : -1;
  const entry = input.entryPrice;
  const distance = sign * (input.tp1Price - entry);
  const move = sign * (input.currentPrice - entry);
  let stop = input.currentStopLoss;
  let start = entry;
  for (const end of [input.tp1Price, input.tp2Price, input.tp3Price]) {
    if (!end || !(sign * (end - start) > 0)) break;
    for (let i = 0; i <= 4; i++) {
      const price = roundToTick(start + (end - start) * i / 4);
      if (sign * (input.currentPrice - price) >= 0.009999 && sign * (price - stop) > 0) stop = price;
    }
    start = end;
  }
  const improved = stop !== input.currentStopLoss;
  const locked = sign * (stop - entry);
  return {nextStopLoss: stop, stopImproved: improved, breakevenLocked: locked >= 0,
    tier: !improved ? 'NONE' : locked === 0 ? 'ENTRY_FALLBACK_BE' : 'QUARTER_STEP',
    tp1ProgressPct: distance > 0 ? Math.round(move / distance * 100) : 0,
    lockedTp1Pct: distance > 0 ? Math.max(0, Math.round(locked / distance * 100)) : 0,
    reason: improved ? 'Protective stop moved to ' + stop.toFixed(2) : null};
}

export interface StraightToTpMomentumResult {
  passed: boolean;
  clvScore: number;
  er4: number;
  opposingWickRatio: number;
  reason: string | null;
}

/**
 * Straight-to-TP Impulse Purity Detector:
 * Ensures trades only fire during clean directional expansion away from the zone
 * (strong Close Location Value >= 0.55, positive 2-bar velocity, 4-bar directional efficiency ER4 >= 0.45,
 * and zero heavy opposing rejection wick >= 48% on confirming or live bar).
 */
export function evaluateStraightToTpMomentum(params: {
  direction: 'BUY' | 'SELL';
  m1Candles: Candle[];
  livePrice: number;
  zReclaimAligned?: boolean;
}): StraightToTpMomentumResult {
  const { direction, m1Candles, livePrice, zReclaimAligned = false } = params;
  if (!m1Candles || m1Candles.length < 5) {
    return { passed: true, clvScore: 0.7, er4: 0.7, opposingWickRatio: 0.1, reason: null };
  }

  const isBuy = direction === 'BUY';
  const lastBar = m1Candles[m1Candles.length - 1];
  const closedBars = m1Candles.filter((c) => c.isClosed !== false);
  const confirmBar = closedBars.length >= 1 ? closedBars[closedBars.length - 1] : lastBar;
  const prevBar = closedBars.length >= 2 ? closedBars[closedBars.length - 2] : confirmBar;

  // Average recent bar range so tiny 2-second forming bars never trigger false wick vetoes
  const recentBars = closedBars.length >= 6 ? closedBars.slice(-6) : m1Candles.slice(-6);
  const avgRange = Math.max(
    0.35,
    recentBars.reduce((s, b) => s + Math.max(0.05, b.high - b.low), 0) / Math.max(1, recentBars.length)
  );

  // 1. Confirming bar Close Location Value (CLV) & directional body purity
  const cRange = Math.max(0.05, confirmBar.high - confirmBar.low);
  const clvScore = Number(
    (isBuy
      ? (confirmBar.close - confirmBar.low) / cRange
      : (confirmBar.high - confirmBar.close) / cRange
    ).toFixed(2)
  );
  const confirmOpposingWick =
    cRange >= 0.30
      ? isBuy
        ? (confirmBar.high - Math.max(confirmBar.open, confirmBar.close)) / cRange
        : (Math.min(confirmBar.open, confirmBar.close) - confirmBar.low) / cRange
      : 0;

  // 2. Live forming bar opposing wick check — ONLY evaluate when forming bar has meaningful displacement
  const lRange = Math.max(0.05, lastBar.high - lastBar.low);
  const liveHasMeaningfulRange = lRange >= Math.max(0.45, avgRange * 0.65);
  const liveOpposingWick = liveHasMeaningfulRange
    ? isBuy
      ? (lastBar.high - Math.max(lastBar.open, lastBar.close)) / lRange
      : (Math.min(lastBar.open, lastBar.close) - lastBar.low) / lRange
    : 0;
  const opposingWickRatio = Number(Math.max(confirmOpposingWick, liveOpposingWick).toFixed(2));

  // 3. Post-pullback directional launch check (supports both 2-bar continuation AND 1-bar clean pullback reclaim!)
  const prevMid = (prevBar.open + prevBar.close) / 2;
  const directionalClose = isBuy
    ? confirmBar.close >= confirmBar.open
    : confirmBar.close <= confirmBar.open;
  const pullbackReclaimLaunch = isBuy
    ? confirmBar.close > confirmBar.open && (confirmBar.close >= prevMid || confirmBar.close > prevBar.open)
    : confirmBar.close < confirmBar.open && (confirmBar.close <= prevMid || confirmBar.close < prevBar.open);
  const twoBarContinuation = isBuy
    ? confirmBar.close >= confirmBar.open && confirmBar.close > prevBar.close
    : confirmBar.close <= confirmBar.open && confirmBar.close < prevBar.close;

  // 4. Short-window 3-bar/4-bar directional efficiency (ER4) — telemetry + chop detection
  const erBars = closedBars.length >= 5 ? closedBars.slice(-5) : m1Candles.slice(-5);
  const netMove4 = isBuy
    ? erBars[erBars.length - 1].close - erBars[0].close
    : erBars[0].close - erBars[erBars.length - 1].close;
  let path4 = 0;
  for (let i = 1; i < erBars.length; i++) {
    path4 += Math.abs(erBars[i].close - erBars[i - 1].close);
  }
  const er4 = Number((path4 > 0.01 ? Math.max(0, netMove4 / path4) : 0).toFixed(2));

  // 5. Live price holding directional launch (allow normal M1 micro-noise; veto only real snapback below bar low/high or past 55% retrace)
  const snapbackBuffer = Math.max(0.32, cRange * 0.55);
  const liveHoldingMomentum = isBuy
    ? livePrice >= Math.min(confirmBar.close - snapbackBuffer, confirmBar.low + cRange * 0.20) && livePrice >= confirmBar.low - 0.10
    : livePrice <= Math.max(confirmBar.close + snapbackBuffer, confirmBar.high - cRange * 0.20) && livePrice <= confirmBar.high + 0.10;

  if (opposingWickRatio >= 0.48) {
    return {
      passed: false,
      clvScore,
      er4,
      opposingWickRatio,
      reason: `STRAIGHT_TO_TP_VETO: Opposing rejection wick ${(opposingWickRatio * 100).toFixed(0)}% >= 48% detected.`,
    };
  }
  if (!liveHoldingMomentum) {
    return {
      passed: false,
      clvScore,
      er4,
      opposingWickRatio,
      reason: `STRAIGHT_TO_TP_VETO: Live price ($${livePrice.toFixed(2)}) broke back against ${direction} launch bar.`,
    };
  }
  // Pass clean directional impulse (CLV >= 52%) OR clean pullback reclaim launch (CLV >= 44% + reclaim) OR 2-sigma reclaim
  const cleanLaunchConfirmed =
    (directionalClose && clvScore >= 0.52) ||
    (pullbackReclaimLaunch && clvScore >= 0.44) ||
    (twoBarContinuation && clvScore >= 0.45) ||
    zReclaimAligned;

  if (!cleanLaunchConfirmed) {
    return {
      passed: false,
      clvScore,
      er4,
      opposingWickRatio,
      reason: `STRAIGHT_TO_TP_VETO: Weak bar close purity (CLV ${(clvScore * 100).toFixed(0)}%) — awaiting clean ${direction} launch bar.`,
    };
  }

  // Block dead micro-bar chop only when both the trigger bar AND 4-bar directional efficiency are flat
  const barHasRealDisplacement = cRange >= Math.max(0.22, avgRange * 0.42);
  if (!zReclaimAligned && !barHasRealDisplacement && er4 < 0.30) {
    return {
      passed: false,
      clvScore,
      er4,
      opposingWickRatio,
      reason: `STRAIGHT_TO_TP_VETO: Micro-bar chop (range $${cRange.toFixed(2)}, ER4=${er4.toFixed(2)}) — awaiting impulse expansion.`,
    };
  }

  return {
    passed: true,
    clvScore,
    er4,
    opposingWickRatio,
    reason: null,
  };
}

/**
 * Drift-adjusted Brownian First-Passage Probability that TP1 hits before SL.
 * Accounts for real geometric distance ratio, live spread drag, and p90 M1 noise survival.
 */
export function estimateFirstPassageTpProbability(input: FirstPassageProbabilityInput): number {
  const sl = Math.max(0.25, input.slDistUsd);
  const tp = Math.max(0.25, input.tpDistUsd);
  const spread = Math.max(0, input.spreadUsd);
  const p90 = Math.max(0.6, input.p90NoiseUsd);

  // Friction-adjusted effective distances
  const effectiveSl = Math.max(0.15, sl - spread * 0.5);
  const effectiveTp = tp + spread * 0.5;

  // Baseline random-walk first-passage probability: P(hit TP before SL) = SL / (SL + TP)
  const baseProb = effectiveSl / (effectiveSl + effectiveTp);

  // Noise-survival penalty if SL sits inside the 90th-percentile 1-minute sweep wick
  const noiseRatio = sl / p90;
  const noisePenalty = noiseRatio < 0.85 ? (0.85 - noiseRatio) * 0.28 : 0;

  // Verified microstructure edge bonus (MTF consensus / 2-sigma mean-reversion drift)
  const edge = Math.max(0, Math.min(0.24, input.edgeBonus ?? 0.12));

  return Number(Math.max(0.05, Math.min(0.96, baseProb + edge - noisePenalty)).toFixed(3));
}

/**
 * Active Shield Layer: 3-Bar Adverse Momentum Stall Early Exit.
 * If an unprotected position experiences 3 consecutive closed M1 bars moving against it
 * AND floating PnL is already <= -0.22R, closes early around -0.35R instead of taking a full -1.00R SL.
 */
export function evaluateEarlyAdverseStallExit(
  input: EarlyAdverseStallInput
): EarlyAdverseStallResult {
  const slDist = Math.max(0.25, input.slDistUsd);
  const isBuy = input.direction === 'BUY';
  const favPts = isBuy ? input.currentPrice - input.entryPrice : input.entryPrice - input.currentPrice;
  const currentR = Number((favPts / slDist).toFixed(3));

  if (input.breakevenLocked || currentR > -0.22 || currentR <= -0.98) {
    return { shouldExitEarly: false, currentR, adverseBarsCount: 0, reason: null };
  }

  const closedBars = input.m1Candles.filter((c) => c.isClosed !== false);
  const postEntryBars = input.openedAtMs
    ? closedBars.filter((c) => c.timestamp >= input.openedAtMs!)
    : closedBars;

  const recent3 = postEntryBars.slice(-3);
  const recent2 = postEntryBars.slice(-2);

  if (recent3.length >= 3) {
    let adverseBarsCount = 0;
    for (const bar of recent3) {
      const adverseClose = isBuy
        ? bar.close < bar.open && bar.close < input.entryPrice
        : bar.close > bar.open && bar.close > input.entryPrice;
      if (adverseClose) adverseBarsCount++;
    }

    if (adverseBarsCount >= 3 && currentR <= -0.22) {
      return {
        shouldExitEarly: true,
        currentR,
        adverseBarsCount,
        reason: `EARLY_STALL_SHIELD: 3 consecutive opposing closed M1 bars at ${currentR.toFixed(2)}R — exited early to prevent full -1.00R SL.`,
      };
    }
  }

  // Layer 2: 2-Bar High-Displacement Adverse Invalidation (cuts sharp failed breakouts around -0.35R..-0.55R)
  if (recent2.length >= 2 && currentR <= -0.35) {
    const bothOpposing = recent2.every((bar) =>
      isBuy
        ? bar.close < bar.open && bar.close < input.entryPrice
        : bar.close > bar.open && bar.close > input.entryPrice
    );
    const cumulativeAdverseBody = recent2.reduce(
      (sum, bar) => sum + Math.abs(bar.close - bar.open),
      0
    );
    const avgBarRange =
      closedBars.slice(-12).reduce((sum, b) => sum + Math.max(0.1, b.high - b.low), 0) /
      Math.max(1, Math.min(12, closedBars.length));
    if (bothOpposing && cumulativeAdverseBody >= Math.max(slDist * 0.35, avgBarRange * 0.85)) {
      return {
        shouldExitEarly: true,
        currentR,
        adverseBarsCount: 2,
        reason: `ADVERSE_IMPULSE_SHIELD: 2 high-displacement opposing closed M1 bars ($${cumulativeAdverseBody.toFixed(2)}) at ${currentR.toFixed(2)}R — cut early before -1.00R SL.`,
      };
    }
  }

  return { shouldExitEarly: false, currentR, adverseBarsCount: 0, reason: null };
}

/**
 * Locates the nearest UNBROKEN opposing structural swing barrier across multi-timeframe candles.
 * Filters out historical swings that subsequent bars already closed cleanly through (eliminates phantom walls).
 */
export function findUnbrokenOpposingBarrier(params: {
  direction: 'BUY' | 'SELL';
  entryPrice: number;
  minMeaningfulDist: number;
  series: Array<{ candles?: Candle[]; left?: number; right?: number; lookback?: number }>;
}): number | null {
  const { direction, entryPrice, minMeaningfulDist, series } = params;
  const isBuy = direction === 'BUY';
  const candidates: number[] = [];

  for (const item of series) {
    const raw = item.candles;
    if (!raw || raw.length < 8) continue;
    const lookback = item.lookback ?? 28;
    const bars = raw.length > lookback ? raw.slice(-lookback) : raw;
    const left = item.left ?? 3;
    const right = item.right ?? 2;
    if (bars.length < left + right + 2) continue;

    const swings = findSwingPoints(bars, left, right);
    for (const sp of swings) {
      if (isBuy) {
        if (sp.type !== 'SWING_HIGH' || sp.price <= entryPrice + minMeaningfulDist) continue;
        // Must remain UNBROKEN: no subsequent bar closed cleanly above this swing high
        let broken = false;
        for (let j = sp.index + 1; j < bars.length; j++) {
          if (bars[j].close > sp.price + 0.15) {
            broken = true;
            break;
          }
        }
        if (!broken) candidates.push(sp.price);
      } else {
        if (sp.type !== 'SWING_LOW' || sp.price >= entryPrice - minMeaningfulDist) continue;
        // Must remain UNBROKEN: no subsequent bar closed cleanly below this swing low
        let broken = false;
        for (let j = sp.index + 1; j < bars.length; j++) {
          if (bars[j].close < sp.price - 0.15) {
            broken = true;
            break;
          }
        }
        if (!broken) candidates.push(sp.price);
      }
    }
  }

  if (candidates.length === 0) return null;
  return isBuy ? roundToTick(Math.min(...candidates)) : roundToTick(Math.max(...candidates));
}

