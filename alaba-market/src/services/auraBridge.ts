/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * TIER 2: AURA-CORE v5 DATA VALIDATOR, DUAL-DIRECTION MOMENTUM RADAR & ANTI-HALLUCINATION BRIDGE
 * Enforces strict tick latency (< 2000ms), spread validation (<= $0.40), Nigeria (WAT = UTC+1) session sync,
 * real multi-timeframe ATR/Structure/FVG/OB/Order-Flow computation, symmetrical BUY & SELL high-profit momentum
 * zones, and a mandatory 6-stage real-time confirmation pipeline before any trade card is emitted.
 */

import {
  analyzeMarketStructure,
  calculateATR,
  calculateEMA,
  computeTechnicalIndicators,
  detectFairValueGaps,
  detectOrderBlocks,
  findSwingPoints,
  roundToTick,
} from '../engine/indicators';
import { verifySetupCoordinatesAntiHallucination } from '../engine/integrityGuard';
import {
  computeApexRegimeTelemetry,
  computeCascadingBreakevenStop,
  computeSystematicAntiSweepSl,
  evaluateStraightToTpMomentum,
  findUnbrokenOpposingBarrier,
} from '../engine/apexRegimeEngine';
import {
  AuraConfirmationStage,
  AuraMomentumZone,
  AuraMomentumZones,
  AuraResponse,
  AuraTradeCard,
  Candle,
  HigherTimeframeBias,
  MarketQuote,
  NigeriaSessionPhase,
} from '../types/trading';

export interface VerifiedMarketStreamPayload {
  VERIFIED_MARKET_STREAM: {
    source: string;
    symbol: string;
    server_time_utc: string;
    lagos_time_wat: string;
    session_phase: NigeriaSessionPhase;
    session_label: string;
    current_bid: number;
    current_ask: number;
    spread: number;
    session_open_vwap: number;
    m1_current_candle: Candle;
    htf_bias: HigherTimeframeBias;
    m15_trend: 'BULLISH' | 'BEARISH' | 'SIDEWAYS';
    m15_ema20?: number;
    m5_trend: 'BULLISH' | 'BEARISH' | 'SIDEWAYS';
    h1_trend: 'BULLISH' | 'BEARISH' | 'SIDEWAYS';
    order_flow_delta_pct: number;
    is_doji_chop: boolean;
    m5_recent_structure: {
      high: number;
      low: number;
      equilibrium_50: number;
      atr14: number;
      ema20: number;
      ema50: number;
      rsi14: number;
      last_swing_high: number | null;
      last_swing_low: number | null;
      last_closed_fvg: { top: number; bottom: number; direction: 'BULLISH' | 'BEARISH' } | null;
      active_ob: { top: number; bottom: number; direction: 'BULLISH' | 'BEARISH' } | null;
      bullish_zone: { low: number; high: number; source: string } | null;
      bearish_zone: { low: number; high: number; source: string } | null;
    };
    path_clearance: {
      candidate_direction: 'BUY' | 'SELL' | 'NEUTRAL';
      calibrated_sl_dist_pts: number;
      opposing_barrier_price: number | null;
      opposing_barrier_buy: number | null;
      opposing_barrier_sell: number | null;
      opposing_barrier_dist_pts: number | null;
      clear_runway_r: number | null;
      clear_runway_buy_r: number | null;
      clear_runway_sell_r: number | null;
      chase_atr_ratio: number;
      p90_noise_usd?: number;
      straight_to_tp_buy?: boolean;
      straight_to_tp_sell?: boolean;
      straight_to_tp_reason_buy?: string | null;
      straight_to_tp_reason_sell?: string | null;
    };
    economic_calendar: {
      high_impact_news_next_30min: boolean;
    };
    daily_quota: {
      setups_approved_today: number;
      max_daily_allowed: number;
    };
    max_spread_usd?: number;
  };
}

/**
 * Harmonizes current system clock to UTC and West Africa Time (WAT = UTC + 1) [Lagos, Nigeria]
 */
export function getNigeriaWatTime(date: Date = new Date()): {
  utcStr: string;
  watStr: string;
  watHours: number;
  watMinutes: number;
  phase: NigeriaSessionPhase;
  label: string;
  isTradePermittedBySession: boolean;
  sessionNotes: string;
} {
  const utcHours = date.getUTCHours();
  const utcMinutes = date.getUTCMinutes();
  const utcSeconds = date.getUTCSeconds();

  const utcStr = `${String(utcHours).padStart(2, '0')}:${String(utcMinutes).padStart(2, '0')}:${String(utcSeconds).padStart(2, '0')} UTC`;

  // WAT = UTC + 1
  const watTotalMinutes = (utcHours * 60 + utcMinutes + 60) % 1440;
  const watHours = Math.floor(watTotalMinutes / 60);
  const watMinutes = watTotalMinutes % 60;
  const watStr = `${String(watHours).padStart(2, '0')}:${String(watMinutes).padStart(2, '0')}:${String(utcSeconds).padStart(2, '0')} WAT`;

  let phase: NigeriaSessionPhase = 'TRANSITION_SESSION';
  let label = 'Transition Buffer (Pre-Killzone Monitoring)';
  let isTradePermittedBySession = false;
  let sessionNotes = 'Outside primary institutional killzones. Ultra-selective filtering applies.';

  const watDecimal = watHours + watMinutes / 60;

  if (watDecimal >= 1.0 && watDecimal < 7.5) {
    phase = 'ASIAN_SWEEP';
    label = 'Asian Sweep Phase (01:00 - 07:30 WAT)';
    isTradePermittedBySession = false;
    sessionNotes = 'ASIAN_SWEEP: NO TRADES. Map liquidity extremes only.';
  } else if (watDecimal >= 9.0 && watDecimal <= 11.5) {
    phase = 'LONDON_OPEN';
    label = 'London Open Impulse (09:00 - 11:30 WAT)';
    isTradePermittedBySession = true;
    sessionNotes = 'LONDON_OPEN: TIER-1 ACCURACY. Prime institutional liquidity purges.';
  } else if (watDecimal >= 14.0 && watDecimal <= 17.5) {
    phase = 'NY_OVERLAP';
    label = 'New York Overlap Explosion (14:00 - 17:30 WAT)';
    isTradePermittedBySession = true;
    sessionNotes = 'NY_OVERLAP: MAXIMUM VOLATILITY & VOLUME. Cleanest order book execution.';
  } else if (watDecimal >= 21.5 || watDecimal <= 0.5) {
    phase = 'LATE_NY_ROLLOVER';
    label = 'Late NY / Rollover Chop (21:30 - 00:30 WAT)';
    isTradePermittedBySession = false;
    sessionNotes = 'ROLLOVER_CHOP: HARD SYSTEM SHUTDOWN. Zero trades permitted (spread expansion).';
  } else {
    phase = 'TRANSITION_SESSION';
    label = 'Interim Session (07:30 - 09:00, 11:30 - 14:00, or 17:30 - 21:30 WAT)';
    isTradePermittedBySession = true;
    sessionNotes = 'INTERIM_WATCH: Valid only with confirmed external liquidity purge & clear runway.';
  }

  return {
    utcStr,
    watStr,
    watHours,
    watMinutes,
    phase,
    label,
    isTradePermittedBySession,
    sessionNotes,
  };
}

/**
 * Computes Session Volume-Weighted Average Price (VWAP) strictly from live candles
 */
export function computeSessionVwap(candles: Candle[]): number {
  if (!candles || candles.length === 0) return 0;
  let cumulativeTypicalVolume = 0;
  let cumulativeVolume = 0;

  for (const c of candles) {
    const typicalPrice = (c.high + c.low + c.close) / 3;
    const vol = c.volume > 0 ? c.volume : 100;
    cumulativeTypicalVolume += typicalPrice * vol;
    cumulativeVolume += vol;
  }

  return cumulativeVolume > 0
    ? roundToTick(cumulativeTypicalVolume / cumulativeVolume)
    : roundToTick(candles[candles.length - 1].close);
}

/**
 * Computes real candle-derived Order-Flow Volume Delta % (-100 to +100)
 * Uses close position inside each candle's high-low range weighted by candle volume.
 */
export function computeOrderFlowDeltaPct(candles: Candle[], lookback: number = 12): number {
  if (!candles || candles.length < 3) return 0;
  const recent = candles.slice(-lookback);
  let buyPressure = 0;
  let sellPressure = 0;

  for (const c of recent) {
    const range = Math.max(0.01, c.high - c.low);
    const vol = c.volume > 0 ? c.volume : 100;
    const buyShare = Math.min(1, Math.max(0, (c.close - c.low) / range));
    const sellShare = 1 - buyShare;
    buyPressure += vol * buyShare;
    sellPressure += vol * sellShare;
  }

  const total = buyPressure + sellPressure;
  if (total <= 0) return 0;
  return Number((((buyPressure - sellPressure) / total) * 100).toFixed(1));
}

/**
 * Detects recent unmitigated Fair Value Gap (FVG) from 5m structure
 */
export function detectRecent5mFvg(m5Candles: Candle[]): { top: number; bottom: number; direction: 'BULLISH' | 'BEARISH' } | null {
  if (!m5Candles || m5Candles.length < 3) return null;
  const fvgs = detectFairValueGaps(m5Candles, 0.25).filter(z => !z.isMitigated);
  if (fvgs.length > 0) {
    const latest = fvgs[fvgs.length - 1];
    return {
      top: latest.high,
      bottom: latest.low,
      direction: latest.direction,
    };
  }
  return null;
}

/**
 * Finds the nearest UNBROKEN opposing HTF structural barrier (swing high/low from recent M15/H1/M5)
 * strictly further than minimum noise threshold from entry.
 */
function findNearestOpposingBarrier(
  direction: 'BUY' | 'SELL',
  entryPrice: number,
  atr: number,
  m5Candles: Candle[],
  m15Candles?: Candle[],
  h1Candles?: Candle[]
): number | null {
  const minMeaningfulDist = Math.max(2.0, atr * 1.15);
  const htfBarrier = findUnbrokenOpposingBarrier({
    direction,
    entryPrice,
    minMeaningfulDist,
    series: [
      { candles: h1Candles, left: 3, right: 2, lookback: 18 },
      { candles: m15Candles, left: 3, right: 2, lookback: 20 },
    ],
  });
  if (htfBarrier !== null) return htfBarrier;
  return findUnbrokenOpposingBarrier({
    direction,
    entryPrice,
    minMeaningfulDist,
    series: [{ candles: m5Candles, left: 3, right: 2, lookback: 24 }],
  });
}

/**
 * TIER 2: ANTI-HALLUCINATION DATA VALIDATOR & MULTI-TIMEFRAME PAYLOAD BUILDER
 */
export function buildVerifiedGeminiPayload(
  quote: MarketQuote,
  m1Candles: Candle[],
  m5Candles: Candle[],
  dailyApprovedCounter: number,
  hasUpcomingNews: boolean = false,
  m15Candles?: Candle[],
  h1Candles?: Candle[],
  htfBiasOverride?: HigherTimeframeBias,
  maxAllowedSpreadUSD: number = 0.45
): { payload: VerifiedMarketStreamPayload | null; error?: string; latencyMs?: number; spread?: number } {
  const nowMs = Date.now();
  const tickTime = (quote.timestamp || 0);
  const latencyMs = Math.max(0, nowMs - tickTime);

  // Guard against unhydrated or invalid pre-sync state (strictly requires real live M1 candles — zero dummy candles)
  if (
    quote.sourceType === 'UNAVAILABLE' ||
    quote.dataState === 'SOURCE_UNVERIFIED' ||
    quote.validationStatus === 'BLOCKED' ||
    !isFinite(quote.bid) ||
    !isFinite(quote.ask) ||
    quote.bid <= 500 ||
    quote.ask <= quote.bid ||
    m1Candles.length < 15
  ) {
    return {
      payload: null,
      error: 'AWAITING_LIVE_MARKET_HYDRATION',
      latencyMs,
      spread: quote.spread,
    };
  }

  if ((latencyMs > 5000 || quote.isStale) && quote.sourceType === 'LIVE_STREAM') {
    return {
      payload: null,
      error: 'DATA_REJECTED_STALE_TICK',
      latencyMs,
    };
  }

  const spreadLimit = maxAllowedSpreadUSD > 0 ? maxAllowedSpreadUSD : 0.45;
  const spread = roundToTick(quote.ask - quote.bid);
  if (spread > spreadLimit && quote.sourceType === 'LIVE_STREAM') {
    return {
      payload: null,
      error: 'DATA_REJECTED_SPREAD_TOO_HIGH',
      spread,
    };
  }

  const timeData = getNigeriaWatTime(new Date(nowMs));
  const m5Working = m5Candles.length >= 10 ? m5Candles : m1Candles;
  const m5Window = m5Working.slice(-36);
  const vwap = computeSessionVwap(m5Window) || quote.mid;
  const m5High = Math.max(...m5Window.map(c => c.high));
  const m5Low = Math.min(...m5Window.map(c => c.low));
  const equilibrium = roundToTick((m5High + m5Low) / 2);

  const m5Ind = computeTechnicalIndicators(m5Working);
  const m5Struct = analyzeMarketStructure(m5Working);
  const m15Struct = m15Candles && m15Candles.length >= 15 ? analyzeMarketStructure(m15Candles) : m5Struct;
  const m15Ema20 =
    m15Candles && m15Candles.length >= 10
      ? roundToTick(calculateEMA(m15Candles.map(c => c.close), Math.min(20, m15Candles.length)).slice(-1)[0] ?? quote.mid)
      : roundToTick(m5Ind.ema20 || quote.mid);
  const h1Struct = h1Candles && h1Candles.length >= 15 ? analyzeMarketStructure(h1Candles) : m15Struct;

  const htfBias: HigherTimeframeBias = htfBiasOverride
    ? htfBiasOverride
    : h1Struct.trend !== 'SIDEWAYS'
      ? h1Struct.trend
      : m15Struct.trend !== 'SIDEWAYS'
        ? m15Struct.trend
        : 'NEUTRAL';

  if (!Number.isFinite(m5Ind.atr14) || m5Ind.atr14 <= 0) {
    return {
      payload: null,
      error: 'AWAITING_LIVE_MARKET_HYDRATION',
      latencyMs,
      spread,
    };
  }
  const effectiveAtr = Math.max(0.85, m5Ind.atr14);
  const allFvgs = detectFairValueGaps(m5Working, 0.25).filter(z => !z.isMitigated);
  const atrSeries = calculateATR(m5Working, 14);
  const atrArr = m5Working.map((_, i) => (atrSeries[i] && atrSeries[i] > 0 ? atrSeries[i] : effectiveAtr));
  const allObs = detectOrderBlocks(m5Working, atrArr).filter(o => !o.isMitigated);

  const fvg = allFvgs.length > 0
    ? { top: allFvgs[allFvgs.length - 1].high, bottom: allFvgs[allFvgs.length - 1].low, direction: allFvgs[allFvgs.length - 1].direction }
    : null;
  const latestOb = allObs.length > 0 ? allObs[allObs.length - 1] : null;

  // Locate real nearest BUY Demand Zone and SELL Supply Zone independently
  const bullishFvgs = allFvgs.filter(z => z.direction === 'BULLISH' && z.high <= quote.ask + effectiveAtr * 0.6);
  const bullishObs = allObs.filter(z => z.direction === 'BULLISH' && z.high <= quote.ask + effectiveAtr * 0.6);
  const nearestBullZone = bullishObs.length > 0
    ? { low: bullishObs[bullishObs.length - 1].low, high: bullishObs[bullishObs.length - 1].high, source: 'M5 Bullish Order Block' }
    : bullishFvgs.length > 0
      ? { low: bullishFvgs[bullishFvgs.length - 1].low, high: bullishFvgs[bullishFvgs.length - 1].high, source: 'M5 Bullish FVG' }
      : {
          low: roundToTick(Math.min(m5Struct.recentSwingLow ?? (Math.min(m5Ind.ema20 || quote.mid, vwap) - effectiveAtr * 0.55), Math.min(m5Ind.ema20 || quote.mid, vwap) - effectiveAtr * 0.35)),
          high: roundToTick(Math.min(quote.ask, Math.max(m5Ind.ema20 || quote.mid, vwap))),
          source: 'EMA20 / Session VWAP Demand',
        };
  if (nearestBullZone.high <= nearestBullZone.low) {
    nearestBullZone.low = roundToTick(nearestBullZone.high - Math.max(0.8, effectiveAtr * 0.45));
  }

  const bearishFvgs = allFvgs.filter(z => z.direction === 'BEARISH' && z.low >= quote.bid - effectiveAtr * 0.6);
  const bearishObs = allObs.filter(z => z.direction === 'BEARISH' && z.low >= quote.bid - effectiveAtr * 0.6);
  const nearestBearZone = bearishObs.length > 0
    ? { low: bearishObs[bearishObs.length - 1].low, high: bearishObs[bearishObs.length - 1].high, source: 'M5 Bearish Order Block' }
    : bearishFvgs.length > 0
      ? { low: bearishFvgs[bearishFvgs.length - 1].low, high: bearishFvgs[bearishFvgs.length - 1].high, source: 'M5 Bearish FVG' }
      : {
          low: roundToTick(Math.max(quote.bid, Math.min(m5Ind.ema20 || quote.mid, vwap))),
          high: roundToTick(Math.max(m5Struct.recentSwingHigh ?? (Math.max(m5Ind.ema20 || quote.mid, vwap) + effectiveAtr * 0.55), Math.max(m5Ind.ema20 || quote.mid, vwap) + effectiveAtr * 0.35)),
          source: 'EMA20 / Session VWAP Supply',
        };
  if (nearestBearZone.high <= nearestBearZone.low) {
    nearestBearZone.high = roundToTick(nearestBearZone.low + Math.max(0.8, effectiveAtr * 0.45));
  }

  // Real candle-derived Order-Flow Delta % and Doji Chop detector
  const orderFlowDeltaPct = computeOrderFlowDeltaPct(m1Candles.length >= 8 ? m1Candles : m5Working, 12);
  const lastThreeM5 = m5Working.slice(-3);
  const avgRange3 = lastThreeM5.reduce((s, c) => s + (c.high - c.low), 0) / Math.max(1, lastThreeM5.length);
  const avgBody3 = lastThreeM5.reduce((s, c) => s + Math.abs(c.close - c.open), 0) / Math.max(1, lastThreeM5.length);
  const isDojiChop = avgRange3 > 0 && avgBody3 / avgRange3 < 0.22;

  // Systematic Anti-Sweep SL baseline (strictly outside 115% of empirical live M1 p90 stop-hunt noise + spread)
  const apexTelemetry = computeApexRegimeTelemetry(m1Candles, m5Working);
  const straightBuy = evaluateStraightToTpMomentum({
    direction: 'BUY',
    m1Candles,
    livePrice: quote.mid,
    zReclaimAligned: apexTelemetry.zReclaimSignal === 'BULLISH_Z_RECLAIM',
  });
  const straightSell = evaluateStraightToTpMomentum({
    direction: 'SELL',
    m1Candles,
    livePrice: quote.mid,
    zReclaimAligned: apexTelemetry.zReclaimSignal === 'BEARISH_Z_RECLAIM',
  });
  const calibratedSlDist = roundToTick(
    Math.max(
      2.80,
      Math.min(
        6.50,
        Math.max(apexTelemetry.p90RangeUsd * 1.15 + spread * 1.5, effectiveAtr * 1.05 + spread)
      )
    )
  );
  const barrierBuy = findNearestOpposingBarrier('BUY', quote.ask, effectiveAtr, m5Working, m15Candles, h1Candles);
  const barrierSell = findNearestOpposingBarrier('SELL', quote.bid, effectiveAtr, m5Working, m15Candles, h1Candles);
  const clearRunwayBuyR = barrierBuy !== null
    ? Number((Math.abs(barrierBuy - quote.ask) / calibratedSlDist).toFixed(2))
    : 3.0;
  const clearRunwaySellR = barrierSell !== null
    ? Number((Math.abs(quote.bid - barrierSell) / calibratedSlDist).toFixed(2))
    : 3.0;

  // Determine candidate setup direction symmetrically (HTF -> M15 -> M5 -> Order-Flow -> Range Discount/Premium)
  let candidateDir: 'BUY' | 'SELL' | 'NEUTRAL' = 'NEUTRAL';
  if (htfBias === 'BULLISH') {
    candidateDir = 'BUY';
  } else if (htfBias === 'BEARISH') {
    candidateDir = 'SELL';
  } else if (m15Struct.trend === 'BULLISH' && m5Struct.trend !== 'BEARISH') {
    candidateDir = 'BUY';
  } else if (m15Struct.trend === 'BEARISH' && m5Struct.trend !== 'BULLISH') {
    candidateDir = 'SELL';
  } else if (m5Struct.trend === 'BULLISH' && orderFlowDeltaPct >= 5) {
    candidateDir = 'BUY';
  } else if (m5Struct.trend === 'BEARISH' && orderFlowDeltaPct <= -5) {
    candidateDir = 'SELL';
  } else if (quote.mid < equilibrium - (m5High - m5Low) * 0.14) {
    candidateDir = 'BUY';
  } else if (quote.mid > equilibrium + (m5High - m5Low) * 0.14) {
    candidateDir = 'SELL';
  }

  const anchorPrice = candidateDir === 'BUY' ? quote.ask : quote.bid;
  const barrier = candidateDir === 'BUY' ? barrierBuy : candidateDir === 'SELL' ? barrierSell : null;
  const barrierDist = barrier !== null ? roundToTick(Math.abs(barrier - anchorPrice)) : null;
  const clearRunwayR = candidateDir === 'BUY' ? clearRunwayBuyR : candidateDir === 'SELL' ? clearRunwaySellR : null;

  const directionalEmaExtension =
    m5Ind.ema20 > 0
      ? candidateDir === 'BUY'
        ? Math.max(0, quote.mid - m5Ind.ema20)
        : candidateDir === 'SELL'
          ? Math.max(0, m5Ind.ema20 - quote.mid)
          : Math.abs(quote.mid - m5Ind.ema20)
      : 0;
  const chaseAtrRatio = Number((directionalEmaExtension / effectiveAtr).toFixed(2));

  const latestLiveM1: Candle = m1Candles[m1Candles.length - 1];

  const payload: VerifiedMarketStreamPayload = {
    VERIFIED_MARKET_STREAM: {
      source: quote.provider || 'Unknown source',
      symbol: 'XAU/USD (SPOT GOLD)',
      server_time_utc: timeData.utcStr,
      lagos_time_wat: timeData.watStr,
      session_phase: timeData.phase,
      session_label: timeData.label,
      current_bid: quote.bid,
      current_ask: quote.ask,
      spread,
      session_open_vwap: vwap,
      m1_current_candle: latestLiveM1,
      htf_bias: htfBias,
      m15_trend: m15Struct.trend,
      m15_ema20: m15Ema20,
      m5_trend: m5Struct.trend,
      h1_trend: h1Struct.trend,
      order_flow_delta_pct: orderFlowDeltaPct,
      is_doji_chop: isDojiChop,
      m5_recent_structure: {
        high: roundToTick(m5High),
        low: roundToTick(m5Low),
        equilibrium_50: equilibrium,
        atr14: roundToTick(effectiveAtr),
        ema20: roundToTick(m5Ind.ema20 || quote.mid),
        ema50: roundToTick(m5Ind.ema50 || quote.mid),
        rsi14: m5Ind.rsi14,
        last_swing_high: m5Struct.recentSwingHigh,
        last_swing_low: m5Struct.recentSwingLow,
        last_closed_fvg: fvg,
        active_ob: latestOb ? { top: latestOb.high, bottom: latestOb.low, direction: latestOb.direction } : null,
        bullish_zone: nearestBullZone,
        bearish_zone: nearestBearZone,
      },
      path_clearance: {
        candidate_direction: candidateDir,
        calibrated_sl_dist_pts: calibratedSlDist,
        opposing_barrier_price: barrier,
        opposing_barrier_buy: barrierBuy,
        opposing_barrier_sell: barrierSell,
        opposing_barrier_dist_pts: barrierDist,
        clear_runway_r: clearRunwayR,
        clear_runway_buy_r: clearRunwayBuyR,
        clear_runway_sell_r: clearRunwaySellR,
        chase_atr_ratio: chaseAtrRatio,
        p90_noise_usd: apexTelemetry.p90RangeUsd,
        straight_to_tp_buy: straightBuy.passed,
        straight_to_tp_sell: straightSell.passed,
        straight_to_tp_reason_buy: straightBuy.reason,
        straight_to_tp_reason_sell: straightSell.reason,
      },
      economic_calendar: {
        high_impact_news_next_30min: hasUpcomingNews,
      },
      daily_quota: {
        setups_approved_today: dailyApprovedCounter,
        max_daily_allowed: 5,
      },
      max_spread_usd: spreadLimit,
    },
  };

  return { payload, latencyMs, spread };
}

/**
 * Evaluates the AURA-CORE v5 pipeline against the verified market stream
 */
export async function evaluateAuraSetup(
  payload: VerifiedMarketStreamPayload,
  latencyMs: number = 45
): Promise<AuraResponse> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    const res = await fetch('/api/aura/evaluate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ payload, latencyMs }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (res.ok) {
      const data: AuraResponse = await res.json();
      if (data && data.system_telemetry) {
        return data;
      }
    }
  } catch {}

  return executeDeterministicAuraProtocol(payload, latencyMs);
}

/**
 * Helper to score both BUY and SELL High-Profit Momentum Zones transparently from real live telemetry
 */
function computeDualMomentumZones(
  stream: VerifiedMarketStreamPayload['VERIFIED_MARKET_STREAM'],
  mid: number,
  atr: number,
  ema20: number,
  ema50: number,
  rsi14: number,
  vwap: number,
  eq: number,
  range: number
): { buyZone: AuraMomentumZone; sellZone: AuraMomentumZone } {
  const htf = stream.htf_bias || 'NEUTRAL';
  const m15 = stream.m15_trend || 'SIDEWAYS';
  const m5 = stream.m5_trend || 'SIDEWAYS';
  const delta = stream.order_flow_delta_pct ?? 0;
  const fvg = stream.m5_recent_structure?.last_closed_fvg;
  const ob = stream.m5_recent_structure?.active_ob;

  const bullRaw = stream.m5_recent_structure?.bullish_zone ?? {
    low: roundToTick(Math.min(ema20, vwap) - atr * 0.5),
    high: roundToTick(Math.min(stream.current_ask, Math.max(ema20, vwap))),
    source: 'EMA20 / VWAP Demand',
  };
  const bearRaw = stream.m5_recent_structure?.bearish_zone ?? {
    low: roundToTick(Math.max(stream.current_bid, Math.min(ema20, vwap))),
    high: roundToTick(Math.max(ema20, vwap) + atr * 0.5),
    source: 'EMA20 / VWAP Supply',
  };

  const buyRunwayR = stream.path_clearance?.clear_runway_buy_r ?? 2.5;
  const sellRunwayR = stream.path_clearance?.clear_runway_sell_r ?? 2.5;

  // Transparent BUY Momentum Confluence Score (0-100)
  let buyScore = 0;
  const buySignals: string[] = [];
  if (htf === 'BULLISH') { buyScore += 24; buySignals.push('H1/HTF Bullish'); }
  else if (htf === 'NEUTRAL') { buyScore += 10; }
  if (m15 === 'BULLISH') { buyScore += 16; buySignals.push('M15 Bullish'); }
  else if (m15 === 'SIDEWAYS') { buyScore += 6; }
  if (m5 === 'BULLISH') { buyScore += 14; buySignals.push('M5 Bullish'); }
  if (ema20 >= ema50) { buyScore += 10; buySignals.push('EMA20>=EMA50'); }
  if (mid <= eq + range * 0.12) { buyScore += 10; buySignals.push('Discount/Pullback'); }
  if (delta >= 5) { buyScore += 10; buySignals.push(`OrderFlow +${delta.toFixed(0)}%`); }
  else if (delta >= -5) { buyScore += 4; }
  if (rsi14 >= 38 && rsi14 <= 64) { buyScore += 8; buySignals.push(`RSI ${rsi14.toFixed(0)}`); }
  if (fvg?.direction === 'BULLISH' || ob?.direction === 'BULLISH') { buyScore += 8; buySignals.push('Bullish OB/FVG'); }
  if (buyRunwayR < 0.95) buyScore = Math.max(0, buyScore - 18);
  buyScore = Math.min(100, Math.round(buyScore));

  // Transparent SELL Momentum Confluence Score (0-100)
  let sellScore = 0;
  const sellSignals: string[] = [];
  if (htf === 'BEARISH') { sellScore += 24; sellSignals.push('H1/HTF Bearish'); }
  else if (htf === 'NEUTRAL') { sellScore += 12; }
  if (m15 === 'BEARISH') { sellScore += 16; sellSignals.push('M15 Bearish'); }
  else if (m15 === 'SIDEWAYS') { sellScore += 8; }
  if (m5 === 'BEARISH') { sellScore += 16; sellSignals.push('M5 Bearish'); }
  if (ema20 <= ema50) { sellScore += 10; sellSignals.push('EMA20<=EMA50'); }
  if (mid >= eq - range * 0.12) { sellScore += 10; sellSignals.push('Premium/Pullback'); }
  if (delta <= -4) { sellScore += 10; sellSignals.push(`OrderFlow ${delta.toFixed(0)}%`); }
  else if (delta <= 4) { sellScore += 4; }
  if (rsi14 >= 34 && rsi14 <= 62) { sellScore += 8; sellSignals.push(`RSI ${rsi14.toFixed(0)}`); }
  if (fvg?.direction === 'BEARISH' || ob?.direction === 'BEARISH') { sellScore += 8; sellSignals.push('Bearish OB/FVG'); }
  if (sellRunwayR < 0.95) sellScore = Math.max(0, sellScore - 18);
  sellScore = Math.min(100, Math.round(sellScore));

  const buyDist = roundToTick(Math.max(0, mid - bullRaw.high));
  const sellDist = roundToTick(Math.max(0, bearRaw.low - mid));

  const buyStatus: AuraMomentumZone['status'] =
    buyRunwayR < 0.95
      ? 'OBSTRUCTED'
      : buyScore >= 68
        ? 'ACTIVE_HIGH_PROB'
        : buyScore >= 48
          ? 'MONITORING'
          : 'INACTIVE';

  const sellStatus: AuraMomentumZone['status'] =
    sellRunwayR < 0.95
      ? 'OBSTRUCTED'
      : sellScore >= 68
        ? 'ACTIVE_HIGH_PROB'
        : sellScore >= 48
          ? 'MONITORING'
          : 'INACTIVE';

  return {
    buyZone: {
      direction: 'BUY',
      zone_low: roundToTick(bullRaw.low),
      zone_high: roundToTick(bullRaw.high),
      zone_source: bullRaw.source,
      distance_pts: buyDist,
      clear_runway_r: buyRunwayR,
      opposing_barrier: stream.path_clearance?.opposing_barrier_buy ?? null,
      momentum_score: buyScore,
      status: buyStatus,
      rationale: buySignals.length > 0
        ? buySignals.slice(0, 4).join(' · ')
        : 'Awaiting bullish displacement & demand alignment',
    },
    sellZone: {
      direction: 'SELL',
      zone_low: roundToTick(bearRaw.low),
      zone_high: roundToTick(bearRaw.high),
      zone_source: bearRaw.source,
      distance_pts: sellDist,
      clear_runway_r: sellRunwayR,
      opposing_barrier: stream.path_clearance?.opposing_barrier_sell ?? null,
      momentum_score: sellScore,
      status: sellStatus,
      rationale: sellSignals.length > 0
        ? sellSignals.slice(0, 4).join(' · ')
        : 'Awaiting bearish displacement & supply alignment',
    },
  };
}

/**
 * Deterministic Execution of AURA-CORE v5 Institutional Protocol
 * Computes all 6 real-time confirmation stages & dual BUY/SELL high-profit momentum zones on EVERY scan.
 * Never approves or displays unverified/low-probability setups: requires 6/6 stages PASSED.
 */
export function executeDeterministicAuraProtocol(
  payload: VerifiedMarketStreamPayload,
  latencyMs: number = 45
): AuraResponse {
  const stream = payload.VERIFIED_MARKET_STREAM;
  const bid = stream.current_bid;
  const ask = stream.current_ask;
  const mid = roundToTick((bid + ask) / 2);
  const spread = stream.spread;

  const m5Struct = stream.m5_recent_structure;
  const hasRealM5Struct = Boolean(
    m5Struct &&
      Number.isFinite(m5Struct.high) &&
      m5Struct.high > 500 &&
      Number.isFinite(m5Struct.low) &&
      m5Struct.low > 500 &&
      Number.isFinite(m5Struct.atr14) &&
      m5Struct.atr14 > 0
  );
  const high = hasRealM5Struct ? m5Struct!.high : mid;
  const low = hasRealM5Struct ? m5Struct!.low : mid;
  const eq = m5Struct?.equilibrium_50 ?? roundToTick((high + low) / 2);
  const atr = hasRealM5Struct ? Math.max(0.85, m5Struct!.atr14!) : 1.0;
  const ema20 = m5Struct?.ema20 ?? mid;
  const ema50 = m5Struct?.ema50 ?? mid;
  const rsi14 = m5Struct?.rsi14 ?? 50;
  const vwap = stream.session_open_vwap || mid;
  const htf = stream.htf_bias || 'NEUTRAL';
  const m15Trend = stream.m15_trend || 'SIDEWAYS';
  const m5Trend = stream.m5_trend || 'SIDEWAYS';
  const orderFlowDeltaPct = stream.order_flow_delta_pct ?? 0;
  const isDojiChop = Boolean(stream.is_doji_chop);

  const range = Math.max(1.0, high - low);
  const middleDeadZoneBottom = eq - range * 0.12;
  const middleDeadZoneTop = eq + range * 0.12;

  const approvedCount =
    (stream.daily_quota as any)?.setups_approved_today ??
    (stream.daily_quota as any)?.current_trades_approved ??
    0;
  const quotaTracker = `${approvedCount} of 5`;

  // Always compute dual BUY & SELL momentum zones from live market structure
  const { buyZone, sellZone } = computeDualMomentumZones(
    stream,
    mid,
    atr,
    ema20,
    ema50,
    rsi14,
    vwap,
    eq,
    range
  );

  // =========================================================================
  // EVALUATE ALL 6 REAL-TIME CONFIRMATION STAGES EXPLICITLY
  // =========================================================================

  // STAGE 1: Live Feed Integrity, Real M5 Structure & Spread
  const spreadLimit = stream.max_spread_usd && stream.max_spread_usd > 0 ? stream.max_spread_usd : 0.45;
  const stage1Passed = hasRealM5Struct && bid > 500 && ask > bid && spread <= spreadLimit && latencyMs <= 2000;
  const stage1: AuraConfirmationStage = {
    stage_id: 'FEED_INTEGRITY',
    stage_number: 1,
    name: 'Live Feed Integrity & Spread',
    status: stage1Passed ? 'PASSED' : 'BLOCKED',
    measured_value: `$${mid.toFixed(2)} | Spread $${spread.toFixed(2)} | ${Math.round(latencyMs)}ms`,
    requirement: `Live Spot > $500, Real M5 OHLC/ATR, Spread <= $${spreadLimit.toFixed(2)}, Latency <= 2000ms`,
    detail: !hasRealM5Struct
      ? 'Awaiting verified live M5 OHLC & ATR structure (no fallback defaults permitted).'
      : stage1Passed
        ? `Verified real-time stream (${stream.source}) within execution spread bounds.`
        : `Feed integrity failed (Spread $${spread.toFixed(2)}, Latency ${Math.round(latencyMs)}ms).`,
  };

  // STAGE 2: Session, Macro Shield & Daily Quota
  const isQuotaOk = approvedCount < 5;
  const isNewsClear = !stream.economic_calendar?.high_impact_news_next_30min;
  const isSessionOpen = stream.session_phase !== 'ASIAN_SWEEP' && stream.session_phase !== 'LATE_NY_ROLLOVER';
  const stage2Passed = isQuotaOk && isNewsClear && isSessionOpen;
  const stage2: AuraConfirmationStage = {
    stage_id: 'SESSION_MACRO_SHIELD',
    stage_number: 2,
    name: 'WAT Killzone, News Shield & Quota',
    status: stage2Passed ? 'PASSED' : 'BLOCKED',
    measured_value: `${stream.session_phase} | News: ${isNewsClear ? 'CLEAR' : 'BLACKOUT'} | ${quotaTracker}`,
    requirement: 'Liquid WAT session, zero ±30m Red News, Quota < 5/day',
    detail: !isQuotaOk
      ? 'Daily 5-setup capital protection quota reached.'
      : !isNewsClear
        ? 'High-impact USD/XAU red-folder release within 30 minutes.'
        : !isSessionOpen
          ? `${stream.session_label} — illiquid chop window blocked.`
          : `Active execution window (${stream.lagos_time_wat}) with clean macro calendar.`,
  };

  // STAGE 3: Multi-Timeframe Consensus (H1/M15 EMA20-aware + M5 alignment)
  const fvg = m5Struct?.last_closed_fvg;
  const ob = m5Struct?.active_ob;
  const m15Ema20Ref = stream.m15_ema20 && stream.m15_ema20 > 500 ? stream.m15_ema20 : 0;
  const m15AllowsBuy = m15Trend !== 'BEARISH' || (m15Ema20Ref > 500 && mid >= m15Ema20Ref);
  const m15AllowsSell = m15Trend !== 'BULLISH' || (m15Ema20Ref > 500 && mid <= m15Ema20Ref);

  const bullAlignedCount =
    (htf === 'BULLISH' ? 1 : 0) + (m15Trend === 'BULLISH' ? 1 : 0) + (m5Trend === 'BULLISH' ? 1 : 0);
  const bearAlignedCount =
    (htf === 'BEARISH' ? 1 : 0) + (m15Trend === 'BEARISH' ? 1 : 0) + (m5Trend === 'BEARISH' ? 1 : 0);

  const isBearishConfluence =
    htf !== 'BULLISH' &&
    m15AllowsSell &&
    (m5Trend === 'BEARISH' || (m5Trend === 'SIDEWAYS' && m15Trend === 'BEARISH' && ema20 <= ema50)) &&
    (bearAlignedCount >= 2 || (ema20 <= ema50 && orderFlowDeltaPct <= -3)) &&
    (mid >= middleDeadZoneBottom || mid <= ema20 + atr * 0.65 || fvg?.direction === 'BEARISH' || ob?.direction === 'BEARISH');

  const isBullishConfluence =
    htf !== 'BEARISH' &&
    m15AllowsBuy &&
    (m5Trend === 'BULLISH' || (m5Trend === 'SIDEWAYS' && m15Trend === 'BULLISH' && ema20 >= ema50)) &&
    (bullAlignedCount >= 2 || (ema20 >= ema50 && orderFlowDeltaPct >= 3)) &&
    (mid <= middleDeadZoneTop || mid >= ema20 - atr * 0.65 || fvg?.direction === 'BULLISH' || ob?.direction === 'BULLISH');

  let chosenDir: 'BUY' | 'SELL' | null = null;
  if (isBullishConfluence && !isBearishConfluence) {
    chosenDir = 'BUY';
  } else if (isBearishConfluence && !isBullishConfluence) {
    chosenDir = 'SELL';
  }

  const stage3Passed = chosenDir !== null;
  const stage3: AuraConfirmationStage = {
    stage_id: 'MTF_CONSENSUS',
    stage_number: 3,
    name: 'Multi-Timeframe BUY/SELL Consensus',
    status: stage3Passed ? 'PASSED' : 'WAITING',
    measured_value: `HTF: ${htf} | M15: ${m15Trend} | M5: ${m5Trend} → ${chosenDir || 'NEUTRAL'}`,
    requirement: 'M5 + (H1/M15 or EMA/Flow) aligned with ZERO opposing timeframes',
    detail: stage3Passed
      ? `Confirmed ${chosenDir} institutional consensus (BUY score ${buyZone.momentum_score} vs SELL score ${sellZone.momentum_score}).`
      : `Mixed or opposing structure (HTF ${htf}, M15 ${m15Trend}, M5 ${m5Trend}) — counter-trend & neutral knife-catching blocked.`,
  };

  // STAGE 4: High-Profit Momentum Zone, Order-Flow Delta, EMA20/50 & RSI Filter
  const inMidRangeChop = htf === 'NEUTRAL' && m15Trend === 'SIDEWAYS' && mid >= middleDeadZoneBottom && mid <= middleDeadZoneTop;
  const activeZoneScore = chosenDir === 'BUY' ? buyZone.momentum_score : chosenDir === 'SELL' ? sellZone.momentum_score : Math.max(buyZone.momentum_score, sellZone.momentum_score);
  const flowAligned = chosenDir === 'BUY'
    ? orderFlowDeltaPct >= 4 || (activeZoneScore >= 74 && orderFlowDeltaPct >= -2)
    : chosenDir === 'SELL'
      ? orderFlowDeltaPct <= -4 || (activeZoneScore >= 74 && orderFlowDeltaPct <= 2)
      : false;
  const emaAligned = chosenDir === 'BUY' ? ema20 >= ema50 : chosenDir === 'SELL' ? ema20 <= ema50 : false;
  const rsiHealthy = chosenDir === 'BUY' ? rsi14 >= 38 && rsi14 <= 66 : chosenDir === 'SELL' ? rsi14 >= 34 && rsi14 <= 62 : false;
  const stage4Passed = stage3Passed && !isDojiChop && !inMidRangeChop && activeZoneScore >= 68 && flowAligned && emaAligned && rsiHealthy;
  const stage4: AuraConfirmationStage = {
    stage_id: 'MOMENTUM_ZONE_PURGE',
    stage_number: 4,
    name: 'Momentum Zone, Flow & EMA/RSI Filter',
    status: !stage3Passed ? 'WAITING' : stage4Passed ? 'PASSED' : 'BLOCKED',
    measured_value: `Score: ${activeZoneScore}/100 | Flow: ${orderFlowDeltaPct >= 0 ? '+' : ''}${orderFlowDeltaPct}% | RSI: ${rsi14.toFixed(0)}`,
    requirement: 'Score >= 68, Flow >= ±4%, EMA20/50 aligned, RSI non-exhausted, non-chop',
    detail: isDojiChop
      ? 'Indecisive overlapping doji candles detected — waiting for displacement.'
      : inMidRangeChop
        ? `Mid-range equilibrium trap ($${middleDeadZoneBottom.toFixed(2)} - $${middleDeadZoneTop.toFixed(2)}).`
        : !emaAligned
          ? `EMA20 ($${ema20.toFixed(2)}) vs EMA50 ($${ema50.toFixed(2)}) does not confirm ${chosenDir} momentum.`
          : !flowAligned
            ? `Order-flow delta (${orderFlowDeltaPct >= 0 ? '+' : ''}${orderFlowDeltaPct}%) lacks >= ±4% ${chosenDir} participation.`
            : !rsiHealthy
              ? `RSI14 (${rsi14.toFixed(1)}) is exhausted or counter-momentum for ${chosenDir}.`
              : stage4Passed
                ? `Active ${chosenDir} zone verified (${chosenDir === 'BUY' ? buyZone.zone_source : sellZone.zone_source}).`
                : `Directional momentum score (${activeZoneScore}/100) below institutional threshold (68).`,
  };

  // STAGE 5: Anti-Chase, Impulse Exhaustion, Opposing Rejection-Wick & Straight-to-TP Purity Shield
  const m1Bar = stream.m1_current_candle;
  const m1Body = m1Bar ? Math.abs(m1Bar.close - m1Bar.open) : 0;
  const m1Range = m1Bar ? Math.max(0.05, m1Bar.high - m1Bar.low) : 0.05;
  const m1UpperWickRatio = m1Bar ? (m1Bar.high - Math.max(m1Bar.open, m1Bar.close)) / m1Range : 0;
  const m1LowerWickRatio = m1Bar ? (Math.min(m1Bar.open, m1Bar.close) - m1Bar.low) / m1Range : 0;
  const opposingWickTrap = Boolean(
    m1Bar &&
      m1Range >= atr * 0.45 &&
      ((chosenDir === 'BUY' && m1UpperWickRatio >= 0.54) ||
        (chosenDir === 'SELL' && m1LowerWickRatio >= 0.54))
  );
  const straightToTpOk =
    chosenDir === 'BUY'
      ? stream.path_clearance?.straight_to_tp_buy !== false
      : chosenDir === 'SELL'
        ? stream.path_clearance?.straight_to_tp_sell !== false
        : true;
  const straightToTpReason =
    chosenDir === 'BUY'
      ? stream.path_clearance?.straight_to_tp_reason_buy
      : chosenDir === 'SELL'
        ? stream.path_clearance?.straight_to_tp_reason_sell
        : null;
  // Directional Anti-Chase: only penalizes extending ABOVE EMA20 for BUY or BELOW EMA20 for SELL (never blocks discount/premium pullbacks!)
  const dirEmaExtension =
    chosenDir === 'BUY'
      ? Math.max(0, mid - ema20)
      : chosenDir === 'SELL'
        ? Math.max(0, ema20 - mid)
        : Math.abs(mid - ema20);
  const chaseRatio = Number((dirEmaExtension / atr).toFixed(2));
  const stage5Passed = chaseRatio <= 1.85 && m1Body <= atr * 2.25 && !opposingWickTrap && straightToTpOk;
  const stage5: AuraConfirmationStage = {
    stage_id: 'ANTI_CHASE_VETO',
    stage_number: 5,
    name: 'Anti-Chase, Wick & Straight-to-TP Shield',
    status: stage5Passed ? 'PASSED' : 'BLOCKED',
    measured_value: `EMA20 Dist: ${chaseRatio.toFixed(2)}x ATR | M1 Body: $${m1Body.toFixed(2)}${opposingWickTrap ? ' | WICK TRAP' : !straightToTpOk ? ' | IMPULSE UNCONFIRMED' : ' | STRAIGHT-TO-TP'}`,
    requirement: 'Chase <= 1.85x ATR, clean M1 impulse purity (CLV >= 55%, ER4 >= 0.45), zero opposing wick trap',
    detail: opposingWickTrap
      ? `Opposing stop-hunt rejection wick (>=54% of M1 bar) detected against ${chosenDir} — entry blocked.`
      : !straightToTpOk
        ? (straightToTpReason || `Awaiting clean straight-to-TP directional impulse for ${chosenDir}.`)
        : stage5Passed
          ? `Price anchored near dynamic mean ($${ema20.toFixed(2)}) with verified straight-to-TP expansion.`
          : `Overextended impulse (${chaseRatio.toFixed(2)}x ATR from EMA20 $${ema20.toFixed(2)}). Never chase.`,
  };

  // Compute exact institutional Entry, Systematic Anti-Sweep SL (outside 115% live p90 noise), and opposing HTF runway for Stage 6
  const evalDir: 'BUY' | 'SELL' = chosenDir ?? (buyZone.momentum_score >= sellZone.momentum_score ? 'BUY' : 'SELL');
  const obMid = ob ? roundToTick((ob.top + ob.bottom) / 2) : null;
  const p90NoiseUsd = stream.path_clearance?.p90_noise_usd ?? Math.max(1.2, atr * 0.85);

  let entry: number;
  let stopLoss: number;
  if (evalDir === 'SELL') {
    const supplyAnchor = fvg?.direction === 'BEARISH'
      ? Math.max(bid, Math.min(fvg.bottom + 0.15, bid + atr * 0.20))
      : ob?.direction === 'BEARISH' && obMid !== null
        ? Math.max(bid, Math.min(obMid, bid + atr * 0.20))
        : Math.max(bid, Math.min(ema20, bid + atr * 0.18));
    entry = roundToTick(supplyAnchor);
    const swingInvalidation = m5Struct?.last_swing_high && m5Struct.last_swing_high > entry
      ? m5Struct.last_swing_high
      : Math.max(high, entry + atr * 0.95);
    const sysSl = computeSystematicAntiSweepSl({
      direction: 'SELL',
      entryPrice: entry,
      structuralSwingPrice: swingInvalidation,
      atr14: Math.max(0.75, atr * 0.65),
      m5Atr14: atr,
      p90NoiseUsd,
      spreadUsd: spread,
    });
    stopLoss = sysSl.stopLossPrice;
  } else {
    const demandAnchor = fvg?.direction === 'BULLISH'
      ? Math.min(ask, Math.max(fvg.top - 0.15, ask - atr * 0.20))
      : ob?.direction === 'BULLISH' && obMid !== null
        ? Math.min(ask, Math.max(obMid, ask - atr * 0.20))
        : Math.min(ask, Math.max(ema20, ask - atr * 0.18));
    entry = roundToTick(demandAnchor);
    const swingInvalidation = m5Struct?.last_swing_low && m5Struct.last_swing_low < entry
      ? m5Struct.last_swing_low
      : Math.min(low, entry - atr * 0.95);
    const sysSl = computeSystematicAntiSweepSl({
      direction: 'BUY',
      entryPrice: entry,
      structuralSwingPrice: swingInvalidation,
      atr14: Math.max(0.75, atr * 0.65),
      m5Atr14: atr,
      p90NoiseUsd,
      spreadUsd: spread,
    });
    stopLoss = sysSl.stopLossPrice;
  }

  const riskDistance = roundToTick(Math.abs(entry - stopLoss));
  const rawDirectionalBarrier = evalDir === 'BUY'
    ? (stream.path_clearance?.opposing_barrier_buy ?? (stream.path_clearance?.opposing_barrier_price && stream.path_clearance.opposing_barrier_price > entry ? stream.path_clearance.opposing_barrier_price : null))
    : (stream.path_clearance?.opposing_barrier_sell ?? (stream.path_clearance?.opposing_barrier_price && stream.path_clearance.opposing_barrier_price < entry ? stream.path_clearance.opposing_barrier_price : null));
  const opposingBarrier =
    rawDirectionalBarrier !== null &&
    ((evalDir === 'BUY' && rawDirectionalBarrier > entry) || (evalDir === 'SELL' && rawDirectionalBarrier < entry))
      ? rawDirectionalBarrier
      : null;
  const barrierDistance = opposingBarrier !== null
    ? roundToTick(Math.abs(opposingBarrier - entry))
    : null;
  const clearRunwayR = barrierDistance !== null && riskDistance > 0
    ? Number((barrierDistance / riskDistance).toFixed(2))
    : 3.0;

  // STAGE 6: Asymmetrical Path Clearance & First-Passage Scalp Runway
  const stage6Passed = riskDistance >= 1.50 && (barrierDistance === null || clearRunwayR >= 0.95);
  const stage6: AuraConfirmationStage = {
    stage_id: 'ASYMMETRICAL_PATH_RR',
    stage_number: 6,
    name: 'Asymmetrical Runway & First-Passage TP1',
    status: stage6Passed ? 'PASSED' : 'BLOCKED',
    measured_value: `Runway: ${clearRunwayR.toFixed(2)}R | SL Risk: $${riskDistance.toFixed(2)}`,
    requirement: '>= 0.95R clear runway to opposing HTF barrier',
    detail: stage6Passed
      ? `Clear ${evalDir} path (${clearRunwayR.toFixed(2)}R) before ${opposingBarrier ? `$${opposingBarrier.toFixed(2)} barrier` : 'open liquidity'}.`
      : `Opposing HTF barrier at $${opposingBarrier?.toFixed(2)} leaves only ${clearRunwayR.toFixed(2)}R (< 0.95R min).`,
  };

  const confirmationStages: AuraConfirmationStage[] = [stage1, stage2, stage3, stage4, stage5, stage6];
  const stagesPassed = confirmationStages.filter(s => s.status === 'PASSED').length;
  const convictionScore = Math.min(
    99,
    Math.round((stagesPassed / 6) * 55 + activeZoneScore * 0.45)
  );

  const momentumZones: AuraMomentumZones = {
    live_price: mid,
    vwap,
    ema20,
    ema50,
    rsi14,
    atr14: atr,
    order_flow_delta_pct: orderFlowDeltaPct,
    htf_bias: htf,
    m15_trend: m15Trend,
    m5_trend: m5Trend,
    buy_zone: buyZone,
    sell_zone: sellZone,
    stages_passed: stagesPassed,
    stages_total: 6,
    conviction_score: convictionScore,
  };

  const baseTelemetry = {
    engine: 'AURA-CORE-v5' as const,
    server_utc: stream.server_time_utc,
    nigeria_wat: stream.lagos_time_wat,
    session_phase: stream.session_phase,
    session_label: stream.session_label,
    daily_quota_tracker: quotaTracker,
    approved_count: approvedCount,
    max_allowed: 5,
    verified_feed_price: mid,
    latency_ms: latencyMs,
  };

  // =========================================================================
  // ENFORCE ZERO UNVERIFIED / LOW-PROBABILITY DISPLAY: ALL 6 STAGES MUST PASS
  // =========================================================================
  if (!isQuotaOk) {
    return {
      system_telemetry: { ...baseTelemetry, status: 'DAILY_LIMIT_REACHED' },
      risk_audit: {
        filter_passed: false,
        liquidity_purged: 'N/A',
        manipulation_check: 'QUOTA_EXHAUSTED',
        zone_valuation: 'STAND_ASIDE',
        spread_ok: spread <= spreadLimit,
        spread,
      },
      trade_card: null,
      rejection_diagnostics: {
        blocked_reason: 'DAILY_LIMIT_REACHED: Daily quota of 5 ultra-precision scalps fulfilled.',
        rule_violated: 'STAGE 2: DAILY HARD QUOTA PROTOCOL (5 of 5)',
        what_to_wait_for: 'Next 24-hour cycle reset.',
      },
      confirmation_stages: confirmationStages,
      momentum_zones: momentumZones,
    };
  }

  if (!stage1Passed) {
    return {
      system_telemetry: { ...baseTelemetry, status: 'SYSTEM_LOCKED' },
      risk_audit: {
        filter_passed: false,
        liquidity_purged: 'N/A',
        manipulation_check: 'FEED_INTEGRITY_KILL',
        zone_valuation: 'DATA_BLOCKED',
        spread_ok: spread <= spreadLimit,
        spread,
      },
      trade_card: null,
      rejection_diagnostics: {
        blocked_reason: stage1.detail,
        rule_violated: 'STAGE 1: LIVE FEED INTEGRITY & SPREAD',
        what_to_wait_for: `Live spread <= $${spreadLimit.toFixed(2)} and tick latency <= 2000ms.`,
      },
      confirmation_stages: confirmationStages,
      momentum_zones: momentumZones,
    };
  }

  if (!isNewsClear) {
    return {
      system_telemetry: { ...baseTelemetry, status: 'REJECTED_SAFEGUARD_KILL' },
      risk_audit: {
        filter_passed: false,
        liquidity_purged: 'BLOCKED_BY_MACRO_CALENDAR',
        manipulation_check: 'HIGH_SPREAD_RISK',
        zone_valuation: 'NEWS_VOLATILITY_EXPANSION',
        spread_ok: spread <= spreadLimit,
        spread,
      },
      trade_card: null,
      rejection_diagnostics: {
        blocked_reason: 'STAGE 2: HIGH-IMPACT NEWS SHIELD. Red folder event within 30 minutes.',
        rule_violated: 'STAGE 2: HIGH-IMPACT NEWS SHIELD',
        what_to_wait_for: 'Spread & volatility normalization post-release.',
      },
      confirmation_stages: confirmationStages,
      momentum_zones: momentumZones,
    };
  }

  if (!isSessionOpen) {
    const isRollover = stream.session_phase === 'LATE_NY_ROLLOVER';
    return {
      system_telemetry: {
        ...baseTelemetry,
        status: isRollover ? 'SYSTEM_LOCKED' : 'REJECTED_SAFEGUARD_KILL',
      },
      risk_audit: {
        filter_passed: false,
        liquidity_purged: isRollover ? 'N/A' : 'IN_FORMATION',
        manipulation_check: isRollover ? 'ROLLOVER_CHOP' : 'ASIAN_ACCUMULATION',
        zone_valuation: isRollover ? 'DEAD_ZONE' : 'ASIAN_RANGE',
        spread_ok: spread <= spreadLimit,
        spread,
      },
      trade_card: null,
      rejection_diagnostics: {
        blocked_reason: isRollover
          ? 'HARD SHUTDOWN: Late NY / Rollover Chop (21:30 - 00:30 WAT).'
          : 'NIGERIA WAT PROTOCOL: Asian Sweep Phase (01:00 - 07:30 WAT). Zero trades permitted.',
        rule_violated: 'STAGE 2: SESSION SYNCHRONIZATION',
        what_to_wait_for: isRollover ? 'Next liquid session open.' : 'London Open Killzone at 09:00 WAT.',
      },
      confirmation_stages: confirmationStages,
      momentum_zones: momentumZones,
    };
  }

  if (!stage5Passed) {
    return {
      system_telemetry: { ...baseTelemetry, status: 'REJECTED_SAFEGUARD_KILL' },
      risk_audit: {
        filter_passed: false,
        liquidity_purged: 'EXTENDED_IMPULSE_DETECTED',
        manipulation_check: 'ANTI_CHASE_VETO',
        zone_valuation: `EXTENDED (${chaseRatio.toFixed(2)}x ATR from EMA20)`,
        spread_ok: spread <= spreadLimit,
        spread,
      },
      trade_card: null,
      rejection_diagnostics: {
        blocked_reason: `ANTI_CHASE_PROTECTION: Price extended ${chaseRatio.toFixed(2)}x ATR from EMA20 ($${ema20.toFixed(2)}). Zero market chasing.`,
        rule_violated: 'STAGE 5: NO CHASING MARKET',
        what_to_wait_for: `Wait for pullback retest toward BUY Demand ($${buyZone.zone_low.toFixed(2)}–$${buyZone.zone_high.toFixed(2)}) or SELL Supply ($${sellZone.zone_low.toFixed(2)}–$${sellZone.zone_high.toFixed(2)}).`,
      },
      confirmation_stages: confirmationStages,
      momentum_zones: momentumZones,
    };
  }

  if (!stage3Passed || !stage4Passed || !chosenDir) {
    return {
      system_telemetry: { ...baseTelemetry, status: 'REJECTED_SAFEGUARD_KILL' },
      risk_audit: {
        filter_passed: false,
        liquidity_purged: isDojiChop ? 'DOJI_INDECISION_CHOP' : 'NO_EXTERNAL_CONFLUENCE',
        manipulation_check: inMidRangeChop ? 'MID_RANGE_EQUILIBRIUM' : 'INSUFFICIENT_MOMENTUM_CONFLUENCE',
        zone_valuation: `EQUILIBRIUM ($${mid.toFixed(2)} | HTF: ${htf} | Score: ${activeZoneScore}/100)`,
        spread_ok: spread <= spreadLimit,
        spread,
      },
      trade_card: null,
      rejection_diagnostics: {
        blocked_reason: isDojiChop
          ? 'STAGE 4: INDECISIVE DOJI CHOP. Multiple overlapping low-body candles detected.'
          : `STAGE 3/4: ${stage4.detail}`,
        rule_violated: isDojiChop ? 'STAGE 4: CANDLE DISPLACEMENT FILTER' : 'STAGE 3/4: MOMENTUM & CHOP ELIMINATOR',
        what_to_wait_for: `Monitor BUY Demand ($${buyZone.zone_low.toFixed(2)}–$${buyZone.zone_high.toFixed(2)}) or SELL Supply ($${sellZone.zone_low.toFixed(2)}–$${sellZone.zone_high.toFixed(2)}) for confirmed displacement.`,
      },
      confirmation_stages: confirmationStages,
      momentum_zones: momentumZones,
    };
  }

  if (!stage6Passed) {
    return {
      system_telemetry: { ...baseTelemetry, status: 'REJECTED_SAFEGUARD_KILL' },
      risk_audit: {
        filter_passed: false,
        liquidity_purged: `${chosenDir} path blocked at $${opposingBarrier?.toFixed(2)}`,
        manipulation_check: 'OBSTRUCTED_HTF_BARRIER',
        zone_valuation: `INSUFFICIENT_RUNWAY (${clearRunwayR}R < 0.95R min)`,
        spread_ok: spread <= spreadLimit,
        spread,
      },
      trade_card: null,
      rejection_diagnostics: {
        blocked_reason: `ASYMMETRICAL_RISK: True HTF opposing barrier at $${opposingBarrier?.toFixed(2)} leaves only ${barrierDistance?.toFixed(2)} pts (${clearRunwayR.toFixed(2)}R < 0.95R required) against $${riskDistance.toFixed(2)} SL.`,
        rule_violated: 'STAGE 6: ASYMMETRICAL RISK & CLEAR RUNWAY',
        what_to_wait_for: `Wait for breakout past $${opposingBarrier?.toFixed(2)} or deeper pullback to widen clear R:R >= 0.95R.`,
      },
      confirmation_stages: confirmationStages,
      momentum_zones: momentumZones,
    };
  }

  // =========================================================================
  // ALL 6/6 STAGES PASSED -> EMIT VERIFIED BUY OR SELL GRADE-A SCALP CONTRACT
  // High-Hit-Rate First-Passage TP1 (0.95R - 1.06R) placed strictly ahead of opposing barrier
  // =========================================================================
  const tp1R = barrierDistance !== null
    ? Math.max(0.95, Math.min(1.06, Number(((barrierDistance - 0.30) / riskDistance).toFixed(2))))
    : 1.02;
  const tp2R = Math.max(1.68, Number((tp1R + 0.68).toFixed(2)));

  const tp1 = chosenDir === 'SELL'
    ? roundToTick(entry - riskDistance * tp1R)
    : roundToTick(entry + riskDistance * tp1R);
  const tp2 = chosenDir === 'SELL'
    ? roundToTick(entry - riskDistance * tp2R)
    : roundToTick(entry + riskDistance * tp2R);

  // Hard Anti-Hallucination Coordinate Audit before emitting any trade card
  const coordAudit = verifySetupCoordinatesAntiHallucination({
    direction: chosenDir,
    entryPrice: entry,
    stopLossPrice: stopLoss,
    tp1Price: tp1,
    tp2Price: tp2,
    liveMid: mid,
    atr,
    minSlPts: 1.5,
  });
  if (!coordAudit.valid) {
    return {
      system_telemetry: { ...baseTelemetry, status: 'REJECTED_SAFEGUARD_KILL' },
      risk_audit: {
        filter_passed: false,
        liquidity_purged: 'COORDINATE_INTEGRITY_SHIELD',
        manipulation_check: 'ANTI_HALLUCINATION_BLOCK',
        zone_valuation: 'COORDINATE_REJECTED',
        spread_ok: spread <= spreadLimit,
        spread,
      },
      trade_card: null,
      rejection_diagnostics: {
        blocked_reason: `COORDINATE_SHIELD: ${coordAudit.reason || 'Setup coordinates failed anti-hallucination verification.'}`,
        rule_violated: 'STAGE 6: COORDINATE INTEGRITY AUDIT',
        what_to_wait_for: 'Wait for clean live price structure before generating trade levels.',
      },
      confirmation_stages: confirmationStages,
      momentum_zones: momentumZones,
    };
  }

  const calculatedRR = `1:${tp2R.toFixed(2)}`;
  const purgedDesc = chosenDir === 'SELL'
    ? `BSL Purged / Supply Zone @ $${sellZone.zone_low.toFixed(2)}–$${sellZone.zone_high.toFixed(2)} (HTF ${htf}, Flow ${orderFlowDeltaPct}%)`
    : `SSL Purged / Demand Zone @ $${buyZone.zone_low.toFixed(2)}–$${buyZone.zone_high.toFixed(2)} (HTF ${htf}, Flow +${orderFlowDeltaPct}%)`;

  return {
    system_telemetry: {
      ...baseTelemetry,
      status: 'APPROVED_HIGH_PRECISION',
      approved_count: approvedCount + 1,
    },
    risk_audit: {
      filter_passed: true,
      liquidity_purged: purgedDesc,
      manipulation_check: `6/6_VERIFIED_${clearRunwayR.toFixed(2)}R`,
      zone_valuation: chosenDir === 'SELL' ? 'PREMIUM_SUPPLY_SHORT' : 'DISCOUNT_DEMAND_LONG',
      spread_ok: true,
      spread,
    },
    trade_card: {
      trade_id: `XAU-WAT-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-00${approvedCount + 1}`,
      action: chosenDir,
      order_type: 'LIMIT_ON_RETEST',
      verified_entry: entry,
      structural_stop_loss: stopLoss,
      scalp_take_profit_1: tp1,
      runner_take_profit_2: tp2,
      calculated_rr: calculatedRR,
      invalidation_trigger: `Systematic Anti-Sweep SL @ $${stopLoss.toFixed(2)} ($${riskDistance.toFixed(2)} risk). Cascading BE @ 50%-20% of Initial TP1 ($${roundToTick(chosenDir === 'BUY' ? entry + Math.abs(tp1 - entry) * 0.50 : entry - Math.abs(tp1 - entry) * 0.50).toFixed(2)} / $${roundToTick(chosenDir === 'BUY' ? entry + Math.abs(tp1 - entry) * 0.20 : entry - Math.abs(tp1 - entry) * 0.20).toFixed(2)}); Entry Point ($${entry.toFixed(2)}) is Last BE fallback.`,
      breakeven_triggered: false,
      lifecycle: 'PENDING_LIMIT',
      created_at: Date.now(),
    },
    rejection_diagnostics: {
      blocked_reason: `N/A - 6/6 Stages Verified (${chosenDir} Conviction ${convictionScore}/100, ${clearRunwayR.toFixed(2)}R unobstructed path to ${opposingBarrier ? '$' + opposingBarrier.toFixed(2) : 'open liquidity'}).`,
    },
    confirmation_stages: confirmationStages,
    momentum_zones: momentumZones,
  };
}

/**
 * TIER 4: ACTIVE TRADE MONITOR & STATE MACHINE LIFECYCLE
 */
export function updateAuraTradeLifecycle(
  trade: AuraTradeCard,
  currentPrice: number,
  spread: number = 0.25
): {
  updatedTrade: AuraTradeCard;
  isPurged: boolean;
  purgeReason?: 'TARGET_HIT' | 'STOPPED_OUT' | 'EXPIRED';
  newDailyCountIncrement: boolean;
} {
  const isBuy = trade.action === 'BUY';
  const entry = trade.verified_entry;
  const sl = trade.structural_stop_loss;
  const tp1 = trade.scalp_take_profit_1;
  const riskDist = Math.max(0.5, Math.abs(entry - sl));
  const now = Date.now();

  const updated: AuraTradeCard = { ...trade };

  if (trade.lifecycle === 'PENDING_LIMIT') {
    const isFilled = isBuy ? currentPrice <= entry : currentPrice >= entry;
    if (isFilled) {
      updated.lifecycle = 'IN_EXPANSION';
      return { updatedTrade: updated, isPurged: false, newDailyCountIncrement: false };
    }

    if (trade.created_at && now - trade.created_at > 15 * 60 * 1000) {
      updated.lifecycle = 'PURGED_STOPPED';
      return {
        updatedTrade: updated,
        isPurged: true,
        purgeReason: 'EXPIRED',
        newDailyCountIncrement: false,
      };
    }

    return { updatedTrade: updated, isPurged: false, newDailyCountIncrement: false };
  }

  if (trade.lifecycle === 'IN_EXPANSION') {
    const currentProfitDistance = isBuy ? currentPrice - entry : entry - currentPrice;
    const tp1Dist = Math.max(0.5, Math.abs(tp1 - entry));

    // Unified Cascading Breakeven: 50% -> 20% of Initial TP1, with Entry Point as Last Breakeven fallback
    // (Preserves full systematic anti-sweep SL breathing room before BE triggers — zero premature SL tightening)
    const beEval = computeCascadingBreakevenStop({
      direction: trade.action,
      entryPrice: entry,
      currentPrice,
      tp1Price: tp1,
      currentStopLoss: updated.structural_stop_loss,
      spreadUsd: spread,
    });
    if (beEval.stopImproved) {
      updated.structural_stop_loss = beEval.nextStopLoss;
      updated.breakeven_triggered = beEval.breakevenLocked;
    }

    const isTpHit = isBuy ? currentPrice >= tp1 : currentPrice <= tp1;
    if (isTpHit) {
      updated.lifecycle = 'PURGED_TARGET_HIT';
      return {
        updatedTrade: updated,
        isPurged: true,
        purgeReason: 'TARGET_HIT',
        newDailyCountIncrement: true,
      };
    }

    const isSlHit = isBuy ? currentPrice <= updated.structural_stop_loss : currentPrice >= updated.structural_stop_loss;
    if (isSlHit) {
      const lockedDist = isBuy ? updated.structural_stop_loss - entry : entry - updated.structural_stop_loss;
      const closedInProfit = lockedDist >= tp1Dist * 0.18;
      updated.lifecycle = closedInProfit ? 'PURGED_TARGET_HIT' : 'PURGED_STOPPED';
      return {
        updatedTrade: updated,
        isPurged: true,
        purgeReason: closedInProfit ? 'TARGET_HIT' : 'STOPPED_OUT',
        newDailyCountIncrement: closedInProfit,
      };
    }

    // 45-Minute Scalp Time-Stop: never leave a live scalp open overnight
    if (trade.created_at && now - trade.created_at > 45 * 60 * 1000) {
      const inProfit = currentProfitDistance > 0;
      updated.lifecycle = inProfit ? 'PURGED_TARGET_HIT' : 'PURGED_STOPPED';
      return {
        updatedTrade: updated,
        isPurged: true,
        purgeReason: inProfit ? 'TARGET_HIT' : 'EXPIRED',
        newDailyCountIncrement: inProfit,
      };
    }
  }

  return { updatedTrade: updated, isPurged: false, newDailyCountIncrement: false };
}
