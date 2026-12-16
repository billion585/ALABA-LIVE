/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * ZACKS XAUUSD DETERMINISTIC MATHEMATICAL INDICATOR ENGINE
 * Pure mathematical calculations with strict NaN/Infinity defense and zero lookahead bias.
 */

import {
  Candle,
  LiveMarketPulse,
  MarketStructure,
  OrderBookDepthSnapshot,
  PriceZone,
  SwingPoint,
  TechnicalIndicators,
} from '../types/trading';

/**
 * Rounds any raw calculated price strictly to the instrument's verified tick size (e.g. 0.01 for XAUUSD).
 * Prevents non-executable fractional quote coordinates.
 */
export function roundToTick(value: number, tickSize: number = 0.01): number {
  if (isNaN(value) || !isFinite(value) || tickSize <= 0) {
    throw new Error(`Invalid numerical input to roundToTick: value=${value}, tickSize=${tickSize}`);
  }
  const factor = 1 / tickSize;
  return Math.round(value * factor) / factor;
}

/**
 * Calculates Simple Moving Average
 */
export function calculateSMA(values: number[], period: number): number[] {
  if (values.length < period || period <= 0) return [];
  const sma: number[] = [];
  let sum = 0;
  for (let i = 0; i < period; i++) {
    sum += values[i];
  }
  sma.push(sum / period);

  for (let i = period; i < values.length; i++) {
    sum += values[i] - values[i - period];
    sma.push(sum / period);
  }
  return sma;
}

/**
 * Calculates Exponential Moving Average (EMA)
 */
export function calculateEMA(values: number[], period: number): number[] {
  if (values.length < period || period <= 0) return [];
  const ema: number[] = new Array(values.length).fill(0);
  const k = 2 / (period + 1);

  // Initialize with SMA
  let initialSum = 0;
  for (let i = 0; i < period; i++) {
    initialSum += values[i];
  }
  ema[period - 1] = initialSum / period;

  // Calculate EMA series
  for (let i = period; i < values.length; i++) {
    ema[i] = values[i] * k + ema[i - 1] * (1 - k);
  }
  return ema;
}

/**
 * Calculates Average True Range (ATR) with Wilders Smoothing
 */
export function calculateATR(candles: Candle[], period: number = 14): number[] {
  if (candles.length < period + 1) return [];
  const trueRanges: number[] = [];

  for (let i = 1; i < candles.length; i++) {
    const current = candles[i];
    const prev = candles[i - 1];
    const tr = Math.max(
      current.high - current.low,
      Math.abs(current.high - prev.close),
      Math.abs(current.low - prev.close)
    );
    trueRanges.push(tr);
  }

  // Initial ATR is simple average of first 'period' true ranges
  const atr: number[] = new Array(candles.length).fill(0);
  let firstAtrSum = 0;
  for (let i = 0; i < period; i++) {
    firstAtrSum += trueRanges[i];
  }
  let prevAtr = firstAtrSum / period;
  atr[period] = prevAtr;

  // Wilder's smoothing
  for (let i = period; i < trueRanges.length; i++) {
    const currentTr = trueRanges[i];
    const currentAtr = (prevAtr * (period - 1) + currentTr) / period;
    atr[i + 1] = currentAtr;
    prevAtr = currentAtr;
  }

  return atr;
}

/**
 * Calculates Relative Strength Index (RSI) with Wilder's RMA
 */
export function calculateRSI(candles: Candle[], period: number = 14): number[] {
  if (candles.length < period + 1) return [];
  const rsi: number[] = new Array(candles.length).fill(50);

  const gains: number[] = [];
  const losses: number[] = [];

  for (let i = 1; i < candles.length; i++) {
    const diff = candles[i].close - candles[i - 1].close;
    gains.push(diff > 0 ? diff : 0);
    losses.push(diff < 0 ? Math.abs(diff) : 0);
  }

  let avgGain = gains.slice(0, period).reduce((a, b) => a + b, 0) / period;
  let avgLoss = losses.slice(0, period).reduce((a, b) => a + b, 0) / period;

  if (avgLoss === 0) {
    rsi[period] = 100;
  } else {
    const rs = avgGain / avgLoss;
    rsi[period] = 100 - (100 / (1 + rs));
  }

  for (let i = period; i < gains.length; i++) {
    avgGain = (avgGain * (period - 1) + gains[i]) / period;
    avgLoss = (avgLoss * (period - 1) + losses[i]) / period;

    if (avgLoss === 0) {
      rsi[i + 1] = 100;
    } else {
      const rs = avgGain / avgLoss;
      rsi[i + 1] = 100 - (100 / (1 + rs));
    }
  }

  return rsi;
}

/**
 * Identifies confirmed swing points (pivots) with configurable lookback/lookforward
 * Note: To prevent repainting, rightBars must strictly represent already-closed bars in historical analysis.
 */
export function findSwingPoints(
  candles: Candle[],
  leftBars: number = 3,
  rightBars: number = 3
): SwingPoint[] {
  const points: SwingPoint[] = [];
  if (candles.length < leftBars + rightBars + 1) return points;

  // We loop only up to length - rightBars so the swing point is confirmed by closed right bars
  for (let i = leftBars; i < candles.length - rightBars; i++) {
    const currentHigh = candles[i].high;
    const currentLow = candles[i].low;

    let isSwingHigh = true;
    let isSwingLow = true;

    for (let j = i - leftBars; j <= i + rightBars; j++) {
      if (j === i) continue;
      // Tie-break equal highs/lows to the rightmost pivot bar so double tops/bottoms are not silently dropped
      if (j < i ? candles[j].high > currentHigh : candles[j].high >= currentHigh) isSwingHigh = false;
      if (j < i ? candles[j].low < currentLow : candles[j].low <= currentLow) isSwingLow = false;
    }

    if (isSwingHigh) {
      points.push({
        index: i,
        timestamp: candles[i].timestamp,
        price: currentHigh,
        type: 'SWING_HIGH',
      });
    }
    if (isSwingLow) {
      points.push({
        index: i,
        timestamp: candles[i].timestamp,
        price: currentLow,
        type: 'SWING_LOW',
      });
    }
  }

  return points;
}

/**
 * Analyzes market structure: Higher Highs, Higher Lows, Lower Highs, Lower Lows,
 * Break of Structure (BOS), and Change of Character (CHoCH) using recent pivots.
 */
export function analyzeMarketStructure(candles: Candle[]): MarketStructure {
  if (!candles || candles.length === 0) {
    return {
      trend: 'SIDEWAYS',
      recentSwingHigh: null,
      recentSwingLow: null,
      lastBOSPrice: null,
      lastBOSTimestamp: null,
      isBOSConfirmed: false,
      isCHoCHConfirmed: false,
      higherHighCount: 0,
      lowerLowCount: 0,
    };
  }

  const swingPoints = findSwingPoints(candles, 3, 2);
  const swingHighs = swingPoints.filter(p => p.type === 'SWING_HIGH');
  const swingLows = swingPoints.filter(p => p.type === 'SWING_LOW');

  // Focus on recent structural pivots (last 4 highs & 4 lows) so stale older sessions do not mask trend shifts
  const recentHighs = swingHighs.slice(-4);
  const recentLows = swingLows.slice(-4);

  let higherHighCount = 0;
  let lowerHighCount = 0;
  for (let i = 1; i < recentHighs.length; i++) {
    if (recentHighs[i].price > recentHighs[i - 1].price) higherHighCount++;
    else if (recentHighs[i].price < recentHighs[i - 1].price) lowerHighCount++;
  }

  let higherLowCount = 0;
  let lowerLowCount = 0;
  for (let i = 1; i < recentLows.length; i++) {
    if (recentLows[i].price > recentLows[i - 1].price) higherLowCount++;
    else if (recentLows[i].price < recentLows[i - 1].price) lowerLowCount++;
  }

  const recentSwingHigh = swingHighs.length > 0 ? swingHighs[swingHighs.length - 1].price : null;
  const recentSwingLow = swingLows.length > 0 ? swingLows[swingLows.length - 1].price : null;

  const lastBar = candles[candles.length - 1];
  const currentClose = lastBar.close;
  const lastRange = Math.max(0.05, lastBar.high - lastBar.low);
  const lastUpperWickRatio = (lastBar.high - Math.max(lastBar.open, lastBar.close)) / lastRange;
  const lastLowerWickRatio = (Math.min(lastBar.open, lastBar.close) - lastBar.low) / lastRange;

  let trend: 'BULLISH' | 'BEARISH' | 'SIDEWAYS' = 'SIDEWAYS';
  let isBOSConfirmed = false;
  let isCHoCHConfirmed = false;
  let lastBOSPrice: number | null = null;
  let lastBOSTimestamp: number | null = null;

  // Guard against stop-hunt rejection wicks flipping BOS at exact liquidity tops/bottoms
  const cleanBullishBreak =
    recentSwingHigh !== null &&
    currentClose > recentSwingHigh &&
    lastBar.close >= lastBar.open &&
    lastUpperWickRatio < 0.45;
  const cleanBearishBreak =
    recentSwingLow !== null &&
    currentClose < recentSwingLow &&
    lastBar.close <= lastBar.open &&
    lastLowerWickRatio < 0.45;

  if (cleanBullishBreak) {
    trend = 'BULLISH';
    isBOSConfirmed = true;
    lastBOSPrice = recentSwingHigh;
    lastBOSTimestamp = lastBar.timestamp;
  } else if (cleanBearishBreak) {
    trend = 'BEARISH';
    isBOSConfirmed = true;
    lastBOSPrice = recentSwingLow;
    lastBOSTimestamp = lastBar.timestamp;
  } else {
    // Evaluate combined recent HH+HL vs LH+LL progression for accurate pullback trend detection
    const bullishSwings = higherHighCount + higherLowCount;
    const bearishSwings = lowerLowCount + lowerHighCount;
    if (bullishSwings > bearishSwings) trend = 'BULLISH';
    else if (bearishSwings > bullishSwings) trend = 'BEARISH';
    else if (candles.length >= 15) {
      // Smooth-trend fallback when <2 opposing 5-bar swing fractals have formed (common during steady impulsive runs):
      // Require aligned EMA5/EMA(min(18,len)) + sustained net displacement >= 1.5x ATR with no opposing stop-hunt wick trap.
      const closes = candles.map(c => c.close);
      const emaFastArr = calculateEMA(closes, 5);
      const emaSlowArr = calculateEMA(closes, Math.min(18, closes.length));
      const atrArr = calculateATR(candles, Math.min(14, candles.length - 1));
      const emaFast = emaFastArr.length > 0 ? emaFastArr[emaFastArr.length - 1] : currentClose;
      const emaSlow = emaSlowArr.length > 0 ? emaSlowArr[emaSlowArr.length - 1] : currentClose;
      const atrVal = Math.max(0.25, atrArr.length > 0 ? atrArr[atrArr.length - 1] : 0.8);
      const anchorClose = candles[Math.max(0, candles.length - 12)].close;
      const netDisp = currentClose - anchorClose;
      const minDisp = Math.max(1.2, atrVal * 1.5);
      if (
        emaFast > emaSlow &&
        currentClose > emaSlow &&
        netDisp >= minDisp &&
        !(lastBar.close < lastBar.open && lastUpperWickRatio >= 0.55)
      ) {
        trend = 'BULLISH';
      } else if (
        emaFast < emaSlow &&
        currentClose < emaSlow &&
        netDisp <= -minDisp &&
        !(lastBar.close > lastBar.open && lastLowerWickRatio >= 0.55)
      ) {
        trend = 'BEARISH';
      } else {
        trend = 'SIDEWAYS';
      }
    } else {
      trend = 'SIDEWAYS';
    }
  }

  // Detect Change of Character (reversal against previous trend)
  if (swingHighs.length >= 2 && swingLows.length >= 2) {
    const lastHigh = swingHighs[swingHighs.length - 1].price;
    const prevHigh = swingHighs[swingHighs.length - 2].price;
    const lastLow = swingLows[swingLows.length - 1].price;
    const prevLow = swingLows[swingLows.length - 2].price;

    if ((prevHigh < lastHigh && prevLow > lastLow) || (prevHigh > lastHigh && prevLow < lastLow)) {
      isCHoCHConfirmed = true;
    }
  }

  return {
    trend,
    recentSwingHigh,
    recentSwingLow,
    lastBOSPrice,
    lastBOSTimestamp,
    isBOSConfirmed,
    isCHoCHConfirmed,
    higherHighCount,
    lowerLowCount,
  };
}

/**
 * Detects Institutional Fair Value Gaps (FVG)
 * A Bullish FVG occurs when Bar 1 High < Bar 3 Low (leaving an unfilled imbalance gap)
 * A Bearish FVG occurs when Bar 1 Low > Bar 3 High
 */
/**
 * Detects Institutional Fair Value Gaps (FVG)
 * A Bullish FVG occurs when Bar 1 High < Bar 3 Low (leaving an unfilled imbalance gap)
 * A Bearish FVG occurs when Bar 1 Low > Bar 3 High
 */
export function detectFairValueGaps(candles: Candle[], minGapSizeUSD: number = 0.20): PriceZone[] {
  const zones: PriceZone[] = [];
  if (candles.length < 3) return zones;

  for (let i = 2; i < candles.length; i++) {
    const bar1 = candles[i - 2];
    const bar2 = candles[i - 1]; // Displacement candle
    const bar3 = candles[i];

    // Bullish FVG
    if (bar3.low > bar1.high && (bar3.low - bar1.high) >= minGapSizeUSD) {
      const gapLow = roundToTick(bar1.high);
      const gapHigh = roundToTick(bar3.low);

      // Check if subsequent bars have mitigated it
      let isMitigated = false;
      let isTested = false;
      for (let k = i + 1; k < candles.length; k++) {
        if (candles[k].low <= gapHigh) isTested = true;
        if (candles[k].low <= gapLow) {
          isMitigated = true;
          break;
        }
      }

      zones.push({
        id: `FVG_BULL_${bar2.timestamp}`,
        type: 'FAIR_VALUE_GAP',
        direction: 'BULLISH',
        high: gapHigh,
        low: gapLow,
        mid: roundToTick((gapHigh + gapLow) / 2),
        timestamp: bar2.timestamp,
        isMitigated,
        isTested,
      });
    }

    // Bearish FVG
    if (bar1.low > bar3.high && (bar1.low - bar3.high) >= minGapSizeUSD) {
      const gapHigh = roundToTick(bar1.low);
      const gapLow = roundToTick(bar3.high);

      let isMitigated = false;
      let isTested = false;
      for (let k = i + 1; k < candles.length; k++) {
        if (candles[k].high >= gapLow) isTested = true;
        if (candles[k].high >= gapHigh) {
          isMitigated = true;
          break;
        }
      }

      zones.push({
        id: `FVG_BEAR_${bar2.timestamp}`,
        type: 'FAIR_VALUE_GAP',
        direction: 'BEARISH',
        high: gapHigh,
        low: gapLow,
        mid: roundToTick((gapHigh + gapLow) / 2),
        timestamp: bar2.timestamp,
        isMitigated,
        isTested,
      });
    }
  }

  return zones;
}

/**
 * Detects Order Blocks (OB)
 * Bullish Order Block: The last down-candle before a rapid upward displacement candle that broke structure
 * Bearish Order Block: The last up-candle before a rapid downward displacement candle
 */
export function detectOrderBlocks(candles: Candle[], atr: number[]): PriceZone[] {
  const zones: PriceZone[] = [];
  if (candles.length < 4) return zones;

  for (let i = 1; i < candles.length - 1; i++) {
    const currentAtr = Math.max(0.45, atr[i] || 1.5);
    const candle = candles[i];
    const nextCandle = candles[i + 1];
    const nextRange = Math.max(0.05, nextCandle.high - nextCandle.low);

    // Bullish OB candidate: bearish candle followed by genuine high-displacement bullish impulse
    const isBearishCandle = candle.close < candle.open;
    const nextBullishImpulse = nextCandle.close - nextCandle.open;
    const isStrongExpansion =
      nextBullishImpulse >= 0.85 * currentAtr &&
      nextBullishImpulse / nextRange >= 0.52 &&
      nextCandle.close > candle.high;

    if (isBearishCandle && isStrongExpansion) {
      const obHigh = roundToTick(candle.high);
      const obLow = roundToTick(candle.low);

      let isMitigated = false;
      let isTested = false;
      for (let k = i + 2; k < candles.length; k++) {
        if (candles[k].low <= obHigh) isTested = true;
        if (candles[k].close < obLow) {
          isMitigated = true;
          break;
        }
      }

      zones.push({
        id: `OB_BULL_${candle.timestamp}`,
        type: 'ORDER_BLOCK',
        direction: 'BULLISH',
        high: obHigh,
        low: obLow,
        mid: roundToTick((obHigh + obLow) / 2),
        timestamp: candle.timestamp,
        isMitigated,
        isTested,
      });
    }

    // Bearish OB candidate: bullish candle followed by genuine high-displacement bearish impulse
    const isBullishCandle = candle.close > candle.open;
    const nextBearishImpulse = nextCandle.open - nextCandle.close;
    const isStrongDrop =
      nextBearishImpulse >= 0.85 * currentAtr &&
      nextBearishImpulse / nextRange >= 0.52 &&
      nextCandle.close < candle.low;

    if (isBullishCandle && isStrongDrop) {
      const obHigh = roundToTick(candle.high);
      const obLow = roundToTick(candle.low);

      let isMitigated = false;
      let isTested = false;
      for (let k = i + 2; k < candles.length; k++) {
        if (candles[k].high >= obLow) isTested = true;
        if (candles[k].close > obHigh) {
          isMitigated = true;
          break;
        }
      }

      zones.push({
        id: `OB_BEAR_${candle.timestamp}`,
        type: 'ORDER_BLOCK',
        direction: 'BEARISH',
        high: obHigh,
        low: obLow,
        mid: roundToTick((obHigh + obLow) / 2),
        timestamp: candle.timestamp,
        isMitigated,
        isTested,
      });
    }
  }

  return zones;
}

/**
 * Detects confirmed Liquidity Sweep and Swing Retest Zones (Breaker levels)
 */
export function detectLiquiditySweepZones(
  candles: Candle[],
  swingPoints: SwingPoint[]
): PriceZone[] {
  const zones: PriceZone[] = [];
  if (candles.length < 5 || swingPoints.length === 0) return zones;

  for (const sp of swingPoints) {
    if (sp.type === 'SWING_LOW') {
      // Confirm an actual stop-run sweep occurred after the swing low: wick breached below sp.price and closed back above
      let sweepIdx = -1;
      for (let k = sp.index + 1; k < candles.length; k++) {
        if (candles[k].close < sp.price - 0.25) {
          // Clean structural break downward (not a sweep reclaim)
          break;
        }
        if (candles[k].low < sp.price && candles[k].close > sp.price) {
          sweepIdx = k;
          break;
        }
      }
      if (sweepIdx === -1) continue;

      const sweepBar = candles[sweepIdx];
      const zoneHigh = roundToTick(sp.price + 0.35);
      const zoneLow = roundToTick(Math.min(sp.price - 0.20, sweepBar.low));
      let isMitigated = false;
      let isTested = false;
      for (let m = sweepIdx + 1; m < candles.length; m++) {
        if (candles[m].low <= zoneHigh) isTested = true;
        if (candles[m].close < zoneLow) {
          isMitigated = true;
          break;
        }
      }
      zones.push({
        id: `SWEEP_BULL_${sweepBar.timestamp}`,
        type: 'LIQUIDITY_SWEEP',
        direction: 'BULLISH',
        high: zoneHigh,
        low: zoneLow,
        mid: roundToTick((zoneHigh + zoneLow) / 2),
        timestamp: sweepBar.timestamp,
        isMitigated,
        isTested,
      });
    } else if (sp.type === 'SWING_HIGH') {
      // Confirm an actual stop-run sweep occurred after the swing high: wick breached above sp.price and closed back below
      let sweepIdx = -1;
      for (let k = sp.index + 1; k < candles.length; k++) {
        if (candles[k].close > sp.price + 0.25) {
          // Clean structural break upward (not a sweep reclaim)
          break;
        }
        if (candles[k].high > sp.price && candles[k].close < sp.price) {
          sweepIdx = k;
          break;
        }
      }
      if (sweepIdx === -1) continue;

      const sweepBar = candles[sweepIdx];
      const zoneHigh = roundToTick(Math.max(sp.price + 0.20, sweepBar.high));
      const zoneLow = roundToTick(sp.price - 0.35);
      let isMitigated = false;
      let isTested = false;
      for (let m = sweepIdx + 1; m < candles.length; m++) {
        if (candles[m].high >= zoneLow) isTested = true;
        if (candles[m].close > zoneHigh) {
          isMitigated = true;
          break;
        }
      }
      zones.push({
        id: `SWEEP_BEAR_${sweepBar.timestamp}`,
        type: 'LIQUIDITY_SWEEP',
        direction: 'BEARISH',
        high: zoneHigh,
        low: zoneLow,
        mid: roundToTick((zoneHigh + zoneLow) / 2),
        timestamp: sweepBar.timestamp,
        isMitigated,
        isTested,
      });
    }
  }

  return zones;
}

/**
 * Computes latest full technical indicators snapshot from candle history
 */
export function computeTechnicalIndicators(candles: Candle[]): TechnicalIndicators {
  if (candles.length === 0) {
    return { ema20: 0, ema50: 0, ema200: 0, atr14: 0, rsi14: 50, volume20SMA: 0 };
  }

  const closes = candles.map(c => c.close);
  const volumes = candles.map(c => c.volume);

  const ema20Arr = calculateEMA(closes, Math.min(20, closes.length));
  const ema50Arr = calculateEMA(closes, Math.min(50, closes.length));
  const ema200Arr = calculateEMA(closes, Math.min(200, closes.length));
  const atrArr = calculateATR(candles, 14);
  const rsiArr = calculateRSI(candles, 14);
  const volSmaArr = calculateSMA(volumes, Math.min(20, volumes.length));

  const lastIdx = candles.length - 1;

  return {
    ema20: ema20Arr.length > 0 ? roundToTick(ema20Arr[lastIdx]) : closes[lastIdx],
    ema50: ema50Arr.length > 0 ? roundToTick(ema50Arr[lastIdx]) : closes[lastIdx],
    ema200: ema200Arr.length > 0 ? roundToTick(ema200Arr[lastIdx]) : closes[lastIdx],
    atr14: atrArr.length > 0 ? roundToTick(atrArr[lastIdx]) : 2.0,
    rsi14: rsiArr.length > 0 ? Math.round(rsiArr[lastIdx] * 10) / 10 : 50,
    volume20SMA: volSmaArr.length > 0 ? Math.round(volSmaArr[volSmaArr.length - 1]) : volumes[lastIdx],
  };
}

/**
 * Computes a live, continuously updating multi-timeframe + order-book market pulse [-1.00, +1.00].
 * Replaces static/frozen daily TradingView scanner ratings with real-time M1/M5/L2 order-flow truth.
 */
export function computeLiveMarketPulse(params: {
  m1Candles: Candle[];
  m5Candles: Candle[];
  liveMid: number;
  orderBookDepth?: OrderBookDepthSnapshot | null;
}): LiveMarketPulse {
  const { m1Candles, m5Candles, liveMid, orderBookDepth } = params;
  const now = Date.now();

  if (!m1Candles || m1Candles.length < 10 || liveMid <= 500) {
    return {
      score: 0,
      label: 'NEUTRAL',
      m1SlopeScore: 0,
      rsiScore: 0,
      orderFlowScore: 0,
      orderBookScore: 0,
      m5StructureScore: 0,
      updatedAt: now,
      summary: 'Awaiting live M1 candle hydration',
    };
  }

  const closes = m1Candles.map((c) => c.close);
  const ema9Arr = calculateEMA(closes, 9);
  const ema21Arr = calculateEMA(closes, Math.min(21, closes.length));
  const atrArr = calculateATR(m1Candles, 14);
  const rsiArr = calculateRSI(m1Candles, 14);

  const lastIdx = closes.length - 1;
  const ema9 = ema9Arr[lastIdx] || liveMid;
  const ema21 = ema21Arr[lastIdx] || liveMid;
  const atr = Math.max(0.55, atrArr[lastIdx] || 1.1);
  const rsi = rsiArr[lastIdx] || 50;

  // 1. M1 EMA9/21 separation + live price position relative to EMA9 (-1..+1)
  const emaSpreadNorm = Math.max(-1, Math.min(1, ((ema9 - ema21) / (atr * 0.9)) * 0.7 + ((liveMid - ema9) / (atr * 0.9)) * 0.3));

  // 2. Live M1 RSI momentum centered at 50 (-1..+1)
  const rsiScore = Math.max(-1, Math.min(1, (rsi - 50) / 22));

  // 3. Recent 6-bar M1 signed candle order-flow pressure (-1..+1)
  const recent6 = m1Candles.slice(-6);
  let buyPressure = 0;
  let totalPressure = 0;
  for (const c of recent6) {
    const range = Math.max(0.05, c.high - c.low);
    const vol = Math.max(1, c.volume);
    const frac = Math.max(0, Math.min(1, (c.close - c.low) / range));
    buyPressure += (frac - 0.5) * 2 * vol;
    totalPressure += vol;
  }
  const orderFlowScore = totalPressure > 0 ? Math.max(-1, Math.min(1, buyPressure / totalPressure)) : 0;

  // 4. Live L2 order-book depth imbalance (-1..+1)
  const orderBookScore =
    orderBookDepth && orderBookDepth.isLive
      ? Math.max(-1, Math.min(1, orderBookDepth.imbalancePct / 65))
      : 0;

  // 5. M5 structure bias (-1..+1)
  const m5Struct = analyzeMarketStructure(m5Candles.length >= 10 ? m5Candles : m1Candles);
  const m5StructureScore = m5Struct.trend === 'BULLISH' ? 0.85 : m5Struct.trend === 'BEARISH' ? -0.85 : 0;

  const hasLiveDepth = Boolean(orderBookDepth && orderBookDepth.isLive);
  const composite = hasLiveDepth
    ? emaSpreadNorm * 0.28 + rsiScore * 0.18 + orderFlowScore * 0.24 + orderBookScore * 0.15 + m5StructureScore * 0.15
    : emaSpreadNorm * 0.32 + rsiScore * 0.20 + orderFlowScore * 0.28 + m5StructureScore * 0.20;

  const score = Number(Math.max(-1, Math.min(1, composite)).toFixed(2));
  let label: LiveMarketPulse['label'] = 'NEUTRAL';
  if (score >= 0.48) label = 'STRONG BUY';
  else if (score >= 0.15) label = 'BUY';
  else if (score <= -0.48) label = 'STRONG SELL';
  else if (score <= -0.15) label = 'SELL';

  return {
    score,
    label,
    m1SlopeScore: Number(emaSpreadNorm.toFixed(2)),
    rsiScore: Number(rsiScore.toFixed(2)),
    orderFlowScore: Number(orderFlowScore.toFixed(2)),
    orderBookScore: Number(orderBookScore.toFixed(2)),
    m5StructureScore: Number(m5StructureScore.toFixed(2)),
    updatedAt: now,
    summary: `Live M1 EMA ${emaSpreadNorm >= 0 ? '+' : ''}${emaSpreadNorm.toFixed(2)} · Flow ${orderFlowScore >= 0 ? '+' : ''}${orderFlowScore.toFixed(2)} · M5 ${m5Struct.trend}${hasLiveDepth ? ` · L2 ${orderBookDepth!.imbalancePct >= 0 ? '+' : ''}${orderBookDepth!.imbalancePct.toFixed(0)}%` : ''}`,
  };
}

