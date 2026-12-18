/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * ZACKS XAUUSD ZERO-COMPROMISE SETUP VALIDATION ENGINE
 * Core Type Definitions & Contract Specifications
 */

export type SetupStatus =
  | 'BUY QUALIFIED'
  | 'SELL QUALIFIED'
  | 'WAIT FOR CONFIRMATION'
  | 'NO QUALIFIED SETUP'
  | 'DATA BLOCKED'
  | 'RISK BLOCKED'
  | 'MOMENTUM EXHAUSTED';

export type MarketRegime =
  | 'TRENDING_BULLISH'
  | 'TRENDING_BEARISH'
  | 'RANGE_BOUND_CONSOLIDATION'
  | 'HIGH_VOLATILITY_EXPANSION'
  | 'ILLIQUID_OFF_HOURS';

export type HigherTimeframeBias = 'BULLISH' | 'BEARISH' | 'NEUTRAL';

// Strict 9 data states mandated for XAUUSD market infrastructure
export type DataState =
  | 'LIVE_VERIFIED'
  | 'LIVE_DELAYED'
  | 'STALE'
  | 'DISCONNECTED'
  | 'SOURCE_UNVERIFIED'
  | 'MARKET_CLOSED'
  | 'HISTORICAL'
  | 'SIMULATED'
  | 'DATA_CONFLICT';

export type DataSourceType =
  | 'LIVE_STREAM'
  | 'REST_POLL'
  | 'HISTORICAL_BACKTEST'
  | 'SIMULATED_STALE'
  | 'SIMULATED_HIGH_SPREAD'
  | 'UNAVAILABLE'
  | DataState;

export interface Candle {
  timestamp: number; // Unix epoch ms
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  isClosed: boolean;
}

export interface InstrumentSpecs {
  symbol: string;           // 'XAUUSD'
  displayName: string;      // 'Gold / US Dollar'
  tickSize: number;         // 0.01 ($0.01 per troy oz)
  pointSize: number;        // 0.01
  pipSize: number;          // 0.10 (1 standard pip = $0.10 for gold CFDs)
  contractSize: number;     // 100 troy oz per 1.00 standard lot
  minLotSize: number;       // 0.01
  maxLotSize: number;       // 100.00
  lotStep: number;          // 0.01
  commissionPerLot: number; // $7.00 per round turn
  defaultSlippage: number;  // $0.15 per oz standard slippage model
  maxAllowedSpread: number; // $0.35 per oz standard maximum allowed spread
  quoteCurrency: string;    // 'USD'
}

export interface MarketQuote {
  symbol: string;
  bid: number;
  ask: number;
  mid: number;
  spread: number;           // ask - bid in USD ($/oz)
  timestamp: number;        // Unix epoch ms
  receivedAt?: number;      // Client receipt timestamp ms
  provider: string;         // 'Spot gold provider'
  sourceType: DataSourceType;
  dataState?: DataState;
  validationStatus?: 'LIVE_VERIFIED' | 'STALE' | 'BLOCKED' | 'FLAGGED';
  isStale: boolean;
  ageMs: number;
  tickCount: number;
}

// Every market-data record mandated fields
export interface VerifiedMarketDataRecord {
  source: string;
  instrument: string;
  price: number;
  timestamp: number;
  receivedAt: number;
  timeframe: string;
  dataStatus: DataState;
  validationStatus: 'PASSED' | 'FAILED_STALE' | 'FAILED_DISCONNECTED' | 'FAILED_SPREAD' | 'FAILED_PRECISION';
  bid: number;
  ask: number;
  spread: number;
  tickCount: number;
}

// Live TradingView Quote contract
export interface TradingViewQuote {
  symbol: string;
  price: number;
  bid: number;
  ask: number;
  spread: number;
  high24h: number;
  low24h: number;
  changePercent: number;
  technicalRating?: number;
  ratingLabel?: 'STRONG BUY' | 'BUY' | 'NEUTRAL' | 'SELL' | 'STRONG SELL';
  timestamp: number;
  source: string;
  provider: string;
}

export interface TradingViewSyncState {
  isAutoSyncEnabled: boolean;
  syncStatus: 'SYNCED' | 'SYNCING' | 'ERROR';
  lastSyncTime: number;
  activeSymbol: string;
  liveQuote: TradingViewQuote | null;
  allQuotes: Record<string, TradingViewQuote>;
}

// -------------------------------------------------------------
// AURA-CORE v5 MASTER INSTITUTIONAL PROTOCOL TYPES (TIER 1-4)
// -------------------------------------------------------------

export type AuraSetupStatus =
  | 'APPROVED_HIGH_PRECISION'
  | 'REJECTED_SAFEGUARD_KILL'
  | 'DAILY_LIMIT_REACHED'
  | 'SYSTEM_LOCKED';

export type AuraTradeLifecycle =
  | 'PENDING_LIMIT'
  | 'IN_EXPANSION'
  | 'PURGED_STOPPED'
  | 'PURGED_TARGET_HIT';

export type NigeriaSessionPhase =
  | 'ASIAN_SWEEP'          // 01:00 – 07:30 WAT (No Trades, Liquidity Map)
  | 'LONDON_OPEN'          // 09:00 – 11:30 WAT (Tier-1 Accuracy)
  | 'NY_OVERLAP'           // 14:00 – 17:30 WAT (Maximum Volatility & Volume)
  | 'LATE_NY_ROLLOVER'     // 21:30 – 00:30 WAT (Hard System Shutdown)
  | 'TRANSITION_SESSION';  // Interim hours

export interface AuraTelemetry {
  engine: string;
  status: AuraSetupStatus;
  server_utc: string;
  nigeria_wat: string;
  session_phase: NigeriaSessionPhase;
  session_label: string;
  daily_quota_tracker: string;
  approved_count: number;
  max_allowed: number;
  verified_feed_price: number;
  latency_ms: number;
}

export interface AuraRiskAudit {
  filter_passed: boolean;
  liquidity_purged: string;
  manipulation_check: string;
  zone_valuation: string;
  spread_ok: boolean;
  spread: number;
}

export interface AuraTradeCard {
  trade_id: string;
  action: 'BUY' | 'SELL';
  order_type: 'LIMIT_ON_RETEST';
  verified_entry: number;
  structural_stop_loss: number;
  scalp_take_profit_1: number;
  runner_take_profit_2: number;
  calculated_rr: string;
  invalidation_trigger: string;
  breakeven_triggered?: boolean;
  lifecycle?: AuraTradeLifecycle;
  created_at?: number;
}

export interface AuraRejectionDiagnostics {
  blocked_reason: string;
  rule_violated?: string;
  what_to_wait_for?: string;
}

export interface AuraConfirmationStage {
  stage_id: string;
  stage_number: number;
  name: string;
  status: 'PASSED' | 'BLOCKED' | 'WAITING';
  measured_value: string;
  requirement: string;
  detail: string;
}

export interface AuraMomentumZone {
  direction: 'BUY' | 'SELL';
  zone_low: number;
  zone_high: number;
  zone_source: string;
  distance_pts: number;
  clear_runway_r: number | null;
  opposing_barrier: number | null;
  momentum_score: number;
  status: 'ACTIVE_HIGH_PROB' | 'MONITORING' | 'OBSTRUCTED' | 'INACTIVE';
  rationale: string;
}

export interface AuraMomentumZones {
  live_price: number;
  vwap: number;
  ema20: number;
  ema50: number;
  rsi14: number;
  atr14: number;
  order_flow_delta_pct: number;
  htf_bias: HigherTimeframeBias;
  m15_trend: 'BULLISH' | 'BEARISH' | 'SIDEWAYS';
  m5_trend: 'BULLISH' | 'BEARISH' | 'SIDEWAYS';
  buy_zone: AuraMomentumZone;
  sell_zone: AuraMomentumZone;
  stages_passed: number;
  stages_total: number;
  conviction_score: number;
}

export interface AuraResponse {
  system_telemetry: AuraTelemetry;
  risk_audit: AuraRiskAudit;
  trade_card: AuraTradeCard | null;
  rejection_diagnostics: AuraRejectionDiagnostics;
  confirmation_stages?: AuraConfirmationStage[];
  momentum_zones?: AuraMomentumZones;
}

export interface SwingPoint {
  index: number;
  timestamp: number;
  price: number;
  type: 'SWING_HIGH' | 'SWING_LOW';
}

export interface MarketStructure {
  trend: 'BULLISH' | 'BEARISH' | 'SIDEWAYS';
  recentSwingHigh: number | null;
  recentSwingLow: number | null;
  lastBOSPrice: number | null;
  lastBOSTimestamp: number | null;
  isBOSConfirmed: boolean;
  isCHoCHConfirmed: boolean;
  higherHighCount: number;
  lowerLowCount: number;
}

export interface PriceZone {
  id: string;
  type: 'ORDER_BLOCK' | 'FAIR_VALUE_GAP' | 'LIQUIDITY_SWEEP';
  direction: 'BULLISH' | 'BEARISH';
  high: number;
  low: number;
  mid: number;
  timestamp: number;
  isMitigated: boolean;
  isTested: boolean;
}

export interface TechnicalIndicators {
  ema20: number;
  ema50: number;
  ema200: number;
  atr14: number;
  rsi14: number;
  volume20SMA: number;
}

export type GateId =
  | 'DATA_INTEGRITY'
  | 'SPREAD_FILTER'
  | 'MACRO_EVENT_BLACKOUT'
  | 'HTF_TREND_ALIGNMENT'
  | 'MARKET_STRUCTURE_CONFIRMATION'
  | 'SETUP_ZONE_VALIDATION'
  | 'CHASE_EXHAUSTION_GATE'
  | 'MOMENTUM_EXHAUSTION_GATE'
  | 'INDEPENDENT_AUDITOR_VETO'
  | 'CANDLE_CONFIRMATION'
  | 'DIRECTIONAL_STOP_VALIDATION'
  | 'NET_RR_GATE'
  | 'RISK_LIMIT_GATE'
  | 'DUPLICATE_SIGNAL_COOLDOWN';

export interface ValidationGateResult {
  gateId: GateId;
  name: string;
  passed: boolean;
  severity: 'CRITICAL_HARD_BLOCK' | 'WARNING';
  currentValue: string;
  threshold: string;
  reason?: string;
  timestamp: number;
}

export interface SetupLevels {
  direction: 'BUY' | 'SELL';
  entryPrice: number;
  stopLossPrice: number;
  tp1Price: number;       // 1.5R - 50% scale
  tp2Price: number;       // 2.5R - 30% scale
  tp3Price: number;       // 4.0R - 20% runner
  invalidationPrice: number;
  riskDistanceDollars: number; // |Entry - SL|
  riskDistancePoints: number;  // (riskDollars / tickSize)
  rewardDistanceTP1: number;
  rewardDistanceTP2: number;
  rewardDistanceTP3: number;
  grossRR: number;
  netRR: number;               // Net of spread, commission, slippage
  positionSizeLots: number;
  riskDollars: number;
  requiredMarginDollars: number;
  effectiveSpreadCost: number;
  effectiveCommissionCost: number;
  effectiveSlippageCost: number;
}

export type ConfirmedSetupLifecycle =
  | 'PENDING_ENTRY'             // Fully qualified, locked coordinates, waiting for entry price touch
  | 'TRIGGERED_IN_ZONE'         // Price tested entry coordinate; trade actively running
  | 'TP1_HIT_SCALED'            // 50% scale taken at TP1, stop loss moved to breakeven
  | 'TP2_HIT_SCALED'            // 30% scale taken at TP2, runner holding
  | 'TAKE_PROFIT_BEFORE_REVERSAL' // Reversal danger threshold reached - aggressive take profit alert
  | 'TP3_COMPLETED'             // 100% full runner completed at TP3
  | 'STOPPED_OUT'               // Invalidation stop loss reached
  | 'STRUCTURALLY_INVALIDATED'  // Opposing structure broken or setup expired
  | 'RISK_SUSPENDED';           // Execution halted due to spread blowout or data disconnect

export interface ScalpTrajectoryStep {
  stage: string;
  targetPrice: number;
  action: string;
  riskStatus: string;
}

export interface ScalpForecast {
  setupType: 'SCALP_SHORT_SWEEP' | 'SCALP_SHORT_SUPPLY' | 'SCALP_LONG_SWEEP';
  phase: 'PENDING_ENTRY' | 'TRIGGERED_MOMENTUM' | 'TP1_PRE_RETRACEMENT_SECURED' | 'TP2_PRE_REVERSAL_SECURED' | 'REVERSAL_ZONE_REACHED';
  entrySupplyZone: { high: number; low: number; mid: number };
  invalidationSweepHigh: number;
  preRetracementTP1: number;       // Fast bank + instant BE lock before micro-pullback
  preReversalTP2: number;          // Internal liquidity pool before major bounce
  macroDemandFloorTP3: number;     // Final runner target
  reversalDangerPrice: number;     // Key level where buyers absorb sell flow
  reversalZone: { high: number; low: number; description: string };
  reversalProbabilityPercent: number | null;
  takeProfitGuideline: string;     // Explicit scalper instruction
  forecastTrajectory: ScalpTrajectoryStep[];
}

export interface ConfirmedSetup {
  id: string;
  direction: 'BUY' | 'SELL';
  lifecycle: ConfirmedSetupLifecycle;
  confirmedAt: number;
  entryPrice: number;
  stopLossPrice: number;
  tp1Price: number;
  tp2Price: number;
  tp3Price: number;
  invalidationPrice: number;
  netRR: number;
  grossRR: number;
  riskDistanceDollars: number;
  riskDistancePoints: number;
  rewardDistanceTP1: number;
  rewardDistanceTP2: number;
  rewardDistanceTP3: number;
  positionSizeLots: number;
  riskDollars: number;
  requiredMarginDollars: number;
  zone: PriceZone;
  confluenceScore: number;
  htfBias: HigherTimeframeBias;
  quoteAtConfirmation: MarketQuote;
  barsActive: number;
  maxBarsValid: number;
  lockReason: string;
  suspensionReason?: string;
  isScalpSetup?: boolean;
  scalpForecast?: ScalpForecast | null;
  reversalRiskPrice?: number;
  reversalZone?: { high: number; low: number; description: string } | null;
}

export interface ValidatedCandidate {
  id: string;
  timestamp: number;
  symbol: string;
  status: SetupStatus;
  primaryRejectionReason: string | null;
  gateResults: ValidationGateResult[];
  regime: MarketRegime;
  htfBias: HigherTimeframeBias;
  structure: MarketStructure;
  zone: PriceZone | null;
  levels: SetupLevels | null;
  indicators: TechnicalIndicators;
  quoteSnapshot: MarketQuote;
  confidenceConfluenceCount: number;
  maxConfluenceFactors: number;
  isProvisional: boolean; // True if candle is still forming intrabar
  auditLog: string[];
  isScalpSetup?: boolean;
  scalpForecast?: ScalpForecast | null;
  reversalRiskPrice?: number;
  reversalZone?: { high: number; low: number; description: string } | null;
  multiAgentState?: MultiAgentSystemState;
  activeStrategy?: StrategyDefinition | null;
  lifecycleState?: SetupLifecycleState;
}

export interface AccountRiskConfig {
  lotCap?: number;
  equity?: number;
  balance: number;
  maxRiskPerTradePercent: number; // default 1.0%
  maxOpenPositions: number;       // default 2
  maxDailyDrawdownPercent: number;// default 4.0%
  minNetRewardRisk: number;       // default 1.5R
  maxAllowedSpreadUSD: number;    // default 0.35
  maxChaseAtrFraction: number;    // default 0.50 (entry can't be > 0.5 ATR from zone)
  leverage: number;               // default 1:100
  enableLiveExecutionLock: boolean; // default false (Safety lock)
}

export interface Position {
  review?:{links?:string[];regime:string;pattern:string;range:number;delay:number;engine:string;marks:number[][]};
  confirmedBy?: string[];
  provider?:string;
  entrySpread?:number;
  contractAtEntry?:number;
  id: string;
  setupId: string;
  symbol: string;
  direction: 'BUY' | 'SELL';
  openTime: number;
  entryPrice: number;
  currentPrice: number;
  stopLoss: number;
  originalStopLoss: number;
  tp1: number;
  tp2: number;
  tp3: number;
  initialLots: number;
  remainingLots: number;
  tp1Hit: boolean;
  tp2Hit: boolean;
  tp3Hit: boolean;
  isBreakevenMoved: boolean;
  realizedPnL: number;
  unrealizedPnL: number;
  status: 'OPEN' | 'CLOSED_TP1' | 'CLOSED_TP2' | 'CLOSED_TP3' | 'CLOSED_SL' | 'PROTECTED_EXIT' | 'TIME_EXIT' | 'STALL_EXIT' | 'CLOSED_MANUAL';
  closeTime?: number;
  closeReason?: string;
  earlyBreakevenLocked?: boolean;
  dynamicTrailingActive?: boolean;
  m1ReversalGuardTriggered?: boolean;
  tp1ProgressPercent?: number;
  activeShieldNote?: string;
}

export interface QATestResult {
  testId: string;
  name: string;
  ruleReferenced: string;
  expectedStatus: SetupStatus;
  actualStatus: SetupStatus;
  expectedGateFail?: GateId;
  actualGateFail?: GateId;
  passed: boolean;
  durationMs: number;
  diagnosticDetails: string;
  inputsSample: Record<string, unknown>;
}

// ==========================================
// 10 SPECIALIZED TRADING AGENTS ARCHITECTURE
// ==========================================

export type AgentId =
  | 'AGENT_1_LIVE_MARKET_MONITOR'
  | 'AGENT_2_MARKET_STRUCTURE'
  | 'AGENT_3_LIQUIDITY_INTELLIGENCE'
  | 'AGENT_4_MOMENTUM_SCALPING'
  | 'AGENT_5_MULTI_TIMEFRAME'
  | 'AGENT_6_ECONOMIC_NEWS'
  | 'AGENT_7_SETUP_QUALIFICATION'
  | 'AGENT_8_RISK_TRADE_MANAGEMENT'
  | 'AGENT_9_INDEPENDENT_AUDITOR'
  | 'AGENT_10_SYSTEM_HEALTH';

export type AgentOperationalStatus =
  | 'HEALTHY'
  | 'ANALYZING'
  | 'QUALIFIED'
  | 'WARNING'
  | 'VETOED'
  | 'REJECTED'
  | 'INACTIVE';

export interface AgentReport {
  agentId: AgentId;
  agentName: string;
  role: string;
  status: AgentOperationalStatus;
  summary: string;
  evidence: Record<string, string | number | boolean>;
  confidencePercent: number;
  timestamp: number;
  latencyMs: number;
  hasVetoPower: boolean;
  isVetoTriggered: boolean;
  vetoReason?: string;
}

export type MomentumState =
  | 'MOMENTUM_BUILDING'
  | 'MOMENTUM_CONFIRMED'
  | 'MOMENTUM_EXHAUSTING'
  | 'MOMENTUM_INVALIDATED';

export type StrategyFamilyId =
  | 'STRATEGY_A_MOMENTUM_BREAKOUT'
  | 'STRATEGY_B_BREAKOUT_RETEST'
  | 'STRATEGY_C_LIQUIDITY_SWEEP_REVERSAL'
  | 'STRATEGY_D_PULLBACK_CONTINUATION'
  | 'STRATEGY_E_VOLATILITY_EXPANSION'
  | 'STRATEGY_F_MOMENTUM_EXHAUSTION_FILTER';

export interface StrategyDefinition {
  id: StrategyFamilyId;
  name: string;
  description: string;
  direction: 'BUY' | 'SELL' | 'NEUTRAL';
  entryRule: string;
  invalidationRule: string;
  targetRule: string;
  exhaustionGateActive: boolean;
  isEligible: boolean;
  qualificationReason: string;
}

// 12-State Setup Lifecycle State Machine
export type SetupLifecycleState =
  | 'CANDIDATE'
  | 'UNDER_ANALYSIS'
  | 'AWAITING_CONFIRMATION'
  | 'QUALIFIED'
  | 'ENTRY_TRIGGERED'
  | 'ACTIVE'
  | 'PARTIALLY_CLOSED'
  | 'TARGET_HIT'
  | 'STOP_HIT'
  | 'INVALIDATED'
  | 'EXPIRED'
  | 'REJECTED';

export interface MultiAgentSystemState {
  agents: Record<AgentId, AgentReport>;
  overallStatus: 'APPROVED' | 'VETOED_BY_AUDITOR' | 'REJECTED_BY_GATE' | 'INSUFFICIENT_EVIDENCE' | 'NO_TRADE';
  auditorVetoActive: boolean;
  auditorVetoReason?: string;
  activeStrategy: StrategyDefinition | null;
  allStrategies: StrategyDefinition[];
  momentumState: MomentumState;
  lastExecutionTimestamp: number;
  dataReconciliation: {
    sourcesConnected: number;
    primarySource: string;
    crossCheckStatus: 'ALIGNED' | 'DISCREPANCY_DETECTED' | 'STANDALONE';
    reconciledPrice: number;
    maxDiscrepancyDollars: number;
  };
}

// -------------------------------------------------------------
// 8-AGENT AUTONOMOUS SCALP-BOT DAEMON PIPELINE TYPES (run.ps1)
// -------------------------------------------------------------

export type DaemonScriptName =
  | 'collector.py'
  | 'validator.py'
  | 'analyzer.py'
  | 'generator.py'
  | 'executor.py'
  | 'risk.py'
  | 'self_heal.py'
  | 'upgrader.py';

export type DaemonStatus = 'RUNNING' | 'STOPPED' | 'HALTED_CAP' | 'HEALING' | 'ERROR';

export interface FeedTickRecord {
  feedId: 'FEED_A' | 'FEED_B';
  source: string;
  symbol: string;
  price: number;
  volume: number;
  timestamp: string;
  timestampMs: number;
  checksum: string;
}

export interface ValidatedPairResult {
  valid: boolean;
  isFresh: boolean;
  checksumsMatch: boolean;
  pricesAgree: boolean;
  ageMs: number;
  maxLatencyMs: number;
  discrepancyRatio: number;
  priceTolerance: number;
  rejectionReason?: string;
  mergedTick: {
    symbol: string;
    price: number;
    volume: number;
    timestamp: string;
    checksum: string;
  } | null;
}

export interface AnalyzerZoneReport {
  ema5: number;
  ema20: number;
  vwap: number;
  bollingerSqueeze: number;
  orderFlowDelta: number;
  rsi14?: number;
  m5Trend?: 'BULLISH' | 'BEARISH' | 'SIDEWAYS';
  htfBias?: HigherTimeframeBias;
  confirmationGatesPassed?: number;
  confirmationGatesTotal?: number;
  blockReason?: string | null;
  score: number;
  threshold: number;
  zoneDetected: boolean;
  direction: 'long' | 'short';
  components: {
    emaCrossScore: number;
    vwapScore: number;
    squeezeScore: number;
    orderFlowScore: number;
  };
  zone: {
    timestamp: string;
    symbol: string;
    price: number;
    score: number;
    direction: 'long' | 'short';
  } | null;
}

export interface GeneratedTradeSpec {
  symbol: string;
  direction: 'long' | 'short';
  entry: number;
  stop: number;
  tp: number;
  size: number;
  timestamp: string;
  risk_reward: number;
  atr: number;
  score: number;
  opposingBarrier?: number | null;
  clearRunwayR?: number;
  breakevenTrigger?: number;
}

export interface RiskTrackerState {
  equity: number;
  maxPositionPercent: number;
  dailyLossCapPercent: number;
  minDailyVolume: number;
  dailyLossUsd: number;
  maxPositionUsd: number;
  dailyLossCapUsd: number;
  estimatedDailyVolumeUsd: number;
  capBreached: boolean;
  liquidityOk: boolean;
  lastResetDate: string;
  lastDecisionReason: string;
}

export interface BrokerOrderRecord {
  order_id: string;
  symbol: string;
  side: 'buy' | 'sell';
  qty: number;
  type_: 'limit';
  limit_price: number;
  stop_price: number;
  initial_stop_price?: number;
  tp_price: number;
  status: 'filled' | 'pending' | 'canceled' | 'rejected' | 'tp_hit' | 'be_saved' | 'sl_hit' | 'time_stop';
  timestamp: string;
  resolvedAt?: string;
  exitPrice?: number;
  realizedR?: number;
  breakevenLocked?: boolean;
  profitRatchetLocked?: boolean;
  pnlUsd?: number;
  verificationSummary?: string;
}

export interface SelfHealReport {
  attempt: number;
  maxRetries: number;
  testsPassed: number;
  testsTotal: number;
  allPassed: boolean;
  patchApplied: boolean;
  patchSummary: string;
  lastRunAt: number;
  statusLabel: 'PENDING' | 'FAILED' | 'HEALTHY' | 'HEALED' | 'EXHAUSTED';
}

export interface UpgradeCycleReport {
  target: string;
  currentVersion: string;
  candidateVersion: string;
  winRateBefore: number;
  winRateAfter: number;
  delta: number;
  toleranceMaxDrop: number;
  decision: 'INSUFFICIENT' | 'REJECTED' | 'REVIEW' | 'UPGRADED' | 'ROLLED_BACK' | 'UP_TO_DATE';
  timestamp: number;
  summary: string;
}

export interface DaemonLogEntry {
  id: string;
  daemon: DaemonScriptName | 'run.ps1';
  stream: 'stdout' | 'stderr';
  level: 'INFO' | 'WARNING' | 'ERROR';
  message: string;
  timestamp: string;
}

export interface DaemonNodeState {
  script: DaemonScriptName;
  title: string;
  role: string;
  status: DaemonStatus;
  pid: number;
  cycles: number;
  lastHeartbeat: number;
  latencyMs: number;
  outLogCount: number;
  errLogCount: number;
}

export interface ScalpBotDaemonPipelineState {
  orchestratorRunning: boolean;
  strict200msLatency: boolean;
  totalCycles: number;
  startedAt: number;
  daemons: Record<DaemonScriptName, DaemonNodeState>;
  feedA: FeedTickRecord | null;
  feedB: FeedTickRecord | null;
  validatorResult: ValidatedPairResult | null;
  analyzerReport: AnalyzerZoneReport | null;
  generatedTrade: GeneratedTradeSpec | null;
  riskTracker: RiskTrackerState;
  orders: BrokerOrderRecord[];
  selfHeal: SelfHealReport;
  upgrader: UpgradeCycleReport;
  logs: DaemonLogEntry[];
}

// -------------------------------------------------------------
// 1-MINUTE (M1) DUAL BUY/SELL SCALPING & ACTIVE TP GUARDIAN TYPES
// -------------------------------------------------------------

export interface M1ScalpConfluenceCheck {
  id: string;
  label: string;
  passed: boolean;
  measured: string;
}

export interface M1LiveSetupBlueprint {
  setupKey: string;
  direction: 'BUY' | 'SELL';
  readiness: 'TRIGGERED_LIVE' | 'ARMED_PULLBACK_ZONE' | 'BLOCKED';
  qualityGrade: 'A+' | 'A' | 'B' | 'C';
  zoneName: string;
  zoneLow: number;
  zoneHigh: number;
  entryPrice: number;
  stopLossPrice: number;
  breakevenTriggerPrice: number;
  tp1Price: number;
  tp2Price: number;
  tp3Price: number;
  opposingBarrierPrice: number | null;
  riskPoints: number;
  tp1RewardPoints: number;
  netRR: number;
  clearRunwayR: number;
  antiChaseDistanceAtr: number;
  spreadToAtrPercent: number;
  confluenceScore: number; // 0 - 100
  checksPassed: number;
  checksTotal: number;
  checks: M1ScalpConfluenceCheck[];
  primaryBlocker: string | null;
  executionNote: string;
  positionSizeLots: number;
  riskDollars: number;
  geminiDecision?: GeminiDecisionVerification | null;
}

export interface GeminiDecisionVerification {
  model: string;
  status: 'VERIFIED' | 'VETOED' | 'UNAVAILABLE' | 'RATE_LIMITED' | 'ERROR';
  approved: boolean;
  edgeProbability: number;            // P(is_structural_edge_valid) in [0, 1]
  slProtectionProbability: number;    // P(is_stop_loss_protected) in [0, 1]
  tpClearPathProbability: number;     // P(is_tp1_path_unobstructed) in [0, 1]
  noManipulationProbability: number;  // P(is_free_of_chase_or_manipulation) in [0, 1]
  precisionGradeScore: number;        // Calibrated expected rubric score [0, 3]
  compositeConfidence: number;        // Weighted calibrated probability [0, 1]
  vetoReasons: string[];
  setupKey: string;
  verifiedAt: number;
  errorMessage?: string;
}

export interface M1DualScalpAnalysis {
  timestamp: number;
  liveMid: number;
  spread: number;
  m1Ema9: number;
  m1Ema21: number;
  m1Atr14: number;
  m1Rsi14: number;
  sessionVwap: number;
  m1VolumeSurgeRatio: number;
  m1OrderFlowDeltaPct: number;
  m1SweepSignal: 'BULLISH_SWEEP' | 'BEARISH_SWEEP' | 'NONE';
  m1Trend: 'BULLISH' | 'BEARISH' | 'SIDEWAYS';
  m5Trend: 'BULLISH' | 'BEARISH' | 'SIDEWAYS';
  htfBias: HigherTimeframeBias;
  dominantDirection: 'BUY' | 'SELL' | 'NEUTRAL';
  edgeScore: number; // 0-100 live market quality / win-rate environment score
  /** Strictly at most ONE active analyzed setup from live market — never both BUY and SELL simultaneously */
  activeSetup: M1LiveSetupBlueprint | null;
  hiddenInactiveDirection: 'BUY' | 'SELL' | 'BOTH';
  isActiveSetupPurged: boolean;
  scannerStatusHeadline: string;
  scannerStandbyReason: string;
  buySetup: M1LiveSetupBlueprint;
  sellSetup: M1LiveSetupBlueprint;
  integrityReport?: MarketIntegrityReport;
}

export interface MarketIntegrityCheckItem {
  id: string;
  label: string;
  passed: boolean;
  measured: string;
}

export interface MarketIntegrityReport {
  isClean: boolean;
  manipulationDetected: boolean;
  badDataBlocked: boolean;
  hallucinationBlocked: boolean;
  integrityScore: number; // 0-100
  primaryBlockReason: string | null;
  tickAgeMs: number;
  spreadUsd: number;
  spreadToAtrPct: number;
  crossFeedDivergenceUsd: number;
  checkedFeedsCount: number;
  whipsawRatioAtr: number;
  checks: MarketIntegrityCheckItem[];
  evaluatedAt: number;
}

export interface PostTradePurgeEvent {
  setupKey: string;
  setupLabel: string;
  direction: 'BUY' | 'SELL';
  reason: 'EXECUTED' | 'TP_HIT' | 'CLOSED';
  timestamp: number;
  isRescanning: boolean;
}

export interface ActiveTradeGuardianAdvice {
  action: 'HOLD_TO_TP1' | 'LOCK_BREAKEVEN_NOW' | 'TRAIL_PROFIT_TIGHT' | 'SECURE_PARTIAL_BEFORE_WALL';
  urgency: 'LOW' | 'MEDIUM' | 'HIGH';
  recommendedStopLoss: number;
  tp1ProbabilityContext: string;
  rationale: string;
  source: 'GEMINI_4_GUARDIAN' | 'DETERMINISTIC_GUARDIAN';
  timestamp: number;
}

// -------------------------------------------------------------
// LIVE MULTI-TIMEFRAME MARKET PULSE (REPLACES FROZEN TV RATING)
// -------------------------------------------------------------

export interface LiveMarketPulse {
  score: number; // -1.00 to +1.00 continuously recomputed from live M1/M5/M15 + OrderBook
  label: 'STRONG BUY' | 'BUY' | 'NEUTRAL' | 'SELL' | 'STRONG SELL';
  m1SlopeScore: number;
  rsiScore: number;
  orderFlowScore: number;
  orderBookScore: number;
  m5StructureScore: number;
  updatedAt: number;
  summary: string;
}

// -------------------------------------------------------------
// LEVEL-2 ORDER-BOOK DEPTH IMBALANCE & WS RECONNECT TELEMETRY
// -------------------------------------------------------------

export interface OrderBookLevel {
  price: number;
  size: number;
  notionalUsd: number;
}

export interface OrderBookDepthSnapshot {
  bids: OrderBookLevel[];
  asks: OrderBookLevel[];
  totalBidVolume: number;
  totalAskVolume: number;
  imbalancePct: number; // -100 (heavy ask wall) to +100 (heavy bid wall)
  heaviestBidWall: OrderBookLevel | null;
  heaviestAskWall: OrderBookLevel | null;
  wallAlert: 'CLEAR' | 'HEAVY_ASK_WALL_ABOVE' | 'HEAVY_BID_WALL_BELOW';
  updatedAt: number;
  isLive: boolean;
}

export interface WsTelemetryState {
  bookTickerConnected: boolean;
  klineConnected: boolean;
  depthConnected: boolean;
  reconnectCount: number;
  messagesPerSec: number;
  lastTickLatencyMs: number;
  lastMessageAt: number;
  connectedSince: number | null;
  relayMode?: 'SERVER_WS_HUB' | 'REST_POLL';
}

// -------------------------------------------------------------
// AUTOMATED ECONOMIC NEWS BLACKOUT CALENDAR
// -------------------------------------------------------------

export interface EconomicCalendarEvent {
  id: string;
  title: string;
  country: string;
  impact: 'High' | 'Medium' | 'Low';
  timestampMs: number;
  dateIso: string;
  forecast: string;
  previous: string;
  isGoldCatalyst: boolean;
}

export interface EconomicCalendarState {
  autoBlackoutEnabled: boolean;
  isBlackoutActive: boolean;
  activeBlackoutEvent: EconomicCalendarEvent | null;
  nextHighImpactEvent: EconomicCalendarEvent | null;
  minutesUntilNext: number | null;
  upcomingEvents: EconomicCalendarEvent[];
  lastFetchedAt: number;
  source: string;
  status: 'LIVE' | 'LOADING' | 'UNAVAILABLE';
}

// -------------------------------------------------------------
// AUDIO & BROWSER PUSH ALERTS
// -------------------------------------------------------------

export type AlertEventType =
  | 'TRIGGERED_LIVE'
  | 'BE_LOCKED'
  | 'TP_HIT'
  | 'SL_HIT'
  | 'NEWS_BLACKOUT'
  | 'SYSTEM_INFO';

export interface AlertPreferences {
  audioEnabled: boolean;
  desktopPushEnabled: boolean;
  volume: number; // 0.1 - 1.0
  onSetupTrigger: boolean;
  onBreakevenLock: boolean;
  onTpHit: boolean;
  onNewsBlackout: boolean;
}

export interface InAppPushNotification {
  id: string;
  eventType: AlertEventType;
  title: string;
  body: string;
  timestamp: number;
  osDelivered: boolean;
}

// -------------------------------------------------------------
// GENERATED SETUP & TRUE OUTCOME LEDGER
// -------------------------------------------------------------

export type SetupOutcomeEngineSource =
  | 'M1_10_STAGE'
  | 'AURA_CORE_V5'
  | 'DECISION_ENGINE'
  | 'GEMINI_NEON_V2'
  | 'DAEMON_PIPELINE';

export type SetupTrueOutcomeStatus =
  | 'TRACKING_LIVE'
  | 'HIT_TP3'
  | 'HIT_TP2'
  | 'HIT_TP1_BE'
  | 'BREAKEVEN_SAVED'
  | 'HIT_SL'
  | 'PROFIT_LOCK' | 'BE_SLIPPAGE' | 'STALL_EXIT' | 'TIME_EXIT'
  | 'CLOSED_MANUAL';

export interface SetupOutcomeRecord {
  provider?: string;
  feedSymbol?: string;
  riskUsd?: number;
  regimeAtSignal?: string;
  path?: [number,number,number][];
  truncated?: boolean;
  importedPath?: [number,number,number][];
  importedProvider?: string;
  observedFill?: boolean;
  costR?: number;
  id: string;
  setupFingerprint: string;
  engineSource: SetupOutcomeEngineSource;
  symbol: string;
  direction: 'BUY' | 'SELL';
  grade: string;
  confidenceScore: number;
  zoneLabel: string;
  marketRegime: string;
  spreadAtSignal: number;
  generatedAt: number;
  entryPrice: number;
  stopLossPrice: number;
  activeStopLossPrice: number;
  breakevenTriggerPrice: number;
  tp1Price: number;
  tp2Price: number;
  tp3Price: number;
  riskPoints: number;
  plannedNetRR: number;
  // Live & Final True Outcome Metrics
  status: SetupTrueOutcomeStatus;
  lastTrackedPrice: number;
  highestFavorablePrice: number;
  worstAdversePrice: number;
  mfePoints: number;
  maePoints: number;
  mfeR: number;
  maeR: number;
  breakevenLocked: boolean;
  tp1Hit: boolean;
  tp2Hit: boolean;
  tp3Hit: boolean;
  exitPrice: number | null;
  resolvedAt: number | null;
  realizedR: number;
  estimatedPnlUsd: number;
  outcomeSummary: string;
  auditTrail: string[];
}

export interface SetupOutcomeStats {
  totalGenerated: number;
  liveTracking: number;
  resolvedCount: number;
  tpWins: number;
  beSaves: number;
  slLosses: number;
  manualCloses: number;
  trueWinRatePct: number;
  nonLossRatePct: number;
  netExpectancyR: number;
  totalEstimatedPnlUsd: number;
  avgMfeR: number;
  avgMaeR: number;
}

// -------------------------------------------------------------
// PERSISTENT TRADE JOURNAL & SESSION ANALYTICS (FIRESTORE)
// -------------------------------------------------------------

export type TradingSessionName = 'ASIAN' | 'LONDON' | 'NEW_YORK' | 'OVERLAP';

export interface TradeJournalEntry {
  id: string;
  userId: string;
  setupId: string;
  symbol: string;
  direction: 'BUY' | 'SELL';
  entryPrice: number;
  exitPrice: number;
  stopLoss: number;
  tp1: number;
  tp2: number;
  lots: number;
  entrySlippage: number;
  exitSlippage: number;
  spreadAtEntry: number;
  realizedPnL: number;
  rMultiple: number;
  tp1Hit: boolean;
  tp2Hit: boolean;
  closeReason: string;
  session: TradingSessionName;
  executionMode: 'PAPER' | 'WEBHOOK_BRIDGE';
  createdAtMs: number;
}

export interface DailySessionQuotaRecord {
  userId: string;
  dateKey: string;
  approvedCount: number;
  tradesExecuted: number;
  totalPnL: number;
  updatedAtMs: number;
}

export interface SessionAttributionMetric {
  session: TradingSessionName;
  trades: number;
  wins: number;
  winRatePct: number;
  netPnL: number;
  avgR: number;
  tp1HitRatePct: number;
}

export interface JournalAnalyticsSummary {
  totalTrades: number;
  wins: number;
  losses: number;
  winRatePct: number;
  netPnL: number;
  profitFactor: number;
  expectancyR: number;
  expectancyUsd: number;
  tp1HitRatePct: number;
  tp2HitRatePct: number;
  avgEntrySlippage: number;
  avgExitSlippage: number;
  avgSpreadAtEntry: number;
  bySession: SessionAttributionMetric[];
}

// -------------------------------------------------------------
// LIVE BROKER / WEBHOOK EXECUTION BRIDGE
// -------------------------------------------------------------

export type BrokerBridgePlatform = 'WEBHOOK_GENERIC' | 'MT5_BRIDGE' | 'CTRADER_OPEN_API';

export interface BrokerBridgeConfig {
  enabled: boolean;
  platform: BrokerBridgePlatform;
  webhookUrl: string;
  accountLabel: string;
  maxLotCap: number; // Server hard-capped <= 2.0
  maxRiskUsdCap: number; // Server hard-capped <= 500
  requireOneClickConfirm: boolean;
}

export interface BrokerExecutionResult {
  ok: boolean;
  dispatchId: string;
  platform: BrokerBridgePlatform;
  httpStatus?: number;
  message: string;
  timestamp: number;
}

// -------------------------------------------------------------
// MULTI-SESSION VOLATILITY & SPREAD PROFILER
// -------------------------------------------------------------

export interface SpreadSessionBucket {
  session: 'ASIAN' | 'LONDON' | 'NEW_YORK' | 'ROLLOVER';
  sampleCount: number;
  p50Spread: number;
  p90Spread: number;
  p95Spread: number;
  avgAtr: number;
  minRequiredNetRR: number;
}

export interface SpreadVolatilityProfile {
  currentSession: 'ASIAN' | 'LONDON' | 'NEW_YORK' | 'ROLLOVER';
  currentUtcHour: number;
  liveSpread: number;
  p50Spread: number;
  p90Spread: number;
  p95Spread: number;
  spreadPercentileRank: number; // 0-100
  liquidityRegime: 'TIGHT_INSTITUTIONAL' | 'NORMAL' | 'THIN_TRANSITION' | 'WIDE_STRESS';
  dynamicMinNetRR: number; // Tightens from 1.50R up to 2.25R during rollover / wide spreads
  totalSamples: number;
  buckets: SpreadSessionBucket[];
  advisory: string;
}

// -------------------------------------------------------------
// WALK-FORWARD STRATEGY REPLAY & PARAMETER SENSITIVITY LAB
// -------------------------------------------------------------

export interface ReplayLabParams {
  sweepDepthAtr: number; // 0.15 - 0.50
  stopAtrMultiple: number; // 1.0 - 2.0
  earlyBeTriggerR: number; // 0.50 - 1.00
  tp1RMultiple: number; // 1.4 - 2.5
  spreadUsd: number;
  slippageUsd: number;
  commissionPerLot: number;
  riskPerTradeUsd: number;
}

export interface ReplayTradeRecord {
  index: number;
  timestamp: number;
  direction: 'BUY' | 'SELL';
  entryPrice: number;
  exitPrice: number;
  stopLoss: number;
  tp1: number;
  outcome: 'TP1_HIT' | 'BE_SAVED' | 'STOPPED_OUT' | 'TRAIL_PROFIT';
  netPnLUsd: number;
  rMultiple: number;
  barsHeld: number;
}

export interface ReplaySensitivityCell {
  earlyBeTriggerR: number;
  stopAtrMultiple: number;
  trades: number;
  winRatePct: number;
  profitFactor: number;
  netPnLUsd: number;
  maxDrawdownPct: number;
}

export interface ReplayLabResult {
  candleCount: number;
  startTimestamp: number;
  endTimestamp: number;
  totalTrades: number;
  wins: number;
  beSaves: number;
  losses: number;
  winRatePct: number;
  tp1HitRatePct: number;
  netProfitFactor: number;
  netPnLUsd: number;
  maxDrawdownPct: number;
  expectancyR: number;
  equityCurve: { idx: number; equity: number }[];
  trades: ReplayTradeRecord[];
  sensitivityGrid: ReplaySensitivityCell[];
  params: ReplayLabParams;
}

// -------------------------------------------------------------
// ZACKSBOT MT5 BRIDGE PRO 2.0 (READ-ONLY LIVE MARKET DATA)
// -------------------------------------------------------------

export interface Mt5BridgeTickSnapshot {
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

export interface Mt5BridgeStatus {
  enabled: boolean;
  configured: boolean;
  tokenConfigured: boolean;
  envConfigured: boolean;
  bridgeUrl: string;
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
