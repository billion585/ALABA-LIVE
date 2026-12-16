/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * MULTI-SESSION VOLATILITY & SPREAD PROFILER
 * Tracks rolling live spread percentiles by UTC session and tightens minimum Net R:R during thin liquidity transitions.
 */

import { Candle, SpreadSessionBucket, SpreadVolatilityProfile } from '../types/trading';

export interface SpreadSample {
  spread: number;
  atr: number;
  timestamp: number;
  session: 'ASIAN' | 'LONDON' | 'NEW_YORK' | 'ROLLOVER';
}

const MAX_SAMPLES = 400;

export function classifyLiquiditySession(timestampMs: number = Date.now()): 'ASIAN' | 'LONDON' | 'NEW_YORK' | 'ROLLOVER' {
  const utcHour = new Date(timestampMs).getUTCHours();
  // NY close -> Asian open rollover (21:00 - 23:59 UTC): thinnest gold liquidity & widest spreads
  if (utcHour >= 21 || utcHour < 0) return 'ROLLOVER';
  if (utcHour >= 0 && utcHour < 7) return 'ASIAN';
  if (utcHour >= 7 && utcHour < 13) return 'LONDON';
  return 'NEW_YORK'; // 13:00 - 20:59 UTC (includes London-NY overlap)
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor((p / 100) * (sorted.length - 1))));
  return Number(sorted[idx].toFixed(2));
}

export function appendSpreadSample(
  existing: SpreadSample[],
  spread: number,
  atr: number,
  timestamp: number = Date.now()
): SpreadSample[] {
  if (!Number.isFinite(spread) || spread <= 0 || spread > 15) return existing;
  const sample: SpreadSample = {
    spread: Number(spread.toFixed(2)),
    atr: Number((Number.isFinite(atr) && atr > 0 ? atr : 1.0).toFixed(2)),
    timestamp,
    session: classifyLiquiditySession(timestamp),
  };
  const next = [...existing, sample];
  if (next.length > MAX_SAMPLES) {
    return next.slice(next.length - MAX_SAMPLES);
  }
  return next;
}

export function computeSpreadVolatilityProfile(
  samples: SpreadSample[],
  liveSpread: number,
  m1Candles: Candle[],
  baseMinNetRR: number = 1.5
): SpreadVolatilityProfile {
  const now = Date.now();
  const currentUtcHour = new Date(now).getUTCHours();
  const currentSession = classifyLiquiditySession(now);

  // Compute live M1 ATR fallback from real candles if available
  let liveAtr = 1.0;
  if (m1Candles.length >= 10) {
    const recent = m1Candles.slice(-14);
    const avgRange = recent.reduce((acc, c) => acc + Math.max(0.05, c.high - c.low), 0) / recent.length;
    liveAtr = Number(avgRange.toFixed(2));
  }

  const allSpreads = samples.map((s) => s.spread).sort((a, b) => a - b);
  const effectiveLiveSpread = Number((liveSpread > 0 ? liveSpread : 0).toFixed(2));

  const p50Spread = allSpreads.length > 0 ? percentile(allSpreads, 50) : effectiveLiveSpread;
  const p90Spread = allSpreads.length > 0 ? percentile(allSpreads, 90) : Number((effectiveLiveSpread * 1.25).toFixed(2));
  const p95Spread = allSpreads.length > 0 ? percentile(allSpreads, 95) : Number((effectiveLiveSpread * 1.4).toFixed(2));

  let rankCount = 0;
  for (const s of allSpreads) {
    if (s <= effectiveLiveSpread) rankCount++;
  }
  const spreadPercentileRank =
    allSpreads.length >= 5 ? Math.round((rankCount / allSpreads.length) * 100) : 50;

  let liquidityRegime: SpreadVolatilityProfile['liquidityRegime'] = 'NORMAL';
  let dynamicMinNetRR = baseMinNetRR;
  let advisory = 'Standard institutional spread profile — baseline Net R:R active.';

  if (effectiveLiveSpread > 0.35 || (allSpreads.length >= 15 && effectiveLiveSpread >= p95Spread && effectiveLiveSpread > 0.28)) {
    liquidityRegime = 'WIDE_STRESS';
    dynamicMinNetRR = Number(Math.max(baseMinNetRR, 2.25).toFixed(2));
    advisory = `Elevated spread ($${effectiveLiveSpread.toFixed(2)} >= p95 $${p95Spread.toFixed(2)}). Minimum Net R:R tightened to ${dynamicMinNetRR}R to absorb execution friction.`;
  } else if (currentSession === 'ROLLOVER' || (allSpreads.length >= 15 && effectiveLiveSpread >= p90Spread && effectiveLiveSpread > 0.25)) {
    liquidityRegime = 'THIN_TRANSITION';
    dynamicMinNetRR = Number(Math.max(baseMinNetRR, 1.95).toFixed(2));
    advisory = `Thin liquidity transition (${currentSession} UTC ${String(currentUtcHour).padStart(2, '0')}:00). Minimum Net R:R tightened to ${dynamicMinNetRR}R.`;
  } else if (effectiveLiveSpread <= 0.22 && (currentSession === 'LONDON' || currentSession === 'NEW_YORK')) {
    liquidityRegime = 'TIGHT_INSTITUTIONAL';
    dynamicMinNetRR = baseMinNetRR;
    advisory = `Peak institutional liquidity (${currentSession}). Tight spread ($${effectiveLiveSpread.toFixed(2)}) supports baseline ${baseMinNetRR}R execution.`;
  }

  const sessions: Array<'ASIAN' | 'LONDON' | 'NEW_YORK' | 'ROLLOVER'> = ['ASIAN', 'LONDON', 'NEW_YORK', 'ROLLOVER'];
  const buckets: SpreadSessionBucket[] = sessions.map((session) => {
    const subset = samples.filter((s) => s.session === session);
    const sorted = subset.map((s) => s.spread).sort((a, b) => a - b);
    const avgAtr =
      subset.length > 0
        ? Number((subset.reduce((acc, s) => acc + s.atr, 0) / subset.length).toFixed(2))
        : session === currentSession
          ? liveAtr
          : 0;
    const minReq =
      session === 'ROLLOVER'
        ? Math.max(baseMinNetRR, 1.95)
        : session === 'ASIAN'
          ? Math.max(baseMinNetRR, 1.7)
          : baseMinNetRR;

    return {
      session,
      sampleCount: subset.length,
      p50Spread: sorted.length > 0 ? percentile(sorted, 50) : session === currentSession ? effectiveLiveSpread : 0,
      p90Spread: sorted.length > 0 ? percentile(sorted, 90) : 0,
      p95Spread: sorted.length > 0 ? percentile(sorted, 95) : 0,
      avgAtr,
      minRequiredNetRR: Number(minReq.toFixed(2)),
    };
  });

  return {
    currentSession,
    currentUtcHour,
    liveSpread: effectiveLiveSpread,
    p50Spread,
    p90Spread,
    p95Spread,
    spreadPercentileRank,
    liquidityRegime,
    dynamicMinNetRR,
    totalSamples: samples.length,
    buckets,
    advisory:effectiveLiveSpread>0?advisory:'No verified spread. Awaiting a fresh quote.',
  };
}
