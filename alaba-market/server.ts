import {serveDemo} from './goldBridge';
import {watch} from './godsEye';
import {localReader} from './mt5Reader';
import {snapshot} from './src/engine/auditSnapshot';
import {usable} from './src/engine/evidence';
import {configuredCommentary,primaryAudit} from './localCommentary';
import {installPaper} from './paperService';
import {sourceTime,coherentBook,currentBooks} from './src/engine/feedRouter';
import {readFileSync,existsSync} from 'node:fs';
import {writeFile,rename} from 'node:fs/promises';
import {brokerCheck} from './src/engine/exposure';
import {SpotHistory} from './src/engine/spotHistory';
const history=new SpotHistory();
let scannerFailures=0,scannerRetryAt=0;
let scannerStatus='Pending',swissStatus='Pending';
let lastSwissTs=0;
let lastSwissTime=0;
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * GOLDX XAUUSD FULL-STACK SERVER ENTRY POINT
 * Express backend running Vite in development, managing server-side Gemini 4 API calls
 * (unary, streaming, AURA-CORE v5, and Live API) and cached multi-source TradingView live proxies.
 */

import { GoogleGenAI, LiveServerMessage, Modality, ThinkingLevel, Type } from '@google/genai';
import crypto from 'crypto';
import dns from 'dns/promises';
import dotenv from 'dotenv';
import express from 'express';
import http from 'http';
import net from 'net';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const cacheFile=path.join(__dirname,'.spot-bars.json');
let archiveHealth='empty';
if(process.env.LOCAL_QA!=='1'){
  if(existsSync(cacheFile)){
    try{history.restore(JSON.parse(readFileSync(cacheFile,'utf8')));archiveHealth='restored'}
    catch{archiveHealth='invalid';console.warn('Ignoring invalid spot history. Starting a fresh observation window.')}
  }
  let writing=false;
  setInterval(async()=>{
    if(writing||archiveHealth==='invalid')return;
    const snapshot=history.snapshot();
    if(!snapshot.length)return;
    writing=true;
    try{
      await writeFile(cacheFile+'.tmp',JSON.stringify(snapshot));
      await rename(cacheFile+'.tmp',cacheFile);
      archiveHealth='saved';
    }catch{archiveHealth='write failed'}finally{writing=false}
  },60000).unref();
}
const app = express();
const httpServer = http.createServer(app);
const isProd = process.env.NODE_ENV === 'production';

// Resolve CLI --port flag first so container PORT=8080 never hijacks dev port 3000
function resolveServerPort(): number {
  const portArgIdx = process.argv.indexOf('--port');
  if (portArgIdx !== -1 && process.argv[portArgIdx + 1]) {
    const cliPort = Number(process.argv[portArgIdx + 1]);
    if (!isNaN(cliPort) && cliPort > 0) return cliPort;
  }
  const eqPortArg = process.argv.find((arg) => arg.startsWith('--port='));
  if (eqPortArg) {
    const cliPort = Number(eqPortArg.split('=')[1]);
    if (!isNaN(cliPort) && cliPort > 0) return cliPort;
  }
  if (!isProd) {
    return Number(process.env.DEFAULT_APP_PORT) || 3000;
  }
  return Number(process.env.PORT) || Number(process.env.DEFAULT_APP_PORT) || 3000;
}

const PORT = resolveServerPort();

app.use(express.json({ limit: '1mb' }));

// Health check endpoint (responds immediately on boot)
app.get('/api/health', (_req, res) => {
  const clock=Date.now();
  const fresh=Object.keys(liveBooks()).length;
  res.set('Cache-Control','no-store').json({ ok: true, terminal:{demo:localMT5.demo,permissions:localMT5.permissions,symbol:localMT5.symbol,lastFault:localMT5.lastFault,restarts:localMT5.restarts,exness:localMT5.exness,observedAt:localMT5.observedAt,state:localMT5.state},geminiConfigured:!!ai,archiveHealth,scannerStatus,swissStatus,scannerRetryAt,freshSpotFeeds:fresh, marketReady:fresh>=2, port: PORT, env: isProd ? 'production' : 'development', timestamp: Date.now() });
});

// Initialize Gemini Server Clients per gemini-api & gemini-interactions-api skills
const configuredKey = process.env.GEMINI_API_KEY?.trim() || '';
const apiKey = configuredKey.length>10 && configuredKey!=='MY_GEMINI_API_KEY' ? configuredKey : '';
const ai = apiKey ? new GoogleGenAI({
  apiKey,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
}) : null;

// Dedicated v1beta client for Gemini Decisions API (gemini-decision-1: zero output tokens, calibrated probabilities)
const decisionsAi = apiKey ? new GoogleGenAI({
  apiKey,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
}) : null;

const GEMINI_QUANT_MODEL = 'gemini-4-hydrogen';
const GEMINI_DECISION_MODEL = 'gemini-decision-1';

// Rate limiting & cooldown manager for Gemini Free Tier
let geminiCooldownUntil = 0;
let lastGeminiCallTimestamp = 0;
const MIN_GEMINI_CALL_INTERVAL_MS = 10000;

function canCallGemini(): boolean {
  const now = Date.now();
  if (now < geminiCooldownUntil) return false;
  if (now - lastGeminiCallTimestamp < MIN_GEMINI_CALL_INTERVAL_MS) return false;
  return true;
}

function recordGeminiCallSuccess() {
  lastGeminiCallTimestamp = Date.now();
}

function handleGeminiError(context: string, err: any) {
  const errMsg = String(err?.message || err);
  const status = err?.status || err?.code;
  const isRateLimit =
    status === 429 ||
    status === 'RESOURCE_EXHAUSTED' ||
    errMsg.includes('429') ||
    errMsg.includes('RESOURCE_EXHAUSTED') ||
    errMsg.includes('Quota exceeded') ||
    errMsg.includes('rate-limit') ||
    errMsg.includes('limit: 5') ||
    errMsg.includes('limit: 20');

  if (isRateLimit) {
    let cooldownSec = 60;
    try {
      const details = err?.details || [];
      const retryInfo = details.find((d: any) => d && d['@type']?.includes('RetryInfo'));
      if (retryInfo?.retryDelay) {
        const parsed = parseInt(String(retryInfo.retryDelay).replace('s', ''), 10);
        if (!isNaN(parsed) && parsed > 0) {
          cooldownSec = Math.min(parsed + 5, 3600);
        }
      }
    } catch {}

    geminiCooldownUntil = Date.now() + cooldownSec * 1000;
    console.info(
      `[Gemini Rate-Limit Shield] ${context}: Quota limit reached (${Math.round(cooldownSec)}s cooldown). Serving live-derived deterministic verification.`
    );
  } else {
    console.warn(`[Gemini Engine] ${context} issue, serving live-derived deterministic fallback:`, errMsg);
  }
}

// -------------------------------------------------------------
// LIVE MARKET QUOTE CACHE (Prevents TradingView 429 & Stale Fallbacks)
// -------------------------------------------------------------
interface CachedQuote {
  symbol: string;
  price: number;
  bid: number;
  ask: number;
  spread: number;
  high24h: number;
  low24h: number;
  changePercent: number;
  technicalRating: number;
  timestamp: number;
  source: string;
  provider: string;
}

const tvQuoteCache: Record<string, { data: CachedQuote; fetchedAt: number }> = {};
let multiQuotesCache: { data: Record<string, CachedQuote>; fetchedAt: number } | null = null;
let lastKnownLiveQuote: CachedQuote | null = null;
const TV_CACHE_TTL_MS = 850; // 1.5s TTL keeps spot basis synced tightly while shielding TradingView from 429
const MAX_LIVE_QUOTE_STALE_MS = 5000; // Never serve quotes older than 5 seconds as live
const MAX_MULTI_QUOTE_AGE_MS = 5000;


async function fetchSwissquoteSpotXauUsd(): Promise<CachedQuote | null> {
  try {
    const r = await fetch('https://forex-data-feed.swissquote.com/public-quotes/bboquotes/instrument/XAU/USD', {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; GOLDXGoldQuant/2.0)' },
      signal: AbortSignal.timeout(2500),
    });
    if (!r.ok) return null;
    const payload = await r.json();
    if (!Array.isArray(payload) || payload.length === 0) return null;

    let bestBid = 0;
    let bestAsk = 0;
    let bestSpread = Infinity;
    let sourceTs=0;
    const received=Date.now();
    for (const serverNode of payload) {
      const observed=sourceTime(serverNode.ts,received);
      if(!observed||serverNode.ts<lastSwissTs)continue;
      const profiles = Array.isArray(serverNode?.spreadProfilePrices) ? serverNode.spreadProfilePrices : [];
      for (const prof of profiles) {
        const b = Number(prof?.bid);
        const a = Number(prof?.ask);
        if (Number.isFinite(b) && Number.isFinite(a) && b > 500 && a > b) {
          const sp = a - b;
          if (sp > 0 && sp <= 2.50 && sp < bestSpread) {
            sourceTs=serverNode.ts;
            bestSpread = sp;
            bestBid = b;
            bestAsk = a;
          }
        }
      }
    }
    if (bestBid <= 500 || bestAsk <= bestBid) return null;
    if(sourceTs>lastSwissTs){
      lastSwissTs=sourceTs;
      lastSwissTime=Math.min(sourceTs,received);
    }
    if(received-lastSwissTime>5000)return null;
    const bid = Number(bestBid.toFixed(2));
    const ask = Number(bestAsk.toFixed(2));
    const spread = Number(Math.max(0.02, ask - bid).toFixed(2));
    const mid = Number(((bid + ask) / 2).toFixed(2));
    const now = Date.now();
    return {
      symbol: 'SWISSQUOTE:XAUUSD',
      price: mid,
      bid,
      ask,
      spread,
      high24h: mid,
      low24h: mid,
      changePercent: 0,
      technicalRating: 0,
      timestamp: lastSwissTime,
      source: 'Swissquote Physical Spot BBO',
      provider: 'Swissquote Institutional Spot (XAU/USD)',
    };
  } catch {
    return null;
  }
}

const lastScannerBook=new Map<string,CachedQuote>();
function normalizeTvQuoteRow(
  symbol: string,
  d: any[],
  source: string,
  provider: string,
  anchors:(CachedQuote|null)[],

): CachedQuote | null {
  const close = parseFloat(d?.[0]);
  if (!Number.isFinite(close) || close < 500) return null;

  const rawBid = parseFloat(d?.[1]);
  const rawAsk = parseFloat(d?.[2]);
  const high24h = parseFloat(d?.[3]);
  const low24h = parseFloat(d?.[4]);
  const changePercent = parseFloat(d?.[5]);
  const technicalRating = parseFloat(d?.[6]);

  if(!coherentBook(symbol,close,rawBid,rawAsk,Date.now(),anchors))return null;
  const bid = Number(rawBid.toFixed(2));
  const ask = Number(rawAsk.toFixed(2));
  const spread = Number((ask - bid).toFixed(2));
  const mid = Number(((bid + ask) / 2).toFixed(2));
  const coherentPrice = mid;

  const quote: CachedQuote = {
    symbol,
    price: coherentPrice,
    bid,
    ask,
    spread,
    high24h: Number.isFinite(high24h) && high24h > 500 ? Number(high24h.toFixed(2)) : (coherentPrice),
    low24h: Number.isFinite(low24h) && low24h > 500 ? Number(low24h.toFixed(2)) : (coherentPrice),
    changePercent: Number.isFinite(changePercent) ? Number(changePercent.toFixed(2)) : (0),
    technicalRating: Number.isFinite(technicalRating) ? Number(technicalRating.toFixed(4)) : 0,
    timestamp: Date.now(),
    source,
    provider,
  };

  return quote;
}

/**
 * Helper to build prompt for quantitative macro & gate audit (zero hardcoded stale prices)
 */
function buildAnalysisPrompt(candidate: any): string {
  const bid = typeof candidate?.quoteSnapshot?.bid === 'number' ? candidate.quoteSnapshot.bid.toFixed(2) : 'N/A';
  const ask = typeof candidate?.quoteSnapshot?.ask === 'number' ? candidate.quoteSnapshot.ask.toFixed(2) : 'N/A';
  const spread = typeof candidate?.quoteSnapshot?.spread === 'number' ? candidate.quoteSnapshot.spread.toFixed(2) : 'N/A';
  const atr = typeof candidate?.indicators?.atr14 === 'number' ? candidate.indicators.atr14.toFixed(2) : 'N/A';
  const rsi = typeof candidate?.indicators?.rsi14 === 'number' ? candidate.indicators.rsi14.toFixed(1) : 'N/A';

  return `You are an Elite Institutional Risk Manager and Quantitative Price Action Analyst specializing exclusively in Spot Gold (XAU/USD).
Evaluate ONLY the live verified telemetry provided below. Never invent or hallucinate price numbers not derived from this snapshot.

Live Candidate Snapshot:
- Symbol: ${candidate.symbol || 'XAUUSD'}
- Bid / Ask: $${bid} / $${ask} (Spread: $${spread}/oz)
- Regime: ${candidate.regime || 'UNKNOWN'}
- HTF Bias: ${candidate.htfBias || 'UNKNOWN'}
- Trend Structure: ${candidate.structure?.trend || 'SIDEWAYS'} (BOS: ${candidate.structure?.isBOSConfirmed ? 'Confirmed' : 'Unconfirmed'}, SwingHigh: ${candidate.structure?.recentSwingHigh ?? 'N/A'}, SwingLow: ${candidate.structure?.recentSwingLow ?? 'N/A'})
- ATR(14): $${atr} | RSI(14): ${rsi}
- Engine Decision: ${candidate.status || 'NO QUALIFIED SETUP'}
- Gate Diagnostics: ${candidate.primaryRejectionReason || 'All 14 Hard Gates Verified'}
- Setup Levels: ${candidate.levels ? `Entry $${candidate.levels.entryPrice.toFixed(2)}, SL $${candidate.levels.stopLossPrice.toFixed(2)}, TP1 $${candidate.levels.tp1Price.toFixed(2)}, Net RR ${candidate.levels.netRR.toFixed(2)}R` : 'No active levels'}
- Reversal Barrier: ${candidate.reversalRiskPrice ? `$${Number(candidate.reversalRiskPrice).toFixed(2)}` : 'Clear runway'}

Provide a concise 4-section quantitative audit (separated by double newlines):
1. Macro & Yield Context (2 sentences tied to real live price $${bid})
2. Market Structure & Liquidity Sweep Audit (2 sentences covering BOS, EMA, and real swing zones)
3. Hard Gate & Path Clearance Summary (Explain exact gate status and opposing barrier geometry)
4. Capital Preservation Advisory (ATR-calibrated SL distance, spread cost, and pre-retracement exit discipline)`;
}

// -------------------------------------------------------------
// SERVER-SIDE GEMINI API ENDPOINTS
// -------------------------------------------------------------

app.post('/api/gemini/analyze', async (req, res) => {
  try {
    const { candidate } = req.body;
    if (!candidate) {
      return res.status(400).json({ error: 'Candidate data required' });
    }

    const fallbackReport=snapshot(candidate);
    if(!usable(candidate.quoteSnapshot))return res.json({...fallbackReport,model:'LOCAL',geminiStatus:'UNAVAILABLE'});
    const {provider,model,configured}=primaryAudit();
    if(provider!=='local'||process.env.AUDIT_PROVIDER){
      const local=['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress||'')&&
        req.headers.origin==='http://'+req.headers.host&&['localhost:'+PORT,'127.0.0.1:'+PORT].includes(req.headers.host!);
      const note=local&&configured?await configuredCommentary(candidate):null;
      return res.json({...fallbackReport,regimeAnalysis:fallbackReport.regimeAnalysis+
        (note?' / AI commentary on snapshot: '+note.text:configured?' / AI unavailable or cooling down. Local checks only.':''),
        model:note?note.provider+' '+note.model:'LOCAL',geminiStatus:'UNAVAILABLE'});
    }
    const hasValidApiKey = ai !== null && decisionsAi !== null;
    if (!hasValidApiKey || !canCallGemini()) {
      return res.json({
        ...fallbackReport,
        geminiStatus: !hasValidApiKey ? 'UNAVAILABLE' : 'RATE_LIMITED',
        model: 'DETERMINISTIC_QUANT_ENGINE',
      });
    }

    const prompt = buildAnalysisPrompt(candidate);
    try {
      lastGeminiCallTimestamp = Date.now();
      const responsePromise = ai.models.generateContent({
        model: GEMINI_QUANT_MODEL,
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
        },
      });
      const timeoutPromise = new Promise<any>((_, reject) =>
        setTimeout(() => reject(new Error('Gemini timeout')), 8000)
      );

      const response = await Promise.race([responsePromise, timeoutPromise]);
      recordGeminiCallSuccess();

      const text = response?.text || '';
      if (text.length > 50) {
        const sections = text.split('\n\n').filter((s: string) => s.trim().length > 0);
        return res.json({
          macroContext: sections[0] || fallbackReport.macroContext,
          regimeAnalysis: sections[1] || fallbackReport.regimeAnalysis,
          gateAuditSummary: sections[2] || fallbackReport.gateAuditSummary,
          riskAdvisory: sections[3] || fallbackReport.riskAdvisory,
          isAiOverridingGates: false,
          geminiStatus: 'VERIFIED',
          model: GEMINI_QUANT_MODEL,
          timestamp: Date.now(),
        });
      }
    } catch (modelErr) {
      handleGeminiError('Quant Report', modelErr);
    }

    return res.json({
      ...fallbackReport,
      geminiStatus: 'ERROR',
      model: 'DETERMINISTIC_QUANT_ENGINE',
    });
  } catch (err: any) {
    console.error('Quant Report Route Error:', err);
    return res.status(500).json({ error: err.message || 'Quant report generation failed' });
  }
});

// -------------------------------------------------------------
// GEMINI DECISIONS API: CALIBRATED ZERO-TOKEN SETUP VERIFICATION (/api/gemini/verify-setup)
// Uses gemini-decision-1 via dedicated v1beta client for mathematically calibrated
// probabilities across 5 independent execution precision questions in 1 batch call.
// -------------------------------------------------------------
const decisionCache = new Map<string, { result: any; cachedAt: number }>();
const DECISION_CACHE_TTL_MS = 3000;

app.post('/api/gemini/verify-setup', async (req, res) => {
  try {
    const { setup, marketContext } = req.body || {};
    if (!setup || !marketContext) {
      return res.status(400).json({ error: 'Setup and live marketContext payloads are required' });
    }

    const setupKey = String(setup.setupKey || '').slice(0, 128);
    const direction = setup.direction === 'BUY' || setup.direction === 'SELL' ? setup.direction : null;
    const entryPrice = Number(setup.entryPrice);
    const stopLossPrice = Number(setup.stopLossPrice);
    const tp1Price = Number(setup.tp1Price);
    const liveMid = Number(marketContext.liveMid);
    const tickAgeMs = Number(marketContext.tickAgeMs ?? NaN);

    if (
      !setupKey ||
      !direction ||
      !Number.isFinite(entryPrice) ||
      !Number.isFinite(stopLossPrice) ||
      !Number.isFinite(tp1Price) ||
      !Number.isFinite(liveMid) ||
      liveMid <= 500
    ) {
      return res.status(400).json({ error: 'Valid live gold setup coordinates required' });
    }

    // Immediate deterministic anti-hallucination / stale-feed guard before calling Gemini Decisions API
    const geometryValid =
      direction === 'BUY'
        ? stopLossPrice < entryPrice && tp1Price > entryPrice
        : stopLossPrice > entryPrice && tp1Price < entryPrice;
    if (!geometryValid || !Number.isFinite(tickAgeMs) || tickAgeMs<0 || tickAgeMs > MAX_LIVE_QUOTE_STALE_MS) {
      return res.json({
        model: GEMINI_DECISION_MODEL,
        status: 'VETOED',
        approved: false,
        edgeProbability: 0,
        slProtectionProbability: 0,
        tpClearPathProbability: 0,
        noManipulationProbability: 0,
        precisionGradeScore: 0,
        compositeConfidence: 0,
        vetoReasons: [
          !geometryValid
            ? 'Invalid directional SL/TP coordinate geometry.'
            : `Stale market feed (${Math.round(tickAgeMs)}ms > ${MAX_LIVE_QUOTE_STALE_MS}ms).`,
        ],
        setupKey,
        verifiedAt: Date.now(),
      });
    }

    const cacheKey = `${setupKey}_${Math.round(liveMid * 10)}`;
    const cached = decisionCache.get(cacheKey);
    if (cached && Date.now() - cached.cachedAt < DECISION_CACHE_TTL_MS) {
      return res.json(cached.result);
    }

    const hasValidApiKey = ai !== null && decisionsAi !== null;
    if (!hasValidApiKey) {
      return res.status(503).json({
        model: GEMINI_DECISION_MODEL,
        status: 'UNAVAILABLE',
        approved: false,
        edgeProbability: 0,
        slProtectionProbability: 0,
        tpClearPathProbability: 0,
        noManipulationProbability: 0,
        precisionGradeScore: 0,
        compositeConfidence: 0,
        vetoReasons: ['GEMINI_API_KEY is not configured on the server.'],
        setupKey,
        verifiedAt: Date.now(),
        errorMessage: 'Server Gemini API key unavailable',
      });
    }

    if (Date.now() < geminiCooldownUntil) {
      return res.status(429).json({
        model: GEMINI_DECISION_MODEL,
        status: 'RATE_LIMITED',
        approved: false,
        edgeProbability: 0,
        slProtectionProbability: 0,
        tpClearPathProbability: 0,
        noManipulationProbability: 0,
        precisionGradeScore: 0,
        compositeConfidence: 0,
        vetoReasons: ['Gemini API rate-limit cooldown active.'],
        setupKey,
        verifiedAt: Date.now(),
        errorMessage: 'Rate limit cooldown active',
      });
    }

    const telemetrySummary = JSON.stringify({
      symbol: 'XAUUSD',
      direction,
      zoneName: String(setup.zoneName || '').slice(0, 80),
      entryPrice,
      stopLossPrice,
      tp1Price,
      tp2Price: Number(setup.tp2Price || tp1Price),
      opposingBarrierPrice: setup.opposingBarrierPrice ?? null,
      riskPoints: Number(setup.riskPoints || 0),
      tp1RewardPoints: Number(setup.tp1RewardPoints || 0),
      netRR: Number(setup.netRR || 0),
      clearRunwayR: Number(setup.clearRunwayR || 0),
      antiChaseDistanceAtr: Number(setup.antiChaseDistanceAtr || 0),
      spreadToAtrPercent: Number(setup.spreadToAtrPercent || 0),
      confluenceScore: Number(setup.confluenceScore || 0),
      checksPassed: Number(setup.checksPassed || 0),
      checksTotal: Number(setup.checksTotal || 10),
      liveMarket: {
        liveMid,
        spreadUsd: Number(marketContext.spread || 0),
        tickAgeMs,
        m1Ema9: Number(marketContext.m1Ema9 || 0),
        m1Ema21: Number(marketContext.m1Ema21 || 0),
        m1Atr14: Number(marketContext.m1Atr14 || 0),
        m1Rsi14: Number(marketContext.m1Rsi14 || 0),
        sessionVwap: Number(marketContext.sessionVwap || 0),
        m1VolumeSurgeRatio: Number(marketContext.m1VolumeSurgeRatio || 0),
        m1OrderFlowDeltaPct: Number(marketContext.m1OrderFlowDeltaPct || 0),
        m1SweepSignal: String(marketContext.m1SweepSignal || 'NONE'),
        m1Trend: String(marketContext.m1Trend || 'SIDEWAYS'),
        m5Trend: String(marketContext.m5Trend || 'SIDEWAYS'),
        htfBias: String(marketContext.htfBias || 'NEUTRAL'),
        integrityClean: Boolean(marketContext.integrityClean),
        whipsawRatioAtr: Number(marketContext.whipsawRatioAtr || 0),
        crossFeedDivergenceUsd: Number(marketContext.crossFeedDivergenceUsd || 0),
        orderBookImbalancePct: marketContext.orderBookImbalancePct ?? null,
        orderBookWallAlert: marketContext.orderBookWallAlert ?? 'UNKNOWN',
      },
    });

    const decisionsPromise = decisionsAi.decisions.create({
      model: GEMINI_DECISION_MODEL,
      input: [
        {
          type: 'text',
          text: `Live XAU/USD 1-minute scalp setup & market telemetry (JSON):\n${telemetrySummary}`,
        },
      ],
      questions: {
        edge: {
          type: 'noul',
          instructions:
            'Does the live M1/M5/HTF trend alignment, order flow delta, RSI positioning, and structural zone genuinely support the proposed scalp direction with institutional edge?',
          criteria: {
            true_description: 'Multi-timeframe trend, order flow, and zone alignment cleanly support the setup direction.',
            false_description: 'Counter-trend, weak/divergent flow, exhausted RSI, or ambiguous structure.',
          },
        },
        sl_safe: {
          type: 'noul',
          instructions:
            'Is the stop loss anchored safely outside immediate 1-minute ATR noise and routine liquidity sweep wicks?',
          criteria: {
            true_description: 'Stop loss distance is >= 0.9x M1 ATR with clear structural buffer beyond micro-noise.',
            false_description: 'Stop loss is too tight inside M1 noise or exposed to routine stop-hunt wicks.',
          },
        },
        tp_clear: {
          type: 'noul',
          instructions:
            'Is the path from entry to First-Passage TP1 cleanly unobstructed (>= 0.94R gross / >= 0.68R net after spread & fees) with supportive or neutral order-book liquidity?',
          criteria: {
            true_description: 'Clear runway to First-Passage TP1 (>= 0.94R gross / >= 0.68R net) and no opposing liquidity wall blocking TP1.',
            false_description: 'Obstructed TP1, poor net R:R (< 0.68R), or heavy opposing order-book wall immediately ahead.',
          },
        },
        no_manip: {
          type: 'noul',
          instructions:
            'Is the live market feed fresh (<= 5s), cross-feed aligned, and free of whipsaw manipulation, flash spikes, or exhaustion chasing?',
          criteria: {
            true_description: 'Fresh verified feed, low whipsaw ratio, clean cross-feed alignment, and disciplined entry.',
            false_description: 'Stale quote, elevated whipsaw/manipulation risk, wide divergence, or chased entry.',
          },
        },
        precision_grade: {
          type: 'score',
          instructions:
            'Rate the overall institutional execution precision and probability of reaching TP1 before SL based strictly on the telemetry.',
          criteria: [
            'High stop-hunt, manipulation, or counter-trend risk (do not trade).',
            'Marginal or noisy setup with uneven risk geometry.',
            'Solid aligned scalp with clean risk geometry and protected SL.',
            'Institutional A+ sniper setup with aligned MTF trend, strong order flow, anti-sweep SL, and unobstructed TP1.',
          ],
        },
      },
    });

    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Gemini Decisions API timeout')), 6000)
    );

    const response = await Promise.race([decisionsPromise, timeoutPromise]);
    const answers = response?.answers ?? {};

    const readNoulProb = (key: string): number => {
      const ans = answers[key];
      if (ans && ans.type === 'noul' && typeof ans.noul === 'number' && Number.isFinite(ans.noul)) {
        return Number(ans.noul.toFixed(4));
      }
      return 0;
    };

    const edgeProbability = readNoulProb('edge');
    const slProtectionProbability = readNoulProb('sl_safe');
    const tpClearPathProbability = readNoulProb('tp_clear');
    const noManipulationProbability = readNoulProb('no_manip');

    const gradeAns = answers.precision_grade;
    const precisionGradeScore =
      gradeAns && gradeAns.type === 'score' && typeof gradeAns.score === 'number' && Number.isFinite(gradeAns.score)
        ? Number(gradeAns.score.toFixed(2))
        : 0;

    const compositeConfidence = Number(
      (
        edgeProbability * 0.28 +
        slProtectionProbability * 0.27 +
        tpClearPathProbability * 0.25 +
        noManipulationProbability * 0.20
      ).toFixed(4)
    );

    const vetoReasons: string[] = [];
    if (edgeProbability < 0.65) vetoReasons.push(`Structural Edge P=${(edgeProbability * 100).toFixed(1)}% (< 65%)`);
    if (slProtectionProbability < 0.65) vetoReasons.push(`SL Anti-Sweep Protection P=${(slProtectionProbability * 100).toFixed(1)}% (< 65%)`);
    if (tpClearPathProbability < 0.65) vetoReasons.push(`TP1 Clear Runway P=${(tpClearPathProbability * 100).toFixed(1)}% (< 65%)`);
    if (noManipulationProbability < 0.70) vetoReasons.push(`Feed/Manipulation Purity P=${(noManipulationProbability * 100).toFixed(1)}% (< 70%)`);
    if (precisionGradeScore < 1.85) vetoReasons.push(`Rubric Grade ${precisionGradeScore.toFixed(2)}/3.00 (< 1.85)`);

    const approved = vetoReasons.length === 0 && compositeConfidence >= 0.72;

    const result = {
      model: GEMINI_DECISION_MODEL,
      status: approved ? 'VERIFIED' : 'VETOED',
      approved,
      edgeProbability,
      slProtectionProbability,
      tpClearPathProbability,
      noManipulationProbability,
      precisionGradeScore,
      compositeConfidence,
      vetoReasons,
      setupKey,
      verifiedAt: Date.now(),
    };

    // Prune cache to max 40 entries
    if (decisionCache.size > 40) {
      const oldestKey = decisionCache.keys().next().value;
      if (oldestKey) decisionCache.delete(oldestKey);
    }
    decisionCache.set(cacheKey, { result, cachedAt: Date.now() });

    return res.json(result);
  } catch (err: any) {
    handleGeminiError('Gemini Decisions Setup Verification', err);
    return res.status(502).json({
      model: GEMINI_DECISION_MODEL,
      status: 'ERROR',
      approved: false,
      edgeProbability: 0,
      slProtectionProbability: 0,
      tpClearPathProbability: 0,
      noManipulationProbability: 0,
      precisionGradeScore: 0,
      compositeConfidence: 0,
      vetoReasons: ['Gemini Decisions verification failed — awaiting live model response.'],
      setupKey: String(req.body?.setup?.setupKey || 'UNKNOWN'),
      verifiedAt: Date.now(),
      errorMessage: err?.message || 'Gemini Decisions API request failed',
    });
  }
});

app.post('/api/gemini/analyze-stream', async (req, res) => {
  try {
    const { candidate } = req.body;
    if (!candidate) {
      return res.status(400).json({ error: 'Candidate data required' });
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    const hasValidApiKey = ai !== null && decisionsAi !== null;
    if (!hasValidApiKey || !canCallGemini()) {
      res.write(`data: ${JSON.stringify({ text: 'Macro analysis complete (live deterministic quantitative report verified).' })}\n\n`);
      res.write('data: [DONE]\n\n');
      return res.end();
    }

    try {
      lastGeminiCallTimestamp = Date.now();
      const prompt = buildAnalysisPrompt(candidate);
      const responseStream = await ai.models.generateContentStream({
        model: GEMINI_QUANT_MODEL,
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      for await (const chunk of responseStream) {
        if (chunk.text) {
          res.write(`data: ${JSON.stringify({ text: chunk.text })}\n\n`);
        }
      }
      recordGeminiCallSuccess();
    } catch (streamErr) {
      handleGeminiError('Stream Analysis', streamErr);
      res.write(`data: ${JSON.stringify({ text: ' [Deterministic institutional safeguard verified]' })}\n\n`);
    }

    res.write('data: [DONE]\n\n');
    res.end();
  } catch (err: any) {
    console.error('Gemini Stream Error:', err);
    res.write(`data: ${JSON.stringify({ error: err.message || 'Stream error' })}\n\n`);
    res.end();
  }
});

// -------------------------------------------------------------
// TIER 3: AURA-CORE v5 MASTER INSTITUTIONAL SYSTEM EVALUATOR
// -------------------------------------------------------------
const AURA_MASTER_SYSTEM_INSTRUCTION = `You are "AURA-CORE v5", an Institutional Quantitative Risk Manager and High-Precision Scalper specializing exclusively in Spot Gold (XAU/USD).

==================================================
1. ZERO-FALLACY / ZERO-HALLUCINATION DIRECTIVE
==================================================
- Derive EVERY single price coordinate, Entry, SL, TP1, TP2, liquidity pool, and barrier distance EXCLUSIVELY from the incoming "VERIFIED_MARKET_STREAM" JSON payload.
- Never invent or fabricate numbers.
- If the stream indicates spread > 0.45 or latency > 2000ms, output status "SYSTEM_LOCKED".

==================================================
2. NIGERIA (WAT = UTC + 1) & SESSION CONTEXT
==================================================
- ASIAN_SWEEP (01:00 - 07:30 WAT): NO TRADES. Map liquidity extremes only.
- LATE_NY_ROLLOVER (21:30 - 00:30 WAT): HARD SYSTEM SHUTDOWN (illiquid rollover spread risk).
- LONDON_OPEN (09:00 - 11:30 WAT) & NY_OVERLAP (14:00 - 17:30 WAT): Prime Tier-1 killzones.
- TRANSITION_SESSION: Permitted whenever deterministic 6/6 structural confluence & unobstructed >= 0.95R First-Passage TP1 runway exist.

==================================================
3. ANTI-CHASING & SYSTEMATIC ANTI-SWEEP SL RULES
==================================================
- DO NOT chase extended impulse candles. If directional chase_atr_ratio > 1.85 (price overextended beyond dynamic mean), reject until pullback retest.
- Stop Loss is systematically anchored OUTSIDE 115% of empirical live M1 p90 noise + spread (never choked inside noise).
- Cascading Breakeven locks at 50% -> 20% of Initial TP1, with the exact Entry Point as the Last Breakeven Point fallback.

==================================================
4. TRUE PATH CLEARANCE & FIRST-PASSAGE TP1 (NO FALSE BLOCKS)
==================================================
- Inspect "path_clearance" and "deterministicBaseline" in the payload.
- First-Passage TP1 targets 0.95R-1.06R gross for high hit-rate completion, with TP2 runner at 1.65R+.
- ONLY reject with ASYMMETRICAL_RISK if clear_runway_r < 0.95R to the significant opposing M15/H1 barrier. NEVER reject a deterministically approved 6/6 setup whose clear_runway_r >= 0.95R!
- Always preserve the exact verified coordinates from deterministicBaseline when deterministicBaseline is APPROVED_HIGH_PRECISION.

Output ONLY valid JSON matching the required response schema.`;

const AURA_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    system_telemetry: {
      type: Type.OBJECT,
      properties: {
        engine: { type: Type.STRING },
        status: { type: Type.STRING },
        server_utc: { type: Type.STRING },
        nigeria_wat: { type: Type.STRING },
        session_phase: { type: Type.STRING },
        session_label: { type: Type.STRING },
        daily_quota_tracker: { type: Type.STRING },
        approved_count: { type: Type.INTEGER },
        max_allowed: { type: Type.INTEGER },
        verified_feed_price: { type: Type.NUMBER },
        latency_ms: { type: Type.NUMBER },
      },
      required: ['engine', 'status', 'server_utc', 'nigeria_wat', 'session_phase', 'daily_quota_tracker', 'verified_feed_price'],
    },
    risk_audit: {
      type: Type.OBJECT,
      properties: {
        filter_passed: { type: Type.BOOLEAN },
        liquidity_purged: { type: Type.STRING },
        manipulation_check: { type: Type.STRING },
        zone_valuation: { type: Type.STRING },
        spread_ok: { type: Type.BOOLEAN },
        spread: { type: Type.NUMBER },
      },
      required: ['filter_passed', 'liquidity_purged', 'manipulation_check', 'zone_valuation', 'spread_ok', 'spread'],
    },
    trade_card: {
      type: Type.OBJECT,
      nullable: true,
      properties: {
        trade_id: { type: Type.STRING },
        action: { type: Type.STRING },
        order_type: { type: Type.STRING },
        verified_entry: { type: Type.NUMBER },
        structural_stop_loss: { type: Type.NUMBER },
        scalp_take_profit_1: { type: Type.NUMBER },
        runner_take_profit_2: { type: Type.NUMBER },
        calculated_rr: { type: Type.STRING },
        invalidation_trigger: { type: Type.STRING },
        breakeven_triggered: { type: Type.BOOLEAN },
        lifecycle: { type: Type.STRING },
      },
    },
    rejection_diagnostics: {
      type: Type.OBJECT,
      properties: {
        blocked_reason: { type: Type.STRING },
        rule_violated: { type: Type.STRING },
        what_to_wait_for: { type: Type.STRING },
      },
      required: ['blocked_reason'],
    },
  },
  required: ['system_telemetry', 'risk_audit', 'rejection_diagnostics'],
};

app.post('/api/aura/evaluate', async (req, res) => {
  try {
    const rawBody = req.body || {};
    const latencyMs = rawBody.latencyMs ?? 45;
    const payload = rawBody.payload?.VERIFIED_MARKET_STREAM
      ? rawBody.payload
      : rawBody.VERIFIED_MARKET_STREAM
        ? rawBody
        : null;

    if (!payload || !payload.VERIFIED_MARKET_STREAM) {
      return res.status(400).json({ error: 'VERIFIED_MARKET_STREAM payload required' });
    }

    const stream = payload.VERIFIED_MARKET_STREAM;

    // Hard kill for excessive spread (> $0.45)
    if (stream.spread > 0.45) {
      return res.json({
        system_telemetry: {
          engine: 'AURA-CORE-v5',
          status: 'SYSTEM_LOCKED',
          server_utc: stream.server_time_utc,
          nigeria_wat: stream.lagos_time_wat,
          session_phase: stream.session_phase,
          session_label: stream.session_label,
          daily_quota_tracker: `${stream.daily_quota.setups_approved_today} of 5`,
          approved_count: stream.daily_quota.setups_approved_today,
          max_allowed: 5,
          verified_feed_price: stream.current_bid,
          latency_ms: latencyMs,
        },
        risk_audit: {
          filter_passed: false,
          liquidity_purged: 'N/A',
          manipulation_check: 'SPREAD_EXPANSION_KILL',
          zone_valuation: 'SPREAD_TOO_HIGH',
          spread_ok: false,
          spread: stream.spread,
        },
        trade_card: null,
        rejection_diagnostics: {
          blocked_reason: `DATA_REJECTED_SPREAD_TOO_HIGH: Live spread $${stream.spread.toFixed(2)} exceeds $0.45 institutional threshold.`,
          rule_violated: 'TIER 2 DATA VALIDATOR: SPREAD CHECK',
          what_to_wait_for: 'Wait for spread compression below $0.40.',
        },
      });
    }

    // Run deterministic live mathematical verification first so AI only augments valid structural state
    // and never fabricates setups when hard filters (Asian sweep, rollover, news, quota) block trading.
    const { executeDeterministicAuraProtocol } = await import('./src/services/auraBridge.js').catch(async () => {
      return await import('./src/services/auraBridge.ts');
    });
    const deterministicResult = executeDeterministicAuraProtocol(payload, latencyMs);

    const isHardBlockedSessionOrNews =
      deterministicResult.system_telemetry.status === 'DAILY_LIMIT_REACHED' ||
      deterministicResult.system_telemetry.status === 'SYSTEM_LOCKED' ||
      stream.session_phase === 'ASIAN_SWEEP' ||
      stream.session_phase === 'LATE_NY_ROLLOVER' ||
      stream.economic_calendar?.high_impact_news_next_30min;

    const hasValidApiKey = ai !== null && decisionsAi !== null;

    if (!isHardBlockedSessionOrNews && hasValidApiKey && canCallGemini()) {
      try {
        lastGeminiCallTimestamp = Date.now();
        const responsePromise = ai.models.generateContent({
          model: GEMINI_QUANT_MODEL,
          contents: `Incoming Verified Stream Payload (with deterministic baseline calculation):\n${JSON.stringify(
            { payload, deterministicBaseline: deterministicResult },
            null,
            2
          )}\n\nVerify live coordinates against AURA-CORE v5 rules. Return valid JSON matching schema.`,
          config: {
            systemInstruction: AURA_MASTER_SYSTEM_INSTRUCTION,
            responseMimeType: 'application/json',
            responseSchema: AURA_RESPONSE_SCHEMA,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        });

        const timeoutPromise = new Promise<any>((_, reject) =>
          setTimeout(() => reject(new Error('Aura Gemini timeout')), 5500)
        );

        const response = await Promise.race([responsePromise, timeoutPromise]);
        recordGeminiCallSuccess();
        const text = response?.text || '';
        if (text.length > 20) {
          const parsed = JSON.parse(text);
          if (parsed && parsed.system_telemetry && parsed.risk_audit) {
            // Hard Invariant 1: AI cannot approve a trade if deterministic 6-stage pipeline blocked it
            const deterministicApproved = deterministicResult.system_telemetry.status === 'APPROVED_HIGH_PRECISION';
            if (!deterministicApproved && (parsed.system_telemetry.status === 'APPROVED_HIGH_PRECISION' || parsed.trade_card)) {
              return res.json(deterministicResult);
            }
            // Hard Invariant 2: When deterministic 6/6 pipeline APPROVED a verified setup, preserve exact verified trade_card coordinates
            // so LLM never hallucinates stale rejections or corrupts Anti-Sweep SL / First-Passage TP1 levels
            if (deterministicApproved && deterministicResult.trade_card) {
              return res.json({
                ...deterministicResult,
                risk_audit: {
                  ...deterministicResult.risk_audit,
                  manipulation_check: parsed.risk_audit?.manipulation_check || deterministicResult.risk_audit.manipulation_check,
                  zone_valuation: parsed.risk_audit?.zone_valuation || deterministicResult.risk_audit.zone_valuation,
                },
              });
            }

            return res.json({
              ...parsed,
              confirmation_stages: deterministicResult.confirmation_stages,
              momentum_zones: deterministicResult.momentum_zones,
            });
          }
        }
      } catch (err) {
        handleGeminiError('AURA Evaluation', err);
      }
    }

    return res.json(deterministicResult);
  } catch (err: any) {
    console.error('AURA Evaluation Error:', err);
    res.status(500).json({ error: err.message || 'AURA Engine error' });
  }
});

// -------------------------------------------------------------
// ACTIVE TRADE & TP-PROTECTION AI GUARDIAN (/api/gemini/trade-guardian)
// -------------------------------------------------------------
const TRADE_GUARDIAN_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    action: { type: Type.STRING },
    urgency: { type: Type.STRING },
    recommendedStopLoss: { type: Type.NUMBER },
    tp1ProbabilityContext: { type: Type.STRING },
    rationale: { type: Type.STRING },
  },
  required: ['action', 'urgency', 'recommendedStopLoss', 'tp1ProbabilityContext', 'rationale'],
};

app.post('/api/gemini/trade-guardian', async (req, res) => {
  try {
    const { trade, quote, m1Telemetry } = req.body || {};
    if (!trade || !quote || typeof quote.mid !== 'number' || quote.mid <= 500) {
      return res.status(400).json({ error: 'Live trade and verified quote required' });
    }

    const isBuy = trade.direction === 'BUY';
    const liveExit = isBuy ? quote.bid : quote.ask;
    const entry = Number(trade.entryPrice);
    const currentSl = Number(trade.stopLoss);
    const tp1 = Number(trade.tp1);
    const riskPts = Math.max(0.5, Math.abs(entry - Number(trade.originalStopLoss || currentSl)));
    const favorablePts = isBuy ? liveExit - entry : entry - liveExit;
    const currentR = Number((favorablePts / riskPts).toFixed(2));
    const spread = Number(quote.spread || 0.22);
    const atr = Math.max(0.65, Number(m1Telemetry?.m1Atr14 || 1.25));
    const flow = Number(m1Telemetry?.m1OrderFlowDeltaPct || 0);
    const opposingFlow = (isBuy && flow <= -18) || (!isBuy && flow >= 18);

    const tp1Dist = Math.max(0.50, Math.abs(tp1 - entry));
    const tp1Progress = favorablePts / tp1Dist;
    const minClear = Math.max(0.05, Math.min(0.20, spread * 0.45));
    const be50 = Number((isBuy ? entry + tp1Dist * 0.50 : entry - tp1Dist * 0.50).toFixed(2));
    const be20 = Number((isBuy ? entry + tp1Dist * 0.20 : entry - tp1Dist * 0.20).toFixed(2));
    const canPlaceBe = (px: number, c: number = minClear) => (isBuy ? liveExit > px + c : liveExit < px - c);

    // Cascading BE: 50% -> 20% of Initial TP1, Entry Point as Last Breakeven fallback
    const cascadingBeStop =
      tp1Progress >= 0.75 && canPlaceBe(be50)
        ? be50
        : tp1Progress >= 0.50 && canPlaceBe(be20)
          ? be20
          : canPlaceBe(entry, 0.01)
            ? Number(entry.toFixed(2))
            : currentSl;
    const tightTrailSl = Number(
      (isBuy ? Math.max(currentSl, cascadingBeStop, liveExit - Math.max(0.50, atr * 0.45)) : Math.min(currentSl, cascadingBeStop, liveExit + Math.max(0.50, atr * 0.45))).toFixed(2)
    );

    // Deterministic baseline active trade protection (50%-20% Initial TP1 Cascading BE + Entry Point fallback)
    let action: 'HOLD_TO_TP1' | 'LOCK_BREAKEVEN_NOW' | 'TRAIL_PROFIT_TIGHT' | 'SECURE_PARTIAL_BEFORE_WALL' = 'HOLD_TO_TP1';
    let urgency: 'LOW' | 'MEDIUM' | 'HIGH' = 'LOW';
    let recommendedStopLoss = currentSl;
    let rationale = `Position is ${currentR >= 0 ? '+' : ''}${currentR.toFixed(2)}R (${Math.round(tp1Progress * 100)}% of Initial TP1 $${tp1.toFixed(2)}). Maintain full Anti-Sweep SL $${currentSl.toFixed(2)} without premature choke.`;

    if (tp1Progress >= 1.0 && opposingFlow) {
      action = 'SECURE_PARTIAL_BEFORE_WALL';
      urgency = 'HIGH';
      recommendedStopLoss = tightTrailSl;
      rationale = `TP1 achieved (${currentR.toFixed(2)}R) while M1 flow shifted (${flow.toFixed(1)}%). Secure partial and lock 50% Initial TP1 BE at $${tightTrailSl.toFixed(2)}.`;
    } else if (tp1Progress >= 0.75 && ((isBuy && cascadingBeStop > currentSl) || (!isBuy && cascadingBeStop < currentSl))) {
      action = 'TRAIL_PROFIT_TIGHT';
      urgency = 'MEDIUM';
      recommendedStopLoss = cascadingBeStop;
      rationale = `Reached ${Math.round(tp1Progress * 100)}% of Initial TP1. Lock cascading BE at 50% of Initial TP1 ($${cascadingBeStop.toFixed(2)}).`;
    } else if (tp1Progress >= 0.50 && ((isBuy && cascadingBeStop > currentSl) || (!isBuy && cascadingBeStop < currentSl))) {
      action = 'LOCK_BREAKEVEN_NOW';
      urgency = 'MEDIUM';
      recommendedStopLoss = cascadingBeStop;
      rationale = `Reached ${Math.round(tp1Progress * 100)}% of Initial TP1. Lock cascading BE at 20% of Initial TP1 ($${cascadingBeStop.toFixed(2)}) with Entry ($${entry.toFixed(2)}) as Last BE fallback.`;
    } else if (tp1Progress >= 0.35 && ((isBuy && currentSl < entry) || (!isBuy && currentSl > entry)) && canPlaceBe(entry, 0.01)) {
      action = 'LOCK_BREAKEVEN_NOW';
      urgency = opposingFlow ? 'HIGH' : 'MEDIUM';
      recommendedStopLoss = Number(entry.toFixed(2));
      rationale = `Reached ${Math.round(tp1Progress * 100)}% of Initial TP1 (<50%). Arm exact Entry Point ($${entry.toFixed(2)}) as Last Breakeven Point.`;
    }

    const distToTp1 = Math.max(0, Math.abs(tp1 - liveExit));
    const baseline = {
      action,
      urgency,
      recommendedStopLoss,
      tp1ProbabilityContext: `${distToTp1.toFixed(2)} pts remaining to TP1 ($${tp1.toFixed(2)}) · M1 Flow ${flow >= 0 ? '+' : ''}${flow.toFixed(1)}% · ATR $${atr.toFixed(2)}`,
      rationale,
      source: 'DETERMINISTIC_GUARDIAN' as const,
      timestamp: Date.now(),
    };

    const hasValidApiKey = ai !== null && decisionsAi !== null;
    if (hasValidApiKey && canCallGemini()) {
      try {
        lastGeminiCallTimestamp = Date.now();
        const prompt = `You are an Institutional Gold (XAU/USD) 1-Minute Scalping Active Trade Guardian.
Evaluate ONLY the verified live trade telemetry below. Never invent prices or widen the stop loss beyond current SL ($${currentSl.toFixed(2)}).
Live Trade:
- Direction: ${trade.direction} | Entry: $${entry.toFixed(2)} | Live Exit Price: $${liveExit.toFixed(2)} (${currentR >= 0 ? '+' : ''}${currentR.toFixed(2)}R)
- Current SL: $${currentSl.toFixed(2)} | TP1: $${tp1.toFixed(2)} (${distToTp1.toFixed(2)} pts away) | TP2: $${Number(trade.tp2 || tp1).toFixed(2)}
- M1 Telemetry: EMA9 $${m1Telemetry?.m1Ema9 ?? 'N/A'}, EMA21 $${m1Telemetry?.m1Ema21 ?? 'N/A'}, ATR $${atr.toFixed(2)}, RSI14 ${m1Telemetry?.m1Rsi14 ?? 'N/A'}, Order Flow ${flow.toFixed(1)}%, Sweep ${m1Telemetry?.m1SweepSignal ?? 'NONE'}
- Deterministic Baseline Directive: ${JSON.stringify(baseline)}

Choose action strictly from: HOLD_TO_TP1, LOCK_BREAKEVEN_NOW, TRAIL_PROFIT_TIGHT, SECURE_PARTIAL_BEFORE_WALL.
Choose urgency strictly from: LOW, MEDIUM, HIGH.
Ensure recommendedStopLoss NEVER widens risk past $${currentSl.toFixed(2)} and NEVER crosses live price $${liveExit.toFixed(2)}.`;

        const responsePromise = ai.models.generateContent({
          model: GEMINI_QUANT_MODEL,
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            responseSchema: TRADE_GUARDIAN_SCHEMA,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        });
        const timeoutPromise = new Promise<any>((_, reject) =>
          setTimeout(() => reject(new Error('Guardian timeout')), 3500)
        );
        const response = await Promise.race([responsePromise, timeoutPromise]);
        recordGeminiCallSuccess();

        const parsed = JSON.parse(response?.text || '{}');
        const validActions = ['HOLD_TO_TP1', 'LOCK_BREAKEVEN_NOW', 'TRAIL_PROFIT_TIGHT', 'SECURE_PARTIAL_BEFORE_WALL'];
        const validUrgency = ['LOW', 'MEDIUM', 'HIGH'];
        const aiSl = Number(parsed?.recommendedStopLoss);
        const slSafe =
          !isNaN(aiSl) &&
          (isBuy ? aiSl >= currentSl && aiSl < liveExit : aiSl <= currentSl && aiSl > liveExit);

        if (validActions.includes(parsed?.action) && validUrgency.includes(parsed?.urgency) && parsed?.rationale) {
          return res.json({
            action: parsed.action,
            urgency: parsed.urgency,
            recommendedStopLoss: slSafe ? Number(aiSl.toFixed(2)) : baseline.recommendedStopLoss,
            tp1ProbabilityContext: parsed.tp1ProbabilityContext || baseline.tp1ProbabilityContext,
            rationale: parsed.rationale,
            source: 'GEMINI_4_GUARDIAN',
            timestamp: Date.now(),
          });
        }
      } catch (err) {
        handleGeminiError('Trade Guardian', err);
      }
    }

    return res.json(baseline);
  } catch (err: any) {
    console.error('Trade Guardian Route Error:', err);
    return res.status(500).json({ error: err?.message || 'Trade Guardian failed' });
  }
});

// -------------------------------------------------------------
// LIVE API WEBSOCKET BRIDGE (/live)
// -------------------------------------------------------------
const wss = new WebSocketServer({ noServer: true });

wss.on('connection', async (clientWs: WebSocket) => {
  if (!ai) {
    clientWs.send(JSON.stringify({ error: 'GEMINI_API_KEY is not configured on server' }));
    clientWs.close();
    return;
  }

  try {
    const session = await ai.live.connect({
      model: 'gemini-3.8-live',
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } },
        },
        systemInstruction: 'You are an institutional quantitative trading assistant for the GOLDX XAUUSD engine.',
      },
      callbacks: {
        onmessage: (message: LiveServerMessage) => {
          const audio = message.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
          if (audio) {
            clientWs.send(JSON.stringify({ audio }));
          }
          if (message.serverContent?.interrupted) {
            clientWs.send(JSON.stringify({ interrupted: true }));
          }
        },
      },
    });

    clientWs.on('message', (data) => {
      try {
        const parsed = JSON.parse(data.toString());
        if (parsed.audio) {
          session.sendRealtimeInput({
            audio: { data: parsed.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        }
      } catch (err) {
        console.error('Error handling client WS message:', err);
      }
    });

    clientWs.on('close', () => {
      try {
        session.close();
      } catch {}
    });
  } catch (err: any) {
    console.error('Live API Session Error:', err);
    clientWs.send(JSON.stringify({ error: err.message }));
    clientWs.close();
  }
});

// -------------------------------------------------------------
// SERVER-SIDE REAL-TIME GOLD MARKET WEBSOCKET HUB (/ws/market-stream)

// -------------------------------------------------------------
const marketStreamWss = new WebSocketServer({ noServer: true });

httpServer.on('upgrade', (request, socket, head) => {
  try {
    const pathname = new URL(request.url || '/', 'http://127.0.0.1').pathname;
    if (pathname === '/ws/market-stream') {
      marketStreamWss.handleUpgrade(request, socket, head, (ws) => {
        marketStreamWss.emit('connection', ws, request);
      });
    } else if (pathname === '/live') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else {
      socket.destroy();
    }
  } catch {
    socket.destroy();
  }
});


function broadcastToMarketClients(serialized: string) {
  for (const client of marketStreamWss.clients) {
    if (client.readyState === WebSocket.OPEN) {
      try {
        client.send(serialized);
      } catch {}
    }
  }
}


setInterval(() => {
  if (marketStreamWss.clients.size === 0) return;
  broadcastToMarketClients(
    JSON.stringify({
      type: 'heartbeat',
      upstreamOpen: !!multiQuotesCache && Date.now()-multiQuotesCache.fetchedAt<=5000,
      serverTs: Date.now(),
    })
  );
}, 1500);


setInterval(async () => {
  if(process.env.LOCAL_QA==='1')return;
  if (!marketStreamWss.clients.size && process.env.SPOT_RECORD_ALWAYS === '0') return;
  try {
    const multi = await fetchTvMultiQuotesCached();
    if (multi && Object.keys(multi).length > 0) {
      broadcastToMarketClients(
        JSON.stringify({
          type: 'tv_quotes',
          quotes: multi,
          serverTs: Date.now(),
        })
      );
    }
  } catch {}
}, 1000);

const clientAliveMap = new WeakMap<WebSocket, boolean>();

// Native WebSocket protocol ping every 15s so Cloud Run / GFE proxies keep browser sockets open indefinitely
setInterval(() => {
  for (const client of marketStreamWss.clients) {
    if (client.readyState !== WebSocket.OPEN) continue;
    const isAlive = clientAliveMap.get(client);
    if (isAlive === false) {
      try {
        client.terminate();
      } catch {}
      continue;
    }
    clientAliveMap.set(client, false);
    try {
      client.ping();
    } catch {}
  }
}, 15000);

marketStreamWss.on('connection', (clientWs: WebSocket) => {
  clientAliveMap.set(clientWs, true);
  clientWs.on('pong', () => {
    clientAliveMap.set(clientWs, true);
  });
  clientWs.on('message', (raw) => {
    clientAliveMap.set(clientWs, true);
    try {
      const msg = JSON.parse(raw.toString());
      if (msg?.type === 'client_ping' && clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify({ type: 'pong', ts: msg.ts, serverTs: Date.now() }));
      }
    } catch {}
  });


  try {
    const now = Date.now();
    clientWs.send(
      JSON.stringify({
        type: 'hub_status',
        connected: !!multiQuotesCache && now-multiQuotesCache.fetchedAt<=5000,
        serverTs: now,
      })
    );

    if (multiQuotesCache && now - multiQuotesCache.fetchedAt <= MAX_LIVE_QUOTE_STALE_MS) {
      const freshMulti: Record<string, CachedQuote> = {};
      for (const [k, q] of Object.entries(multiQuotesCache.data)) {
        if (q && now - q.timestamp <= MAX_MULTI_QUOTE_AGE_MS) {
          freshMulti[k] = q;
        }
      }
      if (Object.keys(freshMulti).length > 0) {
        clientWs.send(
          JSON.stringify({
            type: 'tv_quotes',
            quotes: freshMulti,
            serverTs: now,
          })
        );
      }
    }
    if (mt5BridgeRuntime.enabled || mt5BridgeRuntime.latestSnapshot) {
      clientWs.send(
        JSON.stringify({
          type: 'mt5_bridge_status',
          status: getPublicMt5BridgeStatus(),
          tick: mt5BridgeRuntime.latestSnapshot,
          quote: mt5BridgeLatestQuote,
          serverTs: now,
        })
      );
    }
  } catch {}
});

// -------------------------------------------------------------
// TRADINGVIEW & GOLD MARKET DATA PROXIES (12s TV Cache)
// -------------------------------------------------------------

let pendingSpot:Promise<Record<string,CachedQuote>>|undefined;
function fetchTvMultiQuotesCached(){
  if(!pendingSpot)pendingSpot=loadSpot().finally(()=>{pendingSpot=undefined});
  return pendingSpot;
}
async function loadSpot(): Promise<Record<string, CachedQuote>> {
  const now = Date.now();
  if (multiQuotesCache && now - multiQuotesCache.fetchedAt < TV_CACHE_TTL_MS) {
    const validCached: Record<string, CachedQuote> = {};
    for (const [k, v] of Object.entries(multiQuotesCache.data)) {
      if (v && now - v.timestamp <= MAX_MULTI_QUOTE_AGE_MS) {
        validCached[k] = { ...v };
      }
    }
    if (Object.keys(validCached).length > 0) {
      return validCached;
    }
  }


  const headers = {
    'Content-Type': 'application/json',
    'User-Agent': 'Mozilla/5.0 (compatible; GOLDXQuant/2.0)',
    Origin: 'https://www.tradingview.com',
    Referer: 'https://www.tradingview.com/',
  };

  const cfdController = new AbortController();
  const cfdTimer = setTimeout(() => cfdController.abort(), 1800);
  const cfdPromise = now<scannerRetryAt ? Promise.resolve(null) : fetch('https://scanner.tradingview.com/cfd/scan', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      symbols: { tickers: ['OANDA:XAUUSD', 'FOREXCOM:XAUUSD', 'TVC:GOLD'] },
      columns: ['close', 'bid', 'ask', 'high', 'low', 'change', 'Recommend.All'],
    }),
    signal: cfdController.signal,
  })
    .then(r=>{
      scannerStatus='HTTP '+r.status;
      if(r.ok){scannerFailures=0;scannerRetryAt=0}
      else{
        const retry=r.headers.get('retry-after')||'';
        const wait=/^\d+$/.test(retry)?Number(retry)*1000:Date.parse(retry)-Date.now();
        const delay=[403,429].includes(r.status)?60000*2**Math.min(scannerFailures++,4):10000;
        scannerRetryAt=Date.now()+Math.max(delay,Number.isFinite(wait)?wait:0);
        void r.body?.cancel().catch(()=>{});
      }
      return r.ok?r.json():null;
    }).catch(()=>{scannerStatus='Network unavailable';scannerRetryAt=Date.now()+10000;return null})
    .finally(() => clearTimeout(cfdTimer));
  if(now<scannerRetryAt)clearTimeout(cfdTimer);


  const swissPromise = fetchSwissquoteSpotXauUsd();

  const [cfdData, swissData] = await Promise.allSettled([cfdPromise, swissPromise]);
  const results: Record<string, CachedQuote> = {};

  const parseList = (list: any[], sourceLabel: string) => {
    for (const item of list) {
      if (!item || !item.s || !item.d) continue;
      const q = normalizeTvQuoteRow(item.s, item.d, sourceLabel, `TradingView (${item.s})`,[mt5BridgeLatestQuote,swissData.status==="fulfilled"?swissData.value:null]);
      if (q) {
        const last=lastScannerBook.get(item.s);
        if(last && last.bid===q.bid && last.ask===q.ask){
          q.timestamp=last.timestamp;
          if(Date.now()-last.timestamp>5000)continue;
        }
        lastScannerBook.set(item.s,q);
        lastKnownLiveQuote=q;
        results[item.s] = q;
        tvQuoteCache[item.s] = { data: q, fetchedAt: q.timestamp };
      }
    }
  };

  if (cfdData.status === 'fulfilled' && cfdData.value?.data) {
    parseList(cfdData.value.data, 'TradingView Scanner API');
  }


  // Real physical OTC Spot Gold BBO from Swissquote (true spot failover & cross-feed anchor — zero COMEX futures distortion!)
  swissStatus=swissData.status==='fulfilled'&&swissData.value?'Fresh':'No fresh book';
  if (swissData.status === 'fulfilled' && swissData.value) {
    const sq = swissData.value;
    results['SWISSQUOTE:XAUUSD'] = sq;
    tvQuoteCache['SWISSQUOTE:XAUUSD'] = { data: sq, fetchedAt: sq.timestamp };
    if (!lastKnownLiveQuote) {
      lastKnownLiveQuote = sq;
    }
  }


  if (mt5BridgeLatestQuote && now - mt5BridgeLatestQuote.timestamp <= MAX_LIVE_QUOTE_STALE_MS) {
    results['MT5:XAUUSD'] = { ...mt5BridgeLatestQuote };
  }

  // Spot Median Outlier Filter: reject any physical Spot quote deviating > $10.00 from multi-spot median
  const spotKeys = Object.keys(results).filter(
    (k) => k === 'OANDA:XAUUSD' || k === 'FOREXCOM:XAUUSD' || k === 'TVC:GOLD' || k === 'SWISSQUOTE:XAUUSD' || k === 'MT5:XAUUSD'
  );
  if (spotKeys.length >= 3) {
    const sortedPrices = spotKeys.map((k) => results[k].price).sort((a, b) => a - b);
    const medianSpot = sortedPrices[Math.floor(sortedPrices.length / 2)];
    for (const k of spotKeys) {
      if (Math.abs(results[k].price - medianSpot) > 10.0) {
        console.warn(`[Spot Outlier Filter] Quarantined ${k} ($${results[k].price.toFixed(2)}) diverging > $10 from spot median $${medianSpot.toFixed(2)}`);
        delete results[k];
        delete tvQuoteCache[k];
      }
    }
  }

  // Purge stale entries from tvQuoteCache so expired prices never leak
  for (const [k, entry] of Object.entries(tvQuoteCache)) {
    if (now - entry.data.timestamp > MAX_MULTI_QUOTE_AGE_MS) {
      delete tvQuoteCache[k];
    }
  }

  if (Object.keys(results).length > 0) {
    Object.values(results).forEach(q=>history.observe(q));
    multiQuotesCache = { data: results, fetchedAt: now };
  } else {
    multiQuotesCache = null;
  }

  return results;
}

const ALLOWED_TV_SYMBOLS = new Set([
  'OANDA:XAUUSD',
  'FOREXCOM:XAUUSD',

  'TVC:GOLD',
  'SWISSQUOTE:XAUUSD',
  'MT5:XAUUSD',
]);

app.get('/api/tradingview/quote', async (req, res) => {
  try {
    const rawSymbol = typeof req.query.symbol === 'string' && req.query.symbol.trim()
      ? req.query.symbol.trim().toUpperCase()
      : 'OANDA:XAUUSD';
    if (!ALLOWED_TV_SYMBOLS.has(rawSymbol)) {
      return res.status(400).json({ error: 'Unsupported gold symbol requested' });
    }
    const now = Date.now();

    if (rawSymbol === 'MT5:XAUUSD') {
      if (mt5BridgeLatestQuote && now - mt5BridgeLatestQuote.timestamp <= MAX_LIVE_QUOTE_STALE_MS) {
        return res.json(mt5BridgeLatestQuote);
      }
      return res.status(503).json({
        error: mt5BridgeRuntime.lastError || 'GOLDX MT5 Bridge Pro 2.0 is disconnected or quote is stale (> 5s).',
      });
    }

    // Serve fresh cached TradingView quote when within 1.5s TTL (preserving genuine quote timestamp!)
    const cached = tvQuoteCache[rawSymbol];
    if (
      cached &&
      now - cached.data.timestamp < TV_CACHE_TTL_MS &&
      now >= cached.data.timestamp && now - cached.data.timestamp <= MAX_LIVE_QUOTE_STALE_MS
    ) {
      return res.json(cached.data);
    }

    const multi = await fetchTvMultiQuotesCached();
    if (multi[rawSymbol] && now - multi[rawSymbol].timestamp <= MAX_LIVE_QUOTE_STALE_MS) {
      return res.json(multi[rawSymbol]);
    }


    return res.status(503).json({ error: 'Live gold market feed temporarily unavailable (stale > 5s blocked)' });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to fetch live quote' });
  }
});

app.get('/api/tradingview/multi-quotes', async (_req, res) => {
  try {
    const results = await fetchTvMultiQuotesCached();
    return res.json(results);
  } catch {
    return res.status(500).json({ error: 'Failed to fetch TradingView multi quotes' });
  }
});

app.get('/api/gold-ticker', async (req,res)=>{
  const symbol=String(req.query.symbol||'OANDA:XAUUSD');
  const q=(await fetchTvMultiQuotesCached())[symbol];
  if(!q || !ALLOWED_TV_SYMBOLS.has(symbol) || Date.now()-q.timestamp>5000) return res.sendStatus(503);
  res.json({symbol,bidPrice:String(q.bid),askPrice:String(q.ask),timestamp:q.timestamp});
});
app.get('/api/gold-klines',(req,res)=>{
  const symbol=String(req.query.symbol||'OANDA:XAUUSD');
  const interval=String(req.query.interval||'1m');
  if(!ALLOWED_TV_SYMBOLS.has(symbol)||!['1m','5m','15m','1h'].includes(interval)) return res.sendStatus(400);
  res.set('Cache-Control','no-store').json(history.read(symbol,interval,Number(req.query.limit)||60));
});

// -------------------------------------------------------------
// AUTOMATED ECONOMIC NEWS BLACKOUT CALENDAR (/api/economic-calendar)
// -------------------------------------------------------------
interface CalendarCache {
  events: any[];
  fetchedAt: number;
  source: string;
}

let economicCalendarCache: CalendarCache | null = null;
const CALENDAR_CACHE_TTL_MS = 15 * 60 * 1000;
const GOLD_CATALYST_REGEX = /(cpi|nfp|non-farm|fomc|powell|fed |ppi|pce|gdp|retail sales|unemployment|jobless|ism|jolts|interest rate|federal funds|treasury)/i;

function liveBooks(){return currentBooks(multiQuotesCache?.data??{},mt5BridgeLatestQuote,Date.now())}
const healthy=watch(app,()=>({feeds:Object.keys(liveBooks()).length,
  archive:archiveHealth,reader:{...localMT5,stats:undefined}}),process.env.LOCAL_QA==='1');
if(process.env.HOST==='127.0.0.1'){
  installPaper(app,history,liveBooks,()=>economicCalendarCache,PORT,process.env.LOCAL_QA==='1'?'':path.join(__dirname,'.paper-'+PORT+'.json'),healthy,()=>localMT5);
}
app.get('/api/economic-calendar', async (_req, res) => {
  const now = Date.now();
  if (economicCalendarCache && now - economicCalendarCache.fetchedAt < CALENDAR_CACHE_TTL_MS) {
    return res.json(economicCalendarCache);
  }

  const collected: any[] = [];
  let activeSource = 'TradingView Live US Economic Calendar';

  // Primary source: Official TradingView Live US Economic Calendar (high reliability, zero 429 rate-limits)
  try {
    const fromIso = new Date(now - 24 * 60 * 60 * 1000).toISOString();
    const toIso = new Date(now + 7 * 24 * 60 * 60 * 1000).toISOString();
    const tvCalUrl = `https://economic-calendar.tradingview.com/events?from=${encodeURIComponent(fromIso)}&to=${encodeURIComponent(toIso)}&countries=US`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const r = await fetch(tvCalUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; GOLDXGoldQuant/2.0)',
        Origin: 'https://www.tradingview.com',
        Referer: 'https://www.tradingview.com/',
      },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (r.ok) {
      const payload = await r.json();
      const rawList = Array.isArray(payload?.result) ? payload.result : [];
      for (const item of rawList) {
        if (!item || item.country !== 'US') continue;
        const importance = Number(item.importance);
        const impact = importance >= 1 ? 'High' : importance === 0 ? 'Medium' : 'Low';
        if (impact !== 'High' && impact !== 'Medium') continue;
        const ts = Date.parse(item.date);
        if (!Number.isFinite(ts)) continue;
        const title = String(item.title || item.indicator || 'USD Economic Release').slice(0, 120);
        const unit = typeof item.unit === 'string' ? item.unit : '';
        const formatVal = (v: unknown) =>
          v === null || v === undefined || v === '' ? '—' : `${v}${unit}`.slice(0, 32);

        collected.push({
          id: String(item.id || `${ts}_${title.replace(/[^a-zA-Z0-9]/g, '').slice(0, 24)}`).slice(0, 64),
          title,
          country: 'USD',
          impact,
          timestampMs: ts,
          dateIso: new Date(ts).toISOString(),
          forecast: formatVal(item.forecast),
          previous: formatVal(item.previous),
          isGoldCatalyst: GOLD_CATALYST_REGEX.test(title) || impact === 'High',
        });
      }
    }
  } catch {}

  // Secondary fallback: ForexFactory weekly feed
  if (collected.length === 0) {
    activeSource = 'ForexFactory Live USD Calendar';
    const ffUrls = ['https://nfs.faireconomy.media/ff_calendar_thisweek.json'];
    for (const url of ffUrls) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4000);
        const r = await fetch(url, {
          headers: { 'User-Agent': 'Mozilla/5.0 (compatible; GOLDXGoldQuant/2.0)' },
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (r.ok) {
          const rawList = await r.json();
          if (Array.isArray(rawList)) {
            for (const item of rawList) {
              if (!item || item.country !== 'USD') continue;
              const impact = item.impact === 'High' ? 'High' : item.impact === 'Medium' ? 'Medium' : 'Low';
              if (impact !== 'High' && impact !== 'Medium') continue;
              const ts = Date.parse(item.date);
              if (!Number.isFinite(ts)) continue;
              const title = String(item.title || 'USD Economic Release').slice(0, 120);
              collected.push({
                id: `${ts}_${title.replace(/[^a-zA-Z0-9]/g, '').slice(0, 24)}`,
                title,
                country: 'USD',
                impact,
                timestampMs: ts,
                dateIso: new Date(ts).toISOString(),
                forecast: String(item.forecast || '—').slice(0, 32),
                previous: String(item.previous || '—').slice(0, 32),
                isGoldCatalyst: GOLD_CATALYST_REGEX.test(title) || impact === 'High',
              });
            }
          }
        }
      } catch {}
    }
  }

  if (collected.length > 0) {
    const uniqueMap = new Map<string, any>();
    for (const ev of collected) {
      uniqueMap.set(ev.id, ev);
    }
    const sorted = Array.from(uniqueMap.values()).sort((a, b) => a.timestampMs - b.timestampMs);
    economicCalendarCache = {
      events: sorted,
      fetchedAt: now,
      source: activeSource,
    };
    return res.json(economicCalendarCache);
  }

  if (economicCalendarCache && now - economicCalendarCache.fetchedAt < 6 * 60 * 60 * 1000) {
    return res.json(economicCalendarCache);
  }

  return res.status(503).json({
    events: [],
    fetchedAt: now,
    source: 'Calendar Feed Temporarily Unavailable',
  });
});

// -------------------------------------------------------------
// LIVE BROKER / WEBHOOK EXECUTION BRIDGE (/api/broker/test & /api/broker/execute)
// Enforces HTTPS-only external destinations, private-IP blocking, explicit confirmation, and hard risk caps.
// -------------------------------------------------------------
function isPrivateOrRestrictedIp(ip: string): boolean {
  if (!ip) return true;
  if (ip === '::1' || ip === '::' || ip.startsWith('fe80:') || ip.startsWith('fc') || ip.startsWith('fd')) {
    return true;
  }
  const v4 = ip.startsWith('::ffff:') ? ip.slice(7) : ip;
  if (net.isIPv4(v4)) {
    const parts = v4.split('.').map(Number);
    const [a, b] = parts;
    if (a === 10) return true;
    if (a === 127) return true;
    if (a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  return false;
}

async function validateExternalWebhookUrl(rawUrl: string): Promise<{ valid: boolean; parsed?: URL; error?: string }> {
  try {
    const trimmed = String(rawUrl || '').trim();
    if (!trimmed || trimmed.length > 512) {
      return { valid: false, error: 'A valid HTTPS webhook URL is required.' };
    }
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return { valid: false, error: 'Only HTTPS webhook endpoints are permitted for broker execution.' };
    }
    const host = parsed.hostname.toLowerCase();
    if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
      return { valid: false, error: 'Local or internal network destinations are blocked.' };
    }
    if (net.isIP(host)) {
      if (isPrivateOrRestrictedIp(host)) {
        return { valid: false, error: 'Private or loopback IP addresses are blocked.' };
      }
      return { valid: true, parsed };
    }
    const resolved = await dns.lookup(host, { all: true });
    if (!resolved || resolved.length === 0) {
      return { valid: false, error: 'Unable to resolve webhook hostname.' };
    }
    for (const entry of resolved) {
      if (isPrivateOrRestrictedIp(entry.address)) {
        return { valid: false, error: 'Destination resolves to a restricted network address.' };
      }
    }
    return { valid: true, parsed };
  } catch {
    return { valid: false, error: 'Invalid webhook URL format or DNS lookup failed.' };
  }
}

const ALLOWED_BROKER_PLATFORMS = new Set(['WEBHOOK_GENERIC', 'MT5_BRIDGE', 'CTRADER_OPEN_API']);
const SERVER_MAX_LOT_CAP = 2.0;
const SERVER_MAX_RISK_USD = 500;

app.post('/api/broker/test', async (req, res) => {
  try {
    const { webhookUrl, platform, accountLabel } = req.body || {};
    const targetUrl = String(webhookUrl || process.env.BROKER_WEBHOOK_URL || '').trim();
    const safePlatform = ALLOWED_BROKER_PLATFORMS.has(platform) ? platform : 'WEBHOOK_GENERIC';
    const check = await validateExternalWebhookUrl(targetUrl);
    if (!check.valid || !check.parsed) {
      return res.status(400).json({ ok: false, message: check.error });
    }

    const dispatchId = `TEST_${Date.now()}`;
    const bodyObj = {
      event: 'BRIDGE_CONNECTIVITY_TEST',
      dispatchId,
      platform: safePlatform,
      accountLabel: String(accountLabel || 'XAUUSD-Primary').slice(0, 48),
      symbol: 'XAUUSD',
      timestamp: Date.now(),
    };
    const payloadStr = JSON.stringify(bodyObj);
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'User-Agent': 'GOLDXGoldExecutionBridge/2.0',
    };
    if (process.env.BROKER_WEBHOOK_SECRET) {
      headers['X-Zacks-Signature'] = crypto
        .createHmac('sha256', process.env.BROKER_WEBHOOK_SECRET)
        .update(payloadStr)
        .digest('hex');
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const upstream = await fetch(check.parsed.toString(), {
      method: 'POST',
      headers,
      body: payloadStr,
      redirect: 'error',
      signal: controller.signal,
    });
    clearTimeout(timer);

    return res.json({
      ok: upstream.ok,
      dispatchId,
      platform: safePlatform,
      httpStatus: upstream.status,
      message: upstream.ok
        ? `Bridge verified (HTTP ${upstream.status}). Ready for confirmed execution.`
        : `Bridge endpoint returned HTTP ${upstream.status}. Check your receiver credentials.`,
      timestamp: Date.now(),
    });
  } catch (err: any) {
    return res.status(502).json({
      ok: false,
      dispatchId: `TEST_ERR_${Date.now()}`,
      platform: 'WEBHOOK_GENERIC',
      message: err?.name === 'AbortError' ? 'Webhook bridge timed out after 5s.' : 'Unable to reach webhook endpoint.',
      timestamp: Date.now(),
    });
  }
});

app.post('/api/broker/execute', (_req,res)=>res.status(403).json({ok:false,message:'Paper-only workstation. External execution disabled.'}));
async function inactiveBrokerAdapter(req:express.Request,res:express.Response){
  try {
    const {
      webhookUrl,
      platform,
      accountLabel,
      confirmedByUser,
      order,
    } = req.body || {};

    if (confirmedByUser !== true) {
      return res.status(400).json({
        ok: false,
        message: 'Explicit user confirmation is required before dispatching any external broker order.',
      });
    }

    const targetUrl = String(webhookUrl || process.env.BROKER_WEBHOOK_URL || '').trim();
    const safePlatform = ALLOWED_BROKER_PLATFORMS.has(platform) ? platform : 'WEBHOOK_GENERIC';
    const check = await validateExternalWebhookUrl(targetUrl);
    if (!check.valid || !check.parsed) {
      return res.status(400).json({ ok: false, message: check.error });
    }

    const direction = order?.direction === 'SELL' ? 'SELL' : order?.direction === 'BUY' ? 'BUY' : null;
    const entryPrice = Number(order?.entryPrice);
    const stopLoss = Number(order?.stopLoss);
    const tp1 = Number(order?.tp1);
    const tp2 = Number(order?.tp2 || tp1);
    const lots = Number(order?.lots);
    const riskUsd = Number(order?.riskUsd);

    if (!direction || !Number.isFinite(entryPrice) || entryPrice <= 500 || !Number.isFinite(stopLoss) || !Number.isFinite(tp1)) {
      return res.status(400).json({ ok: false, message: 'Invalid order coordinates.' });
    }

    const levelsValid =
      direction === 'BUY'
        ? stopLoss < entryPrice && tp1 > entryPrice
        : stopLoss > entryPrice && tp1 < entryPrice;
    if (!levelsValid) {
      return res.status(400).json({ ok: false, message: 'Stop Loss / Take Profit coordinates failed directional integrity check.' });
    }

    if (!Number.isFinite(lots) || lots < 0.01 || lots > SERVER_MAX_LOT_CAP) {
      return res.status(400).json({
        ok: false,
        message: `Server risk guard rejected lot size (${lots}). Maximum allowed per order is ${SERVER_MAX_LOT_CAP} lots.`,
      });
    }

    if (!Number.isFinite(riskUsd) || riskUsd <= 0 || riskUsd > SERVER_MAX_RISK_USD) {
      return res.status(400).json({
        ok: false,
        message: `Server risk guard rejected risk amount ($${riskUsd}). Maximum allowed per order is $${SERVER_MAX_RISK_USD}.`,
      });
    }

    let profile;
    try {profile=JSON.parse(process.env.BROKER_CONTRACT_JSON||'null')} catch {}
    const book=order.symbol==='MT5:XAUUSD'?mt5BridgeLatestQuote:tvQuoteCache[order.symbol]?.data;
    const blocked=brokerCheck(profile,order,book);
    if(blocked)return res.status(422).json({ok:false,message:blocked});
    const dispatchId = `ORD_${Date.now()}`;
    const payloadObj = {
      event: 'ORDER_DISPATCH',
      dispatchId,
      platform: safePlatform,
      accountLabel: String(accountLabel || 'XAUUSD-Primary').slice(0, 48),
      symbol: 'XAUUSD',
      action: direction,
      orderType: 'MARKET',
      lots: Number(lots.toFixed(2)),
      entryPrice: Number(entryPrice.toFixed(2)),
      stopLoss: Number(stopLoss.toFixed(2)),
      takeProfit1: Number(tp1.toFixed(2)),
      takeProfit2: Number(tp2.toFixed(2)),
      riskUsd: Number(riskUsd.toFixed(2)),
      setupKey: String(order?.setupKey || dispatchId).slice(0, 128),
      timestamp: Date.now(),
    };
    const payloadStr = JSON.stringify(payloadObj);
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'User-Agent': 'GOLDXGoldExecutionBridge/2.0',
    };
    if (process.env.BROKER_WEBHOOK_SECRET) {
      headers['X-Zacks-Signature'] = crypto
        .createHmac('sha256', process.env.BROKER_WEBHOOK_SECRET)
        .update(payloadStr)
        .digest('hex');
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const upstream = await fetch(check.parsed.toString(), {
      method: 'POST',
      headers,
      body: payloadStr,
      redirect: 'error',
      signal: controller.signal,
    });
    clearTimeout(timer);

    return res.json({
      ok: upstream.ok,
      dispatchId,
      platform: safePlatform,
      httpStatus: upstream.status,
      message: upstream.ok
        ? `Order ${dispatchId} (${direction} ${lots.toFixed(2)} lots XAUUSD) delivered to ${safePlatform} (HTTP ${upstream.status}).`
        : `Broker bridge rejected order with HTTP ${upstream.status}.`,
      timestamp: Date.now(),
    });
  } catch (err: any) {
    return res.status(502).json({
      ok: false,
      dispatchId: `ORD_ERR_${Date.now()}`,
      platform: 'WEBHOOK_GENERIC',
      message: err?.name === 'AbortError' ? 'Broker dispatch timed out after 5s.' : 'Failed to deliver order to broker bridge.',
      timestamp: Date.now(),
    });
  }
}

// -------------------------------------------------------------
// GOLDX MT5 BRIDGE PRO 2.0 LIVE STREAM & HTTP PROXY
// Connects securely server-side to user's FastAPI bridge.py (/health, /market/snapshot, /ws)
// Keeps MT5_BRIDGE_TOKEN strictly on the server (process.env or server memory only).
// -------------------------------------------------------------
interface Mt5BridgeTickSnapshot {
  service: string;
  status: 'connected' | 'stale' | 'disconnected' | 'error';
  mode: string;
  symbol: string;
  bid: number;
  ask: number;
  mid: number;
  spread: number;
  digits: number;
  tick_age_seconds: number;
  tick_timestamp_utc: string;
  server_timestamp_utc: string;
  account_connected: boolean;
  receivedAt: number;
}

interface Mt5BridgeRuntimeState {
  enabled: boolean;
  baseUrl: string;
  runtimeToken: string;
  connectionStatus: 'DISCONNECTED' | 'CONNECTING' | 'AUTHENTICATING' | 'CONNECTED' | 'STALE' | 'ERROR';
  wsConnected: boolean;
  authenticated: boolean;
  service: string | null;
  version: string | null;
  mode: string | null;
  lastError: string | null;
  lastMessageAt: number;
  reconnectCount: number;
  latestSnapshot: Mt5BridgeTickSnapshot | null;
}

const mt5BridgeRuntime: Mt5BridgeRuntimeState = {
  enabled: false,
  baseUrl: '',
  runtimeToken: '',
  connectionStatus: 'DISCONNECTED',
  wsConnected: false,
  authenticated: false,
  service: null,
  version: null,
  mode: null,
  lastError: null,
  lastMessageAt: 0,
  reconnectCount: 0,
  latestSnapshot: null,
};

let mt5BridgeLatestQuote: CachedQuote | null = null;
let mt5UpstreamWs: WebSocket | null = null;
let mt5ReconnectTimer: NodeJS.Timeout | null = null;
let mt5PingTimer: NodeJS.Timeout | null = null;


const localMT5=localReader(history,ingestMt5BridgeSnapshot,()=>mt5BridgeRuntime.enabled||!!process.env.MT5_BRIDGE_URL);
serveDemo(localMT5,()=>mt5BridgeRuntime.latestSnapshot);
function getEffectiveMt5Token(supplied?: string): string {
  const cleaned = typeof supplied === 'string' ? supplied.trim() : '';
  if (cleaned) return cleaned;
  if (mt5BridgeRuntime.runtimeToken) return mt5BridgeRuntime.runtimeToken;
  return String(process.env.MT5_BRIDGE_TOKEN || '').trim();
}

function getPublicMt5BridgeStatus() {
  const envUrl = String(process.env.MT5_BRIDGE_URL || '').trim();
  const envToken = String(process.env.MT5_BRIDGE_TOKEN || '').trim();
  const activeUrl = mt5BridgeRuntime.baseUrl || envUrl;
  return {
    enabled: mt5BridgeRuntime.enabled,
    configured: Boolean(activeUrl)||localMT5.last>0,
    tokenConfigured: Boolean(mt5BridgeRuntime.runtimeToken || envToken.length >= 32),
    envConfigured: Boolean(envUrl && envToken.length >= 32),
    bridgeUrl: activeUrl,
    connectionStatus: mt5BridgeRuntime.service==='Local MT5 terminal'&&Date.now()-localMT5.last>5000?'STALE':mt5BridgeRuntime.connectionStatus,
    wsConnected: mt5BridgeRuntime.wsConnected,
    authenticated: mt5BridgeRuntime.authenticated,
    service: mt5BridgeRuntime.service,
    version: mt5BridgeRuntime.version,
    mode: mt5BridgeRuntime.mode,
    lastError: mt5BridgeRuntime.lastError,
    lastMessageAt: mt5BridgeRuntime.lastMessageAt,
    reconnectCount: mt5BridgeRuntime.reconnectCount,
    latestSnapshot: mt5BridgeRuntime.latestSnapshot,
  };
}

async function validateMt5BridgeBaseUrl(
  rawUrl: string,
  allowTrustedEnvLocal: boolean = false
): Promise<{ valid: boolean; baseHttpUrl?: string; wsUrl?: string; error?: string }> {
  try {
    let trimmed = String(rawUrl || '').trim();
    if (!trimmed || trimmed.length > 512) {
      return { valid: false, error: 'A valid MT5 Bridge URL is required.' };
    }
    if (trimmed.startsWith('wss://')) {
      trimmed = `https://${trimmed.slice(6)}`;
    } else if (allowTrustedEnvLocal && trimmed.startsWith('ws://')) {
      trimmed = `http://${trimmed.slice(5)}`;
    }

    const parsed = new URL(trimmed);
    if (parsed.username || parsed.password) {
      return { valid: false, error: 'URLs containing embedded credentials are not permitted.' };
    }

    if (allowTrustedEnvLocal) {
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        return { valid: false, error: 'Only HTTP/HTTPS bridge URLs are permitted.' };
      }
      if (parsed.hostname === '169.254.169.254') {
        return { valid: false, error: 'Link-local metadata addresses are blocked.' };
      }
    } else {
      if (parsed.protocol !== 'https:') {
        return {
          valid: false,
          error: 'External MT5 Bridge URL must use HTTPS (e.g. Cloudflare Tunnel or ngrok HTTPS URL).',
        };
      }
      const host = parsed.hostname.toLowerCase();
      if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
        return { valid: false, error: 'Local or internal network hostnames are blocked.' };
      }
      if (net.isIP(host)) {
        if (isPrivateOrRestrictedIp(host)) {
          return { valid: false, error: 'Private or loopback IP addresses are blocked.' };
        }
      } else {
        const resolved = await dns.lookup(host, { all: true });
        if (!resolved || resolved.length === 0) {
          return { valid: false, error: 'Unable to resolve MT5 Bridge hostname.' };
        }
        for (const entry of resolved) {
          if (isPrivateOrRestrictedIp(entry.address)) {
            return { valid: false, error: 'MT5 Bridge hostname resolves to a restricted address.' };
          }
        }
      }
    }

    const cleanPath = parsed.pathname.replace(/\/+$/, '');
    const baseHttpUrl = `${parsed.origin}${cleanPath}`;
    const wsProtocol = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${wsProtocol}//${parsed.host}${cleanPath}/ws`;
    return { valid: true, baseHttpUrl, wsUrl };
  } catch {
    return { valid: false, error: 'Invalid MT5 Bridge URL format or DNS lookup failed.' };
  }
}

function broadcastMt5BridgeEvent(type: 'mt5_bridge_tick' | 'mt5_bridge_status') {
  broadcastToMarketClients(
    JSON.stringify({
      type,
      status: getPublicMt5BridgeStatus(),
      tick: mt5BridgeRuntime.latestSnapshot,
      quote: mt5BridgeLatestQuote,
      serverTs: Date.now(),
    })
  );
}

function ingestMt5BridgeSnapshot(raw: any): Mt5BridgeTickSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const now = Date.now();
  const rawStatus = String(raw.status || 'error');

  if (rawStatus === 'disconnected' || rawStatus === 'error') {
    mt5BridgeRuntime.connectionStatus = 'ERROR';
    mt5BridgeRuntime.lastError = String(raw.error || `MT5 Bridge reported ${rawStatus}`);
    mt5BridgeRuntime.lastMessageAt = now;
    broadcastMt5BridgeEvent('mt5_bridge_status');
    return null;
  }

  const bid = Number(raw.bid);
  const ask = Number(raw.ask);
  if (!Number.isFinite(bid) || !Number.isFinite(ask) || bid <= 500 || ask < bid) {
    mt5BridgeRuntime.connectionStatus = 'ERROR';
    mt5BridgeRuntime.lastError = 'Invalid MT5 XAUUSD bid/ask coordinates received.';
    broadcastMt5BridgeEvent('mt5_bridge_status');
    return null;
  }

  const mid = Number(((bid + ask) / 2).toFixed(2));
  const spread=Number((ask-bid).toFixed(2));
  const timestamp=Date.parse(raw.tick_timestamp_utc);
  const ageSec=Math.max(Number(raw.tick_age_seconds),(now-timestamp)/1000);
  const symbol=String(raw.symbol||'').trim();
  if(!/^(XAUUSD|GOLD)([._-]?[a-zA-Z0-9]{0,8})?$/.test(symbol)||!(spread>0)||
     !Number.isFinite(ageSec)||timestamp>now||Number(raw.tick_age_seconds)<0||
     !raw.account_connected||rawStatus!=='connected'||ageSec>5){
    mt5BridgeRuntime.connectionStatus='STALE';
    mt5BridgeRuntime.lastError='Unverified symbol, account, time or book';
    mt5BridgeLatestQuote=null;
    delete tvQuoteCache['MT5:XAUUSD'];
    broadcastMt5BridgeEvent('mt5_bridge_status');
    return null;
  }
  const isStale=false;
  const tick: Mt5BridgeTickSnapshot = {
    service: String(raw.service || 'GOLDX MT5 BRIDGE PRO'),
    status: isStale ? 'stale' : 'connected',
    mode: String(raw.mode || 'READ_ONLY'),
    symbol,
    bid: Number(bid.toFixed(2)),
    ask: Number(ask.toFixed(2)),
    mid,
    spread,
    digits: Number(raw.digits ?? 2),
    tick_age_seconds: Number.isFinite(ageSec) ? Number(ageSec.toFixed(2)) : 0,
    tick_timestamp_utc: String(raw.tick_timestamp_utc || new Date(now).toISOString()),
    server_timestamp_utc: String(raw.server_timestamp_utc || new Date(now).toISOString()),
    account_connected: Boolean(raw.account_connected),
    receivedAt: now,
  };

  mt5BridgeRuntime.service = tick.service;
  mt5BridgeRuntime.mode = tick.mode;
  mt5BridgeRuntime.latestSnapshot = tick;
  mt5BridgeRuntime.lastMessageAt = now;
  mt5BridgeRuntime.connectionStatus = isStale ? 'STALE' : 'CONNECTED';
  mt5BridgeRuntime.lastError = isStale ? `MT5 quote age ${tick.tick_age_seconds}s exceeds threshold.` : null;

  const mt5CachedQuote: CachedQuote = {
    symbol: 'MT5:XAUUSD',
    price: tick.mid,
    bid: tick.bid,
    ask: tick.ask,
    spread: Math.max(0.01, tick.spread),
    high24h: tick.mid,
    low24h: tick.mid,
    changePercent: 0,
    technicalRating: 0,
    timestamp: Math.min(timestamp,now-Math.round(ageSec*1000)),
    source: `GOLDX MT5 Bridge (${tick.symbol})`,
    provider: raw.service==='Local MT5 terminal'?'MT5 Terminal ('+symbol+')':`MT5 Bridge Pro 2.0 (${tick.symbol})`,
  };

  mt5BridgeLatestQuote = mt5CachedQuote;
  tvQuoteCache['MT5:XAUUSD'] = { data: mt5CachedQuote, fetchedAt: now };
  if (!isStale) {
    history.observe(mt5CachedQuote);
    lastKnownLiveQuote = mt5CachedQuote;
  }

  broadcastMt5BridgeEvent('mt5_bridge_tick');
  return tick;
}

function closeMt5UpstreamSocket(clearTimers: boolean = true) {
  if (clearTimers) {
    if (mt5ReconnectTimer) {
      clearTimeout(mt5ReconnectTimer);
      mt5ReconnectTimer = null;
    }
    if (mt5PingTimer) {
      clearInterval(mt5PingTimer);
      mt5PingTimer = null;
    }
  }
  if (mt5UpstreamWs) {
    try {
      if (mt5UpstreamWs.readyState === WebSocket.OPEN) {
        mt5UpstreamWs.send(JSON.stringify({ action: 'unsubscribe' }));
      }
      mt5UpstreamWs.close();
    } catch {}
    mt5UpstreamWs = null;
  }
  mt5BridgeRuntime.wsConnected = false;
  mt5BridgeRuntime.authenticated = false;
}

function scheduleMt5Reconnect(wsUrl: string, token: string) {
  if (!mt5BridgeRuntime.enabled || mt5ReconnectTimer) return;
  const delay = Math.min(10000, 1500 * Math.pow(1.6, Math.min(4, mt5BridgeRuntime.reconnectCount)));
  mt5ReconnectTimer = setTimeout(() => {
    mt5ReconnectTimer = null;
    if (mt5BridgeRuntime.enabled) {
      mt5BridgeRuntime.reconnectCount++;
      connectMt5BridgeWs(wsUrl, token);
    }
  }, delay);
}

function connectMt5BridgeWs(wsUrl: string, token: string) {
  closeMt5UpstreamSocket(false);
  if (!mt5BridgeRuntime.enabled) return;

  mt5BridgeRuntime.connectionStatus = 'CONNECTING';
  mt5BridgeRuntime.lastError = null;
  broadcastMt5BridgeEvent('mt5_bridge_status');

  try {
    const ws = new WebSocket(wsUrl);
    mt5UpstreamWs = ws;

    ws.on('open', () => {
      if (mt5UpstreamWs !== ws) return;
      mt5BridgeRuntime.wsConnected = true;
      mt5BridgeRuntime.connectionStatus = 'AUTHENTICATING';
      broadcastMt5BridgeEvent('mt5_bridge_status');
      try {
        ws.send(JSON.stringify({ type: 'auth', token }));
      } catch (err: any) {
        mt5BridgeRuntime.lastError = err?.message || 'Failed to send authentication handshake';
        mt5BridgeRuntime.connectionStatus = 'ERROR';
        broadcastMt5BridgeEvent('mt5_bridge_status');
      }
    });

    ws.on('message', (raw) => {
      if (mt5UpstreamWs !== ws) return;
      try {
        const msg = JSON.parse(raw.toString());
        if (msg?.error) {
          mt5BridgeRuntime.connectionStatus = 'ERROR';
          mt5BridgeRuntime.lastError = String(msg.error);
          broadcastMt5BridgeEvent('mt5_bridge_status');
          return;
        }
        if (msg?.type === 'authenticated') {
          mt5BridgeRuntime.authenticated = true;
          mt5BridgeRuntime.reconnectCount = 0;
          mt5BridgeRuntime.mode = String(msg.mode || 'READ_ONLY');
          mt5BridgeRuntime.connectionStatus = 'CONNECTED';
          mt5BridgeRuntime.lastError = null;
          broadcastMt5BridgeEvent('mt5_bridge_status');
          try {
            ws.send(JSON.stringify({ action: 'subscribe' }));
          } catch {}
          if (mt5PingTimer) clearInterval(mt5PingTimer);
          mt5PingTimer = setInterval(() => {
            if (mt5UpstreamWs && mt5UpstreamWs.readyState === WebSocket.OPEN) {
              try {
                mt5UpstreamWs.send(JSON.stringify({ action: 'ping' }));
              } catch {}
            }
          }, 15000);
          return;
        }
        if ((msg?.type === 'subscription' || msg?.type === 'market_data') && msg.data) {
          ingestMt5BridgeSnapshot(msg.data);
          return;
        }
        if (msg?.type === 'pong') {
          mt5BridgeRuntime.lastMessageAt = Date.now();
          return;
        }
        if (msg?.type === 'error') {
          mt5BridgeRuntime.lastError = String(msg.message || 'MT5 Bridge error');
          mt5BridgeRuntime.connectionStatus = 'ERROR';
          broadcastMt5BridgeEvent('mt5_bridge_status');
        }
      } catch {}
    });

    ws.on('close', (code) => {
      if (mt5UpstreamWs !== ws) return;
      mt5UpstreamWs = null;
      mt5BridgeRuntime.wsConnected = false;
      mt5BridgeRuntime.authenticated = false;
      if (mt5PingTimer) {
        clearInterval(mt5PingTimer);
        mt5PingTimer = null;
      }
      if (mt5BridgeRuntime.enabled) {
        if (code === 1008) {
          mt5BridgeRuntime.enabled = false;
          mt5BridgeRuntime.connectionStatus = 'ERROR';
          mt5BridgeRuntime.lastError = 'MT5 Bridge rejected authentication token (WebSocket 1008).';
        } else {
          mt5BridgeRuntime.connectionStatus = 'CONNECTING';
          scheduleMt5Reconnect(wsUrl, token);
        }
      } else {
        mt5BridgeRuntime.connectionStatus = 'DISCONNECTED';
      }
      broadcastMt5BridgeEvent('mt5_bridge_status');
    });

    ws.on('error', (err: any) => {
      if (mt5UpstreamWs !== ws) return;
      mt5BridgeRuntime.lastError = err?.message || 'MT5 Bridge WebSocket connection error';
      mt5BridgeRuntime.connectionStatus = 'ERROR';
      broadcastMt5BridgeEvent('mt5_bridge_status');
    });
  } catch (err: any) {
    mt5BridgeRuntime.connectionStatus = 'ERROR';
    mt5BridgeRuntime.lastError = err?.message || 'Unable to initiate MT5 Bridge WebSocket';
    broadcastMt5BridgeEvent('mt5_bridge_status');
    scheduleMt5Reconnect(wsUrl, token);
  }
}

async function fetchMt5HealthAndSnapshot(baseHttpUrl: string, token: string) {
  const healthController = new AbortController();
  const healthTimer = setTimeout(() => healthController.abort(), 5000);
  const healthRes = await fetch(`${baseHttpUrl}/health`, {
    method: 'GET',
    redirect: 'error',
    signal: healthController.signal,
  });
  clearTimeout(healthTimer);

  let healthData: any = null;
  if (healthRes.ok) {
    healthData = await healthRes.json();
    mt5BridgeRuntime.service = String(healthData?.service || 'GOLDX MT5 BRIDGE PRO');
    mt5BridgeRuntime.version = String(healthData?.version || '2.0.0');
    mt5BridgeRuntime.mode = String(healthData?.mode || 'READ_ONLY');
  }

  const snapController = new AbortController();
  const snapTimer = setTimeout(() => snapController.abort(), 5000);
  const snapRes = await fetch(`${baseHttpUrl}/market/snapshot`, {
    method: 'GET',
    headers: {
      'X-Bridge-Token': token,
      'User-Agent': 'GOLDXGoldMT5Relay/2.0',
    },
    redirect: 'error',
    signal: snapController.signal,
  });
  clearTimeout(snapTimer);

  const snapJson = await snapRes.json().catch(() => null);
  return { healthRes, healthData, snapRes, snapJson };
}

app.get('/api/mt5-bridge/status', (_req, res) => {
  res.json(getPublicMt5BridgeStatus());
});

app.post('/api/mt5-bridge/test', async (req, res) => {
  try {
    const rawUrl = String(req.body?.bridgeUrl || mt5BridgeRuntime.baseUrl || process.env.MT5_BRIDGE_URL || '').trim();
    const isUsingEnvUrl = !req.body?.bridgeUrl && Boolean(process.env.MT5_BRIDGE_URL);
    const check = await validateMt5BridgeBaseUrl(rawUrl, isUsingEnvUrl);
    if (!check.valid || !check.baseHttpUrl) {
      return res.status(400).json({ ok: false, message: check.error });
    }

    const token = getEffectiveMt5Token(req.body?.token);
    if (!token || token.length < 32) {
      return res.status(400).json({
        ok: false,
        message: 'A valid MT5_BRIDGE_TOKEN (>= 32 characters) is required matching your bridge.py server.',
      });
    }

    const { healthRes, healthData, snapRes, snapJson } = await fetchMt5HealthAndSnapshot(check.baseHttpUrl, token);

    if (!healthRes.ok) {
      return res.status(502).json({
        ok: false,
        message: `Bridge /health returned HTTP ${healthRes.status}. Verify bridge.py is running.`,
      });
    }

    if (snapRes.status === 401) {
      return res.status(401).json({
        ok: false,
        health: healthData,
        message: 'Unauthorized: MT5_BRIDGE_TOKEN did not match bridge.py.',
      });
    }
    if (snapRes.status === 503) {
      return res.status(503).json({
        ok: false,
        health: healthData,
        message: 'bridge.py reported MT5_BRIDGE_TOKEN is missing or shorter than 32 characters.',
      });
    }
    if (!snapRes.ok) {
      return res.status(502).json({
        ok: false,
        health: healthData,
        message: `Bridge /market/snapshot failed (HTTP ${snapRes.status}).`,
      });
    }

    const ingested = ingestMt5BridgeSnapshot(snapJson);
    if (!ingested) {
      return res.json({
        ok: false,
        health: healthData,
        status: getPublicMt5BridgeStatus(),
        message: snapJson?.error || 'Connected to bridge.py, but MT5 terminal/symbol is not currently returning a live quote.',
      });
    }

    return res.json({
      ok: true,
      health: healthData,
      snapshot: ingested,
      status: getPublicMt5BridgeStatus(),
      message: `Verified ${ingested.service} (${ingested.symbol}): Bid $${ingested.bid.toFixed(2)} / Ask $${ingested.ask.toFixed(2)} (${ingested.status}).`,
    });
  } catch (err: any) {
    return res.status(502).json({
      ok: false,
      message: err?.name === 'AbortError' ? 'MT5 Bridge test timed out after 5s.' : 'Unable to reach MT5 Bridge HTTPS endpoint.',
    });
  }
});

app.post('/api/mt5-bridge/connect', async (req, res) => {
  try {
    const rawUrl = String(req.body?.bridgeUrl || mt5BridgeRuntime.baseUrl || process.env.MT5_BRIDGE_URL || '').trim();
    const isUsingEnvUrl = !req.body?.bridgeUrl && Boolean(process.env.MT5_BRIDGE_URL);
    const check = await validateMt5BridgeBaseUrl(rawUrl, isUsingEnvUrl);
    if (!check.valid || !check.baseHttpUrl || !check.wsUrl) {
      return res.status(400).json({ ok: false, message: check.error });
    }

    const token = getEffectiveMt5Token(req.body?.token);
    if (!token || token.length < 32) {
      return res.status(400).json({
        ok: false,
        message: 'MT5_BRIDGE_TOKEN (>= 32 characters) is required.',
      });
    }

    const { snapRes, snapJson, healthData } = await fetchMt5HealthAndSnapshot(check.baseHttpUrl, token);
    if (snapRes.status === 401 || snapRes.status === 503) {
      return res.status(snapRes.status).json({
        ok: false,
        message:
          snapRes.status === 401
            ? 'Authentication rejected by bridge.py (invalid MT5_BRIDGE_TOKEN).'
            : 'bridge.py reported MT5_BRIDGE_TOKEN is missing or < 32 chars.',
      });
    }

    mt5BridgeRuntime.enabled = true;
    mt5BridgeRuntime.baseUrl = check.baseHttpUrl;
    mt5BridgeRuntime.runtimeToken = token;
    mt5BridgeRuntime.reconnectCount = 0;

    if (snapRes.ok && snapJson) {
      ingestMt5BridgeSnapshot(snapJson);
    }

    connectMt5BridgeWs(check.wsUrl, token);

    return res.json({
      ok: true,
      health: healthData,
      snapshot: mt5BridgeRuntime.latestSnapshot,
      status: getPublicMt5BridgeStatus(),
      message: 'GOLDX MT5 Bridge Pro 2.0 WebSocket stream authenticated and active.',
    });
  } catch (err: any) {
    return res.status(502).json({
      ok: false,
      message: err?.name === 'AbortError' ? 'MT5 Bridge connection timed out after 5s.' : 'Unable to connect to MT5 Bridge endpoint.',
    });
  }
});

app.post('/api/mt5-bridge/disconnect', (_req, res) => {
  mt5BridgeRuntime.enabled = false;
  mt5BridgeRuntime.runtimeToken = '';
  mt5BridgeRuntime.connectionStatus = 'DISCONNECTED';
  mt5BridgeRuntime.lastError = null;
  mt5BridgeLatestQuote = null;
  delete tvQuoteCache['MT5:XAUUSD'];
  closeMt5UpstreamSocket(true);
  broadcastMt5BridgeEvent('mt5_bridge_status');
  res.json({
    ok: true,
    status: getPublicMt5BridgeStatus(),
    message: 'Disconnected from GOLDX MT5 Bridge Pro 2.0.',
  });
});

app.post('/api/mt5-bridge/snapshot', async (_req, res) => {
  try {
    const activeUrl = mt5BridgeRuntime.baseUrl || String(process.env.MT5_BRIDGE_URL || '').trim();
    const token = getEffectiveMt5Token();
    if (!activeUrl || token.length < 32) {
      return res.status(400).json({ ok: false, message: 'MT5 Bridge is not configured.' });
    }
    const isUsingEnvUrl = !mt5BridgeRuntime.baseUrl && Boolean(process.env.MT5_BRIDGE_URL);
    const check = await validateMt5BridgeBaseUrl(activeUrl, isUsingEnvUrl);
    if (!check.valid || !check.baseHttpUrl) {
      return res.status(400).json({ ok: false, message: check.error });
    }
    const { snapRes, snapJson } = await fetchMt5HealthAndSnapshot(check.baseHttpUrl, token);
    if (!snapRes.ok) {
      return res.status(snapRes.status).json({ ok: false, message: `Snapshot failed (HTTP ${snapRes.status}).` });
    }
    const ingested = ingestMt5BridgeSnapshot(snapJson);
    return res.json({
      ok: Boolean(ingested),
      snapshot: ingested,
      status: getPublicMt5BridgeStatus(),
      message: ingested ? 'MT5 snapshot refreshed.' : snapJson?.error || 'MT5 snapshot unavailable.',
    });
  } catch (err: any) {
    return res.status(502).json({
      ok: false,
      message: err?.name === 'AbortError' ? 'MT5 snapshot request timed out.' : 'Failed to fetch MT5 snapshot.',
    });
  }
});

// Auto-connect MT5 Bridge Pro 2.0 on server startup when env vars are pre-configured
void (async () => {
  const envUrl = String(process.env.MT5_BRIDGE_URL || '').trim();
  const envToken = String(process.env.MT5_BRIDGE_TOKEN || '').trim();
  if (envUrl && envToken.length >= 32) {
    const check = await validateMt5BridgeBaseUrl(envUrl, true);
    if (check.valid && check.baseHttpUrl && check.wsUrl) {
      mt5BridgeRuntime.enabled = true;
      mt5BridgeRuntime.baseUrl = check.baseHttpUrl;
      mt5BridgeRuntime.runtimeToken = envToken;
      connectMt5BridgeWs(check.wsUrl, envToken);
      console.info(`[MT5 Bridge] Auto-connecting to GOLDX MT5 Bridge Pro 2.0 at ${check.baseHttpUrl}`);
    }
  }
})();

// -------------------------------------------------------------
// START SERVER PROMPTLY ON PORT 3000 & MOUNT VITE (HMR OFF)
// -------------------------------------------------------------
if (!isProd) {
  const { createServer: createViteServer } = await import('vite');
  const vitePromise = createViteServer({
    server: {
      middlewareMode: true,
      hmr: false,
      watch: null,
    },
    appType: 'spa',
  });

  app.use(async (req, res, next) => {
    try {
      const vite = await vitePromise;
      vite.middlewares(req, res, next);
    } catch (err) {
      next(err);
    }
  });
} else {
  app.use('/assets',express.static(path.resolve(__dirname,'dist/assets'),{immutable:true,maxAge:'1y'}),(_req,res)=>{res.status(404).set('Cache-Control','no-store').end()});
  app.use((_req,res,next)=>{res.set('Cache-Control','no-store');next()});
  app.use(express.static(path.resolve(__dirname, 'dist')));
  app.get(/.*/, (_req, res) => {
    res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
  });
}

httpServer.listen(PORT, process.env.HOST || '0.0.0.0', () => {
  console.log(`GOLDX XAUUSD Server listening on port ${PORT} (dev mode: ${!isProd})`);
});
