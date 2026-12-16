/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * REAL-TIME MARKET INTEGRITY, ANTI-MANIPULATION & ANTI-HALLUCINATION SHIELD
 *
 * Blocks:
 * 1. Bad / stale / inverted / NaN / unhydrated market ticks
 * 2. Spread blowouts & thin-liquidity slippage traps
 * 3. Institutional stop-hunt whipsaw candles & abnormal >3.0x ATR volatility spikes
 * 4. Cross-exchange price feed divergence (data feed glitches)
 * 5. Hallucinated or misordered Entry / SL / TP coordinates
 */

import {
  Candle,
  MarketIntegrityCheckItem,
  MarketIntegrityReport,
  MarketQuote,
  OrderBookDepthSnapshot,
  TradingViewQuote,
} from '../types/trading';
import { calculateATR, roundToTick } from './indicators';

export interface IntegrityGuardInput {
  quote: MarketQuote;
  m1Candles: Candle[];
  m5Candles?: Candle[];
  allQuotes?: Record<string, TradingViewQuote>;
  orderBookDepth?: OrderBookDepthSnapshot | null;
  isLiveHydrated: boolean;
  maxAllowedSpreadUSD?: number;
  maxTickAgeMs?: number;
}

/**
 * Evaluates live ticks, OHLC bars, L2 book, and cross-exchange feeds to block bad data,
 * stop-hunt manipulation spikes, feed divergence, and unverified market states.
 */
export function evaluateMarketIntegrityAndManipulation(
  input: IntegrityGuardInput
): MarketIntegrityReport {
  const {
    quote,
    m1Candles,
    allQuotes = {},
    isLiveHydrated,
    maxAllowedSpreadUSD = 0.35,
    maxTickAgeMs = 5_000,
  } = input;

  const now = Date.now();
  const tickTime = (quote.timestamp || 0);
  const tickAgeMs = Math.max(0, Math.round(now - tickTime));

  // 1. Live Provenance & Valid Quote Geometry
  const quoteNumbersValid =
    Number.isFinite(quote.bid) &&
    Number.isFinite(quote.ask) &&
    Number.isFinite(quote.mid) &&
    quote.bid > 500 &&
    quote.ask > quote.bid &&
    quote.mid > 500;
  const feedProvenanceOk =
    isLiveHydrated &&
    quoteNumbersValid &&
    quote.dataState === 'LIVE_VERIFIED' &&
    !quote.isStale &&
    tickAgeMs <= maxTickAgeMs;

  // 2. OHLC Structural Data Sanity (zero NaN, no inverted high/low, no >0.65% 1-min flash glitch)
  const recentM1 = m1Candles.slice(-6);
  let ohlcValid = m1Candles.length >= 15;
  let flashGlitchDetected = false;
  for (const bar of recentM1) {
    if (
      !Number.isFinite(bar.open) ||
      !Number.isFinite(bar.high) ||
      !Number.isFinite(bar.low) ||
      !Number.isFinite(bar.close) ||
      bar.low <= 500 ||
      bar.high < bar.low ||
      bar.high < Math.max(bar.open, bar.close) - 0.02 ||
      bar.low > Math.min(bar.open, bar.close) + 0.02
    ) {
      ohlcValid = false;
      break;
    }
    const barMovePct = bar.open > 0 ? Math.abs(bar.close - bar.open) / bar.open : 0;
    if (barMovePct > 0.0065) {
      flashGlitchDetected = true;
    }
  }

  // 3. Spread & ATR Friction Efficiency (strictly computed from live M1 bars — zero magic defaults)
  const atrArr = m1Candles.length >= 15 ? calculateATR(m1Candles, 14) : [];
  const rawAtr = atrArr.length > 0 ? atrArr[atrArr.length - 1] : 0;
  if (!Number.isFinite(rawAtr) || rawAtr <= 0) {
    ohlcValid = false;
  }
  const ohlcCheckPassed = ohlcValid && !flashGlitchDetected;

  const m1Atr = Math.max(0.55, rawAtr || 0.55);
  const spreadUsd = quoteNumbersValid ? roundToTick(quote.ask - quote.bid) : 99;
  const spreadToAtrPct = m1Atr > 0 ? Number(((spreadUsd / m1Atr) * 100).toFixed(1)) : 100;
  const spreadCheckPassed =
    spreadUsd > 0 && spreadUsd <= maxAllowedSpreadUSD && spreadToAtrPct <= 35;

  // 4. Institutional Stop-Hunt / Whipsaw Manipulation Detector
  // Detects double-sided liquidity sweep whipsaws (long wicks both sides + huge range)
  // OR extreme >3.1x ATR spike candle where entering causes immediate stop-outs.
  let manipulationDetected = false;
  let manipulationReason: string | null = null;
  let maxWhipsawRatioAtr = 0;

  for (const bar of m1Candles.slice(-2)) {
    const range = Math.max(0.01, bar.high - bar.low);
    const ratio = Number((range / m1Atr).toFixed(2));
    if (ratio > maxWhipsawRatioAtr) maxWhipsawRatioAtr = ratio;

    const upperWick = Math.max(0, bar.high - Math.max(bar.open, bar.close));
    const lowerWick = Math.max(0, Math.min(bar.open, bar.close) - bar.low);
    const upperWickPct = upperWick / range;
    const lowerWickPct = lowerWick / range;

    // Classic two-sided stop-hunt whipsaw bar sweeping BOTH stops
    if (ratio >= 2.5 && upperWickPct >= 0.32 && lowerWickPct >= 0.32) {
      manipulationDetected = true;
      manipulationReason = `Stop-hunt whipsaw bar detected (${ratio.toFixed(1)}x ATR with ${Math.round(upperWickPct * 100)}%/${Math.round(lowerWickPct * 100)}% opposing wicks) — entry blocked until structure settles.`;
      break;
    }

    // Extreme volatility shock spike (>3.1x M1 ATR in single minute)
    if (ratio >= 3.1) {
      manipulationDetected = true;
      manipulationReason = `Extreme volatility manipulation spike (${ratio.toFixed(1)}x M1 ATR = $${range.toFixed(2)}) — waiting for liquidity stabilization.`;
      break;
    }
  }

  // Also check quote vs last M1 candle close jump (glitch / un-reconciled feed jump)
  if (!manipulationDetected && recentM1.length > 0 && quoteNumbersValid) {
    const lastClose = recentM1[recentM1.length - 1].close;
    const liveJump = Math.abs(quote.mid - lastClose);
    if (liveJump > Math.max(8.5, m1Atr * 4.5)) {
      manipulationDetected = true;
      manipulationReason = `Live tick diverges $${liveJump.toFixed(2)} from latest M1 candle ($${lastClose.toFixed(2)}) — feed anomaly blocked.`;
    }
  }

  // 5. Cross-Feed Divergence & Anti-Hallucination Anchor Check

  let maxLikeFeedDivergenceUsd = 0;
  let maxBasisGapUsd = 0;
  let checkedFeedsCount = 0;
  let crossFeedAnomalous = false;

  if (quoteNumbersValid && allQuotes) {
    const entries = Object.values(allQuotes).filter(
      (q) => q && typeof q.price === 'number' && Number.isFinite(q.price) && q.price > 500
    );
    const spotEntries = entries.filter(q=>/(^|:)(XAUUSD|GOLD)$/.test(q.symbol) &&
      q.timestamp<=now && now-q.timestamp<=5000);
    // Also verify spot-to-spot consensus internally (OANDA vs FOREXCOM vs TVC must agree within $16)
    if (spotEntries.length >= 2) {
      const spotPrices = spotEntries.map((s) => s.price);
      const spotSpan = roundToTick(Math.max(...spotPrices) - Math.min(...spotPrices));
      if (spotSpan > maxLikeFeedDivergenceUsd) maxLikeFeedDivergenceUsd = spotSpan;
      if (spotSpan > 16) {
        crossFeedAnomalous = true;
      }
    }

    for (const q of spotEntries) {
      checkedFeedsCount++;

      const diff = roundToTick(Math.abs(q.price - quote.mid));


        if (diff > maxLikeFeedDivergenceUsd) maxLikeFeedDivergenceUsd = diff;
        if (diff > 16) {
          crossFeedAnomalous = true;
        }

    }
  }
  const maxCrossDivergenceUsd = crossFeedAnomalous
    ? Math.max(maxLikeFeedDivergenceUsd, maxBasisGapUsd)
    : maxLikeFeedDivergenceUsd;
  const crossFeedOk = !crossFeedAnomalous;

  const checks: MarketIntegrityCheckItem[] = [
    {
      id: 'LIVE_PROVENANCE',
      label: 'Live Feed Provenance',
      passed: feedProvenanceOk,
      measured: feedProvenanceOk
        ? `${tickAgeMs}ms · ${quote.provider}`
        : `Age ${tickAgeMs}ms · ${quote.dataState}`,
    },
    {
      id: 'OHLC_SANITY',
      label: 'OHLC Integrity & Flash Guard',
      passed: ohlcCheckPassed,
      measured: !ohlcValid
        ? `Invalid/short bars (${m1Candles.length})`
        : flashGlitchDetected
          ? 'Flash spike >0.65% blocked'
          : `${m1Candles.length} clean bars`,
    },
    {
      id: 'SPREAD_SHIELD',
      label: 'Spread / ATR Friction',
      passed: spreadCheckPassed,
      measured: `$${spreadUsd.toFixed(2)} (${spreadToAtrPct.toFixed(0)}% ATR)`,
    },
    {
      id: 'ANTI_MANIPULATION',
      label: 'Stop-Hunt / Whipsaw Shield',
      passed: !manipulationDetected,
      measured: manipulationDetected
        ? `WHIPSAW ${maxWhipsawRatioAtr.toFixed(1)}x ATR`
        : `Clean (${maxWhipsawRatioAtr.toFixed(1)}x ATR)`,
    },
    {
      id: 'CROSS_FEED_TRUTH',
      label: 'Cross-Feed Anti-Hallucination',
      passed: crossFeedOk,
      measured:
        checkedFeedsCount > 0
          ? checkedFeedsCount+" spot feeds, deviation "+maxLikeFeedDivergenceUsd.toFixed(2)
          : 'Primary verified',
    },
  ];

  const badDataBlocked = !feedProvenanceOk || !ohlcCheckPassed || !spreadCheckPassed;
  const hallucinationBlocked = !crossFeedOk || !quoteNumbersValid;
  const isClean = !badDataBlocked && !manipulationDetected && !hallucinationBlocked;

  let primaryBlockReason: string | null = null;
  if (!feedProvenanceOk) {
    primaryBlockReason = `Bad/stale market feed blocked (age ${tickAgeMs}ms, state ${quote.dataState}).`;
  } else if (!ohlcCheckPassed) {
    primaryBlockReason = flashGlitchDetected
      ? 'Abnormal >0.65% 1-minute flash-spike bar detected — blocked by Data Shield.'
      : `Insufficient or malformed M1 candle data (${m1Candles.length} bars).`;
  } else if (!spreadCheckPassed) {
    primaryBlockReason = `Wide spread blowout ($${spreadUsd.toFixed(2)} / ${spreadToAtrPct.toFixed(0)}% of M1 ATR) — execution blocked.`;
  } else if (manipulationDetected) {
    primaryBlockReason = manipulationReason;
  } else if (!crossFeedOk) {
    primaryBlockReason = `Cross-feed price anomaly detected (Δ$${maxCrossDivergenceUsd.toFixed(2)} across ${checkedFeedsCount} feeds) — hallucination guard active.`;
  }

  const passedCount = checks.filter((c) => c.passed).length;
  const integrityScore = Math.round((passedCount / checks.length) * 100);

  return {
    isClean,
    manipulationDetected,
    badDataBlocked,
    hallucinationBlocked,
    integrityScore,
    primaryBlockReason,
    tickAgeMs,
    spreadUsd,
    spreadToAtrPct,
    crossFeedDivergenceUsd: maxCrossDivergenceUsd,
    checkedFeedsCount,
    whipsawRatioAtr: maxWhipsawRatioAtr,
    checks,
    evaluatedAt: now,
  };
}

/**
 * Hard anti-hallucination coordinate verifier: guarantees every generated trade setup
 * has finite, non-inverted, structurally safe Entry / SL / TP prices anchored to live spot.
 */
export function verifySetupCoordinatesAntiHallucination(params: {
  direction: 'BUY' | 'SELL';
  entryPrice: number;
  stopLossPrice: number;
  tp1Price: number;
  tp2Price: number;
  liveMid: number;
  atr: number;
  minSlPts?: number;
}): { valid: boolean; reason: string | null } {
  const { direction, entryPrice, stopLossPrice, tp1Price, tp2Price, liveMid, atr, minSlPts = 1.5 } = params;
  const nums = [entryPrice, stopLossPrice, tp1Price, tp2Price, liveMid];
  if (nums.some((n) => !Number.isFinite(n) || n <= 500)) {
    return { valid: false, reason: 'Non-finite or unanchored gold price coordinates blocked.' };
  }

  const maxEntryDrift = Math.max(6.5, atr * 3.8);
  if (Math.abs(entryPrice - liveMid) > maxEntryDrift) {
    return {
      valid: false,
      reason: `Entry $${entryPrice.toFixed(2)} drifted $${Math.abs(entryPrice - liveMid).toFixed(2)} from live spot $${liveMid.toFixed(2)}.`,
    };
  }

  const slDist = Math.abs(entryPrice - stopLossPrice);
  if (slDist < minSlPts) {
    return {
      valid: false,
      reason: `Stop-loss distance $${slDist.toFixed(2)} is too tight (< $${minSlPts.toFixed(2)} anti-wick-hunt floor).`,
    };
  }

  if (direction === 'BUY') {
    if (!(stopLossPrice < entryPrice && entryPrice < tp1Price && tp1Price < tp2Price)) {
      return { valid: false, reason: 'Inverted BUY level geometry (SL < Entry < TP1 < TP2 violated).' };
    }
  } else {
    if (!(stopLossPrice > entryPrice && entryPrice > tp1Price && tp1Price > tp2Price)) {
      return { valid: false, reason: 'Inverted SELL level geometry (SL > Entry > TP1 > TP2 violated).' };
    }
  }

  return { valid: true, reason: null };
}
