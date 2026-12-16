/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * GEMINI-NEON TRADING ENGINE v2.0 — TYPES & IMMUTABLE LEDGER CONTRACTS
 */

export type NeonModelId = 'GBDT_ENSEMBLE' | 'LSTM_SEQUENCE' | 'TRANSFORMER_ATTENTION';

export interface NeonSubModelState {
  id: NeonModelId;
  name: string;
  weights: number[];
  baselineWeights: number[];
  directionProbability: number; // 0..1 calibrated probability for dominant direction
  rawScore: number; // -1..+1
  confidence: number; // 0..1 model certainty
  lowConfidenceSinceMs: number | null; // Tracks continuous < 0.85 duration (10-min auto-repair threshold)
  gradientUpdatesCount: number;
  autoRepairCount: number;
  lastTrainedAt: number;
  lastPredictionError: number;
}

export interface NeonStatisticalFilters {
  atr14: number;
  volatilityPct: number;
  volumeSpikeRatio: number;
  orderFlowImbalance: number; // -1..+1
  l2DepthImbalancePct: number; // -100..+100
  passed: boolean;
  summary: string;
}

export interface NeonRuleHeuristics {
  vwap: number;
  vwapDistancePct: number;
  supportLevel: number;
  resistanceLevel: number;
  priceActionSignal: 'BULLISH_SWEEP' | 'BEARISH_SWEEP' | 'BULLISH_BOS' | 'BEARISH_BOS' | 'BULLISH_PULLBACK' | 'BEARISH_PULLBACK' | 'NONE';
  passed: boolean;
  summary: string;
}

export interface NeonConfirmationLayerResult {
  layer: 'LAYER_A_QUANT_CONFIDENCE' | 'LAYER_B_CROSS_MARKET' | 'LAYER_C_REALTIME_RISK';
  label: string;
  passed: boolean;
  measuredValue: string;
  threshold: string;
  details: string;
}

export interface NeonCrossMarketAssetCheck {
  symbol: string;
  price: number;
  changePercent: number;
  ageSeconds: number;
  aligned: boolean;
  isStale?: boolean;
}

export interface NeonActivePosition {
  id: string;
  direction: 'BUY' | 'SELL';
  entryPrice: number;
  currentPrice: number;
  stopLossPrice: number; // Initial -0.20%, dynamically upgraded to BE (+0.02%) and Profit Ratchet (+0.18%)
  initialStopLossPrice?: number;
  breakevenLocked?: boolean;
  profitRatchetLocked?: boolean;
  tpMinPrice: number; // +0.50%
  tpMaxPrice: number; // +2.00%
  abortThresholdPrice: number; // 0.30% adverse within first 2 minutes
  lots: number;
  riskUsd: number;
  openedAt: number;
  entryCandleTimestamp: number;
  unrealizedPct: number;
  unrealizedUsd: number;
  ensembleProbabilityAtEntry: number;
  validationChainSnapshot: NeonConfirmationLayerResult[];
  sourceTraceId: string;
}

export interface NeonClosedTradeSummary {
  id: string;
  direction: 'BUY' | 'SELL';
  entryPrice: number;
  exitPrice: number;
  stopLossPrice?: number;
  tpMinPrice?: number;
  tpMaxPrice?: number;
  lots: number;
  riskUsd: number;
  realizedPct: number;
  realizedUsd: number;
  openedAt: number;
  closedAt: number;
  holdDurationSec: number;
  exitReason:
    | 'TP_TARGET_REACHED'
    | 'CANDLE_REVERSAL_EXIT'
    | 'BREAKEVEN_PROFIT_SHIELD'
    | 'TIGHT_STOP_LOSS'
    | 'TWO_MIN_ADVERSE_ABORT'
    | 'MANUAL_EXIT';
  validationChain: NeonConfirmationLayerResult[];
  correctiveActionTaken: string;
  humanReadableSummary: string;
  sourceTraceId: string;
}

export interface NeonLedgerEntry {
  seq: number;
  timestamp: number;
  isoTime: string;
  eventType:
    | 'INGEST_AUDIT'
    | 'MANIPULATION_BLOCK'
    | 'MODEL_INFERENCE'
    | 'CONFIRMATION_GATE'
    | 'EXECUTION_OPEN'
    | 'EXECUTION_CLOSE'
    | 'ONLINE_GRADIENT_UPDATE'
    | 'MODULE_AUTO_REPAIR'
    | 'SYSTEM_REINIT'
    | 'NO_TRADE';
  verdict: 'READY' | 'NO_TRADE' | 'EXECUTED' | 'CLOSED' | 'REPAIRED' | 'DISCARDED';
  summary: string;
  sourceTraceId: string;
  hash: string;
  prevHash: string;
}

export interface GeminiNeonEngineState {
  engineVersion: string;
  isRunning: boolean;
  initializedAt: number;
  cycleCount: number;
  lastTickAt: number;
  measuredLatencyMs: number;
  staleDiscardCount: number;
  untracedDiscardCount: number;
  manipulationBlockCount?: number;
  integrityStatusLabel?: string;
  integrityScore?: number;
  dailyTradesDateKey: string;
  dailyTradesCount: number;
  maxDailyTrades: number; // 5
  currentVerdict: 'READY_FOR_EXECUTION' | 'POSITION_OPEN' | 'NO_TRADE';
  noTradeReason: string | null;
  dominantDirection: 'BUY' | 'SELL' | 'NEUTRAL';
  ensembleProbability: number; // 0..1 (requires >= 0.97)
  statisticalFilters: NeonStatisticalFilters;
  ruleHeuristics: NeonRuleHeuristics;
  models: Record<NeonModelId, NeonSubModelState>;
  crossMarketAssets: NeonCrossMarketAssetCheck[];
  layers: [
    NeonConfirmationLayerResult,
    NeonConfirmationLayerResult,
    NeonConfirmationLayerResult,
  ];
  /** Strictly null unless ALL 3 layers pass and no position is open */
  verifiedProposal: {
    direction: 'BUY' | 'SELL';
    entryPrice: number;
    stopLossPrice: number;
    tpMinPrice: number;
    tpMaxPrice: number;
    lots: number;
    riskUsd: number;
    ensembleProbability: number;
    sourceTraceId: string;
    generatedAt: number;
  } | null;
  activePosition: NeonActivePosition | null;
  closedSummaries: NeonClosedTradeSummary[];
  ledger: NeonLedgerEntry[];
}
