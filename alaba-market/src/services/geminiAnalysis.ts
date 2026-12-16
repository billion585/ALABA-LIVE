import {snapshot} from '../engine/auditSnapshot';
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * ZACKS XAUUSD GEMINI QUANTITATIVE MACRO & AUDIT CLIENT
 * Client-side interface to server-side Gemini endpoints (/api/gemini/analyze and /api/gemini/analyze-stream).
 * STRICT DIRECTIVE: Gemini NEVER overrides hard deterministic validation gates.
 */

import {
  ActiveTradeGuardianAdvice,
  GeminiDecisionVerification,
  M1DualScalpAnalysis,
  M1LiveSetupBlueprint,
  OrderBookDepthSnapshot,
  ValidatedCandidate,
} from '../types/trading';

export interface QuantAnalysisReport {
  macroContext: string;
  regimeAnalysis: string;
  gateAuditSummary: string;
  riskAdvisory: string;
  isAiOverridingGates: false; // Explicitly hardcoded to false as per Rule 4
  geminiStatus?: 'VERIFIED' | 'UNAVAILABLE' | 'RATE_LIMITED' | 'ERROR';
  model?: string;
  timestamp: number;
}

/**
 * Generates quantitative AI report by calling the server-side Gemini endpoint
 */
export async function generateQuantAiReport(candidate: ValidatedCandidate): Promise<QuantAnalysisReport> {
  const deterministicReport: QuantAnalysisReport = { ...snapshot(candidate),
    geminiStatus: 'UNAVAILABLE',
    model: 'DETERMINISTIC_QUANT_ENGINE',
    timestamp: Date.now(),
  };

  try {
    const res = await fetch('/api/gemini/analyze', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ candidate }),
    });

    if (res.ok) {
      const data = await res.json();
      if (data && data.macroContext) {
        return {
          macroContext: data.macroContext,
          regimeAnalysis: data.regimeAnalysis,
          gateAuditSummary: data.gateAuditSummary,
          riskAdvisory: data.riskAdvisory,
          isAiOverridingGates: false,
          geminiStatus: data.geminiStatus || 'VERIFIED',
          model: data.model || 'gemini-4-hydrogen',
          timestamp: data.timestamp || Date.now(),
        };
      }
    }
  } catch (err) {
    console.warn('Server Gemini call failed:', err);
  }

  return deterministicReport;
}

/**
 * Calls server-side Gemini Decisions API (/api/gemini/verify-setup powered by gemini-decision-1)
 * for calibrated, zero-output-token verification across 5 independent setup precision checks.
 */
export async function verifySetupWithGeminiDecisions(params: {
  setup: M1LiveSetupBlueprint;
  analysis: M1DualScalpAnalysis;
  orderBookDepth?: OrderBookDepthSnapshot | null;
}): Promise<GeminiDecisionVerification> {
  const { setup, analysis, orderBookDepth } = params;
  try {
    const res = await fetch('/api/gemini/verify-setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        setup: {
          setupKey: setup.setupKey,
          direction: setup.direction,
          zoneName: setup.zoneName,
          entryPrice: setup.entryPrice,
          stopLossPrice: setup.stopLossPrice,
          tp1Price: setup.tp1Price,
          tp2Price: setup.tp2Price,
          opposingBarrierPrice: setup.opposingBarrierPrice,
          riskPoints: setup.riskPoints,
          tp1RewardPoints: setup.tp1RewardPoints,
          netRR: setup.netRR,
          clearRunwayR: setup.clearRunwayR,
          antiChaseDistanceAtr: setup.antiChaseDistanceAtr,
          spreadToAtrPercent: setup.spreadToAtrPercent,
          confluenceScore: setup.confluenceScore,
          checksPassed: setup.checksPassed,
          checksTotal: setup.checksTotal,
        },
        marketContext: {
          liveMid: analysis.liveMid,
          spread: analysis.spread,
          tickAgeMs: analysis.integrityReport?.tickAgeMs ?? null,
          m1Ema9: analysis.m1Ema9,
          m1Ema21: analysis.m1Ema21,
          m1Atr14: analysis.m1Atr14,
          m1Rsi14: analysis.m1Rsi14,
          sessionVwap: analysis.sessionVwap,
          m1VolumeSurgeRatio: analysis.m1VolumeSurgeRatio,
          m1OrderFlowDeltaPct: analysis.m1OrderFlowDeltaPct,
          m1SweepSignal: analysis.m1SweepSignal,
          m1Trend: analysis.m1Trend,
          m5Trend: analysis.m5Trend,
          htfBias: analysis.htfBias,
          integrityClean: analysis.integrityReport?.isClean ?? false,
          whipsawRatioAtr: analysis.integrityReport?.whipsawRatioAtr ?? 0,
          crossFeedDivergenceUsd: analysis.integrityReport?.crossFeedDivergenceUsd ?? 0,
          orderBookImbalancePct: orderBookDepth?.isLive ? orderBookDepth.imbalancePct : null,
          orderBookWallAlert: orderBookDepth?.isLive ? orderBookDepth.wallAlert : 'UNVERIFIED',
        },
      }),
    });

    const data = await res.json();
    if (data && typeof data.status === 'string') {
      return data as GeminiDecisionVerification;
    }
  } catch (err: any) {
    return {
      model: 'gemini-decision-1',
      status: 'ERROR',
      approved: false,
      edgeProbability: 0,
      slProtectionProbability: 0,
      tpClearPathProbability: 0,
      noManipulationProbability: 0,
      precisionGradeScore: 0,
      compositeConfidence: 0,
      vetoReasons: ['Network error reaching Gemini Decisions verification endpoint.'],
      setupKey: setup.setupKey,
      verifiedAt: Date.now(),
      errorMessage: err?.message || 'Network error',
    };
  }

  return {
    model: 'gemini-decision-1',
    status: 'ERROR',
    approved: false,
    edgeProbability: 0,
    slProtectionProbability: 0,
    tpClearPathProbability: 0,
    noManipulationProbability: 0,
    precisionGradeScore: 0,
    compositeConfidence: 0,
    vetoReasons: ['Unexpected response from Gemini Decisions endpoint.'],
    setupKey: setup.setupKey,
    verifiedAt: Date.now(),
  };
}

/**
 * Streams quantitative AI report chunks from server-side SSE endpoint
 */
export async function streamQuantAiReport(
  candidate: ValidatedCandidate,
  onChunk: (chunkText: string) => void,
  onComplete: () => void,
  onError?: (err: any) => void
): Promise<void> {
  try {
    const res = await fetch('/api/gemini/analyze-stream', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ candidate }),
    });

    if (!res.ok || !res.body) {
      throw new Error(`Failed to stream from server: ${res.statusText}`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const payload = line.replace('data: ', '').trim();
          if (payload === '[DONE]') {
            onComplete();
            return;
          }
          try {
            const parsed = JSON.parse(payload);
            if (parsed.text) {
              onChunk(parsed.text);
            }
          } catch {}
        }
      }
    }
    onComplete();
  } catch (err) {
    onError?.(err);
  }
}

/**
 * Calls server-side Gemini 4 Active Trade Guardian (/api/gemini/trade-guardian)
 * for real-time TP protection, breakeven shift, and trailing stop guidance on open positions.
 */
export async function requestActiveTradeGuardian(params: {
  trade: {
    direction: 'BUY' | 'SELL';
    entryPrice: number;
    stopLoss: number;
    originalStopLoss?: number;
    tp1: number;
    tp2?: number;
  };
  quote: { bid: number; ask: number; mid: number; spread: number };
  m1Telemetry?: {
    m1Ema9?: number;
    m1Ema21?: number;
    m1Atr14?: number;
    m1Rsi14?: number;
    m1OrderFlowDeltaPct?: number;
    m1SweepSignal?: string;
  } | null;
}): Promise<ActiveTradeGuardianAdvice | null> {
  try {
    const res = await fetch('/api/gemini/trade-guardian', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (res.ok) {
      const data = await res.json();
      if (data && data.action && data.rationale) {
        return data as ActiveTradeGuardianAdvice;
      }
    }
  } catch (err) {
    console.warn('Active Trade Guardian request failed:', err);
  }
  return null;
}
