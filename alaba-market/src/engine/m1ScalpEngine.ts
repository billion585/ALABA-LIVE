/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * ZACKS XAUUSD 1-MINUTE (M1) INSTITUTIONAL HIGH-PRECISION SCALPING ENGINE
 *
 * Upgraded Anti-Stop-Hunt Architecture:
 * - Anchors SL outside wider M1(20) + M5 structural swing + wick volatility buffer (prevents micro-wick stop-outs)
 * - Places high-hit-rate TP1 (1.30R - 1.55R) strictly ahead of nearest M5/M15 opposing liquidity barrier
 * - Locks Early Breakeven Shield (+0.30R Outcome / +0.40R Bot) and Progressive Profit Ratchets (+0.70R & +1.05R)
 * - Enforces 10/10 mandatory live confirmation stages (including M15 alignment, closed-candle confirmation,
 *   L2 depth wall clearance, and Real-Time Data/Manipulation/Anti-Hallucination Shield)
 * - NEVER displays unconfirmed or inactive setups: activeSetup is strictly null unless ALL 10/10 checks PASS
 */

import {
  AccountRiskConfig,
  Candle,
  HigherTimeframeBias,
  InstrumentSpecs,
  M1DualScalpAnalysis,
  M1LiveSetupBlueprint,
  M1ScalpConfluenceCheck,
  MarketIntegrityReport,
  MarketQuote,
  OrderBookDepthSnapshot,
  PriceZone,
  TradingViewQuote,
} from '../types/trading';
import {
  analyzeMarketStructure,
  calculateATR,
  calculateEMA,
  calculateRSI,
  calculateSMA,
  detectFairValueGaps,
  detectLiquiditySweepZones,
  detectOrderBlocks,
  findSwingPoints,
  roundToTick,
} from './indicators';
import {
  evaluateMarketIntegrityAndManipulation,
  verifySetupCoordinatesAntiHallucination,
} from './integrityGuard';
import {
  computeApexRegimeTelemetry,
  computeSystematicAntiSweepSl,
  estimateFirstPassageTpProbability,
  evaluateStraightToTpMomentum,
  findUnbrokenOpposingBarrier,
} from './apexRegimeEngine';
import { DEFAULT_GOLD_SPECS, DEFAULT_RISK_CONFIG } from './riskEngine';
import { computeSessionVwap } from '../services/auraBridge';

/**
 * Detects genuine institutional M1 Liquidity Sweep rejection wicks on the latest 2 closed/active M1 bars.
 */
function detectM1LiquiditySweep(m1Candles: Candle[]): 'BULLISH_SWEEP' | 'BEARISH_SWEEP' | 'NONE' {
  if (m1Candles.length < 14) return 'NONE';
  const priorWindow = m1Candles.slice(-14, -2);
  const recentLow = Math.min(...priorWindow.map(c => c.low));
  const recentHigh = Math.max(...priorWindow.map(c => c.high));

  for (const bar of m1Candles.slice(-2)) {
    const range = Math.max(0.05, bar.high - bar.low);
    const body = Math.abs(bar.close - bar.open);
    const lowerWick = Math.min(bar.open, bar.close) - bar.low;
    const upperWick = bar.high - Math.max(bar.open, bar.close);

    if (
      bar.low <= recentLow + 0.15 &&
      bar.close > recentLow &&
      lowerWick / range >= 0.42 &&
      bar.close >= bar.open - body * 0.15
    ) {
      return 'BULLISH_SWEEP';
    }
    if (
      bar.high >= recentHigh - 0.15 &&
      bar.close < recentHigh &&
      upperWick / range >= 0.42 &&
      bar.close <= bar.open + body * 0.15
    ) {
      return 'BEARISH_SWEEP';
    }
  }
  return 'NONE';
}

/**
 * Computes signed M1 net order-flow delta % from real candle body displacement * volume.
 */
function computeM1OrderFlowDeltaPct(m1Candles: Candle[]): number {
  const recent = m1Candles.slice(-10);
  if (recent.length === 0) return 0;
  let buyVol = 0;
  let sellVol = 0;
  for (const c of recent) {
    const range = Math.max(0.05, c.high - c.low);
    const vol = Math.max(1, c.volume);
    const buyFrac = Math.min(1, Math.max(0, (c.close - c.low) / range));
    buyVol += vol * buyFrac;
    sellVol += vol * (1 - buyFrac);
  }
  const total = buyVol + sellVol;
  if (total <= 0) return 0;
  return Math.round(((buyVol - sellVol) / total) * 1000) / 10;
}

/**
 * Finds nearest UNBROKEN opposing liquidity barrier from recent M5/M15 swings so TP1 is placed BEFORE live reversal walls.
 */
function findNearestOpposingBarrier(
  direction: 'BUY' | 'SELL',
  entry: number,
  m5Candles: Candle[],
  m15Candles: Candle[],
  minClearPts: number
): number | null {
  return findUnbrokenOpposingBarrier({
    direction,
    entryPrice: entry,
    minMeaningfulDist: minClearPts * 0.50,
    series: [
      { candles: m15Candles, left: 2, right: 2, lookback: 20 },
      { candles: m5Candles, left: 3, right: 2, lookback: 24 },
    ],
  });
}

/**
 * Evaluates a single directional M1 institutional scalp setup (BUY or SELL) symmetrically
 * with anti-wick-hunt structural stop loss and 10-stage mandatory confirmation.
 */
function buildDirectionalM1Blueprint(params: {
  direction: 'BUY' | 'SELL';
  quote: MarketQuote;
  m1Candles: Candle[];
  m5Candles: Candle[];
  m15Candles: Candle[];
  htfBias: HigherTimeframeBias;
  m1Trend: 'BULLISH' | 'BEARISH' | 'SIDEWAYS';
  m5Trend: 'BULLISH' | 'BEARISH' | 'SIDEWAYS';
  m15Trend: 'BULLISH' | 'BEARISH' | 'SIDEWAYS';
  m1Ema9: number;
  m1Ema21: number;
  m1Atr14: number;
  m5Atr14: number;
  m1Rsi14: number;
  sessionVwap: number;
  volumeSurgeRatio: number;
  orderFlowDeltaPct: number;
  m1SweepSignal: 'BULLISH_SWEEP' | 'BEARISH_SWEEP' | 'NONE';
  zones: PriceZone[];
  isDojiChop: boolean;
  macroBlackoutActive: boolean;
  riskConfig: AccountRiskConfig;
  specs: InstrumentSpecs;
  orderBookDepth?: OrderBookDepthSnapshot | null;
  dynamicMinNetRR?: number;
  integrityReport: MarketIntegrityReport;
  allQuotes?: Record<string, TradingViewQuote>;
}): M1LiveSetupBlueprint {
  const {
    direction,
    quote,
    m1Candles,
    m5Candles,
    m15Candles,
    htfBias,
    m1Trend,
    m5Trend,
    m15Trend,
    m1Ema9,
    m1Ema21,
    m1Atr14,
    m5Atr14,
    m1Rsi14,
    sessionVwap,
    volumeSurgeRatio,
    orderFlowDeltaPct,
    m1SweepSignal,
    zones,
    isDojiChop,
    macroBlackoutActive,
    riskConfig,
    specs,
    orderBookDepth = null,
    dynamicMinNetRR = 1.25,
    integrityReport,
    allQuotes = {},
  } = params;

  const isBuy = direction === 'BUY';
  const dirLabel = isBuy ? 'BULLISH' : 'BEARISH';
  const oppLabel = isBuy ? 'BEARISH' : 'BULLISH';
  const atr = Math.max(0.75, m1Atr14);
  const spread = Math.max(0.05, quote.spread);
  const lastM1 = m1Candles[m1Candles.length - 1];
  const prevClosedM1 = m1Candles.length >= 2 ? m1Candles[m1Candles.length - 2] : lastM1;

  // Wider 20-bar M1 + 6-bar M5 structural swing anchor so stop loss sits OUTSIDE institutional sweep noise
  const recentM1Slice = m1Candles.slice(-20);
  const recentM1Low = Math.min(...recentM1Slice.map(c => c.low));
  const recentM1High = Math.max(...recentM1Slice.map(c => c.high));

  const recentM5Slice = m5Candles.length >= 6 ? m5Candles.slice(-6) : recentM1Slice;
  const recentM5Low = Math.min(...recentM5Slice.map(c => c.low));
  const recentM5High = Math.max(...recentM5Slice.map(c => c.high));

  // Locate nearest unmitigated institutional liquidity zone within pullback reach (falls back to EMA9/21+VWAP if older zones are far below/above)
  const maxZoneProximity = Math.max(2.60, atr * 2.2);
  const zoneEdgeDist = (z: PriceZone) =>
    quote.mid > z.high ? quote.mid - z.high : quote.mid < z.low ? z.low - quote.mid : 0;
  const matchingZones = zones
    .filter(z => z.direction === dirLabel && !z.isMitigated)
    .filter(z => zoneEdgeDist(z) <= maxZoneProximity)
    .filter(z => (isBuy ? z.low <= quote.ask + atr * 1.1 : z.high >= quote.bid - atr * 1.1))
    .sort((a, b) => zoneEdgeDist(a) - zoneEdgeDist(b));

  const primaryZone = matchingZones[0] ?? null;

  let zoneLow: number;
  let zoneHigh: number;
  let zoneName: string;

  if (primaryZone) {
    zoneLow = roundToTick(primaryZone.low);
    zoneHigh = roundToTick(primaryZone.high);
    zoneName =
      primaryZone.type === 'ORDER_BLOCK'
        ? `M1/M5 ${isBuy ? 'Demand' : 'Supply'} Order Block`
        : primaryZone.type === 'FAIR_VALUE_GAP'
          ? `M1/M5 ${isBuy ? 'Bullish' : 'Bearish'} FVG`
          : `M1 Liquidity Sweep ${isBuy ? 'Demand' : 'Supply'}`;
  } else {
    const anchor = isBuy
      ? Math.min(m1Ema9, m1Ema21, sessionVwap > 500 ? sessionVwap : m1Ema21)
      : Math.max(m1Ema9, m1Ema21, sessionVwap > 500 ? sessionVwap : m1Ema21);
    zoneLow = roundToTick(anchor - atr * 0.45);
    zoneHigh = roundToTick(anchor + atr * 0.45);
    zoneName = `M1 EMA9/21 + VWAP Dynamic ${isBuy ? 'Demand' : 'Supply'}`;
  }

  // Exact Sniper M1 Entry anchored strictly inside verified zone (never chasing beyond live spot)
  const rawEntry = isBuy
    ? Math.min(quote.ask, Math.max(zoneLow, Math.min(zoneHigh, quote.ask)))
    : Math.max(quote.bid, Math.min(zoneHigh, Math.max(zoneLow, quote.bid)));
  const entryPrice = roundToTick(rawEntry);

  // APEX MICROSTRUCTURE TELEMETRY (CHOP14, ER12, 2-Sigma Z-Score Reclaim, p90 Stop-Hunt Noise Floor)
  const apex = computeApexRegimeTelemetry(m1Candles, m5Candles);
  const zReclaimAligned =
    (isBuy && apex.zReclaimSignal === 'BULLISH_Z_RECLAIM') ||
    (!isBuy && apex.zReclaimSignal === 'BEARISH_Z_RECLAIM');

  // SYSTEMATIC ANTI-SWEEP STRUCTURAL STOP LOSS:
  // Recalculated strictly outside 115% of empirical 90th-percentile live M1 stop-hunt range + structural swing + spread
  const structuralSwingPrice = isBuy
    ? Math.min(zoneLow, recentM1Low, recentM5Low)
    : Math.max(zoneHigh, recentM1High, recentM5High);
  const sysSl = computeSystematicAntiSweepSl({
    direction,
    entryPrice,
    structuralSwingPrice,
    atr14: atr,
    m5Atr14,
    p90NoiseUsd: apex.p90RangeUsd,
    spreadUsd: spread,
  });
  const stopLossPrice = sysSl.stopLossPrice;
  const riskPoints = sysSl.slDistUsd;

  // Find opposing M5/M15 liquidity barrier so TP1 sits SAFELY AHEAD of reversal walls
  const opposingBarrierPrice = findNearestOpposingBarrier(direction, entryPrice, m5Candles, m15Candles, riskPoints);
  const barrierDist = opposingBarrierPrice !== null ? roundToTick(Math.abs(opposingBarrierPrice - entryPrice)) : null;
  const clearRunwayR = barrierDist !== null && riskPoints > 0 ? Number((barrierDist / riskPoints).toFixed(2)) : 3.2;

  // FIRST-PASSAGE HIGH-HIT-RATE TP1 (0.96R - 1.04R, strictly ahead of opposing M5/M15 barrier)
  const idealTp1Dist = roundToTick(riskPoints * (zReclaimAligned ? 0.96 : 1.04));
  const safeTp1Dist =
    barrierDist !== null && barrierDist >= riskPoints * 0.96
      ? roundToTick(Math.min(idealTp1Dist, Math.max(riskPoints * 0.94, barrierDist - Math.max(0.30, spread * 1.5))))
      : idealTp1Dist;

  const tp1Price = roundToTick(isBuy ? entryPrice + safeTp1Dist : entryPrice - safeTp1Dist);
  const tp2Price = roundToTick(isBuy ? entryPrice + riskPoints * 1.68 : entryPrice - riskPoints * 1.68);
  const tp3Price = roundToTick(isBuy ? entryPrice + riskPoints * 2.38 : entryPrice - riskPoints * 2.38);

  // Drift-adjusted Brownian First-Passage Probability that TP1 hits before SL
  const firstPassageTpProb = estimateFirstPassageTpProbability({
    slDistUsd: riskPoints,
    tpDistUsd: safeTp1Dist,
    p90NoiseUsd: apex.p90RangeUsd,
    spreadUsd: spread,
    edgeBonus: zReclaimAligned ? 0.22 : 0.16,
  });

  // CASCADING BREAKEVEN: 50% -> 20% of Initial TP1 (with Entry Point as Last Breakeven fallback)
  const breakevenTriggerPrice = roundToTick(
    isBuy ? entryPrice + safeTp1Dist * 0.50 : entryPrice - safeTp1Dist * 0.50
  );

  // Exact Net RR accounting for live spread + slippage ($0.12) + $7/lot commission ($0.07/oz)
  const frictionPerOz = spread + specs.defaultSlippage + specs.commissionPerLot / specs.contractSize;
  const netRewardPts = Math.max(0, safeTp1Dist - frictionPerOz);
  const netRiskPts = riskPoints + frictionPerOz * 0.5;
  const netRR = netRiskPts > 0 ? Number((netRewardPts / netRiskPts).toFixed(2)) : 0;

  // Position sizing adhering strictly to AccountRiskConfig
  const maxRiskDollars = Math.min(riskConfig.balance,riskConfig.equity??riskConfig.balance)*riskConfig.maxRiskPerTradePercent/100;
  const unitRisk=(riskPoints+spread+specs.defaultSlippage)*specs.contractSize+specs.commissionPerLot;
  const maxLots=Math.min(maxRiskDollars/unitRisk,specs.maxLotSize);
  const stepped=Number((Math.floor(maxLots/specs.lotStep)*specs.lotStep).toFixed(6));
  const positionSizeLots=stepped>=specs.minLotSize?stepped:0;
  const riskDollars=roundToTick(positionSizeLots*unitRisk);

  // Hard Anti-Hallucination Coordinate Integrity Verification
  const coordAudit = verifySetupCoordinatesAntiHallucination({
    direction,
    entryPrice,
    stopLossPrice,
    tp1Price,
    tp2Price,
    liveMid: quote.mid,
    atr,
    minSlPts: 1.8,
  });

  // -------------------------------------------------------------
  // 10-STAGE MANDATORY HIGH-PRECISION CONFIRMATION MATRIX
  // ALL 10/10 MUST PASS BEFORE ANY SETUP CAN BE DISPLAYED
  // -------------------------------------------------------------
  const utcNow = new Date(quote.timestamp || Date.now());
  const utcMins = utcNow.getUTCHours() * 60 + utcNow.getUTCMinutes();
  const isRolloverDeadZone = utcMins >= 21 * 60 || utcMins < 60;
  const rolloverCleared = !isRolloverDeadZone || (volumeSurgeRatio >= 1.45 && atr >= 1.40);

  const spreadToAtrPercent = atr > 0 ? Number(((spread / atr) * 100).toFixed(1)) : 100;
  const spreadEfficient = spread <= riskConfig.maxAllowedSpreadUSD && spreadToAtrPercent <= 34;
  const feedOk = positionSizeLots>0 && !quote.isStale && quote.mid > 500 && spreadEfficient && !macroBlackoutActive && rolloverCleared;

  // Cross-broker extreme macro trend guard: only block when >=2 major spot feeds show extreme >=1.25% opposing 24h trend AND M15 opposes
  const spotFeeds = Object.values(allQuotes).filter(
    q => q && q.price > 500 && /(^|:)(GOLD|XAUUSD)$/.test(q.symbol)
  );
  const opposingSpotDriftCount = spotFeeds.filter(q =>
    isBuy ? (q.changePercent ?? 0) <= -1.25 : (q.changePercent ?? 0) >= 1.25
  ).length;
  const m15Ema20 =
    m15Candles.length >= 10
      ? calculateEMA(m15Candles.map(c => c.close), Math.min(20, m15Candles.length)).slice(-1)[0] ?? 0
      : 0;
  const m15NonOpposing =
    m15Trend !== oppLabel ||
    (m15Ema20 > 500 && (isBuy ? quote.mid >= m15Ema20 : quote.mid <= m15Ema20));
  const crossBrokerCounterTrendBlocked = opposingSpotDriftCount >= 2 && !m15NonOpposing;

  // Multi-timeframe consensus: aligned M5 trend (or M15+M1 agreement during M5 consolidation) with non-opposing HTF & M15 EMA20
  // Allows valid pullbacks inside an active M5 trend without deadlocking on transient M1 pullback swings
  const htfAndM15Aligned =
    !crossBrokerCounterTrendBlocked &&
    htfBias !== oppLabel &&
    m15NonOpposing &&
    (m5Trend === dirLabel || (m5Trend === 'SIDEWAYS' && m15Trend === dirLabel && m1Trend === dirLabel)) &&
    (htfBias === dirLabel || m15Trend === dirLabel || m1Trend === dirLabel || (isBuy ? m1Ema9 >= m1Ema21 : m1Ema9 <= m1Ema21));

  const emaRibbonAligned = isBuy ? m1Ema9 >= m1Ema21 : m1Ema9 <= m1Ema21;
  const vwapAligned = sessionVwap <= 500 || (isBuy ? quote.mid >= sessionVwap - atr * 0.85 : quote.mid <= sessionVwap + atr * 0.85);

  const extensionFromMeanPts = isBuy ? Math.max(0, quote.mid - m1Ema21) : Math.max(0, m1Ema21 - quote.mid);
  const antiChaseDistanceAtr = Number((extensionFromMeanPts / atr).toFixed(2));
  // Trend-Efficiency-Aware Value Location: allow trending continuation up to ±1.35σ (or ±1.55σ when ER12 >= 0.35), block climactic spikes
  const maxZLocation = apex.er12 >= 0.35 ? 1.55 : 1.35;
  const valueLocationHealthy = zReclaimAligned || (isBuy ? apex.zScore20 <= maxZLocation : apex.zScore20 >= -maxZLocation);
  const momentumNotExhausted =
    valueLocationHealthy &&
    (isBuy
      ? m1Rsi14 >= 38 && m1Rsi14 <= 67 && antiChaseDistanceAtr <= 1.45
      : m1Rsi14 >= 33 && m1Rsi14 <= 62 && antiChaseDistanceAtr <= 1.45);

  const distToZonePts =
    quote.mid > zoneHigh ? quote.mid - zoneHigh : quote.mid < zoneLow ? zoneLow - quote.mid : 0;
  const nearEntryZone = distToZonePts <= Math.max(2.10, atr * 1.65);
  // Verified institutional zone OR EMA9/21 + VWAP pullback alignment in non-choppy directional flow
  const hasVerifiedInstitutionalZone =
    Boolean(primaryZone) ||
    zReclaimAligned ||
    (isBuy ? m1SweepSignal === 'BULLISH_SWEEP' : m1SweepSignal === 'BEARISH_SWEEP') ||
    (emaRibbonAligned && vwapAligned && !isDojiChop && !apex.isChopBlocked);

  // Closed M1 candle confirmation + anti-engulfing & live opposing-wick rejection guard
  const prevRange = Math.max(0.05, prevClosedM1.high - prevClosedM1.low);
  const prevLowerWick = Math.min(prevClosedM1.open, prevClosedM1.close) - prevClosedM1.low;
  const prevUpperWick = prevClosedM1.high - Math.max(prevClosedM1.open, prevClosedM1.close);
  const prev2Bar = m1Candles.length >= 3 ? m1Candles[m1Candles.length - 3] : null;
  const prevOpposingEngulfing = Boolean(
    prev2Bar &&
      (isBuy
        ? prevClosedM1.close < prevClosedM1.open && prevClosedM1.close < prev2Bar.low
        : prevClosedM1.close > prevClosedM1.open && prevClosedM1.close > prev2Bar.high)
  );
  const lastRange = Math.max(0.05, lastM1.high - lastM1.low);
  const lastOpposingWick = isBuy
    ? lastM1.high - Math.max(lastM1.open, lastM1.close)
    : Math.min(lastM1.open, lastM1.close) - lastM1.low;
  const liveOpposingWickRejection = lastRange >= atr * 0.45 && lastOpposingWick / lastRange >= 0.54;

  const confirmBar = lastM1.isClosed !== false ? lastM1 : prevClosedM1;
  const confirmRange = Math.max(0.05, confirmBar.high - confirmBar.low);
  const confirmLowerWick = Math.min(confirmBar.open, confirmBar.close) - confirmBar.low;
  const confirmUpperWick = confirmBar.high - Math.max(confirmBar.open, confirmBar.close);

  const straightToTp = evaluateStraightToTpMomentum({
    direction,
    m1Candles,
    livePrice: quote.mid,
    zReclaimAligned,
  });

  const closedCandleConfirmed =
    !prevOpposingEngulfing &&
    !liveOpposingWickRejection &&
    straightToTp.passed &&
    (isBuy
      ? confirmBar.close > confirmBar.open ||
        prevClosedM1.close > prevClosedM1.open ||
        confirmLowerWick / confirmRange >= 0.42 ||
        prevLowerWick / prevRange >= 0.42
      : confirmBar.close < confirmBar.open ||
        prevClosedM1.close < prevClosedM1.open ||
        confirmUpperWick / confirmRange >= 0.42 ||
        prevUpperWick / prevRange >= 0.42);

  // Require real volume participation + directional order flow OR a verified liquidity sweep / 2-sigma reclaim
  const orderFlowConfirm =
    !liveOpposingWickRejection &&
    (isBuy
      ? (orderFlowDeltaPct >= 4 && volumeSurgeRatio >= 0.65 && confirmBar.close >= confirmBar.open) ||
        (orderFlowDeltaPct >= 2 && emaRibbonAligned && m5Trend === 'BULLISH' && confirmBar.close >= confirmBar.open) ||
        m1SweepSignal === 'BULLISH_SWEEP' ||
        zReclaimAligned
      : (orderFlowDeltaPct <= -4 && volumeSurgeRatio >= 0.65 && confirmBar.close <= confirmBar.open) ||
        (orderFlowDeltaPct <= -2 && emaRibbonAligned && m5Trend === 'BEARISH' && confirmBar.close <= confirmBar.open) ||
        m1SweepSignal === 'BEARISH_SWEEP' ||
        zReclaimAligned);

  const requiredNetRR = Math.max(0.70, Math.min(0.76, dynamicMinNetRR - 0.50));
  const runwayClear = clearRunwayR >= 0.95 && netRR >= requiredNetRR && firstPassageTpProb >= 0.54;

  // L2 Order-Book Depth Opposing Liquidity Wall Filter (blocks firing into heavy resting opposing walls)
  const l2Fresh = Boolean(
    orderBookDepth && orderBookDepth.isLive && Date.now() - orderBookDepth.updatedAt <= 5000
  );
  const l2OpposingWallBlocked = Boolean(
    l2Fresh &&
      orderBookDepth &&
      ((isBuy && orderBookDepth.imbalancePct <= -35) || (!isBuy && orderBookDepth.imbalancePct >= 35))
  );
  const l2Measured = l2Fresh && orderBookDepth
    ? `L2 Imb ${orderBookDepth.imbalancePct >= 0 ? '+' : ''}${orderBookDepth.imbalancePct.toFixed(0)}%${l2OpposingWallBlocked ? ' · WALL' : ' · CLEAR'}`
    : 'L2 Depth Syncing';

  const integrityPassed = integrityReport.isClean && integrityReport.tickAgeMs <= 5000 && coordAudit.valid;
  const nonChopVerified = !isDojiChop && !apex.isChopBlocked;

  const checks: M1ScalpConfluenceCheck[] = [
    {
      id: 'INTEGRITY_SHIELD',
      label: 'Data & Manipulation Shield',
      passed: integrityPassed,
      measured: integrityPassed
        ? `Clean (${integrityReport.integrityScore}%) · p90 $${apex.p90RangeUsd.toFixed(2)}`
        : integrityReport.manipulationDetected
          ? 'MANIPULATION BLOCKED'
          : coordAudit.valid
            ? 'BAD DATA BLOCKED'
            : 'COORD BLOCKED',
    },
    {
      id: 'FEED_SPREAD',
      label: 'Live Feed & Spread Efficiency',
      passed: feedOk,
      measured: `$${spread.toFixed(2)} (${spreadToAtrPercent.toFixed(0)}% ATR)${macroBlackoutActive ? ' NEWS' : ''}`,
    },
    {
      id: 'HTF_M15_M5_BIAS',
      label: 'HTF / M15 / M5 / M1 Alignment',
      passed: htfAndM15Aligned,
      measured: crossBrokerCounterTrendBlocked
        ? `Spot Drift Block (${opposingSpotDriftCount} feeds opposing)`
        : `H1 ${htfBias} · M15 ${m15Trend} · M5 ${m5Trend} · M1 ${m1Trend}`,
    },
    {
      id: 'M1_EMA_VWAP',
      label: 'M1 EMA9/21 & VWAP',
      passed: emaRibbonAligned && vwapAligned,
      measured: `EMA9 $${m1Ema9.toFixed(2)} / 21 $${m1Ema21.toFixed(2)}`,
    },
    {
      id: 'LIQUIDITY_ZONE',
      label: 'Institutional Zone & Apex Regime',
      passed: hasVerifiedInstitutionalZone && nearEntryZone && nonChopVerified,
      measured: apex.isChopBlocked
        ? `CHOP BLOCKED (CHOP ${apex.chop14}, ER ${apex.er12.toFixed(2)})`
        : !hasVerifiedInstitutionalZone
          ? 'No OB/FVG/Sweep/2σ Zone'
          : `Dist $${distToZonePts.toFixed(2)}${zReclaimAligned ? ' · 2σ RECLAIM' : ''}${isDojiChop ? ' · CHOP' : ''}`,
    },
    {
      id: 'CLOSED_CANDLE_CONFIRM',
      label: 'Straight-to-TP & Closed-Bar Confirm',
      passed: closedCandleConfirmed,
      measured: prevOpposingEngulfing
        ? 'Opposing Engulfing'
        : liveOpposingWickRejection
          ? 'Opposing Wick Rejection'
          : !straightToTp.passed
            ? `CLV ${(straightToTp.clvScore * 100).toFixed(0)}% · ER4 ${straightToTp.er4.toFixed(2)}`
            : closedCandleConfirmed
              ? `Impulse CLV ${(straightToTp.clvScore * 100).toFixed(0)}% · ER4 ${straightToTp.er4.toFixed(2)}`
              : 'Opposing Closed Bar',
    },
    {
      id: 'ORDER_FLOW_SWEEP',
      label: 'M1 Delta / Sweep Trigger',
      passed: orderFlowConfirm,
      measured: `Flow ${orderFlowDeltaPct >= 0 ? '+' : ''}${orderFlowDeltaPct.toFixed(1)}% · Vol ${volumeSurgeRatio.toFixed(2)}x`,
    },
    {
      id: 'NO_CHASE',
      label: 'Anti-Chase RSI & Mean',
      passed: momentumNotExhausted,
      measured: `RSI14 ${m1Rsi14.toFixed(1)} · ${antiChaseDistanceAtr.toFixed(2)}x ATR`,
    },
    {
      id: 'CLEAR_TP1_RUNWAY',
      label: 'First-Passage TP1 & Runway',
      passed: runwayClear,
      measured: `P(TP1) ${(firstPassageTpProb * 100).toFixed(0)}% · Runway ${clearRunwayR.toFixed(2)}R · Net ${netRR.toFixed(2)}R`,
    },
    {
      id: 'L2_DEPTH_WALL',
      label: 'L2 Order-Book Liquidity Filter',
      passed: !l2OpposingWallBlocked,
      measured: l2Measured,
    },
  ];

  const checksPassed = checks.filter(c => c.passed).length;

  // Weighted institutional confluence score (0-100)
  let score = 0;
  if (integrityPassed) score += 12;
  if (feedOk) score += 10;
  if (htfAndM15Aligned) score += 20;
  if (emaRibbonAligned) score += 10;
  if (vwapAligned) score += 6;
  if (primaryZone) score += 8;
  else if (emaRibbonAligned && vwapAligned) score += 6;
  if (nearEntryZone && !isDojiChop) score += 8;
  if (closedCandleConfirmed) score += 10;
  if (orderFlowConfirm) score += 10;
  if (momentumNotExhausted) score += 4;
  if (runwayClear) score += 6;
  if (isBuy && m1SweepSignal === 'BULLISH_SWEEP') score += 6;
  if (!isBuy && m1SweepSignal === 'BEARISH_SWEEP') score += 6;
  if (l2OpposingWallBlocked) score -= 28;
  if (!integrityPassed) score = Math.min(score, 25);
  const confluenceScore = Math.min(99, Math.max(5, Math.round(score)));

  // STRICT 10/10 CONFIRMATION GATE:
  // Only TRIGGERED_LIVE when ALL 10/10 confirmation stages PASS AND confluenceScore >= 78
  let readiness: M1LiveSetupBlueprint['readiness'] = 'BLOCKED';
  let primaryBlocker: string | null = null;

  if (!integrityPassed) {
    primaryBlocker = integrityReport.primaryBlockReason || coordAudit.reason || 'Integrity Shield active';
  } else if (!feedOk) {
    primaryBlocker = macroBlackoutActive
      ? 'Macro News Blackout Active'
      : !rolloverCleared ? 'Rollover liquidity insufficient' : !positionSizeLots ? 'No affordable lot' : 'Spread exceeds absolute or ATR limit, or feed stale';
  } else if (l2OpposingWallBlocked) {
    primaryBlocker = `L2 Order-Book Wall Block: heavy opposing resting cluster (${orderBookDepth?.imbalancePct.toFixed(0)}% imbalance)`;
  } else if (apex.isChopBlocked) {
    primaryBlocker = `Apex Chop Shield: CHOP14=${apex.chop14} & ER12=${apex.er12.toFixed(2)} — whipsaw market blocked`;
  } else if (isDojiChop) {
    primaryBlocker = 'M1 overlapping doji chop — awaiting clean directional displacement';
  } else if (!htfAndM15Aligned) {
    primaryBlocker = `Multi-timeframe mismatch (H1 ${htfBias}, M15 ${m15Trend}, M5 ${m5Trend}) — counter-trend entries blocked`;
  } else if (!closedCandleConfirmed) {
    primaryBlocker = `Awaiting closed M1 ${isBuy ? 'bullish' : 'bearish'} rejection/displacement candle (zero knife-catching)`;
  } else if (!runwayClear) {
    primaryBlocker = `Opposing barrier at $${opposingBarrierPrice?.toFixed(2) ?? 'N/A'} or Net RR ${netRR.toFixed(2)}R < ${requiredNetRR.toFixed(2)}R`;
  } else if (!momentumNotExhausted) {
    primaryBlocker = `Overextended M1 move (RSI ${m1Rsi14.toFixed(1)}, ${antiChaseDistanceAtr.toFixed(2)}x ATR) — wait for pullback`;
  } else if (checksPassed === checks.length && confluenceScore >= 78) {
    readiness = 'TRIGGERED_LIVE';
  } else if (checksPassed >= 8 && confluenceScore >= 70) {
    readiness = 'ARMED_PULLBACK_ZONE';
    const firstFailed = checks.find(c => !c.passed);
    primaryBlocker = firstFailed ? `Awaiting Stage: ${firstFailed.label} (${firstFailed.measured})` : null;
  } else {
    const firstFailed = checks.find(c => !c.passed);
    primaryBlocker = firstFailed ? `${firstFailed.label}: ${firstFailed.measured}` : 'Insufficient 10-stage M1 confluence';
  }

  const qualityGrade: M1LiveSetupBlueprint['qualityGrade'] =
    readiness === 'TRIGGERED_LIVE' && confluenceScore >= 90 && netRR >= 0.95
      ? 'A+'
      : readiness === 'TRIGGERED_LIVE'
        ? 'A'
        : readiness === 'ARMED_PULLBACK_ZONE'
          ? 'B'
          : 'C';

  // Unique institutional zone fingerprint so a traded setup is cleanly purged and never re-entered on the same spent pool
  const zoneBucket = Math.round(((zoneLow + zoneHigh) / 2) * 0.5) / 0.5;
  const setupKey = `M1_${direction}_${zoneName.replace(/\s+/g, '_')}_${zoneBucket.toFixed(1)}`;

  const executionNote =
    readiness === 'TRIGGERED_LIVE'
      ? `GRADE ${qualityGrade} VERIFIED 10/10 M1 ${direction}: Enter @ $${entryPrice.toFixed(2)}, Systematic Anti-Sweep SL @ $${stopLossPrice.toFixed(2)} ($${riskPoints.toFixed(2)} risk), Cascading BE @ 50%-20% of Initial TP1 ($${breakevenTriggerPrice.toFixed(2)} / Entry $${entryPrice.toFixed(2)} last BE), Bank 50% at TP1 $${tp1Price.toFixed(2)} ahead of ${opposingBarrierPrice ? `$${opposingBarrierPrice.toFixed(2)} barrier` : 'open liquidity'}.`
      : `SCANNING (${checksPassed}/${checks.length} stages confirmed · ${primaryBlocker || 'Awaiting full 10/10 verification'}): Setup remains hidden until ALL confirmation stages pass.`;

  return {
    setupKey,
    direction,
    readiness,
    qualityGrade,
    zoneName,
    zoneLow,
    zoneHigh,
    entryPrice,
    stopLossPrice,
    breakevenTriggerPrice,
    tp1Price,
    tp2Price,
    tp3Price,
    opposingBarrierPrice,
    riskPoints,
    tp1RewardPoints: safeTp1Dist,
    netRR,
    clearRunwayR,
    antiChaseDistanceAtr,
    spreadToAtrPercent,
    confluenceScore,
    checksPassed,
    checksTotal: checks.length,
    checks,
    primaryBlocker,
    executionNote,
    positionSizeLots: Number(positionSizeLots.toFixed(2)),
    riskDollars,
  };
}

/**
 * Runs continuous real-time M1 institutional scalping analysis with Data & Manipulation Shield.
 * Strictly returns activeSetup = null unless a single direction passes ALL 10/10 confirmation stages.
 */
export function analyzeLiveM1DualSetups(params: {
  quote: MarketQuote;
  m1Candles: Candle[];
  m5Candles: Candle[];
  m15Candles: Candle[];
  htfBias: HigherTimeframeBias;
  isLiveHydrated: boolean;
  macroBlackoutActive?: boolean;
  riskConfig?: AccountRiskConfig;
  specs?: InstrumentSpecs;
  purgedSetupKeys?: Record<string, number>;
  orderBookDepth?: OrderBookDepthSnapshot | null;
  dynamicMinNetRR?: number;
  allQuotes?: Record<string, TradingViewQuote>;
}): M1DualScalpAnalysis | null {
  const {
    quote,
    m1Candles,
    m5Candles,
    m15Candles,
    htfBias,
    isLiveHydrated,
    macroBlackoutActive = false,
    riskConfig = DEFAULT_RISK_CONFIG,
    specs = DEFAULT_GOLD_SPECS,
    purgedSetupKeys = {},
    orderBookDepth = null,
    dynamicMinNetRR = 1.25,
    allQuotes = {},
  } = params;

  if (!isLiveHydrated || !quote || quote.mid <= 500 || m1Candles.length < 15) {
    return null;
  }

  // Run Real-Time Data, Manipulation & Anti-Hallucination Shield FIRST
  const integrityReport = evaluateMarketIntegrityAndManipulation({
    quote,
    m1Candles,
    m5Candles,
    allQuotes,
    orderBookDepth,
    isLiveHydrated,
    maxAllowedSpreadUSD: riskConfig.maxAllowedSpreadUSD,
  });

  const m1Closes = m1Candles.map(c => c.close);
  const m1Volumes = m1Candles.map(c => c.volume);

  const ema9Arr = calculateEMA(m1Closes, 9);
  const ema21Arr = calculateEMA(m1Closes, Math.min(21, m1Closes.length));
  const atrArr = calculateATR(m1Candles, 14);
  const m5AtrArr = m5Candles.length >= 15 ? calculateATR(m5Candles, 14) : atrArr;
  const rsiArr = calculateRSI(m1Candles, 14);
  const volSmaArr = calculateSMA(m1Volumes, Math.min(20, m1Volumes.length));

  const lastIdx = m1Candles.length - 1;
  const rawM1Atr = atrArr[lastIdx];
  if (!Number.isFinite(rawM1Atr) || rawM1Atr <= 0) {
    return null;
  }
  const m1Ema9 = roundToTick(ema9Arr[lastIdx] || quote.mid);
  const m1Ema21 = roundToTick(ema21Arr[lastIdx] || quote.mid);
  const m1Atr14 = roundToTick(Math.max(0.65, rawM1Atr));
  const rawM5Atr = m5AtrArr[m5AtrArr.length - 1];
  const m5Atr14 = roundToTick(Math.max(1.20, Number.isFinite(rawM5Atr) && rawM5Atr > 0 ? rawM5Atr : m1Atr14 * 2.1));
  const m1Rsi14 = Math.round((rsiArr[lastIdx] || 50) * 10) / 10;
  const volAvg = volSmaArr.length > 0 ? volSmaArr[volSmaArr.length - 1] : Math.max(1, m1Volumes[lastIdx]);
  const m1VolumeSurgeRatio = volAvg > 0 ? Number((m1Volumes[lastIdx] / volAvg).toFixed(2)) : 1;

  const sessionVwap = computeSessionVwap(m5Candles.length >= 10 ? m5Candles : m1Candles);
  const m1OrderFlowDeltaPct = computeM1OrderFlowDeltaPct(m1Candles);
  const m1SweepSignal = detectM1LiquiditySweep(m1Candles);

  const m1Struct = analyzeMarketStructure(m1Candles);
  const m5Struct = analyzeMarketStructure(m5Candles.length >= 10 ? m5Candles : m1Candles);
  const m15Struct = analyzeMarketStructure(m15Candles.length >= 12 ? m15Candles : m5Candles);

  // Detect M1 overlapping doji chop on latest 3 bars
  const lastThree = m1Candles.slice(-3);
  const avgRange = lastThree.reduce((s, c) => s + (c.high - c.low), 0) / lastThree.length;
  const avgBody = lastThree.reduce((s, c) => s + Math.abs(c.close - c.open), 0) / lastThree.length;
  const isDojiChop = avgRange > 0 && avgBody / avgRange < 0.22;

  // Combine verified M1 & M5 institutional zones (Order Blocks, FVGs, Liquidity Sweeps)
  const m1Swings = findSwingPoints(m1Candles, 2, 2);
  const zones: PriceZone[] = [
    ...detectOrderBlocks(m1Candles, atrArr),
    ...detectFairValueGaps(m1Candles, 0.12),
    ...detectLiquiditySweepZones(m1Candles, m1Swings),
    ...(m5Candles.length >= 15 ? detectOrderBlocks(m5Candles, calculateATR(m5Candles, 14)) : []),
    ...(m5Candles.length >= 15 ? detectFairValueGaps(m5Candles, 0.20) : []),
  ];

  const buySetup = buildDirectionalM1Blueprint({
    direction: 'BUY',
    quote,
    m1Candles,
    m5Candles,
    m15Candles,
    htfBias,
    m1Trend: m1Struct.trend,
    m5Trend: m5Struct.trend,
    m15Trend: m15Struct.trend,
    m1Ema9,
    m1Ema21,
    m1Atr14,
    m5Atr14,
    m1Rsi14,
    sessionVwap,
    volumeSurgeRatio: m1VolumeSurgeRatio,
    orderFlowDeltaPct: m1OrderFlowDeltaPct,
    m1SweepSignal,
    zones,
    isDojiChop,
    macroBlackoutActive,
    riskConfig,
    specs,
    orderBookDepth,
    dynamicMinNetRR,
    integrityReport,
    allQuotes,
  });

  const sellSetup = buildDirectionalM1Blueprint({
    direction: 'SELL',
    quote,
    m1Candles,
    m5Candles,
    m15Candles,
    htfBias,
    m1Trend: m1Struct.trend,
    m5Trend: m5Struct.trend,
    m15Trend: m15Struct.trend,
    m1Ema9,
    m1Ema21,
    m1Atr14,
    m5Atr14,
    m1Rsi14,
    sessionVwap,
    volumeSurgeRatio: m1VolumeSurgeRatio,
    orderFlowDeltaPct: m1OrderFlowDeltaPct,
    m1SweepSignal,
    zones,
    isDojiChop,
    macroBlackoutActive,
    riskConfig,
    specs,
    orderBookDepth,
    dynamicMinNetRR,
    integrityReport,
    allQuotes,
  });

  let dominantDirection: 'BUY' | 'SELL' | 'NEUTRAL' = 'NEUTRAL';
  if (buySetup.readiness === 'TRIGGERED_LIVE' && sellSetup.readiness !== 'TRIGGERED_LIVE') {
    dominantDirection = 'BUY';
  } else if (sellSetup.readiness === 'TRIGGERED_LIVE' && buySetup.readiness !== 'TRIGGERED_LIVE') {
    dominantDirection = 'SELL';
  } else if (buySetup.confluenceScore >= sellSetup.confluenceScore + 8) {
    dominantDirection = 'BUY';
  } else if (sellSetup.confluenceScore >= buySetup.confluenceScore + 8) {
    dominantDirection = 'SELL';
  }

  // Post-Trade Setup Purge Filter (5-minute zone cooldown so a traded liquidity zone is immediately purged & never re-shown)
  const now = Date.now();
  const PURGE_COOLDOWN_MS = 5 * 60 * 1000;
  const isPurged = (bp: M1LiveSetupBlueprint) => {
    const purgedAt = purgedSetupKeys[bp.setupKey];
    return typeof purgedAt === 'number' && now - purgedAt < PURGE_COOLDOWN_MS;
  };

  // STRICT CONFIRMATION-ONLY DISPLAY:
  // ONLY promote a setup to activeSetup when readiness === 'TRIGGERED_LIVE' (ALL 10/10 checks PASSED!).
  // Unconfirmed ARMED_PULLBACK_ZONE or BLOCKED setups NEVER appear as active trade signals.
  let candidateActive: M1LiveSetupBlueprint | null = null;
  if (buySetup.readiness === 'TRIGGERED_LIVE' && sellSetup.readiness === 'TRIGGERED_LIVE') {
    candidateActive = buySetup.confluenceScore >= sellSetup.confluenceScore ? buySetup : sellSetup;
  } else if (buySetup.readiness === 'TRIGGERED_LIVE') {
    candidateActive = buySetup;
  } else if (sellSetup.readiness === 'TRIGGERED_LIVE') {
    candidateActive = sellSetup;
  }

  const isActiveSetupPurged = Boolean(candidateActive && isPurged(candidateActive));
  const activeSetup = isActiveSetupPurged ? null : candidateActive;

  const hiddenInactiveDirection: 'BUY' | 'SELL' | 'BOTH' =
    activeSetup?.direction === 'BUY'
      ? 'SELL'
      : activeSetup?.direction === 'SELL'
        ? 'BUY'
        : 'BOTH';

  // Overall live market edge environment score (0-100)
  const spreadHealth = quote.spread <= 0.25 ? 24 : quote.spread <= 0.35 ? 16 : 4;
  const volatilityHealth = m1Atr14 >= 0.85 && m1Atr14 <= 4.5 ? 20 : 10;
  const nonChopHealth = isDojiChop ? 0 : 18;
  const integrityHealth = integrityReport.isClean ? 18 : 0;
  const alignmentHealth =
    (htfBias === 'BULLISH' && m5Struct.trend === 'BULLISH' && m15Struct.trend !== 'BEARISH') ||
    (htfBias === 'BEARISH' && m5Struct.trend === 'BEARISH' && m15Struct.trend !== 'BULLISH')
      ? 20
      : htfBias !== 'NEUTRAL'
        ? 10
        : 4;
  const edgeScore = Math.min(99, Math.max(5, spreadHealth + volatilityHealth + nonChopHealth + integrityHealth + alignmentHealth));

  let scannerStatusHeadline = 'LIVE 10-STAGE SCANNER ACTIVE — ONLY FULLY VERIFIED SETUPS DISPLAY';
  let scannerStandbyReason =
    'Continuously auditing M1, M5, M15, H1 structure, L2 order-book depth, and Anti-Manipulation Shield. No setup is displayed until all 10/10 stages pass.';

  if (!integrityReport.isClean) {
    scannerStatusHeadline = integrityReport.manipulationDetected
      ? 'MANIPULATION / STOP-HUNT SHIELD ACTIVE — ENTRIES BLOCKED'
      : 'DATA INTEGRITY SHIELD ACTIVE — BAD OR STALE DATA BLOCKED';
    scannerStandbyReason = integrityReport.primaryBlockReason || scannerStandbyReason;
  } else if (isActiveSetupPurged && candidateActive) {
    scannerStatusHeadline = `TRADED ${candidateActive.direction} SETUP PURGED — SCANNING FOR NEXT FRESH ZONE`;
    scannerStandbyReason = `Previous ${candidateActive.direction} zone (${candidateActive.zoneName} near $${candidateActive.entryPrice.toFixed(2)}) has been purged post-trade. Scanning fresh live liquidity structure for the next 10/10 Grade-A setup.`;
  } else if (activeSetup) {
    scannerStatusHeadline = `VERIFIED 10/10 ACTIVE M1 ${activeSetup.direction} SCALP (GRADE ${activeSetup.qualityGrade})`;
    scannerStandbyReason = activeSetup.executionNote;
  } else {
    const strongerSide = buySetup.confluenceScore >= sellSetup.confluenceScore ? buySetup : sellSetup;
    scannerStatusHeadline = `STANDBY — ${strongerSide.direction} CANDIDATE ${strongerSide.checksPassed}/${strongerSide.checksTotal} STAGES (HIDDEN UNTIL 10/10)`;
    scannerStandbyReason =
      strongerSide.primaryBlocker ||
      `Monitoring live $${quote.mid.toFixed(2)} spot price. Holding strict NO TRADE until all 10/10 multi-timeframe, closed-candle, and integrity gates confirm.`;
  }

  return {
    timestamp: now,
    liveMid: quote.mid,
    spread: quote.spread,
    m1Ema9,
    m1Ema21,
    m1Atr14,
    m1Rsi14,
    sessionVwap,
    m1VolumeSurgeRatio,
    m1OrderFlowDeltaPct,
    m1SweepSignal,
    m1Trend: m1Struct.trend,
    m5Trend: m5Struct.trend,
    htfBias,
    dominantDirection,
    edgeScore,
    activeSetup,
    hiddenInactiveDirection,
    isActiveSetupPurged,
    scannerStatusHeadline,
    scannerStandbyReason,
    buySetup,
    sellSetup,
    integrityReport,
  };
}
