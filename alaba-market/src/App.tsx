import {Demo} from './components/Demo';
import {Flight} from './components/Flight';
import {queueApproval,flushApprovals} from './services/approvalQueue';
import {ledgerAlerts} from './services/ledgerAlerts';
import {getAudioContext} from './services/alertService';
import {Command,Frame} from './components/GoldX';
import {GodsEye} from './components/GodsEye';
import {protectSession} from './recovery';
import {PaperDesk,usePaper} from './components/PaperDesk';
import {MarketDeck} from './components/MarketDeck';
import './marketDeck.css';
import {pickVenue,available} from './engine/feedRouter';
import {EvidenceImport} from './components/EvidenceImport';

import {exposure} from './engine/exposure';
import {restore,persist} from './engine/archive';
import { usable, blended, compare } from './engine/evidence';
import { loadCapital, Capital } from './components/Capital';
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * GOLDX XAUUSD ZERO-COMPROMISE SETUP VALIDATION ENGINE
 * Institutional quantitative workstation: Real-time validation layer, dual charts, paper bot & QA runner.
 */

import {
  Activity,
  AlertOctagon,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Bot,
  CheckCircle2,
  Clock,
  Cpu,
  Database,
  ExternalLink,
  FileText,
  FlaskConical,
  Info,
  Maximize2,
  RefreshCw,
  Settings,
  ShieldAlert,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  Wifi,
  WifiOff,
  Zap,
  Sparkles,
  Terminal,
  Target,
} from 'lucide-react';
import { onAuthStateChanged, User } from 'firebase/auth';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { auth } from './firebase';
const BotExecutionPanel=React.lazy(()=>import('./components/BotExecutionPanel').then(m=>({default:m.BotExecutionPanel})));
const DaemonOrchestratorPanel=React.lazy(()=>import('./components/DaemonOrchestratorPanel').then(m=>({default:m.DaemonOrchestratorPanel})));
const GeminiNeonEnginePanel=React.lazy(()=>import('./components/GeminiNeonEnginePanel').then(m=>({default:m.GeminiNeonEnginePanel})));
import { HardGatesMatrix } from './components/HardGatesMatrix';
import { IntelligenceControlCentre } from './components/IntelligenceControlCentre';
import { PushToastStack } from './components/PushToastStack';
const QASuiteRunner=React.lazy(()=>import('./components/QASuiteRunner').then(m=>({default:m.QASuiteRunner})));
import { RootCauseReport } from './components/RootCauseReport';
import { SetupLevelDetails } from './components/SetupLevelDetails';
import { SetupOutcomeLedgerModal } from './components/SetupOutcomeLedgerModal';
const StrategyLabPanel=React.lazy(()=>import('./components/StrategyLabPanel').then(m=>({default:m.StrategyLabPanel})));
import {TacticalQuantChart} from './components/TacticalQuantChart';
import {TradeJournalAnalyticsPanel} from './components/TradeJournalAnalyticsPanel';
import { TradingViewSyncBar } from './components/TradingViewSyncBar';
import { TradingViewWidget } from './components/TradingViewWidget';
import { AuraExecutionHUD } from './components/AuraExecutionHUD';
import { Mt5BridgeModal } from './components/Mt5BridgeModal';
import { UnifiedCommandOverview } from './components/UnifiedCommandOverview';
import {
  createInitialBotState,
  executeAuraTradeCardPosition,
  executeM1BlueprintPosition,
  lockPositionBreakeven,
  processCandidateForExecution,
  reconcileExternalClosedTrade,
  securePartialProfit,
  updatePositionsWithQuote,
} from './engine/botEngine';
import {
  createInitialGeminiNeonState,
  forceManualCloseNeonPosition,
  stepGeminiNeonEngine,
  triggerManualModuleRetrain,
} from './engine/geminiNeonEngine';
import { analyzeLiveM1DualSetups } from './engine/m1ScalpEngine';
import { DEFAULT_GOLD_SPECS, DEFAULT_RISK_CONFIG } from './engine/riskEngine';
import {
  createInitialDaemonPipelineState,
  runSelfHealVerification,
  runUpgradeBacktestCycle,
  stepDaemonPipelineCycle,
} from './engine/scalpDaemonPipeline';
import { buildUnifiedSystemState, WorkspaceTab } from './engine/unifiedSystem';
import { createConfirmedSetup, updateConfirmedSetupLifecycle } from './engine/setupManager';
import {
  computeSetupOutcomeStats,
  loadSetupOutcomeRecords,
  registerGeneratedSetup,
  saveSetupOutcomeRecords,
  updateSetupOutcomesWithLiveTick,
} from './engine/setupOutcomeTracker';
import { appendSpreadSample, computeSpreadVolatilityProfile, SpreadSample } from './engine/spreadProfiler';
import { validateSetup } from './engine/validator';
import {
  getDesktopNotificationPermission,
  loadSavedAlertPreferences,
  requestDesktopNotificationPermission,
  saveAlertPreferences,
  subscribeToPushNotifications,
  triggerTradingAlert,
} from './services/alertService';
import {
  generateQuantAiReport,
  QuantAnalysisReport,
  requestActiveTradeGuardian,
  verifySetupWithGeminiDecisions,
} from './services/geminiAnalysis';
import { roundToTick, analyzeMarketStructure, calculateEMA, computeLiveMarketPulse } from './engine/indicators';
import {
  buildVerifiedGeminiPayload,
  evaluateAuraSetup,
  getNigeriaWatTime,
  updateAuraTradeLifecycle,
} from './services/auraBridge';
import {
  aggregateCandlesFromM1,
  FeedMode,
  fetchLiveGoldCandles,
  fetchLiveGoldQuote,
  fetchTradingViewQuote,
  fetchTradingViewMultiQuotes,
  initializeMarketState,
  MarketDataState,
  connectLiveGoldWebSocket,
  pruneStaleQuotes,

  updateCandlesWithTick,

} from './services/marketData';
import { evaluateCalendarBlackoutWindow, fetchEconomicCalendarState } from './services/newsCalendarService';
import { fetchMt5BridgeStatus } from './services/mt5BridgeService';
import {
  computeJournalAnalytics,
  deleteJournalTrade,
  getTodayDateKey,
  getTradingSessionName,
  persistClosedTradeToJournal,
  signInTraderWithGoogle,
  signOutTrader,
  subscribeToDailyQuota,
  subscribeToTradeJournal,
  syncDailyQuotaToCloud,
} from './services/tradeJournalService';
import {
  AccountRiskConfig,
  ActiveTradeGuardianAdvice,
  AlertPreferences,
  AuraResponse,
  AuraTradeCard,
  BrokerBridgeConfig,
  BrokerExecutionResult,
  Candle,
  ConfirmedSetup,
  DaemonScriptName,
  DailySessionQuotaRecord,
  EconomicCalendarState,
  GeminiDecisionVerification,
  HigherTimeframeBias,
  InAppPushNotification,
  M1DualScalpAnalysis,
  M1LiveSetupBlueprint,
  MarketQuote,
  Mt5BridgeStatus,
  OrderBookDepthSnapshot,
  Position,
  PostTradePurgeEvent,
  ScalpBotDaemonPipelineState,
  SetupOutcomeRecord,
  SetupStatus,
  TradeJournalEntry,
  TradingViewQuote,
  TradingViewSyncState,
  ValidatedCandidate,
  WsTelemetryState,
} from './types/trading';

export default function App() {
  // Navigation & View Mode (Unified 6-Workspace Shell + Scoped Sub-Views)
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('command');
  const [validationSubTab, setValidationSubTab] = useState<'terminal' | 'intelligence' | 'report'>('terminal');
  const [executionSubTab, setExecutionSubTab] = useState<'bot' | 'daemons' | 'chart'>('bot');
  const [analyticsSubTab, setAnalyticsSubTab] = useState<'journal' | 'lab' | 'qa'>('journal');
  const [chartSubTab, setChartSubTab] = useState<'tactical' | 'tradingview'>('tradingview');
  const [tvSymbol, setTvSymbol] = useState<string>('SWISSQUOTE:XAUUSD');

  const handleNavigateWorkspace = useCallback((tab: WorkspaceTab, subTab?: string) => {
    setActiveTab(tab);
    if (tab === 'validation' && (subTab === 'terminal' || subTab === 'intelligence' || subTab === 'report')) {
      setValidationSubTab(subTab);
    } else if (tab === 'execution' && (subTab === 'bot' || subTab === 'daemons' || subTab === 'chart')) {
      setExecutionSubTab(subTab);
    } else if (tab === 'analytics' && (subTab === 'journal' || subTab === 'lab' || subTab === 'qa')) {
      setAnalyticsSubTab(subTab);
    }
  }, []);

  // Gemini-Neon Trading Engine v2.0 State
  const [neonEngineState, setNeonEngineState] = useState(() => createInitialGeminiNeonState());
  const neonAutoExecute=false;
  const [isReinitializingNeon, setIsReinitializingNeon] = useState<boolean>(false);

  // Market Data & Feed State
  const [marketState, setMarketState] = useState<MarketDataState>(() => initializeMarketState('LIVE_GOLD_STREAM'));
  const [htfBiasMode, setHtfBiasMode] = useState<'AUTO' | HigherTimeframeBias>('AUTO');
  const [macroBlackout, setMacroBlackout] = useState<boolean>(false);
  const paper=usePaper();
  const account=paper.data;
  const [previewRisk]=useState<AccountRiskConfig>(loadCapital);
  const riskConfig=account?.risk??previewRisk;
  const [isSyncing, setIsSyncing] = useState<boolean>(false);

  // Firebase Auth & Persistent Cloud Trade Journal State
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [cloudTrades, setCloudTrades] = useState<TradeJournalEntry[]>([]);
  const [cloudQuota, setCloudQuota] = useState<DailySessionQuotaRecord | null>(null);
  const [syncAttempt,setSyncAttempt]=useState(0);
  const [allowedDomain,setAllowedDomain]=useState<boolean|null>(null);
  const [tradesSynced,setTradesSynced]=useState(false);
  const [quotaSynced,setQuotaSynced]=useState(false);
  const [journalError, setJournalError] = useState<string | null>(null);
  const cloudState=!firebaseUser?'Signed out':journalError?'Error':tradesSynced&&quotaSynced?'Server confirmed':'Unconfirmed';

  // Level-2 Order-Book Depth & WebSocket Reconnect Telemetry
  const [orderBookDepth, setOrderBookDepth] = useState<OrderBookDepthSnapshot | null>(null);
  const [wsTelemetry, setWsTelemetry] = useState<WsTelemetryState>({
    bookTickerConnected: false,
    klineConnected: false,
    depthConnected: false,
    reconnectCount: 0,
    messagesPerSec: 0,
    lastTickLatencyMs: 0,
    lastMessageAt: 0,
    connectedSince: null,
  });

  // Multi-Session Rolling Spread Profiler State
  const [spreadSamples, setSpreadSamples] = useState<SpreadSample[]>([]);

  // Automated Economic News Blackout Calendar State
  const [newsCalendar, setNewsCalendar] = useState<EconomicCalendarState>({
    autoBlackoutEnabled: true,
    isBlackoutActive: false,
    activeBlackoutEvent: null,
    nextHighImpactEvent: null,
    minutesUntilNext: null,
    upcomingEvents: [],
    lastFetchedAt: 0,
    source: 'Syncing Live USD Calendar...',
    status: 'LOADING',
  });

  // Audio & Browser Push Alert Preferences (Persisted) + Live Push Toast Stack
  const [alertPrefs, setAlertPrefs] = useState<AlertPreferences>(() => loadSavedAlertPreferences());
  const [pushToasts, setPushToasts] = useState<InAppPushNotification[]>([]);

  // Generated Setup & True Trade Outcome Audit Ledger (Persisted)
  const [archiveState,setArchiveState]=useState("Loading");
  const [outcomeRecords, setOutcomeRecords] = useState<SetupOutcomeRecord[]>(() => loadSetupOutcomeRecords());
  const [isOutcomeModalOpen, setIsOutcomeModalOpen] = useState<boolean>(false);
  const outcomeStats = useMemo(() => computeSetupOutcomeStats(outcomeRecords), [outcomeRecords]);

  // Live Broker / Webhook Execution Bridge Configuration
  const [brokerConfig, setBrokerConfig] = useState<BrokerBridgeConfig>({
    enabled: false,
    platform: 'MT5_BRIDGE',
    webhookUrl: '',
    accountLabel: 'XAUUSD-Primary',
    maxLotCap: 1.0,
    maxRiskUsdCap: 250,
    requireOneClickConfirm: true,
  });
  const [lastBrokerResult, setLastBrokerResult] = useState<BrokerExecutionResult | null>(null);
  const [isDispatchingBroker, setIsDispatchingBroker] = useState<boolean>(false);

  // GOLDX MT5 Bridge Pro 2.0 (Read-Only Live XAUUSD Stream)
  const [mt5BridgeStatus, setMt5BridgeStatus] = useState<Mt5BridgeStatus | null>(null);
  const [isMt5ModalOpen, setIsMt5ModalOpen] = useState<boolean>(false);
  const mt5BridgeStatusRef = React.useRef<Mt5BridgeStatus | null>(mt5BridgeStatus);
  mt5BridgeStatusRef.current = mt5BridgeStatus;

  useEffect(() => {
    void fetchMt5BridgeStatus().then((status) => {
      if (status) setMt5BridgeStatus(status);
    });
  }, []);

  // Derive objective HTF Bias from live H1 + M15 market structure & H1 EMA20 consensus unless manually overridden
  const htfBias: HigherTimeframeBias = useMemo(() => {
    if (htfBiasMode !== 'AUTO') return htfBiasMode;
    const h1Struct = analyzeMarketStructure(marketState.h1Candles);
    const m15Struct = analyzeMarketStructure(marketState.m15Candles);
    const h1Closes = marketState.h1Candles.map(c => c.close);
    const h1Ema20Arr = h1Closes.length >= 5 ? calculateEMA(h1Closes, Math.min(20, h1Closes.length)) : [];
    const h1Ema20 = h1Ema20Arr[h1Ema20Arr.length - 1] ?? 0;
    const liveMid = marketState.quote.mid;
    const aboveH1Ema = h1Ema20 <= 500 || liveMid <= 500 || liveMid >= h1Ema20;
    const belowH1Ema = h1Ema20 <= 500 || liveMid <= 500 || liveMid <= h1Ema20;

    // Require H1 + M15 non-opposition & EMA20 alignment so HTF never stays stale BULLISH during an active sell-off
    if (
      (h1Struct.trend === 'BULLISH' && m15Struct.trend !== 'BEARISH' && aboveH1Ema) ||
      (h1Struct.trend === 'SIDEWAYS' && m15Struct.trend === 'BULLISH' && aboveH1Ema)
    ) {
      return 'BULLISH';
    }
    if (
      (h1Struct.trend === 'BEARISH' && m15Struct.trend !== 'BULLISH' && belowH1Ema) ||
      (h1Struct.trend === 'SIDEWAYS' && m15Struct.trend === 'BEARISH' && belowH1Ema)
    ) {
      return 'BEARISH';
    }
    return 'NEUTRAL';
  }, [htfBiasMode, marketState.h1Candles, marketState.m15Candles, marketState.quote.mid]);

  // TradingView Real-Time Auto-Sync State (starts SYNCING until live tick arrives)
  const [syncState, setSyncState] = useState<TradingViewSyncState>({
    isAutoSyncEnabled: true,
    syncStatus: 'SYNCING',
    lastSyncTime: Date.now(),
    activeSymbol: 'SWISSQUOTE:XAUUSD',
    liveQuote: null,
    allQuotes: {},
  });

  // Active Confirmed Setup Contract (Latched for Absolute Stability & Zero Conflict)
  const [confirmedSetup, setConfirmedSetup] = useState<ConfirmedSetup | null>(null);

  // Bot & Paper Execution Engine State
  const [botState,setBotState]=useState(()=>({...createInitialBotState(riskConfig.balance,riskConfig.equity),enabled:false}));
  useEffect(()=>{
    if(!account)return;
    if(account.contract)Object.assign(DEFAULT_GOLD_SPECS,account.contract);
    setBotState(prev=>({...prev,enabled:account.enabled&&!paper.offline,balance:account.balance,equity:account.equity,
      positions:account.positions,closedTrades:account.closedTrades??[],dailyRealizedPnL:account.dailyRealizedPnL??0,
      equityOffset:(account.risk.equity??account.risk.balance)-account.risk.balance,
      executionLogs:account.executionLogs??[],isLiveMode:false}));
  },[account,paper.offline]);

  // AI Quant Report, Calibrated Gemini Decisions Gate & Active Trade Guardian State
  const [aiReport, setAiReport] = useState<QuantAnalysisReport | null>(null);
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [guardianAdvice, setGuardianAdvice] = useState<ActiveTradeGuardianAdvice | null>(null);
  const [isRunningGuardian, setIsRunningGuardian] = useState(false);
  const [geminiDecision, setGeminiDecision] = useState<GeminiDecisionVerification | null>(null);
  const [isVerifyingDecision, setIsVerifyingDecision] = useState(false);
  const lastDecisionRequestRef = React.useRef<{ setupKey: string; at: number }>({ setupKey: '', at: 0 });
  const tvSymbolRef = React.useRef<string>(tvSymbol);
  useEffect(() => {
    tvSymbolRef.current = tvSymbol;
  }, [tvSymbol]);

  // TIER 1-4: AURA-CORE v5 Master Institutional Protocol State
  const [auraData, setAuraData] = useState<AuraResponse | null>(null);
  const [activeAuraTrade, setActiveAuraTrade] = useState<AuraTradeCard | null>(null);
  const dailyApprovedCount=account?.entries??0;
  const [isEvaluatingAura, setIsEvaluatingAura] = useState<boolean>(false);
  const [autoScanOnPurge, setAutoScanOnPurge] = useState<boolean>(true);

  // Post-Trade Setup Purge & Immediate Full-Market Re-Scan State
  const [purgedSetupKeys, setPurgedSetupKeys] = useState<Record<string, number>>({});
  const [lastPurgeEvent, setLastPurgeEvent] = useState<PostTradePurgeEvent | null>(null);

  const recordPurgedSetupKey = useCallback((setupKey: string) => {
    const now = Date.now();
    const EXPIRY_MS = 5 * 60 * 1000;
    setPurgedSetupKeys(prev => {
      const next: Record<string, number> = {};
      for (const [k, ts] of Object.entries(prev)) {
        if (now - ts < EXPIRY_MS) {
          next[k] = ts;
        }
      }
      next[setupKey] = now;
      return next;
    });
  }, []);

  // 8-AGENT AUTONOMOUS SCALP-BOT DAEMON PIPELINE STATE (run.ps1)
  const [daemonPipeline, setDaemonPipeline] = useState<ScalpBotDaemonPipelineState>(() =>
    createInitialDaemonPipelineState(DEFAULT_RISK_CONFIG.balance)
  );

  // Active Timeframe for Scalping (Default: 1M Scalper)
  const [selectedTimeframe, setSelectedTimeframe] = useState<'1m' | '5m' | '15m' | '1h'>('1m');

  // Active Candles based on Selected Timeframe
  const activeCandles = useMemo(() => {
    if (selectedTimeframe === '1m') return marketState.m1Candles;
    if (selectedTimeframe === '5m') return marketState.m5Candles;
    if (selectedTimeframe === '15m') return marketState.m15Candles;
    return marketState.h1Candles;
  }, [selectedTimeframe, marketState.m1Candles, marketState.m5Candles, marketState.m15Candles, marketState.h1Candles]);

  // Effective Macro News Blackout (manual kill switch OR automated +-15m High-Impact USD release window)
  const effectiveMacroBlackout = macroBlackout || newsCalendar.isBlackoutActive;

  // Multi-Session Rolling Spread & Volatility Profiler (auto-tightens minimum Net R:R in thin/wide regimes)
  const spreadProfile = useMemo(() => {
    return computeSpreadVolatilityProfile(
      spreadSamples,
      usable(marketState.quote)?marketState.quote.spread:0,
      marketState.m1Candles,
      riskConfig.minNetRewardRisk
    );
  }, [spreadSamples, marketState.quote, marketState.m1Candles, riskConfig.minNetRewardRisk]);

  // Continuously Computed Live Market Pulse (replaces static/frozen daily TradingView scanner rating)
  const livePulse = useMemo(() => {
    return computeLiveMarketPulse({
      m1Candles: marketState.m1Candles,
      m5Candles: marketState.m5Candles,
      liveMid: marketState.quote.mid,
      orderBookDepth,
    });
  }, [marketState.m1Candles, marketState.m5Candles, marketState.quote.mid, orderBookDepth]);

  const activeDaemonOpenCount = useMemo(
    () => daemonPipeline.orders.filter((o) => o.status === 'filled' || o.status === 'pending').length,
    [daemonPipeline.orders]
  );
  const globalOpenPositionsCount =
    botState.positions.length + (neonEngineState.activePosition ? 1 : 0) + activeDaemonOpenCount;

  // Non-repainting closed trigger bars for live 14-Gate evaluation (excludes active forming bar when prior bar is closed)
  React.useLayoutEffect(()=>protectSession(globalOpenPositionsCount>0),[globalOpenPositionsCount]);
  const decisionCandles=useMemo(()=>activeCandles.filter(c=>c.isClosed),[activeCandles]);

  // Run the Deterministic Validation Engine
  const candidate: ValidatedCandidate = useMemo(() => {
    return validateSetup({
      quote: marketState.quote,
      enforceTargetFloor:true,
      candles: decisionCandles,
      m1Candles: marketState.m1Candles,
      m5Candles: marketState.m5Candles,
      m15Candles: marketState.m15Candles,
      h1Candles: marketState.h1Candles,
      htfBias,
      activePositionsCount: globalOpenPositionsCount,
      currentDailyDrawdownPercent: Math.abs(Math.min(0, botState.dailyRealizedPnL)) / botState.balance * 100,
      macroBlackoutActive: effectiveMacroBlackout,
      riskConfig,
      specs: DEFAULT_GOLD_SPECS,
      websocketConnected: marketState.connectionStatus === 'CONNECTED',
    });
  }, [
    marketState.quote,
    decisionCandles,
    marketState.m1Candles,
    marketState.m5Candles,
    marketState.m15Candles,
    marketState.h1Candles,
    marketState.connectionStatus,
    htfBias,
    globalOpenPositionsCount,
    botState.dailyRealizedPnL,
    botState.balance,
    effectiveMacroBlackout,
    riskConfig,
  ]);

  // Continuous Real-Time 1-Minute (M1) Single-Active Setup Engine (10-Stage + Integrity Shield + L2 Depth Wall + Dynamic Session R:R)
  const m1DualAnalysis: M1DualScalpAnalysis | null = useMemo(() => {
    return analyzeLiveM1DualSetups({
      quote: marketState.quote,
      m1Candles: marketState.m1Candles,
      m5Candles: marketState.m5Candles,
      m15Candles: marketState.m15Candles,
      htfBias,
      isLiveHydrated: marketState.isLiveHydrated,
      macroBlackoutActive: effectiveMacroBlackout,
      riskConfig,
      specs: DEFAULT_GOLD_SPECS,
      purgedSetupKeys,
      orderBookDepth,
      dynamicMinNetRR: spreadProfile.dynamicMinNetRR,
      allQuotes: syncState.allQuotes,
    });
  }, [
    marketState.quote,
    marketState.m1Candles,
    marketState.m5Candles,
    marketState.m15Candles,
    marketState.isLiveHydrated,
    htfBias,
    effectiveMacroBlackout,
    riskConfig,
    purgedSetupKeys,
    orderBookDepth,
    spreadProfile.dynamicMinNetRR,
    syncState.allQuotes,
  ]);

  // Unified 5-Engine Coordination & Consensus State
  const unifiedSystem = useMemo(() => {
    return buildUnifiedSystemState({
      botState,
      neonEngineState,
      auraData,
      activeAuraTrade,
      m1DualAnalysis,
      candidate,
      confirmedSetup,
      daemonPipeline,
      riskConfig,
      isLiveHydrated: marketState.isLiveHydrated,
      dailyApprovedCount,
    });
  }, [
    botState,
    neonEngineState,
    auraData,
    activeAuraTrade,
    m1DualAnalysis,
    candidate,
    confirmedSetup,
    daemonPipeline,
    riskConfig,
    marketState.isLiveHydrated,
    dailyApprovedCount,
  ]);

  // Persistent Cloud Trade Journal (Firestore when signed in; current session paper trades when signed out)
  const effectiveJournalEntries: TradeJournalEntry[] = useMemo(() => {
    const localIds=new Set(botState.closedTrades.map(p=>p.setupId));
    const history=cloudTrades.filter(t=>t.executionMode==='PAPER'&&!localIds.has(t.setupId));
    return history.concat(botState.closedTrades.map((pos):TradeJournalEntry => {
      const riskDist = Math.max(0.25, Math.abs(pos.entryPrice - pos.originalStopLoss));
      const riskUsd = Math.max(1, riskDist * pos.initialLots * (pos.contractAtEntry??DEFAULT_GOLD_SPECS.contractSize));
      return {
        id: pos.id,
        userId: 'local-session',
        setupId: pos.setupId,
        symbol: pos.symbol,
        direction: pos.direction,
        entryPrice: pos.entryPrice,
        exitPrice: pos.currentPrice,
        stopLoss: pos.stopLoss,
        tp1: pos.tp1,
        tp2: pos.tp2,
        lots: pos.initialLots,
        entrySlippage: 0,
        exitSlippage: 0,
        spreadAtEntry: pos.entrySpread??0,
        realizedPnL: pos.realizedPnL,
        rMultiple: Number((pos.realizedPnL / riskUsd).toFixed(2)),
        tp1Hit: pos.tp1Hit,
        tp2Hit: pos.tp2Hit,
        closeReason: pos.closeReason || pos.status,
        session: getTradingSessionName(pos.openTime),
        executionMode: 'PAPER',
        createdAtMs: pos.closeTime || pos.openTime,
      };
    }));
  }, [firebaseUser, cloudTrades, botState.closedTrades, tvSymbol, marketState.quote.spread]);

  const journalAnalytics = useMemo(() => {
    return computeJournalAnalytics(effectiveJournalEntries);
  }, [effectiveJournalEntries]);

  // Toggle Auto-Sync
  const handleToggleAutoSync = useCallback(() => {
    setSyncState(prev => ({
      ...prev,
      isAutoSyncEnabled: !prev.isAutoSyncEnabled,
    }));
  }, []);

  // Symbol Change Handler (Synchronizes TV Chart and All 4 Timeframes Instantly)
  const [showSettings,setShowSettings]=useState(false);
  const [autoSource,setAutoSource]=useState(true);
  const [sourceNote,setSourceNote]=useState('Looking for a current spot book');
  const handleSymbolChange = useCallback((newSymbol:string,automatic=false)=>{
    if(!automatic)setAutoSource(false);
    if(newSymbol===tvSymbolRef.current)return;
    if(globalOpenPositionsCount>0){setSourceNote('Source locked while positions are open');return}
    setSourceNote(automatic?'Auto source / '+newSymbol:'Pinned to '+newSymbol);
    tvSymbolRef.current=newSymbol;
    setMarketState(initializeMarketState('LIVE_GOLD_STREAM'));
    setConfirmedSetup(null);setActiveAuraTrade(null);setAiReport(null);
    setSpreadSamples([]);
    setTvSymbol(newSymbol);
    if(!automatic && newSymbol==='MT5:XAUUSD' && mt5BridgeStatusRef.current?.connectionStatus!=='CONNECTED')setIsMt5ModalOpen(true);
    setSyncState(prev=>({...prev,liveQuote:null,activeSymbol:newSymbol,syncStatus:'SYNCING'}));
  },[globalOpenPositionsCount]);

  useEffect(()=>{
    // The independent paper heartbeat still carries validated books when the socket
    // misses an update or candle hydration is stalled. Never synthesize a new time.
    if(!account?.books||paper.offline||!syncState.isAutoSyncEnabled||marketState.feedMode!=='LIVE_GOLD_STREAM')return;
    const now=Date.now(),books=account.books;
    const current=marketStateRef.current.quote;
    if(current.symbol===tvSymbol&&usable(current,now)&&(!books[tvSymbol]||current.timestamp>=books[tvSymbol].timestamp))return;
    const next=pickVenue(tvSymbol,books,now,!autoSource||globalOpenPositionsCount>0);
    if(next!==tvSymbol){handleSymbolChange(next,true);return}
    const book=books[tvSymbol];
    if(!book||book.symbol!==tvSymbol||!available(book,now))return;
    setSyncState(prev=>({...prev,allQuotes:pruneStaleQuotes({...prev.allQuotes,...books},5000),liveQuote:book,lastSyncTime:now,syncStatus:'SYNCED'}));
    setMarketState(prev=>{
      if(tvSymbolRef.current!==tvSymbol||prev.feedMode!=='LIVE_GOLD_STREAM'||(prev.quote.symbol===tvSymbol&&usable(prev.quote)&&prev.quote.timestamp>=book.timestamp))return prev;
      return {...prev,quote:{...prev.quote,...book,mid:book.price,receivedAt:now,ageMs:now-book.timestamp,isStale:false,
        tickCount:prev.quote.tickCount+1,sourceType:'REST_POLL',dataState:'LIVE_VERIFIED',validationStatus:'LIVE_VERIFIED'}};
    });
  },[account?.books,paper.offline,autoSource,syncState.isAutoSyncEnabled,marketState.feedMode,globalOpenPositionsCount,tvSymbol,handleSymbolChange]);

  useEffect(()=>{
    if(!autoSource||!syncState.isAutoSyncEnabled||marketState.feedMode!=='LIVE_GOLD_STREAM'||globalOpenPositionsCount>0)return;
    const check=()=>{
      const now=Date.now();
      const current=marketStateRef.current.quote;
      if(current.symbol===tvSymbol&&usable(current,now))return;
      const next=pickVenue(tvSymbol,syncStateRef.current.allQuotes,now,false);
      if(next!==tvSymbol)handleSymbolChange(next,true);
    };
    const id=setInterval(check,1000);
    return ()=>clearInterval(id);
  },[tvSymbol,autoSource,syncState.isAutoSyncEnabled,marketState.feedMode,globalOpenPositionsCount,handleSymbolChange]);

  // Stable state refs to prevent background timer loops and API rate limits
  const marketStateRef = React.useRef(marketState);
  marketStateRef.current = marketState;
  const htfBiasRef = React.useRef(htfBias);
  htfBiasRef.current = htfBias;
  const dailyApprovedCountRef = React.useRef(dailyApprovedCount);
  dailyApprovedCountRef.current = dailyApprovedCount;
  const macroBlackoutRef = React.useRef(effectiveMacroBlackout);
  macroBlackoutRef.current = effectiveMacroBlackout;
  const activeAuraTradeRef = React.useRef(activeAuraTrade);
  activeAuraTradeRef.current = activeAuraTrade;
  const autoScanOnPurgeRef = React.useRef(autoScanOnPurge);
  autoScanOnPurgeRef.current = autoScanOnPurge;
  const daemonPipelineRef = React.useRef(daemonPipeline);
  daemonPipelineRef.current = daemonPipeline;
  const syncStateRef = React.useRef(syncState);
  syncStateRef.current = syncState;
  const alertPrefsRef = React.useRef(alertPrefs);
  alertPrefsRef.current = alertPrefs;
  const firebaseUserRef = React.useRef(firebaseUser);
  firebaseUserRef.current = firebaseUser;
  const botStateRef = React.useRef(botState);
  botStateRef.current = botState;
  const neonEngineStateRef = React.useRef(neonEngineState);
  neonEngineStateRef.current = neonEngineState;
  const riskConfigRef = React.useRef(riskConfig);
  riskConfigRef.current = riskConfig;
  const orderBookDepthRef = React.useRef(orderBookDepth);
  orderBookDepthRef.current = orderBookDepth;
  const newsCalendarRef = React.useRef(newsCalendar);
  newsCalendarRef.current = newsCalendar;
  const persistedClosedIdsRef = React.useRef<Set<string>>(new Set());
  const handledExternalIdsRef = React.useRef<Set<string>>(new Set());
  const processedDaemonOrderIdsRef = React.useRef<Set<string>>(new Set());
  const lastSpreadSampleAtRef = React.useRef<number>(0);
  const lastQuoteFlushAtRef = React.useRef<number>(0);
  const lastDepthFlushAtRef = React.useRef<number>(0);
  const lastNeonStepAtRef = React.useRef<number>(0);

  const prevBeLockedIdsRef = React.useRef<Set<string>>(new Set());
  const hydrationRetryInFlightRef = React.useRef<boolean>(false);
  const lastHydrationRetryAtRef = React.useRef<number>(0);

  // 8-Agent Daemon Orchestrator Handlers (run.ps1)
  const handleStepDaemonCycle = useCallback(async () => {
    const curMarket = marketStateRef.current;
    if (!usable(curMarket.quote) || !curMarket.isLiveHydrated || curMarket.m1Candles.length < 10) {
      return;
    }
    const curPipeline = daemonPipelineRef.current;
    const curBot = botStateRef.current;
    const curNeon = neonEngineStateRef.current;
    const curRisk = riskConfigRef.current;
    const next = await stepDaemonPipelineCycle(
      curPipeline,
      curMarket.quote,
      curMarket.m1Candles,
      syncStateRef.current.allQuotes,
      curMarket.m5Candles,
      htfBiasRef.current,
      macroBlackoutRef.current,
      {
        analysisOnly:true,
        balance: curBot.balance,
        dailyRealizedPnL: curBot.dailyRealizedPnL,
        externalOpenPositionsCount: curBot.positions.length + (curNeon.activePosition ? 1 : 0),
        maxOpenPositions: curRisk.maxOpenPositions,
      }
    );
    setDaemonPipeline(next);
  }, []);

  const handleToggleOrchestrator = useCallback(() => {
    setDaemonPipeline(prev => {
      const nextRunning = !prev.orchestratorRunning;
      const updatedDaemons = { ...prev.daemons };
      (Object.keys(updatedDaemons) as DaemonScriptName[]).forEach(key => {
        updatedDaemons[key] = {
          ...updatedDaemons[key],
          status: nextRunning ? 'RUNNING' : 'STOPPED',
        };
      });
      return {
        ...prev,
        orchestratorRunning: nextRunning,
        daemons: updatedDaemons,
        logs: [
          {
            id: `run-${Date.now()}`,
            daemon: 'run.ps1' as const,
            stream: 'stdout' as const,
            level: 'INFO' as const,
            message: nextRunning
              ? 'All 8 scalp-bot daemons launched and resumed.'
              : 'All 8 scalp-bot daemons paused by operator.',
            timestamp: new Date().toISOString().slice(11, 23) + 'Z',
          },
          ...prev.logs,
        ].slice(0, 80),
      };
    });
  }, []);

  const handleToggleDaemon = useCallback((script: DaemonScriptName) => {
    setDaemonPipeline(prev => {
      const node = prev.daemons[script];
      const nextStatus = node.status === 'RUNNING' ? 'STOPPED' : 'RUNNING';
      return {
        ...prev,
        daemons: {
          ...prev.daemons,
          [script]: { ...node, status: nextStatus, lastHeartbeat: Date.now() },
        },
        logs: [
          {
            id: `toggle-${Date.now()}`,
            daemon: 'run.ps1' as const,
            stream: 'stdout' as const,
            level: 'INFO' as const,
            message: `${script} set to ${nextStatus}`,
            timestamp: new Date().toISOString().slice(11, 23) + 'Z',
          },
          ...prev.logs,
        ].slice(0, 80),
      };
    });
  }, []);

  const handleToggleStrictLatency = useCallback(() => {
    setDaemonPipeline(prev => ({
      ...prev,
      strict200msLatency: !prev.strict200msLatency,
    }));
  }, []);

  const handleRunSelfHeal = useCallback(() => {
    const report = runSelfHealVerification();
    setDaemonPipeline(prev => ({
      ...prev,
      selfHeal: report,
      daemons: {
        ...prev.daemons,
        'self_heal.py': {
          ...prev.daemons['self_heal.py'],
          cycles: prev.daemons['self_heal.py'].cycles + 1,
          lastHeartbeat: Date.now(),
        },
      },
      logs: [
        {
          id: `heal-${Date.now()}`,
          daemon: 'self_heal.py' as const,
          stream: report.allPassed ? ('stdout' as const) : ('stderr' as const),
          level: report.allPassed ? ('INFO' as const) : ('WARNING' as const),
          message: report.patchSummary,
          timestamp: new Date().toISOString().slice(11, 23) + 'Z',
        },
        ...prev.logs,
      ].slice(0, 80),
    }));
  }, []);

  useEffect(()=>{
    const first=setTimeout(handleRunSelfHeal,500);
    const repeat=setInterval(handleRunSelfHeal,900000);
    return ()=>{clearTimeout(first);clearInterval(repeat)};
  },[handleRunSelfHeal]);
  const handleRunUpgrader = useCallback(() => {
    const report = runUpgradeBacktestCycle(
      marketStateRef.current.m1Candles,
      daemonPipelineRef.current.upgrader.currentVersion
    );
    setDaemonPipeline(prev => ({
      ...prev,
      upgrader: report,
      daemons: {
        ...prev.daemons,
        'upgrader.py': {
          ...prev.daemons['upgrader.py'],
          cycles: prev.daemons['upgrader.py'].cycles + 1,
          lastHeartbeat: Date.now(),
        },
      },
      logs: [
        {
          id: `upg-${Date.now()}`,
          daemon: 'upgrader.py' as const,
          stream: report.decision === 'ROLLED_BACK' ? ('stderr' as const) : ('stdout' as const),
          level: report.decision === 'ROLLED_BACK' ? ('WARNING' as const) : ('INFO' as const),
          message: report.summary,
          timestamp: new Date().toISOString().slice(11, 23) + 'Z',
        },
        ...prev.logs,
      ].slice(0, 80),
    }));
  }, []);

  const handleRecordTestLoss = useCallback((lossUsd: number) => {
    setDaemonPipeline(prev => {
      const nextLoss = prev.riskTracker.dailyLossUsd + lossUsd;
      const breached = nextLoss >= prev.riskTracker.dailyLossCapUsd;
      const nextDaemons = { ...prev.daemons };
      if (breached) {
        nextDaemons['executor.py'] = { ...nextDaemons['executor.py'], status: 'HALTED_CAP' };
      }
      return {
        ...prev,
        daemons: nextDaemons,
        riskTracker: {
          ...prev.riskTracker,
          dailyLossUsd: nextLoss,
          capBreached: breached,
          lastDecisionReason: breached
            ? `Daily loss $${nextLoss.toFixed(2)} exceeds cap $${prev.riskTracker.dailyLossCapUsd.toFixed(2)}. Halting trading.`
            : `Daily loss updated: $${nextLoss.toFixed(2)} / $${prev.riskTracker.dailyLossCapUsd.toFixed(2)}`,
        },
        logs: [
          {
            id: `risk-${Date.now()}`,
            daemon: 'risk.py' as const,
            stream: breached ? ('stderr' as const) : ('stdout' as const),
            level: breached ? ('ERROR' as const) : ('WARNING' as const),
            message: breached
              ? `CIRCUIT BREAKER TRIPPED: Daily loss $${nextLoss.toFixed(2)} >= cap $${prev.riskTracker.dailyLossCapUsd.toFixed(2)}`
              : `Recorded loss $${lossUsd.toFixed(2)} (Total $${nextLoss.toFixed(2)})`,
            timestamp: new Date().toISOString().slice(11, 23) + 'Z',
          },
          ...prev.logs,
        ].slice(0, 80),
      };
    });
  }, []);

  const handleResetDailyLossCap = useCallback(() => {
    setDaemonPipeline(prev => ({
      ...prev,
      daemons: {
        ...prev.daemons,
        'executor.py': { ...prev.daemons['executor.py'], status: 'RUNNING' },
      },
      riskTracker: {
        ...prev.riskTracker,
        dailyLossUsd: 0,
        capBreached: false,
        lastResetDate: new Date().toISOString().slice(0, 10),
        lastDecisionReason: 'RiskTracker daily loss reset for new UTC cycle.',
      },
      logs: [
        {
          id: `risk-rst-${Date.now()}`,
          daemon: 'risk.py' as const,
          stream: 'stdout' as const,
          level: 'INFO' as const,
          message: 'Daily loss cap reset; executor.py resumed.',
          timestamp: new Date().toISOString().slice(11, 23) + 'Z',
        },
        ...prev.logs,
      ].slice(0, 80),
    }));
  }, []);

  const handleCancelDaemonOrder = useCallback((orderId: string) => {
    setDaemonPipeline(prev => ({
      ...prev,
      orders: prev.orders.map(o => (o.order_id === orderId ? { ...o, status: 'canceled' as const } : o)),
      logs: [
        {
          id: `cancel-${Date.now()}`,
          daemon: 'executor.py' as const,
          stream: 'stdout' as const,
          level: 'INFO' as const,
          message: `Cancelling order ${orderId} -> status=canceled`,
          timestamp: new Date().toISOString().slice(11, 23) + 'Z',
        },
        ...prev.logs,
      ].slice(0, 80),
    }));
  }, []);

  // TIER 2 & 3: Trigger AURA-CORE v5 Master Institutional Evaluation
  const handleTriggerAuraScan = useCallback(async () => {
    const curMarket = marketStateRef.current;
    if (!curMarket.isLiveHydrated || curMarket.quote.mid <= 500 || curMarket.m5Candles.length < 10) {
      return;
    }

    setIsEvaluatingAura(true);
    try {
      const curQuota = dailyApprovedCountRef.current;
      const curMacro = macroBlackoutRef.current;
      const curHtfBias = htfBiasRef.current;
      const { payload, latencyMs, error } = buildVerifiedGeminiPayload(
        curMarket.quote,
        curMarket.m1Candles,
        curMarket.m5Candles,
        curQuota,
        curMacro,
        curMarket.m15Candles,
        curMarket.h1Candles,
        curHtfBias,
        riskConfigRef.current.maxAllowedSpreadUSD
      );

      if (!payload) {
        const curSpreadLimit = riskConfigRef.current.maxAllowedSpreadUSD || 0.45;
        setAuraData({
          system_telemetry: {
            engine: 'AURA-CORE-v5',
            status: 'SYSTEM_LOCKED',
            server_utc: new Date().toISOString().slice(11, 19) + ' UTC',
            nigeria_wat: getNigeriaWatTime().watStr,
            session_phase: getNigeriaWatTime().phase,
            session_label: getNigeriaWatTime().label,
            daily_quota_tracker: `${curQuota} of 5`,
            approved_count: curQuota,
            max_allowed: 5,
            verified_feed_price: curMarket.quote.mid,
            latency_ms: latencyMs || 45,
          },
          risk_audit: {
            filter_passed: false,
            liquidity_purged: 'N/A',
            manipulation_check: error || 'DATA_CHECK_FAILED',
            zone_valuation: 'DATA_INTEGRITY_VIOLATION',
            spread_ok: curMarket.quote.spread <= curSpreadLimit,
            spread: curMarket.quote.spread,
          },
          trade_card: null,
          rejection_diagnostics: {
            blocked_reason:
              error === 'AWAITING_LIVE_MARKET_HYDRATION'
                ? 'AWAITING_LIVE_MARKET_HYDRATION: Synchronizing live spot prices and multi-timeframe klines.'
                : `DATA_INTEGRITY_VIOLATION: Data latency exceeded 2000ms or spread exceeded $${curSpreadLimit.toFixed(2)}.`,
            rule_violated: 'TIER 2 DATA VALIDATOR',
            what_to_wait_for: 'Live tick latency & spread normalization.',
          },
        });
        return;
      }

      const result = await evaluateAuraSetup(payload, latencyMs);
      setAuraData(result);
      if (result.trade_card && result.system_telemetry.status === 'APPROVED_HIGH_PRECISION') {
        setActiveAuraTrade(result.trade_card);
      } else if (!activeAuraTradeRef.current) {
        setActiveAuraTrade(null);
      }
    } catch (err) {
      console.error('Aura Scan Error:', err);
    } finally {
      setIsEvaluatingAura(false);
    }
  }, []);

  const handleResetDailyQuota = useCallback(() => {
    setActiveAuraTrade(null);
    setTimeout(() => {
      handleTriggerAuraScan();
    }, 200);
  }, [handleTriggerAuraScan]);

  const handleToggleAutoScanOnPurge = useCallback(() => {
    setAutoScanOnPurge(prev => !prev);
  }, []);

  // Gemini 4 Active Trade Guardian Audit (works on open bot position or active AURA trade)
  const handleRunTradeGuardian = useCallback(async (position?: Position) => {
    const curMarket = marketStateRef.current;
    if (!usable(curMarket.quote) || !curMarket.isLiveHydrated) return;

    const targetTrade = position
      ? {
          direction: position.direction,
          entryPrice: position.entryPrice,
          stopLoss: position.stopLoss,
          originalStopLoss: position.originalStopLoss,
          tp1: position.tp1,
          tp2: position.tp2,
        }
      : activeAuraTradeRef.current
        ? {
            direction: activeAuraTradeRef.current.action,
            entryPrice: activeAuraTradeRef.current.verified_entry,
            stopLoss: activeAuraTradeRef.current.structural_stop_loss,
            originalStopLoss: activeAuraTradeRef.current.structural_stop_loss,
            tp1: activeAuraTradeRef.current.scalp_take_profit_1,
            tp2: activeAuraTradeRef.current.runner_take_profit_2,
          }
        : null;

    if (!targetTrade) return;
    setIsRunningGuardian(true);
    try {
      const advice = await requestActiveTradeGuardian({
        trade: targetTrade,
        quote: {
          bid: curMarket.quote.bid,
          ask: curMarket.quote.ask,
          mid: curMarket.quote.mid,
          spread: curMarket.quote.spread,
        },
        m1Telemetry: m1DualAnalysis
          ? {
              m1Ema9: m1DualAnalysis.m1Ema9,
              m1Ema21: m1DualAnalysis.m1Ema21,
              m1Atr14: m1DualAnalysis.m1Atr14,
              m1Rsi14: m1DualAnalysis.m1Rsi14,
              m1OrderFlowDeltaPct: m1DualAnalysis.m1OrderFlowDeltaPct,
              m1SweepSignal: m1DualAnalysis.m1SweepSignal,
            }
          : null,
      });
      if (advice) {
        setGuardianAdvice(advice);
      }
    } finally {
      setIsRunningGuardian(false);
    }
  }, [m1DualAnalysis]);

  // Synchronize Live Market Data with TradingView & Exchange Books across ALL 4 Timeframes
  const handleSyncLiveMarket = useCallback(async () => {
    if(marketStateRef.current.feedMode!=='LIVE_GOLD_STREAM')return;
    setIsSyncing(true);
    setSyncState(prev => ({ ...prev, syncStatus: 'SYNCING' }));
    try {
      const [live1m, live5m, live15m, live1h, tvQuote, multiQuotes] = await Promise.all([
        fetchLiveGoldCandles('1m', 60, tvSymbolRef.current),
        fetchLiveGoldCandles('5m', 60, tvSymbolRef.current),
        fetchLiveGoldCandles('15m', 50, tvSymbolRef.current),
        fetchLiveGoldCandles('1h', 48, tvSymbolRef.current),
        fetchTradingViewQuote(tvSymbol),
        fetchTradingViewMultiQuotes(),
      ]);

      if(tvSymbolRef.current!==tvSymbol||marketStateRef.current.feedMode!=='LIVE_GOLD_STREAM')return;
      setSyncState(prev=>({...prev,allQuotes:pruneStaleQuotes({...prev.allQuotes,...multiQuotes},5000)}));
      const curQuote = marketStateRef.current.quote;
      if(tvQuote && curQuote.symbol===tvSymbol && curQuote.timestamp>tvQuote.timestamp)return;
      if (tvQuote) {
        const nowMs = Date.now();
        const mergedQuotes = pruneStaleQuotes({ ...syncStateRef.current.allQuotes, ...multiQuotes, [tvSymbol]: tvQuote }, 5000);

        setSyncState(prev => ({
          ...prev,
          liveQuote: tvQuote,
          syncStatus: 'SYNCED',
          lastSyncTime: nowMs,
          allQuotes: pruneStaleQuotes({ ...prev.allQuotes, ...multiQuotes, [tvSymbol]: tvQuote }, 5000),
        }));

        setMarketState(prev => {
          const updatedQuote: MarketQuote = {
            ...prev.quote,
            symbol: tvSymbol,
            bid: tvQuote.bid,
            ask: tvQuote.ask,
            mid: tvQuote.price,
            spread: tvQuote.spread,
            timestamp: tvQuote.timestamp,
            receivedAt: nowMs,
            provider: tvQuote.provider,
            sourceType: 'REST_POLL',
            dataState: 'LIVE_VERIFIED',
            validationStatus: 'LIVE_VERIFIED',
            isStale: nowMs-tvQuote.timestamp>5000,
            ageMs: Math.max(0,nowMs-tvQuote.timestamp),
            tickCount: prev.quote.tickCount + 1,
          };
          const rawM1 = live1m && live1m.length > 0 ? live1m : prev.m1Candles;
          const m1 = updateCandlesWithTick(rawM1, tvQuote.price);
          const rawM5 =
            live5m && live5m.length >= 10
              ? live5m
              : prev.m5Candles.length >= 10
                ? prev.m5Candles
                : aggregateCandlesFromM1(m1, 5);
          const rawM15 =
            live15m && live15m.length >= 10
              ? live15m
              : prev.m15Candles.length >= 10
                ? prev.m15Candles
                : aggregateCandlesFromM1(m1, 15);
          const rawH1 =
            live1h && live1h.length >= 10
              ? live1h
              : prev.h1Candles.length >= 10
                ? prev.h1Candles
                : aggregateCandlesFromM1(m1, 60);
          return {
            ...prev,
            quote: updatedQuote,
            m1Candles: m1,
            m5Candles: updateCandlesWithTick(rawM5, tvQuote.price),
            m15Candles: updateCandlesWithTick(rawM15, tvQuote.price),
            h1Candles: updateCandlesWithTick(rawH1, tvQuote.price),
            lastUpdated: Date.now(),
            isLiveHydrated: tvQuote.price > 500 && m1.filter(c=>c.isClosed).length >= 25,
          };
        });
      } else {
        if(usable(curQuote))return;
        const liveQuote={...curQuote,isStale:true,validationStatus:'BLOCKED' as const,dataState:'STALE' as const};
        setSyncState(prev=>({...prev,syncStatus:'ERROR'}));
        if(tvSymbolRef.current!==tvSymbol||marketStateRef.current.feedMode!=='LIVE_GOLD_STREAM')return;
        const spotMid = liveQuote.mid || curQuote.mid;
        setMarketState(prev => {
          const m1 = live1m && live1m.length > 0 ? live1m : prev.m1Candles;
          const m5 =
            live5m && live5m.length >= 10
              ? live5m
              : prev.m5Candles.length >= 10
                ? prev.m5Candles
                : aggregateCandlesFromM1(m1, 5);
          const m15 =
            live15m && live15m.length >= 10
              ? live15m
              : prev.m15Candles.length >= 10
                ? prev.m15Candles
                : aggregateCandlesFromM1(m1, 15);
          const h1 =
            live1h && live1h.length >= 10
              ? live1h
              : prev.h1Candles.length >= 10
                ? prev.h1Candles
                : aggregateCandlesFromM1(m1, 60);
          const hydrated = spotMid > 500 && m1.length >= 25;
          return {
            ...prev,
            quote: prev.quote.timestamp>curQuote.timestamp?prev.quote:{ ...prev.quote, ...liveQuote, symbol: tvSymbol },
            m1Candles: m1,
            m5Candles: m5,
            m15Candles: m15,
            h1Candles: h1,
            lastUpdated: Date.now(),
            isLiveHydrated: prev.quote.timestamp>curQuote.timestamp && prev.isLiveHydrated,
          };
        });
      }
      setAiReport(null);
    } catch {
      setSyncState(prev => ({ ...prev, syncStatus: 'ERROR' }));
    } finally {
      setIsSyncing(false);
    }
  }, [tvSymbol]);

  // Scan setup Handler (Clears finished setup & re-syncs live multi-timeframe data)
  const handleScanNextSetup = useCallback(async () => {
    setConfirmedSetup(null);
    setBotState(prev => ({
      ...prev,
      positions: prev.positions.filter(p => p.status === 'OPEN'),
    }));
    setAiReport(null);
    await handleSyncLiveMarket();
    handleTriggerAuraScan();
  }, [handleSyncLiveMarket, handleTriggerAuraScan]);

  // Post-Trade Purge & Immediate Full-Market Re-Scan Effect
  useEffect(() => {
    if (!lastPurgeEvent || !lastPurgeEvent.isRescanning) return;
    let cancelled = false;
    (async () => {
      await handleSyncLiveMarket();
      if (cancelled) return;
      await handleTriggerAuraScan();
      if (cancelled) return;
      await handleStepDaemonCycle();
      if (!cancelled) {
        setLastPurgeEvent(prev => (prev ? { ...prev, isRescanning: false } : null));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [lastPurgeEvent?.timestamp, lastPurgeEvent?.isRescanning, handleSyncLiveMarket, handleTriggerAuraScan, handleStepDaemonCycle]);

  // Firebase Auth State Listener (gates all Firestore subscriptions)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user: User | null) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setCloudTrades([]);
        setCloudQuota(null);
        setJournalError(null);
      }
    });
    return unsub;
  }, []);

  // Firestore Real-Time Subscriptions for Persistent Trade Journal & Daily Quotas
  useEffect(() => {
    setTradesSynced(false);setQuotaSynced(false);
    if (!authReady || !firebaseUser || !firebaseUser.emailVerified) return;
    setJournalError(null);
    const todayKey = getTodayDateKey();

    let disposed=false;
    let retry:ReturnType<typeof setTimeout>|undefined;
    const failed=(err:Error)=>{
      if(disposed)return;
      setJournalError(err.message);
      if(!retry)retry=setTimeout(()=>setSyncAttempt(n=>n+1),30000);
    };
    const unsubTrades = subscribeToTradeJournal(
      firebaseUser.uid,
      (entries) => setCloudTrades(entries),
      failed,setTradesSynced
    );
    const unsubQuota = subscribeToDailyQuota(
      firebaseUser.uid,
      todayKey,
      (quota) => {
        setCloudQuota(quota);
      },
      failed,setQuotaSynced
    );

    return () => {
      disposed=true;clearTimeout(retry);
      unsubTrades();
      unsubQuota();
    };
  }, [authReady, firebaseUser,syncAttempt]);

  // Automated Economic News Blackout Calendar Loader (+ 15s window re-evaluation)
  const handleRefreshNewsCalendar = useCallback(async () => {
    const next = await fetchEconomicCalendarState(newsCalendar.autoBlackoutEnabled);
    setNewsCalendar(next);
  }, [newsCalendar.autoBlackoutEnabled]);

  useEffect(() => {
    let active = true;
    const loadCalendar = async () => {
      const next = await fetchEconomicCalendarState(true);
      if (active) {
        setNewsCalendar((prev) =>
          evaluateCalendarBlackoutWindow(
            next.upcomingEvents,
            prev.autoBlackoutEnabled,
            next.source,
            next.lastFetchedAt,
            next.status
          )
        );
      }
    };
    void loadCalendar();
    const fetchInterval = setInterval(() => void loadCalendar(), 5 * 60 * 1000);
    const evalInterval = setInterval(() => {
      setNewsCalendar((prev) =>
        prev.status === 'LIVE'
          ? evaluateCalendarBlackoutWindow(
              prev.upcomingEvents,
              prev.autoBlackoutEnabled,
              prev.source,
              prev.lastFetchedAt,
              prev.status
            )
          : prev
      );
    }, 15_000);
    return () => {
      active = false;
      clearInterval(fetchInterval);
      clearInterval(evalInterval);
    };
  }, []);

  // Audio/Push Alert when Automated USD Economic News Blackout activates
  useEffect(() => {
    if (newsCalendar.isBlackoutActive && newsCalendar.activeBlackoutEvent) {
      triggerTradingAlert({
        dedupeKey: `NEWS_${newsCalendar.activeBlackoutEvent.id}`,
        eventType: 'NEWS_BLACKOUT',
        title: `USD News Blackout Active (${newsCalendar.activeBlackoutEvent.title})`,
        body: `High-impact USD release within ±15m window. New scalp entries paused automatically.`,
        prefs: alertPrefsRef.current,
        cooldownMs: 30 * 60 * 1000,
      });
    }
  }, [newsCalendar.isBlackoutActive, newsCalendar.activeBlackoutEvent]);

  // Handlers for Firebase Journal, News Calendar, Alerts & Live Broker Bridge
  const handleSignIn = useCallback(async () => {
    try {
      setJournalError(null);
      await signInTraderWithGoogle();
    } catch (err: unknown) {
      setJournalError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    try {
      await signOutTrader();
    } catch (err: unknown) {
      setJournalError(err instanceof Error ? err.message : 'Sign-Out failed.');
    }
  }, []);

  const handleDeleteJournalEntry = useCallback(async (tradeId: string) => {
    const user = firebaseUserRef.current;
    if (!user) return;
    try {
      await deleteJournalTrade(user.uid, tradeId);
    } catch (err: unknown) {
      setJournalError(err instanceof Error ? err.message : 'Failed to delete journal trade.');
    }
  }, []);

  const handleToggleAutoNewsBlackout = useCallback(() => {
    setNewsCalendar((prev) =>
      evaluateCalendarBlackoutWindow(
        prev.upcomingEvents,
        !prev.autoBlackoutEnabled,
        prev.source,
        prev.lastFetchedAt,
        prev.status
      )
    );
  }, []);

  // Persist Alert Preferences & subscribe to Live Push Notification Bus
  useEffect(() => {
    saveAlertPreferences(alertPrefs);
  }, [alertPrefs]);

  useEffect(() => {
    const timers: number[] = [];
    const unsubscribe = subscribeToPushNotifications((notif) => {
      setPushToasts((prev) => [notif, ...prev].slice(0, 4));
      const tid = window.setTimeout(() => {
        setPushToasts((prev) => prev.filter((t) => t.id !== notif.id));
      }, 7500);
      timers.push(tid);
    });
    return () => {
      unsubscribe();
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  // Alerts follow accepted ledger transitions across all quote transports.
  useEffect(()=>{const unlock=()=>{if(alertPrefsRef.current.audioEnabled)getAudioContext()};window.addEventListener('pointerdown',unlock);return()=>window.removeEventListener('pointerdown',unlock)},[]);
  const openedAt=React.useRef(Date.now());
  const notified=React.useRef(new Set<string>());
  useEffect(()=>{
    if(archiveState==='Loading')return;
    const live=paper.offline?null:account;
    const serverSignals=live?.signals??[];
    const watches=(live?.approvals?.rows??[]).flatMap(w=>w.result?[w.result]:[])
      .filter(w=>![...outcomeRecords,...serverSignals].some(r=>r.engineSource===w.engineSource&&r.provider===w.provider&&r.direction===w.direction&&Math.abs(r.generatedAt-w.generatedAt)<60000));
    const events=ledgerAlerts([...outcomeRecords,...watches],serverSignals,[...(live?.positions??[]),...(live?.closedTrades??[])]);
    const seen=notified.current;
    if(!seen.size)try{for(const key of JSON.parse(localStorage.getItem('goldx.seen.v1')||'[]'))seen.add(key)}catch{}
    const existing=new Set(seen);let dirty=false;
    for(const event of events){
      if(seen.has(event.dedupeKey))continue;
      const known=existing.has(event.dedupeKey.slice(0,event.dedupeKey.lastIndexOf('/')+1)+(event.dedupeKey.startsWith('Paper/')?'entry':'Setup'));
      seen.add(event.dedupeKey);dirty=true;
      if(event.at<openedAt.current-5000&&!known)continue;
      triggerTradingAlert({...event,prefs:alertPrefsRef.current,forcePushToast:true});
    }
    if(dirty)try{localStorage.setItem('goldx.seen.v1',JSON.stringify([...seen].slice(-5000)))}catch{}
  },[account,paper.offline,outcomeRecords,archiveState]);
  // Persist Generated Setup Outcome Ledger
  useEffect(() => {
    let active=true;
    restore().then(saved=>{
      if(!active)return;
      setOutcomeRecords(current=>{
        const map=new Map(current.map(r=>[r.id,r]));
        for(const r of saved) if(!map.has(r.id)||map.get(r.id)?.truncated) map.set(r.id,r);
        return [...map.values()].sort((a,b)=>b.generatedAt-a.generatedAt).slice(0,200);
      });
      setArchiveState('Ready');
    }).catch(()=>setArchiveState('Archive unavailable'));
    return ()=>{active=false};
  },[]);
  useEffect(()=>{
    if(archiveState==='Loading')return;
    saveSetupOutcomeRecords(outcomeRecords);
    if(archiveState==='Ready')persist(outcomeRecords).catch(()=>setArchiveState('Archive write failed'));
  },[outcomeRecords,archiveState]);

  useEffect(()=>{void flushApprovals();const id=setInterval(flushApprovals,10000);return()=>clearInterval(id)},[]);
  function captureApproval(input:Parameters<typeof registerGeneratedSetup>[1]){
    if(marketState.feedMode!=="LIVE_GOLD_STREAM")return;
    queueApproval(input);
    setOutcomeRecords(prev=>registerGeneratedSetup(prev,input).records);
  }
  // Auto-Register Generated Setups into the Setup Outcome Ledger across all five research engines
  useEffect(() => {
    const bp = m1DualAnalysis?.activeSetup;
    if (!marketState.isLiveHydrated || !bp || bp.readiness !== 'TRIGGERED_LIVE') return;
    captureApproval({
        quote: marketState.quote, regimeAtSignal: candidate.regime,
        review: {bars:marketState.m1Candles,maxSpread:riskConfig.maxAllowedSpreadUSD,
          live:marketState.feedMode==='LIVE_GOLD_STREAM' && !effectiveMacroBlackout &&
            newsCalendar.status==='LIVE' && !newsCalendar.activeBlackoutEvent &&
            newsCalendar.lastFetchedAt<=Date.now() && Date.now()-newsCalendar.lastFetchedAt<=900000},
        riskUsd: Math.min(riskConfig.balance,riskConfig.equity ?? riskConfig.balance)*riskConfig.maxRiskPerTradePercent/100,
        setupFingerprint: `M1_${bp.setupKey}`,
        engineSource: 'M1_10_STAGE',
        symbol: tvSymbolRef.current,
        direction: bp.direction,
        grade: bp.qualityGrade,
        confidenceScore: bp.confluenceScore,
        zoneLabel: bp.zoneName,
        marketRegime: m1DualAnalysis.m1Trend,
        spreadAtSignal: marketState.quote.spread,
        entryPrice: bp.entryPrice,
        stopLossPrice: bp.stopLossPrice,
        breakevenTriggerPrice: bp.breakevenTriggerPrice,
        tp1Price: bp.tp1Price,
        tp2Price: bp.tp2Price,
        tp3Price: bp.tp3Price,
        plannedNetRR: bp.netRR,
    });
  }, [
    marketState.isLiveHydrated,
    marketState.quote.spread,marketState.quote.timestamp,
    m1DualAnalysis?.activeSetup?.setupKey,
    m1DualAnalysis?.activeSetup?.readiness,
    m1DualAnalysis?.m1Trend,
  ]);

  useEffect(() => {
    const card = auraData?.trade_card;
    if (!marketState.isLiveHydrated || !card || auraData?.system_telemetry.status !== 'APPROVED_HIGH_PRECISION') {
      return;
    }
    const riskPts = Math.max(0.5, Math.abs(card.verified_entry - card.structural_stop_loss));
    const rewardPts = Math.abs(card.scalp_take_profit_1 - card.verified_entry);
    const rr = Number((rewardPts / riskPts).toFixed(2));
    const auraConviction = auraData.momentum_zones?.conviction_score ?? 0;
    captureApproval({
        quote: marketState.quote, regimeAtSignal: candidate.regime,
        review: {bars:marketState.m1Candles,maxSpread:riskConfig.maxAllowedSpreadUSD,
          live:marketState.feedMode==='LIVE_GOLD_STREAM' && !effectiveMacroBlackout &&
            newsCalendar.status==='LIVE' && !newsCalendar.activeBlackoutEvent &&
            newsCalendar.lastFetchedAt<=Date.now() && Date.now()-newsCalendar.lastFetchedAt<=900000},
        riskUsd: Math.min(riskConfig.balance,riskConfig.equity ?? riskConfig.balance)*riskConfig.maxRiskPerTradePercent/100,
        setupFingerprint: `AURA_${card.trade_id || `${card.action}_${Math.round(card.verified_entry * 2)}`}`,
        engineSource: 'AURA_CORE_V5',
        symbol: tvSymbolRef.current,
        direction: card.action,
        grade: auraConviction >= 90 ? 'A+' : 'A',
        confidenceScore: auraConviction,
        zoneLabel: card.order_type || 'AURA Institutional Zone',
        marketRegime: auraData.system_telemetry.session_phase || 'TRENDING',
        spreadAtSignal: marketState.quote.spread,
        entryPrice: card.verified_entry,
        stopLossPrice: card.structural_stop_loss,
        tp1Price: card.scalp_take_profit_1,
        tp2Price: card.runner_take_profit_2,
        plannedNetRR: rr,
    });
  }, [auraData, marketState.isLiveHydrated, marketState.quote.ask, marketState.quote.bid, marketState.quote.spread]);

  useEffect(() => {
    if (!marketState.isLiveHydrated || !confirmedSetup) return;
    if (
      confirmedSetup.lifecycle === 'STOPPED_OUT' ||
      confirmedSetup.lifecycle === 'TP3_COMPLETED' ||
      confirmedSetup.lifecycle === 'STRUCTURALLY_INVALIDATED'
    ) {
      return;
    }
    captureApproval({
        quote: marketState.quote, regimeAtSignal: candidate.regime,
        review: {bars:marketState.m1Candles,maxSpread:riskConfig.maxAllowedSpreadUSD,
          live:marketState.feedMode==='LIVE_GOLD_STREAM' && !effectiveMacroBlackout &&
            newsCalendar.status==='LIVE' && !newsCalendar.activeBlackoutEvent &&
            newsCalendar.lastFetchedAt<=Date.now() && Date.now()-newsCalendar.lastFetchedAt<=900000},
        riskUsd: Math.min(riskConfig.balance,riskConfig.equity ?? riskConfig.balance)*riskConfig.maxRiskPerTradePercent/100,
        setupFingerprint: `CORE_${confirmedSetup.id}`,
        engineSource: 'DECISION_ENGINE',
        symbol: tvSymbolRef.current,
        direction: confirmedSetup.direction,
        grade: 'A+',
        confidenceScore: 100*confirmedSetup.confluenceScore/Math.max(1,candidate.maxConfluenceFactors),
        zoneLabel: confirmedSetup.zone?.type || '14-Gate Structure Zone',
        marketRegime: candidate.regime,
        spreadAtSignal: marketState.quote.spread,
        entryPrice: confirmedSetup.entryPrice,
        stopLossPrice: confirmedSetup.stopLossPrice,
        tp1Price: confirmedSetup.tp1Price,
        tp2Price: confirmedSetup.tp2Price,
        tp3Price: confirmedSetup.tp3Price,
        plannedNetRR: confirmedSetup.netRR,
    });
  }, [confirmedSetup, marketState.isLiveHydrated, marketState.quote.timestamp, marketState.quote.spread, candidate.regime]);

  useEffect(() => {
    const p = neonEngineState.verifiedProposal;
    if (!marketState.isLiveHydrated || !p || neonEngineState.currentVerdict !== 'READY_FOR_EXECUTION') return;
    const isBuy = p.direction === 'BUY';
    const riskPts = Math.max(0.5, Math.abs(p.entryPrice - p.stopLossPrice));
    captureApproval({
        quote: marketState.quote, regimeAtSignal: candidate.regime,
        review: {bars:marketState.m1Candles,maxSpread:riskConfig.maxAllowedSpreadUSD,
          live:marketState.feedMode==='LIVE_GOLD_STREAM' && !effectiveMacroBlackout &&
            newsCalendar.status==='LIVE' && !newsCalendar.activeBlackoutEvent &&
            newsCalendar.lastFetchedAt<=Date.now() && Date.now()-newsCalendar.lastFetchedAt<=900000},
        riskUsd: Math.min(riskConfig.balance,riskConfig.equity ?? riskConfig.balance)*riskConfig.maxRiskPerTradePercent/100,
        setupFingerprint: `NEON_${p.direction}_${Math.round(p.entryPrice / 2)}`,
        engineSource: 'GEMINI_NEON_V2',
        symbol: tvSymbolRef.current,
        direction: p.direction,
        grade: p.ensembleProbability >= 0.98 ? 'A+' : 'A',
        confidenceScore: Math.round(p.ensembleProbability * 100),
        zoneLabel: 'Neon 3-Layer Ensemble',
        marketRegime: neonEngineState.ruleHeuristics.priceActionSignal || 'ENSEMBLE_VERIFIED',
        spreadAtSignal: marketState.quote.spread,
        entryPrice: p.entryPrice,
        stopLossPrice: p.stopLossPrice,
        tp1Price: p.tpMinPrice,
        tp2Price: p.tpMaxPrice,
        tp3Price: roundToTick(isBuy ? p.tpMaxPrice + riskPts : p.tpMaxPrice - riskPts),
        plannedNetRR: Number((Math.abs(p.tpMinPrice - p.entryPrice) / riskPts).toFixed(2)),
    });
  }, [
    neonEngineState.verifiedProposal,
    neonEngineState.currentVerdict,
    neonEngineState.ruleHeuristics.priceActionSignal,
    marketState.isLiveHydrated,
    marketState.quote.spread,marketState.quote.timestamp,
  ]);

  // Register verified 8-Daemon generated trades into Outcome Ledger
  useEffect(() => {
    const dt = daemonPipeline.generatedTrade;
    const report = daemonPipeline.analyzerReport;
    if (!marketState.isLiveHydrated || !dt || !report?.zoneDetected) return;
    const dir: 'BUY' | 'SELL' = dt.direction === 'long' ? 'BUY' : 'SELL';
    const isBuy = dir === 'BUY';
    const riskPts = Math.max(0.5, Math.abs(dt.entry - dt.stop));
    captureApproval({
        quote: marketState.quote, regimeAtSignal: candidate.regime,
        review: {bars:marketState.m1Candles,maxSpread:riskConfig.maxAllowedSpreadUSD,
          live:marketState.feedMode==='LIVE_GOLD_STREAM' && !effectiveMacroBlackout &&
            newsCalendar.status==='LIVE' && !newsCalendar.activeBlackoutEvent &&
            newsCalendar.lastFetchedAt<=Date.now() && Date.now()-newsCalendar.lastFetchedAt<=900000},
        riskUsd: Math.min(riskConfig.balance,riskConfig.equity ?? riskConfig.balance)*riskConfig.maxRiskPerTradePercent/100,
        setupFingerprint: `DAEMON_${dt.timestamp}_${dir}`,
        engineSource: 'DAEMON_PIPELINE',
        symbol: tvSymbolRef.current,
        direction: dir,
        grade: dt.score >= 85 ? 'A+' : 'A',
        confidenceScore: Math.round(dt.score),
        zoneLabel: '8-Daemon Analyzer Zone',
        marketRegime: report.m5Trend || 'DAEMON_VERIFIED',
        spreadAtSignal: marketState.quote.spread,
        entryPrice: dt.entry,
        stopLossPrice: dt.stop,
        breakevenTriggerPrice: dt.breakevenTrigger,
        tp1Price: dt.tp,
        tp2Price: roundToTick(isBuy ? dt.tp + riskPts * 0.7 : dt.tp - riskPts * 0.7),
        plannedNetRR: dt.risk_reward,
    });
  }, [
    daemonPipeline.generatedTrade,
    daemonPipeline.analyzerReport,
    marketState.isLiveHydrated,
    marketState.quote.spread,marketState.quote.timestamp,
  ]);

  const handleDismissToast = useCallback((id: string) => {
    setPushToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const handleClearResolvedOutcomes = useCallback(() => {
    setOutcomeRecords((prev) => prev.filter((r) => r.status === 'TRACKING_LIVE'));
  }, []);

  const handleDeleteOutcomeRecord = useCallback((id: string) => {
    setOutcomeRecords((prev) => prev.filter((r) => r.id !== id));
  }, []);

  const handleToggleAudioAlerts = useCallback(() => {
    setAlertPrefs((prev) => ({ ...prev, audioEnabled: !prev.audioEnabled }));
  }, []);

  const handleActivatePushAlerts = useCallback(async () => {
    getAudioContext();
    const perm = await requestDesktopNotificationPermission();
    const nextPrefs: AlertPreferences = {
      ...alertPrefsRef.current,
      desktopPushEnabled: true,audioEnabled:true,
    };
    setAlertPrefs(nextPrefs);
    triggerTradingAlert({
      dedupeKey: `PUSH_ACTIVATED_${Date.now()}`,
      eventType: 'SYSTEM_INFO',
      title: 'Push Notifications Activated',
      body:
        perm === 'granted'
          ? 'OS Desktop + In-App live push alerts armed for Grade-A triggers, BE locks, TP hits, SL hits & USD News.'
          : 'In-app alerts active. Allow notifications in browser site settings for desktop delivery.',
      prefs: nextPrefs,
      cooldownMs: 0,
    });
  }, []);

  const handleRequestPushPermission = useCallback(async () => {
    await handleActivatePushAlerts();
  }, [handleActivatePushAlerts]);

  const handleToggleDesktopAlerts = useCallback(async () => {
    if (!alertPrefsRef.current.desktopPushEnabled) {
      await handleActivatePushAlerts();
    } else {
      setAlertPrefs((prev) => ({ ...prev, desktopPushEnabled: false }));
    }
  }, [handleActivatePushAlerts]);

  const handleTestPushNotification = useCallback(() => {
    const osPerm = getDesktopNotificationPermission();
    const nextPrefs: AlertPreferences = { ...alertPrefsRef.current, desktopPushEnabled: true };
    if (!alertPrefsRef.current.desktopPushEnabled) {
      setAlertPrefs(nextPrefs);
    }
    const spot = marketStateRef.current.quote.mid;
    triggerTradingAlert({
      dedupeKey: `TEST_PUSH_${Date.now()}`,
      eventType: 'TRIGGERED_LIVE',
      title: `Live Push Test · ${tvSymbolRef.current} @ $${spot > 500 ? spot.toFixed(2) : 'Syncing'}`,
      body: `Delivery channel: ${osPerm === 'granted' ? 'OS Desktop + In-App Banner' : 'Live In-App Push Banner'}. Grade-A setups & TP/SL hits will notify immediately.`,
      prefs: nextPrefs,
      cooldownMs: 0,
    });
  }, []);

  const handleUpdateAlertPrefs = useCallback((next: Partial<AlertPreferences>) => {
    setAlertPrefs((prev) => ({ ...prev, ...next }));
  }, []);

  // Auto-Purge, Persist to Firestore Cloud Journal, Fire TP Alert & Immediately Re-Scan Live Market on Trade Close
  const prevClosedTradesCountRef = React.useRef(botState.closedTrades.length);
  useEffect(() => {
    if (botState.closedTrades.length > prevClosedTradesCountRef.current) {
      const latestClosed = botState.closedTrades[0];
      prevClosedTradesCountRef.current = botState.closedTrades.length;
      if (latestClosed && !handledExternalIdsRef.current.has(latestClosed.id)) {
        const key = latestClosed.setupId || `CLOSED_${latestClosed.direction}_${Math.round(latestClosed.entryPrice)}`;
        const isProfitClose = (latestClosed.realizedPnL || 0) >= 0;
        recordPurgedSetupKey(key);
        setConfirmedSetup(null);
        setActiveAuraTrade(null);
        setGuardianAdvice(null);



        // Persist closed trade and updated daily session quota to Firestore when signed in
        const activeUser = firebaseUserRef.current;
        if (activeUser && !persistedClosedIdsRef.current.has(latestClosed.id)) {
          persistedClosedIdsRef.current.add(latestClosed.id);
          void persistClosedTradeToJournal({
            userId: activeUser.uid,
            position: latestClosed,
            symbol: latestClosed.symbol,
            spreadAtEntry: latestClosed.entrySpread??0,
            executionMode: 'PAPER',
          }).catch((err: unknown) => {
            setJournalError(err instanceof Error ? err.message : 'Failed to save trade to Firestore.');
          });

          void syncDailyQuotaToCloud({
            userId: activeUser.uid,
            dateKey: getTodayDateKey(),
            approvedCount: dailyApprovedCountRef.current,
            tradesExecuted: botState.closedTrades.length,
            totalPnL: botState.dailyRealizedPnL,
          }).catch(() => {});
        }

        setLastPurgeEvent({
          setupKey: key,
          setupLabel: `${latestClosed.direction} @ $${latestClosed.entryPrice.toFixed(2)} (${latestClosed.closeReason || 'CLOSED'})`,
          direction: latestClosed.direction,
          reason: isProfitClose ? 'TP_HIT' : 'CLOSED',
          timestamp: Date.now(),
          isRescanning: true,
        });
      }
    } else {
      prevClosedTradesCountRef.current = botState.closedTrades.length;
    }
  }, [botState.closedTrades, botState.dailyRealizedPnL, recordPurgedSetupKey, tvSymbol, brokerConfig.enabled]);

  // Initial Sync with Live Market on Mount / Symbol Switch
  useEffect(() => {
    handleSyncLiveMarket();
  }, [handleSyncLiveMarket]);

  // Real-Time WebSocket Streaming from Live Gold Market (Basis-Aligned to Active TradingView Symbol)
  useEffect(() => {
    if (marketState.feedMode !== 'LIVE_GOLD_STREAM') return;

    const cleanup = connectLiveGoldWebSocket(
      (quoteUpdate) => {
        const curMarket = marketStateRef.current;
        if (curMarket.feedMode !== 'LIVE_GOLD_STREAM') return;
        if(quoteUpdate.symbol!==tvSymbolRef.current||!quoteUpdate.timestamp||
          (curMarket.quote.symbol===quoteUpdate.symbol && curMarket.quote.timestamp>=quoteUpdate.timestamp))return;
        const nextMid = quoteUpdate.mid || 0;
        if (nextMid <= 500) return;

        // Throttle sub-180ms identical-price WS bursts so rapid reconnect/orderbook storms never cascade nested React commits
        const tickNowMs = Date.now();
        if (
          tickNowMs - lastQuoteFlushAtRef.current < 180 &&
          Math.abs(nextMid - curMarket.quote.mid) < 0.05
        ) {
          return;
        }
        if (quoteUpdate.sourceType === 'SIMULATED') return;
        lastQuoteFlushAtRef.current = tickNowMs;

        const updatedQuote: MarketQuote = {
          ...curMarket.quote,
          ...quoteUpdate,
          symbol: tvSymbolRef.current,
          tickCount: curMarket.quote.tickCount + 1,
        };
        if(!usable(updatedQuote))return;
        setMarketState(prev => {
          if (prev.feedMode !== 'LIVE_GOLD_STREAM') return prev;
          const updatedM1Candles = updateCandlesWithTick(prev.m1Candles, updatedQuote.mid);
          const updatedM5Candles = updateCandlesWithTick(prev.m5Candles, updatedQuote.mid);
          const updatedM15Candles = updateCandlesWithTick(prev.m15Candles, updatedQuote.mid);
          const updatedH1Candles = updateCandlesWithTick(prev.h1Candles, updatedQuote.mid);
          return {
            ...prev,
            quote: updatedQuote,
            m1Candles: updatedM1Candles,
            m5Candles: updatedM5Candles,
            m15Candles: updatedM15Candles,
            h1Candles: updatedH1Candles,
            lastUpdated: Date.now(),
            connectionStatus: 'CONNECTED' as const,
            isLiveHydrated: prev.isLiveHydrated || (updatedQuote.mid > 500 && updatedM1Candles.length >= 25),
          };
        });

        // Keep TradingView Sync Bar price and active symbol chip locked in sub-second sync with the rest of the terminal
        setSyncState(prev => {
          if (!prev.liveQuote) return prev;
          const activeSym = tvSymbolRef.current;
          const syncedLiveQuote = {
            ...prev.liveQuote,
            price: updatedQuote.mid,
            bid: updatedQuote.bid,
            ask: updatedQuote.ask,
            spread: updatedQuote.spread,
            timestamp: updatedQuote.timestamp,
          };
          const existingChip = prev.allQuotes[activeSym];
          return {
            ...prev,
            syncStatus: 'SYNCED',
            lastSyncTime: Date.now(),
            liveQuote: syncedLiveQuote,
            allQuotes: pruneStaleQuotes({
              ...prev.allQuotes,
              [activeSym]: existingChip
                ? {
                    ...existingChip,
                    price: updatedQuote.mid,
                    bid: updatedQuote.bid,
                    ask: updatedQuote.ask,
                    spread: updatedQuote.spread,
                    timestamp: updatedQuote.timestamp,
                  }
                : syncedLiveQuote,
            }, 5000),
          };
        });

        // Record live spread sample for Multi-Session Volatility & Spread Profiler (throttled every 5s)
        const nowMs = Date.now();
        if (updatedQuote.spread > 0 && nowMs - lastSpreadSampleAtRef.current >= 5000) {
          lastSpreadSampleAtRef.current = nowMs;
          const recentBar = curMarket.m1Candles[curMarket.m1Candles.length - 1];
          const barAtr = recentBar ? Math.max(0.25, recentBar.high - recentBar.low) : 1.0;
          setSpreadSamples((prev) => appendSpreadSample(prev, updatedQuote.spread, barAtr, nowMs));
        }

        // Sub-second Active TP Shield, Setup Lifecycle & True Outcome Ledger updates
        setConfirmedSetup(prevSetup => {
          if (!prevSetup) return null;
          return updateConfirmedSetupLifecycle(prevSetup, updatedQuote, curMarket.m1Candles.length);
        });
        setOutcomeRecords(prevRecords => {
          if (prevRecords.length === 0) return prevRecords;
          const { records: nextRecords, events, changed } = updateSetupOutcomesWithLiveTick(
            prevRecords,
            updatedQuote,
            100,
            curMarket.m1Candles
          );

          return changed ? nextRecords : prevRecords;
        });
      },
      (candleUpdate) => {
        setMarketState(prev => {
          if (prev.feedMode !== 'LIVE_GOLD_STREAM') return prev;
          const liveSpot = prev.quote.mid;
          // Basis-drift guard: if an incoming kline bar deviates > $10 from live spot XAUUSD, align its OHLC cleanly
          let safeBar = candleUpdate;
          if (liveSpot > 500 && Math.abs(candleUpdate.close - liveSpot) > 10) {
            const delta = liveSpot - candleUpdate.close;
            safeBar = {
              ...candleUpdate,
              open: roundToTick(candleUpdate.open + delta),
              high: roundToTick(candleUpdate.high + delta),
              low: roundToTick(candleUpdate.low + delta),
              close: roundToTick(candleUpdate.close + delta),
            };
          }
          const candles = [...prev.m1Candles];
          const lastIdx = candles.length - 1;
          if (lastIdx < 0) {
            candles.push(safeBar);
          } else if (candles[lastIdx].timestamp === safeBar.timestamp) {
            candles[lastIdx] = safeBar;
          } else if (safeBar.timestamp > candles[lastIdx].timestamp) {
            // Ensure completed prior M1 bar is always marked closed even if final k.x=true tick was skipped
            candles[lastIdx] = { ...candles[lastIdx], isClosed: true };
            candles.push(safeBar);
            if (candles.length > 60) candles.shift();
          }
          return {
            ...prev,
            m1Candles: candles,
            lastUpdated: Date.now(),
            isLiveHydrated: prev.isLiveHydrated || (prev.quote.mid > 500 && candles.length >= 25),
          };
        });
      },
      (status) => {
        setMarketState(prev => (prev.connectionStatus === status ? prev : { ...prev, connectionStatus: status }));
      },
      (depthSnap) => {
        const nowDepth = Date.now();
        if (nowDepth - lastDepthFlushAtRef.current < 500) return;
        lastDepthFlushAtRef.current = nowDepth;
        setOrderBookDepth(depthSnap);
      },
      (telemetrySnap) => {
        setWsTelemetry(telemetrySnap);
      },
      (multiQuotes) => {
        const nowMs = Date.now();
        const activeSym = tvSymbolRef.current;
        const freshMulti = pruneStaleQuotes(multiQuotes, 25000);
        const matched = freshMulti[activeSym];

        setSyncState(prev => ({
          ...prev,
          syncStatus: Object.keys(freshMulti).length > 0 ? 'SYNCED' : prev.syncStatus,
          lastSyncTime: Object.keys(freshMulti).length > 0 ? nowMs : prev.lastSyncTime,
          allQuotes: pruneStaleQuotes({ ...prev.allQuotes, ...freshMulti }, 5000),
          liveQuote: matched && (!prev.liveQuote||prev.liveQuote.symbol!==activeSym||
            matched.timestamp>prev.liveQuote.timestamp)?matched:prev.liveQuote,
        }));
      },
      (mt5Event) => {
        if (mt5Event.status) {
          setMt5BridgeStatus(mt5Event.status);
        }
        const nowMs = Date.now();
        if (mt5Event.quote) {
          setSyncState(prev => ({
            ...prev,
            allQuotes: pruneStaleQuotes({ ...prev.allQuotes, 'MT5:XAUUSD': mt5Event.quote! }, 5000),
            liveQuote: tvSymbolRef.current === 'MT5:XAUUSD' ? mt5Event.quote! : prev.liveQuote,
            syncStatus: tvSymbolRef.current === 'MT5:XAUUSD' ? 'SYNCED' : prev.syncStatus,
            lastSyncTime: tvSymbolRef.current === 'MT5:XAUUSD' ? nowMs : prev.lastSyncTime,
          }));
        }

        const tick = mt5Event.tick;
        const curMarket = marketStateRef.current;
        if (
          mt5Event.type === 'mt5_bridge_tick' &&
          tick &&
          tick.status === 'connected' &&
          tick.mid > 500 &&
          tvSymbolRef.current === 'MT5:XAUUSD' &&
          curMarket.feedMode === 'LIVE_GOLD_STREAM'
        ) {

          const stamp=Date.parse(tick.tick_timestamp_utc);
          const ageMs=Math.max(nowMs-stamp,Math.round(tick.tick_age_seconds*1000));
          if(!Number.isFinite(ageMs)||stamp>nowMs||ageMs>5000||!tick.account_connected)return;
          const updatedQuote: MarketQuote = {
            ...curMarket.quote,
            symbol: 'MT5:XAUUSD',
            bid: tick.bid,
            ask: tick.ask,
            mid: tick.mid,
            spread: Math.max(0.01, tick.spread),
            timestamp: nowMs - ageMs,
            receivedAt: nowMs,
            provider: mt5Event.quote?.provider || `MT5 Bridge Pro 2.0 (${tick.symbol})`,
            sourceType: 'LIVE_STREAM',
            dataState: ageMs <= 5000 ? 'LIVE_VERIFIED' : 'STALE',
            validationStatus: ageMs <= 5000 ? 'LIVE_VERIFIED' : 'STALE',
            isStale: ageMs > 5000,
            ageMs,
            tickCount: curMarket.quote.tickCount + 1,
          };

          setMarketState(prev => {
            if (prev.feedMode !== 'LIVE_GOLD_STREAM') return prev;
            const updatedM1 = updateCandlesWithTick(prev.m1Candles, updatedQuote.mid);
            const updatedM5 = updateCandlesWithTick(prev.m5Candles, updatedQuote.mid);
            const updatedM15 = updateCandlesWithTick(prev.m15Candles, updatedQuote.mid);
            const updatedH1 = updateCandlesWithTick(prev.h1Candles, updatedQuote.mid);
            return {
              ...prev,
              quote: updatedQuote,
              m1Candles: updatedM1,
              m5Candles: updatedM5,
              m15Candles: updatedM15,
              h1Candles: updatedH1,
              lastUpdated: nowMs,
              connectionStatus: 'CONNECTED' as const,
              isLiveHydrated: prev.isLiveHydrated || (updatedQuote.mid > 500 && updatedM1.length >= 25),
            };
          });

          if (updatedQuote.spread > 0 && nowMs - lastSpreadSampleAtRef.current >= 5000) {
            lastSpreadSampleAtRef.current = nowMs;
            const recentBar = curMarket.m1Candles[curMarket.m1Candles.length - 1];
            const barAtr = recentBar ? Math.max(0.25, recentBar.high - recentBar.low) : 1.0;
            setSpreadSamples((prev) => appendSpreadSample(prev, updatedQuote.spread, barAtr, nowMs));
          }

          setConfirmedSetup(prevSetup => {
            if (!prevSetup) return null;
            return updateConfirmedSetupLifecycle(prevSetup, updatedQuote, curMarket.m1Candles.length);
          });
          setOutcomeRecords(prevRecords => {
            if (prevRecords.length === 0) return prevRecords;
            const { records: nextRecords, events, changed } = updateSetupOutcomesWithLiveTick(
              prevRecords,
              updatedQuote,
              100,
              curMarket.m1Candles
            );

            return changed ? nextRecords : prevRecords;
          });
        }
      },()=>tvSymbolRef.current
    );

    return cleanup;
  }, [marketState.feedMode]);

  // Feed Mode Switcher Handler
  const handleFeedModeChange = (mode: FeedMode) => {
    const newState = initializeMarketState(mode);
    setConfirmedSetup(null);setActiveAuraTrade(null);setAiReport(null);
    setMarketState(newState);
  };

  // Real-Time TradingView Auto-Sync Engine & Freshness Clock
  useEffect(() => {
    let loopCycle = 0;
    const interval = setInterval(async () => {
      loopCycle++;
      const curMarket = marketStateRef.current;
      if(curMarket.feedMode==='LIVE_GOLD_STREAM' && loopCycle%3===1){
        const feed=tvSymbolRef.current;
        void fetchLiveGoldCandles('1m',120,feed).then(rows=>{
          if(!rows?.length||feed!==tvSymbolRef.current)return;
          setMarketState(prev=>prev.feedMode!=='LIVE_GOLD_STREAM'||prev.quote.symbol!==feed||
            (prev.m1Candles.at(-1)?.timestamp??0)>rows.at(-1)!.timestamp?prev:{...prev,m1Candles:rows,
              isLiveHydrated:usable(prev.quote)&&rows.filter(c=>c.isClosed).length>=25});
        });
      }
      // If simulated stale, just advance quote age
      if (curMarket.feedMode === 'SIMULATED_STALE_FEED') {
        setMarketState(prev => ({
          ...prev,
          quote: {
            ...prev.quote,
            ageMs: Date.now() - prev.quote.timestamp,
            isStale: true,
          },
        }));
        return;
      }

      if(curMarket.feedMode!=='LIVE_GOLD_STREAM')return;
      // If live stream is missing M1 (>=25 bars) or M5 (>=12 bars) candles after a transient mount error,
      // automatically retry spot candle hydration every 4s until hydrated (never stays stuck!).
      if (
        curMarket.feedMode === 'LIVE_GOLD_STREAM' &&
        (!curMarket.isLiveHydrated || curMarket.m1Candles.length < 25 || curMarket.m5Candles.length < 12) &&
        !hydrationRetryInFlightRef.current &&
        Date.now() - lastHydrationRetryAtRef.current >= 4000
      ) {
        hydrationRetryInFlightRef.current = true;
        lastHydrationRetryAtRef.current = Date.now();
        void handleSyncLiveMarket().finally(() => {
          hydrationRetryInFlightRef.current = false;
        });
      }

      // If continuous TradingView Auto-Sync is enabled
      if (syncStateRef.current.isAutoSyncEnabled && curMarket.feedMode === 'LIVE_GOLD_STREAM') {
        try {
          const tvQuote = await fetchTradingViewQuote(tvSymbol);
          if(tvSymbol!==tvSymbolRef.current||marketStateRef.current.feedMode!=='LIVE_GOLD_STREAM')return;
          if (tvQuote) {
            const nowMs = Date.now();
            const updatedQuotes = pruneStaleQuotes({ ...syncStateRef.current.allQuotes, [tvSymbol]: tvQuote }, 5000);


            // Check if the live millisecond WebSocket already delivered a fresher tick (<1.5s old)
            const wsRecentlyTicked=marketStateRef.current.quote.symbol===tvSymbol &&
              marketStateRef.current.quote.timestamp>=tvQuote.timestamp;

            setSyncState(prev => ({
              ...prev,
              liveQuote: wsRecentlyTicked && prev.liveQuote ? prev.liveQuote : tvQuote,
              syncStatus: 'SYNCED',
              lastSyncTime: nowMs,
              allQuotes: pruneStaleQuotes({ ...prev.allQuotes, [tvSymbol]: tvQuote }, 5000),
            }));

            // Only update marketState.quote from REST poll when WS has not ticked in the last 1.5s
            // (prevents REST poll cache timestamps from clobbering millisecond WebSocket ticks)
            const realAgeMs = Math.max(0, nowMs - tvQuote.timestamp);
            const effectiveQuote: MarketQuote = wsRecentlyTicked
              ? curMarket.quote
              : {
                  ...curMarket.quote,
                  symbol: tvSymbol,
                  bid: tvQuote.bid,
                  ask: tvQuote.ask,
                  mid: tvQuote.price,
                  spread: tvQuote.spread,
                  timestamp: tvQuote.timestamp,
                  receivedAt: nowMs,
                  provider: tvQuote.provider,
                  sourceType: 'REST_POLL',
                  dataState: realAgeMs <= 5000 ? 'LIVE_VERIFIED' : 'STALE',
                  validationStatus: realAgeMs <= 5000 ? 'LIVE_VERIFIED' : 'STALE',
                  isStale: realAgeMs > 5000,
                  ageMs: realAgeMs,
                  tickCount: curMarket.quote.tickCount + 1,
                };

            if (!wsRecentlyTicked) {
              setMarketState(prev => ({
                ...prev,
                quote: effectiveQuote,
                m1Candles: updateCandlesWithTick(prev.m1Candles, tvQuote.price),
                m5Candles: updateCandlesWithTick(prev.m5Candles, tvQuote.price),
                m15Candles: updateCandlesWithTick(prev.m15Candles, tvQuote.price),
                h1Candles: updateCandlesWithTick(prev.h1Candles, tvQuote.price),
                lastUpdated: nowMs,
              }));

              // Update bot positions, confirmed setup & Setup Outcome Ledger
              setConfirmedSetup(prev => {
                if (!prev) return null;
                return updateConfirmedSetupLifecycle(prev, effectiveQuote, curMarket.m5Candles.length);
              });
              setOutcomeRecords(prevRecords => {
                if (prevRecords.length === 0) return prevRecords;
                const { records: nextRecords, events, changed } = updateSetupOutcomesWithLiveTick(
                  prevRecords,
                  effectiveQuote,
                  100,
                  curMarket.m1Candles
                );

                return changed ? nextRecords : prevRecords;
              });
            }

            // TIER 4: Monitor AURA-CORE active trade state machine
            const currentTrade = activeAuraTradeRef.current;
            if (currentTrade && (currentTrade.lifecycle === 'PENDING_LIMIT' || currentTrade.lifecycle === 'IN_EXPANSION')) {
              const { updatedTrade, isPurged, newDailyCountIncrement } = updateAuraTradeLifecycle(
                currentTrade,
                tvQuote.price,
                tvQuote.spread
              );
              setActiveAuraTrade(isPurged ? null : updatedTrade);
              if (isPurged) {
                const auraKey = `AURA_${currentTrade.action}_${Math.round(currentTrade.verified_entry)}`;
                recordPurgedSetupKey(auraKey);
                setLastPurgeEvent({
                  setupKey: auraKey,
                  setupLabel: `AURA ${currentTrade.action} @ $${currentTrade.verified_entry.toFixed(2)}`,
                  direction: currentTrade.action,
                  reason: updatedTrade.lifecycle === 'PURGED_TARGET_HIT' ? 'TP_HIT' : 'CLOSED',
                  timestamp: Date.now(),
                  isRescanning: autoScanOnPurgeRef.current && dailyApprovedCountRef.current < 5,
                });
              }
            }

            // Every 2 cycles (~4 seconds), step the 8-Agent Daemon Pipeline if orchestrator running & hydrated
            if (loopCycle % 2 === 0 && daemonPipelineRef.current.orchestratorRunning && curMarket.isLiveHydrated) {
              handleStepDaemonCycle();
            }

            // Every 5 cycles (~10 seconds), refresh multi quotes & re-scan AURA-CORE v5 live confirmation stages
            if (loopCycle % 5 === 0) {
              fetchTradingViewMultiQuotes().then(multi => {
                if (multi && Object.keys(multi).length > 0) {
                  setSyncState(prev => ({
                    ...prev,
                    allQuotes: pruneStaleQuotes({ ...prev.allQuotes, ...multi }, 5000),
                  }));
                }
              }).catch(() => {});

              if (curMarket.isLiveHydrated && (!currentTrade || currentTrade.lifecycle === 'PURGED_TARGET_HIT' || currentTrade.lifecycle === 'PURGED_STOPPED')) {
                handleTriggerAuraScan();
              }
            }

            // Every 30 cycles (~60 seconds), refresh live M5 / M15 / H1 klines so higher-timeframe bars roll over cleanly and never stretch
            if (loopCycle % 30 === 0 && curMarket.isLiveHydrated) {
              const spotAnchor = effectiveQuote.mid > 500 ? effectiveQuote.mid : tvQuote.price;
              Promise.all([
                fetchLiveGoldCandles('5m', 60, tvSymbolRef.current),
                fetchLiveGoldCandles('15m', 50, tvSymbolRef.current),
                fetchLiveGoldCandles('1h', 48, tvSymbolRef.current),
              ])
                .then(([live5m, live15m, live1h]) => {
                  setMarketState(prev => {
                    if (prev.feedMode !== 'LIVE_GOLD_STREAM') return prev;
                    const nextM5 = live5m && live5m.length >= 12 ? updateCandlesWithTick(live5m, spotAnchor) : prev.m5Candles;
                    const nextM15 = live15m && live15m.length >= 10 ? updateCandlesWithTick(live15m, spotAnchor) : prev.m15Candles;
                    const nextH1 = live1h && live1h.length >= 10 ? updateCandlesWithTick(live1h, spotAnchor) : prev.h1Candles;
                    return {
                      ...prev,
                      m5Candles: nextM5,
                      m15Candles: nextM15,
                      h1Candles: nextH1,
                    };
                  });
                })
                .catch(() => {});
            }

            return;
          }
        } catch {}
      }

      // Fallback tick when auto-sync paused or TradingView temporarily unreachable (never fabricates prices)
      if(!syncStateRef.current.isAutoSyncEnabled||usable(marketStateRef.current.quote))return;
      const tick = await fetchLiveGoldQuote(curMarket.quote, tvSymbol);
      if(tvSymbol!==tvSymbolRef.current||marketStateRef.current.feedMode!=='LIVE_GOLD_STREAM')return;
      if(tick.timestamp && tick.timestamp<=marketStateRef.current.quote.timestamp)return;
      const nextQuote: MarketQuote = { ...curMarket.quote, ...tick };
      setMarketState(prev => ({
        ...prev,
        quote: nextQuote,
        m1Candles: nextQuote.mid > 500 && !nextQuote.isStale ? updateCandlesWithTick(prev.m1Candles, nextQuote.mid) : prev.m1Candles,
        m5Candles: nextQuote.mid > 500 && !nextQuote.isStale ? updateCandlesWithTick(prev.m5Candles, nextQuote.mid) : prev.m5Candles,
        m15Candles: nextQuote.mid > 500 && !nextQuote.isStale ? updateCandlesWithTick(prev.m15Candles, nextQuote.mid) : prev.m15Candles,
        h1Candles: nextQuote.mid > 500 && !nextQuote.isStale ? updateCandlesWithTick(prev.h1Candles, nextQuote.mid) : prev.h1Candles,
        lastUpdated: Date.now(),
      }));

      if (usable(nextQuote)) {
        setOutcomeRecords(prev=>updateSetupOutcomesWithLiveTick(prev,nextQuote,100,curMarket.m1Candles).records);
        setConfirmedSetup(prev => {
          if (!prev) return null;
          return updateConfirmedSetupLifecycle(prev, nextQuote, curMarket.m5Candles.length);
        });
      }
    }, 2000);

    return () => clearInterval(interval);
  }, [tvSymbol, handleSyncLiveMarket, handleTriggerAuraScan, handleStepDaemonCycle, recordPurgedSetupKey]);

  // Continuous 1-Second Live Freshness & Staleness Watchdog (zero silent frozen ticks)
  useEffect(() => {
    const watchdog = setInterval(() => {
      const nowMs = Date.now();
      const cur = marketStateRef.current;
      if (cur.feedMode === 'LIVE_GOLD_STREAM' && cur.quote.mid > 500) {
        const refTs = cur.quote.timestamp || 0;
        const liveAgeMs = refTs > 0 ? Math.max(0, nowMs - refTs) : 99999;
        const staleNow = liveAgeMs > 5000;
        if (staleNow !== cur.quote.isStale || Math.abs(liveAgeMs - cur.quote.ageMs) >= 900) {
          setMarketState(prev => {
            if (prev.feedMode !== 'LIVE_GOLD_STREAM' || prev.quote.mid <= 500) return prev;
            const prevRefTs = prev.quote.timestamp || 0;
            const updatedAge = prevRefTs > 0 ? Math.max(0, Date.now() - prevRefTs) : 99999;
            const nowStale = updatedAge > 5000;
            return {
              ...prev,
              quote: {
                ...prev.quote,
                ageMs: updatedAge,
                isStale: nowStale,
                dataState: nowStale ? 'STALE' : prev.quote.dataState,
                validationStatus: nowStale ? 'STALE' : prev.quote.validationStatus,
              },
            };
          });
        }
      }

      const prevQuotes = syncStateRef.current.allQuotes;
      const hasExpiredPeer = Object.values(prevQuotes).some(
        (q) => !q || !q.timestamp || nowMs - q.timestamp > 25000
      );
      if (hasExpiredPeer) {
        setSyncState(prev => ({
          ...prev,
          allQuotes: pruneStaleQuotes(prev.allQuotes, 25000),
        }));
      }
    }, 1000);
    return () => clearInterval(watchdog);
  }, []);

  // Trigger AURA-CORE & 8-Daemon Pipeline strictly AFTER verified live market hydration completes
  useEffect(() => {
    if (marketState.isLiveHydrated) {
      handleTriggerAuraScan();
      handleStepDaemonCycle();
    }
  }, [marketState.isLiveHydrated, htfBias, handleTriggerAuraScan, handleStepDaemonCycle]);

  // Latch Confirmed Setup ONLY when verified live market data is hydrated & all 14 gates pass
  useEffect(() => {
    if (!marketState.isLiveHydrated) return;
    if (candidate.status === 'BUY QUALIFIED' || candidate.status === 'SELL QUALIFIED') {
      setConfirmedSetup(prev => {
        if (
          !prev ||
          prev.lifecycle === 'TP3_COMPLETED' ||
          prev.lifecycle === 'STOPPED_OUT' ||
          prev.lifecycle === 'STRUCTURALLY_INVALIDATED'
        ) {
          return createConfirmedSetup(candidate);
        }
        return prev; // Retain immutable locked setup across ticks
      });
    }
  }, [candidate, marketState.isLiveHydrated]);

  // Manual Dismiss Handler for Active Setup
  const handleDismissSetup = useCallback(() => {
    setConfirmedSetup(null);
  }, []);

  // Automatic Calibrated Gemini Decisions API Verification on High-Quality Active M1 Setups
  useEffect(() => {
    const bp = m1DualAnalysis?.activeSetup;
    if (!marketState.isLiveHydrated || !bp || marketState.quote.isStale) {
      setGeminiDecision((prev) => (prev === null ? prev : null));
      return;
    }

    const shouldVerify =
      bp.readiness === 'TRIGGERED_LIVE' ||
      (bp.readiness === 'ARMED_PULLBACK_ZONE' && bp.checksPassed >= bp.checksTotal - 1);

    if (!shouldVerify) {
      return;
    }

    const setupKey = `${bp.direction}_${bp.readiness}_${bp.entryPrice.toFixed(1)}_${bp.stopLossPrice.toFixed(1)}_${bp.tp1Price.toFixed(1)}`;
    const now = Date.now();
    const lastReq = lastDecisionRequestRef.current;
    if (lastReq.setupKey === setupKey && now - lastReq.at < 20_000) {
      return;
    }

    lastDecisionRequestRef.current = { setupKey, at: now };
    let cancelled = false;
    setIsVerifyingDecision(true);

    void verifySetupWithGeminiDecisions({
      setup: bp,
      analysis: m1DualAnalysis,
      orderBookDepth,
    })
      .then((res) => {
        if (!cancelled) setGeminiDecision(res);
      })
      .finally(() => {
        if (!cancelled) setIsVerifyingDecision(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    marketState.isLiveHydrated,
    marketState.quote.isStale,
    m1DualAnalysis?.activeSetup?.direction,
    m1DualAnalysis?.activeSetup?.readiness,
    m1DualAnalysis?.activeSetup?.entryPrice,
    m1DualAnalysis?.activeSetup?.stopLossPrice,
    m1DualAnalysis?.activeSetup?.tp1Price,
    m1DualAnalysis?.activeSetup?.checksPassed,
  ]);

  // Generate Quant AI Commentary
  const handleGenerateAiAudit = useCallback(async () => {
    setIsGeneratingAi(true);
    try {
      const report = await generateQuantAiReport(candidate);
      setAiReport(report);
    } catch {
      // Handled inside service
    } finally {
      setIsGeneratingAi(false);
    }
  }, [candidate]);

  const handleToggleBot=()=>{if(account&&!paper.offline)void paper.change({enabled:!account.enabled})};
  // Continuous Real-Time Loop for Gemini-Neon Trading Engine v2.0 (Decoupled from botState/syncState via refs to prevent update-depth cycles)
  useEffect(() => {
    const nowStep = Date.now();
    const curMarket = marketStateRef.current;
    const curBot = botStateRef.current;
    const curSync = syncStateRef.current;
    const curDepth = orderBookDepthRef.current;
    const curNews = newsCalendarRef.current;
    const curRisk = riskConfigRef.current;
    const extOpenCount = curBot.positions.length + activeDaemonOpenCount;

    if (curMarket.quote.tickCount > 0 && nowStep - lastNeonStepAtRef.current < 220) {
      return;
    }
    lastNeonStepAtRef.current = nowStep;

    setNeonEngineState((prev) =>
      stepGeminiNeonEngine({
        prevState: prev,
        quote: curMarket.quote,
        m1Candles: curMarket.m1Candles,
        m5Candles: curMarket.m5Candles,
        orderBookDepth: curDepth,
        allQuotes: curSync.allQuotes,
        newsCalendar: curNews,
        riskConfig: curRisk,
        accountBalance: curBot.balance,
        dailyRealizedPnL: curBot.dailyRealizedPnL,
        isLiveHydrated: curMarket.isLiveHydrated,
        autoExecuteEnabled:false,
        externalOpenPositionsCount: extOpenCount,
        externalDailyTradesUsed: dailyApprovedCountRef.current,
      })
    );
  }, [
    marketState.quote.tickCount,
    marketState.quote.isStale,
    marketState.isLiveHydrated,
    newsCalendar.isBlackoutActive,
    neonAutoExecute,
    activeDaemonOpenCount,
    dailyApprovedCount,
    riskConfig,
  ]);

  // Reconcile closed Gemini-Neon v2.0 trades into Bot accounting, Cloud Trade Journal & TP profit alert
  const handleToggleNeonRunning = useCallback(() => {
    setNeonEngineState((prev) => ({ ...prev, isRunning: !prev.isRunning }));
  }, []);



  const handleManualNeonRetrain = useCallback(async () => {
    const cleanBars = await fetchLiveGoldCandles('1m', 500, tvSymbolRef.current);
    const candlesToUse =
      cleanBars && cleanBars.length >= 25
        ? marketStateRef.current.quote.mid > 500
          ? cleanBars
          : cleanBars
        : marketStateRef.current.m1Candles;
    setNeonEngineState((prev) => triggerManualModuleRetrain(prev, candlesToUse));
  }, []);

  const handleReinitializeNeonEngine = useCallback(async () => {
    setIsReinitializingNeon(true);
    try {
      setNeonEngineState(createInitialGeminiNeonState());
      await Promise.all([handleSyncLiveMarket(), handleRefreshNewsCalendar()]);
      const cleanBars = await fetchLiveGoldCandles('1m', 500, tvSymbolRef.current);
      if (cleanBars && cleanBars.length >= 25) {
        const spot = marketStateRef.current.quote.mid;
        const aligned = spot > 500 ? cleanBars : cleanBars;
        setNeonEngineState((prev) => triggerManualModuleRetrain(prev, aligned));
      }
    } finally {
      setIsReinitializingNeon(false);
    }
  }, [handleSyncLiveMarket, handleRefreshNewsCalendar]);

  // Helper for Status Badge Styling
  const getStatusStyle = (status: SetupStatus) => {
    switch (status) {
      case 'BUY QUALIFIED':
        return {
          bg: 'bg-emerald-950/80 border-emerald-500/80 text-emerald-300',
          indicator: 'bg-emerald-500',
          icon: ArrowUpRight,
        };
      case 'SELL QUALIFIED':
        return {
          bg: 'bg-rose-950/80 border-rose-500/80 text-rose-300',
          indicator: 'bg-rose-500',
          icon: ArrowDownRight,
        };
      case 'WAIT FOR CONFIRMATION':
        return {
          bg: 'bg-amber-950/80 border-amber-500/80 text-amber-300',
          indicator: 'bg-amber-500',
          icon: Clock,
        };
      case 'DATA BLOCKED':
        return {
          bg: 'bg-red-950/90 border-red-500/90 text-red-300',
          indicator: 'bg-red-500',
          icon: WifiOff,
        };
      case 'RISK BLOCKED':
        return {
          bg: 'bg-purple-950/90 border-purple-500/90 text-purple-300',
          indicator: 'bg-purple-500',
          icon: ShieldAlert,
        };
      default:
        return {
          bg: 'bg-slate-900 border-slate-700 text-slate-300',
          indicator: 'bg-slate-500',
          icon: AlertOctagon,
        };
    }
  };

  const statusConfig = getStatusStyle(candidate.status);
  const StatusIcon = statusConfig.icon;
  const isLiveMode = marketState.feedMode === 'LIVE_GOLD_STREAM';
  const isQuoteVerifiedFresh = usable(marketState.quote) &&
    marketState.quote.mid > 500 &&
    !marketState.quote.isStale &&
    marketState.quote.dataState !== 'STALE' &&
    marketState.quote.dataState !== 'DISCONNECTED' &&
    marketState.quote.dataState !== 'SOURCE_UNVERIFIED' &&
    (!isLiveMode || (marketState.quote.dataState === 'LIVE_VERIFIED' && marketState.quote.ageMs <= 5000));

  return (
    <React.Suspense fallback={<div className="p-4 text-amber-300">Loading workspace...</div>}><div className="terminal min-h-screen flex flex-col font-sans">
      {/* ============================================================== */}
      {/* 3-ZONE TOP BAR CONTRACT */}
      {/* ============================================================== */}
      <header className="flex items-center justify-between gap-8 px-6 py-3.5 border-b border-slate-800 bg-slate-950/95 sticky top-0 z-40 backdrop-blur">
        {/* Zone 1: Single text element wordmark with live market price ticker */}
        <div className="flex items-center gap-3 shrink-0">
          <div className={"gx-radar "+(account?.positions.length||confirmedSetup?"gx-armed":"")}><span className="gx-cross">X</span></div>
          <div className="flex items-baseline gap-2">
            <span className="text-base font-bold tracking-tight text-slate-100 whitespace-nowrap">
              GOLDX
            </span>
            <span className={`hidden sm:inline-block text-xs font-mono font-bold ${isQuoteVerifiedFresh ? 'text-amber-400' : 'text-rose-400'}`}>
              {isQuoteVerifiedFresh
                ? `$${marketState.quote.mid.toFixed(2)}`
                : marketState.quote.mid > 500
                  ? 'STALE'
                  : 'Syncing...'}
            </span>
          </div>
        </div>

        {/* Zone 2: Streamlined 6-Workspace Navigation */}
        <nav className="hidden lg:flex items-center gap-4 text-xs font-medium text-slate-400">
          <button
            onClick={() => setActiveTab('command')}
            className={`transition-colors whitespace-nowrap shrink-0 hover:text-white flex items-center gap-1.5 ${
              activeTab === 'command' ? 'text-amber-400 font-semibold' : ''
            }`}
          >
            <Target className="w-3.5 h-3.5 text-amber-400" />
            <span>Command</span>
          </button>
          <button
            onClick={() => setActiveTab('neon')}
            className={`transition-colors whitespace-nowrap shrink-0 hover:text-white flex items-center gap-1 ${
              activeTab === 'neon' ? 'text-cyan-300 font-semibold' : ''
            }`}
          >
            <Zap className="w-3.5 h-3.5 text-cyan-400" />
            <span>Neon v2.0</span>
          </button>
          <button
            onClick={() => setActiveTab('aura')}
            className={`transition-colors whitespace-nowrap shrink-0 hover:text-white flex items-center gap-1.5 ${
              activeTab === 'aura' ? 'text-amber-400 font-semibold' : ''
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>AURA &amp; M1</span>
          </button>
          <button
            onClick={() => setActiveTab('validation')}
            className={`transition-colors whitespace-nowrap shrink-0 hover:text-white flex items-center gap-1.5 ${
              activeTab === 'validation' ? 'text-amber-400 font-semibold' : ''
            }`}
          >
            <Cpu className="w-3.5 h-3.5 text-amber-400" />
            <span>Validation</span>
          </button>
          <button
            onClick={() => setActiveTab('execution')}
            className={`transition-colors whitespace-nowrap shrink-0 hover:text-white flex items-center gap-1.5 ${
              activeTab === 'execution' ? 'text-amber-400 font-semibold' : ''
            }`}
          >
            <Bot className="w-3.5 h-3.5 text-emerald-400" />
            <span>Execution ({unifiedSystem.totalOpenPositions})</span>
          </button>
          <button
            onClick={() => setActiveTab('analytics')}
            className={`transition-colors whitespace-nowrap shrink-0 hover:text-white flex items-center gap-1.5 ${
              activeTab === 'analytics' ? 'text-amber-400 font-semibold' : ''
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 text-cyan-400" />
            <span>Journal &amp; Lab</span>
          </button>
        </nav>

        {/* Zone 3: Outcome Ledger Window + Primary Action + Fast Refresh */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => setIsOutcomeModalOpen(true)}
            className="px-3 py-1.5 text-xs font-semibold text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/40 rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 shadow-sm"
            title="Open Generated Setup & True Trade Outcome Audit Window"
          >
            <Target className="w-3.5 h-3.5 text-amber-400" />
            <span>Outcomes ({(account?.total??0)+(account?.positions.length??0)} paper / {outcomeStats.totalGenerated} setups)</span>
            {outcomeStats.resolvedCount > 0 && (
              <span className="font-mono text-[10px] text-emerald-300">
                {outcomeStats.trueWinRatePct.toFixed(0)}%W
              </span>
            )}
          </button>
          <button
            onClick={handleScanNextSetup}
            className="px-3.5 py-1.5 text-xs font-semibold text-emerald-950 bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 shadow-sm"
            title="Remove finished setup and scan next 1-minute quality scalp setup at live prices"
          >
            <Zap className="w-3.5 h-3.5 fill-current" />
            <span>Scan Next Quality Setup</span>
          </button>
          <button
            onClick={handleSyncLiveMarket}
            disabled={isSyncing}
            className="px-3 py-1.5 text-xs font-semibold text-slate-300 hover:text-white bg-slate-900 border border-slate-700 hover:border-slate-600 rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 shadow-sm disabled:opacity-60"
            title="Fetch real-time spot gold prices and klines from live market"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>{isSyncing ? 'Syncing...' : 'Sync Live'}</span>
          </button>
        </div>
      </header>

      {/* ============================================================== */}
      {/* TRADINGVIEW REAL-TIME AUTO-SYNC BAR (LIVE PULSE + L2 + NEWS + ALERTS) */}
      {/* ============================================================== */}
      {account&&<Demo d={account} offline={paper.offline} alerts={alertPrefs.desktopPushEnabled&&getDesktopNotificationPermission()==="granted"}/>}
      <Command local={outcomeRecords} symbol={tvSymbol}
        previews={marketState.isLiveHydrated&&isQuoteVerifiedFresh&&marketState.feedMode==="LIVE_GOLD_STREAM"?{
          DECISION_ENGINE:confirmedSetup&&!["STOPPED_OUT","TP3_COMPLETED","STRUCTURALLY_INVALIDATED"].includes(confirmedSetup.lifecycle)?confirmedSetup.direction:undefined,
          M1_10_STAGE:m1DualAnalysis?.activeSetup?.readiness==="TRIGGERED_LIVE"?m1DualAnalysis.activeSetup.direction:undefined,
          AURA_CORE_V5:auraData?.system_telemetry.status==="APPROVED_HIGH_PRECISION"?auraData.trade_card?.action:undefined,
          GEMINI_NEON_V2:neonEngineState.currentVerdict==="READY_FOR_EXECUTION"?neonEngineState.verifiedProposal?.direction:undefined,
          DAEMON_PIPELINE:daemonPipeline.generatedTrade&&daemonPipeline.analyzerReport?.zoneDetected?(daemonPipeline.generatedTrade.direction==="long"?"BUY":"SELL"):undefined
        }:{}} armed={alertPrefs.desktopPushEnabled && getDesktopNotificationPermission()==='granted'}
        enable={()=>alertPrefs.desktopPushEnabled && getDesktopNotificationPermission()==='granted'
          ?setAlertPrefs(p=>({...p,desktopPushEnabled:false,audioEnabled:false})):void handleActivatePushAlerts()}
        outcomes={()=>setIsOutcomeModalOpen(true)} data={account} offline={paper.offline} go={setActiveTab}/>
      <MarketDeck quote={marketState.quote} bars={marketState.m1Candles} symbol={tvSymbol}
        books={syncState.allQuotes} automatic={autoSource} onAuto={()=>{setSourceNote(autoSource?'Pinned to '+tvSymbol:'Looking for a current spot book');setAutoSource(!autoSource)}}
        onSource={handleSymbolChange} note={isQuoteVerifiedFresh && sourceNote.startsWith('Looking')?'Monitoring spot feeds':sourceNote}
        enabled={botState.enabled} onToggle={handleToggleBot} paper={!botState.isLiveMode} live={isLiveMode}
        reason={account?.reason??'Checking server'} archive={archiveState} checks={daemonPipeline.selfHeal.statusLabel}
        limit={riskConfig.maxAllowedSpreadUSD} active={globalOpenPositionsCount} sync={syncState.isAutoSyncEnabled}
        onSettings={()=>setShowSettings(v=>!v)} transport={marketState.connectionStatus}/>
      <GodsEye cloud={cloudState} onDomain={setAllowedDomain}/>
      {account&&<Flight d={account} offline={paper.offline}/>}
      <PaperDesk paper={paper}/>
      <div className="deck-settings" hidden={!showSettings}>
      <TradingViewSyncBar
        syncState={syncState}
        livePulse={livePulse}
        orderBookDepth={orderBookDepth}
        newsCalendar={newsCalendar}
        spreadProfile={spreadProfile}
        alertPrefs={alertPrefs}
        mt5BridgeStatus={mt5BridgeStatus}
        onOpenMt5Bridge={() => setIsMt5ModalOpen(true)}
        onToggleAudioAlerts={handleToggleAudioAlerts}
        onToggleDesktopAlerts={() => void handleToggleDesktopAlerts()}
        onToggleAutoSync={handleToggleAutoSync}
        onSymbolChange={handleSymbolChange}
        onForceSync={handleSyncLiveMarket}
        isSyncing={isSyncing}
      />

      </div>
      {/* Mobile/Tablet Sub-Navigation */}
      <div className="lg:hidden flex items-center gap-2 px-4 py-2 bg-slate-900 border-b border-slate-800 overflow-x-auto text-xs">
        <button
          onClick={() => setActiveTab('command')}
          className={`px-3 py-1 rounded whitespace-nowrap shrink-0 flex items-center gap-1 ${activeTab === 'command' ? 'bg-slate-800 text-amber-400 font-semibold' : 'text-slate-400'}`}
        >
          <Target className="w-3 h-3 text-amber-400" />
          <span>Command</span>
        </button>
        <button
          onClick={() => setActiveTab('neon')}
          className={`px-3 py-1 rounded whitespace-nowrap shrink-0 flex items-center gap-1 ${activeTab === 'neon' ? 'bg-slate-800 text-cyan-300 font-semibold' : 'text-slate-400'}`}
        >
          <Zap className="w-3 h-3 text-cyan-400" />
          <span>Neon v2.0</span>
        </button>
        <button
          onClick={() => setActiveTab('aura')}
          className={`px-3 py-1 rounded whitespace-nowrap shrink-0 flex items-center gap-1 ${activeTab === 'aura' ? 'bg-slate-800 text-amber-400 font-semibold' : 'text-slate-400'}`}
        >
          <Sparkles className="w-3 h-3 text-amber-400" />
          <span>AURA &amp; M1</span>
        </button>
        <button
          onClick={() => setActiveTab('validation')}
          className={`px-3 py-1 rounded whitespace-nowrap shrink-0 ${activeTab === 'validation' ? 'bg-slate-800 text-amber-400 font-semibold' : 'text-slate-400'}`}
        >
          Validation
        </button>
        <button
          onClick={() => setActiveTab('execution')}
          className={`px-3 py-1 rounded whitespace-nowrap shrink-0 ${activeTab === 'execution' ? 'bg-slate-800 text-emerald-300 font-semibold' : 'text-slate-400'}`}
        >
          Execution ({unifiedSystem.totalOpenPositions})
        </button>
        <button
          onClick={() => setActiveTab('analytics')}
          className={`px-3 py-1 rounded whitespace-nowrap shrink-0 ${activeTab === 'analytics' ? 'bg-slate-800 text-cyan-400 font-semibold' : 'text-slate-400'}`}
        >
          Journal &amp; Lab
        </button>
      </div>

      {/* ============================================================== */}
      {/* MARKET HEALTH & TELEMETRY STRIP */}
      {/* ============================================================== */}
      <div className="deck-settings" hidden={!showSettings}>
      <div className="bg-slate-900/60 border-b border-slate-800 px-6 py-2.5 text-xs text-slate-400 flex flex-wrap items-center justify-between gap-y-2">
        <div className="flex items-center gap-3">
          <span className="font-bold text-slate-200">
            {tvSymbol === 'MT5:XAUUSD'
              ? 'MT5 Bridge Pro 2.0 (XAUUSD)'

                : 'XAUUSD Spot Gold'}
          </span>
          <span aria-hidden="true">·</span>
          <span>Feed: {isQuoteVerifiedFresh ? marketState.quote.sourceType : 'STALE_BLOCKED'}</span>
          <span aria-hidden="true">·</span>
          <span className={marketState.connectionStatus === 'CONNECTED' ? 'text-emerald-400 font-medium' : 'text-amber-400 font-medium'}>
            Relay: {marketState.connectionStatus}
          </span>
          <span aria-hidden="true">·</span>
          <span className={`font-mono font-semibold ${isQuoteVerifiedFresh ? 'text-slate-200' : 'text-rose-400'}`}>
            {isQuoteVerifiedFresh
              ? `Bid: $${marketState.quote.bid.toFixed(2)} / Ask: $${marketState.quote.ask.toFixed(2)}`
              : marketState.quote.mid > 500
                ? 'Bid/Ask: STALE — BLOCKED'
                : 'Bid/Ask: Syncing live market...'}
          </span>
          <span aria-hidden="true">·</span>
          <span className={`font-mono font-semibold ${!isQuoteVerifiedFresh ? 'text-slate-500' : marketState.quote.spread > 0.35 ? 'text-rose-400' : 'text-amber-300'}`}>
            Spread: {isQuoteVerifiedFresh ? `$${marketState.quote.spread.toFixed(2)}/oz` : '--'}
          </span>
          <span aria-hidden="true">·</span>
          <span className={`font-mono ${marketState.quote.ageMs > 5000 ? 'text-rose-400 font-semibold' : 'text-slate-400'}`}>
            Quote Age: {marketState.quote.mid > 500 ? `${Math.round(marketState.quote.ageMs)}ms` : '--'}
          </span>
        </div>

        {/* Scalp Timeframe & Feed Controls */}
        <div className="flex items-center gap-2">
          {/* Timeframe Selector for 1M Scalper */}
          <span className="text-[11px] text-slate-500 font-medium">Scalp TF:</span>
          <div className="flex items-center gap-1 bg-slate-950 p-0.5 rounded border border-slate-800">
            {(['1m', '5m', '15m', '1h'] as const).map(tf => (
              <button
                key={tf}
                onClick={() => setSelectedTimeframe(tf)}
                className={`px-2 py-0.5 rounded text-[11px] font-mono font-bold uppercase transition-colors ${
                  selectedTimeframe === tf
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {tf === '1m' ? '1M (Scalp)' : tf.toUpperCase()}
              </button>
            ))}
          </div>

          <span aria-hidden="true">·</span>

          {/* Live Feed Mode Selector for QA & Market Testing */}
          <span className="text-[11px] text-slate-500">Mode:</span>
          <select
            value={marketState.feedMode}
            onChange={e => handleFeedModeChange(e.target.value as FeedMode)}
            className="bg-slate-950 border border-slate-800 rounded px-2 py-0.5 text-xs text-slate-200 focus:outline-none focus:border-amber-400"
          >
            <option value="LIVE_GOLD_STREAM">Live Verified Market Stream</option>
            <option value="SIMULATED_STALE_FEED">QA Test: Stale Feed (&gt;15s)</option>
            <option value="SIMULATED_HIGH_SPREAD">QA Test: High Spread ($1.85)</option>
            <option value="HISTORICAL_OUT_OF_SAMPLE">Historical Backtest Feed</option>
          </select>

          <span aria-hidden="true">·</span>

          {/* HTF Bias Toggle */}
          <span className="text-[11px] text-slate-500">HTF:</span>
          <select
            value={htfBiasMode}
            onChange={e => setHtfBiasMode(e.target.value as 'AUTO' | HigherTimeframeBias)}
            className="bg-slate-950 border border-slate-800 rounded px-2 py-0.5 text-xs text-slate-200 focus:outline-none focus:border-amber-400"
          >
            <option value="AUTO">Auto Live ({htfBias})</option>
            <option value="BULLISH">Bullish (H4/D1)</option>
            <option value="BEARISH">Bearish (H4/D1)</option>
            <option value="NEUTRAL">Neutral / Range</option>
          </select>

          <span aria-hidden="true">·</span>

          {/* Manual Macro News Kill-Switch Override */}
          <button
            onClick={() => setMacroBlackout(prev => !prev)}
            className={`px-2 py-0.5 rounded text-[11px] font-mono font-semibold border transition-colors whitespace-nowrap shrink-0 ${
              effectiveMacroBlackout
                ? 'bg-rose-950/80 text-rose-300 border-rose-600/70'
                : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'
            }`}
            title="Manual macro news kill-switch (combined with automated ±15m USD calendar blackout)"
          >
            {macroBlackout
              ? 'Kill-Switch: MANUAL ON'
              : newsCalendar.isBlackoutActive
                ? 'Kill-Switch: AUTO NEWS'
                : newsCalendar.autoBlackoutEnabled ? 'Auto news armed / manual off' : 'News controls off'}
          </button>
        </div>
      </div>

      {/* ============================================================== */}
      </div>
      {/* MAIN VIEWPORT CONTENT */}
      {/* ============================================================== */}
      <main className="flex-1 p-6 space-y-6 max-w-7xl w-full mx-auto">
        {/* ============================================================== */}
        {/* WORKSPACE 0: UNIFIED 5-ENGINE COMMAND OVERVIEW */}
        {/* ============================================================== */}
        {activeTab === 'command' && (
          <UnifiedCommandOverview paper={account} offline={paper.offline}
            unifiedSystem={unifiedSystem}
            quote={marketState.quote}
            candles={activeCandles}
            timeframe={selectedTimeframe}
            confirmedSetup={confirmedSetup}
            candidate={candidate}
            m1DualAnalysis={m1DualAnalysis}
            botState={botState}
            neonEngineState={neonEngineState}
            auraTradeCard={activeAuraTrade || auraData?.trade_card || null}
            daemonPipeline={daemonPipeline}
            outcomeStats={outcomeStats}
            onNavigateWorkspace={handleNavigateWorkspace}
            onOpenOutcomeLedger={() => setIsOutcomeModalOpen(true)}
          />
        )}

        {/* ============================================================== */}
        {/* WORKSPACE 1: GEMINI-NEON TRADING ENGINE v2.0 */}
        {/* ============================================================== */}
        {activeTab === 'neon' && (
          <GeminiNeonEnginePanel
            state={neonEngineState}
            quote={marketState.quote}
            autoExecuteEnabled={neonAutoExecute}
            onToggleRunning={handleToggleNeonRunning}

            onReinitializeEngine={() => void handleReinitializeNeonEngine()}
            onManualRetrain={() => void handleManualNeonRetrain()}
            isReinitializing={isReinitializingNeon}
          />
        )}

        {/* ============================================================== */}
        {/* WORKSPACE 2: TIER 1-4 AURA-CORE V5 & M1 SNIPER HUD */}
        {/* ============================================================== */}
        {activeTab === 'aura' && (
          <div className="space-y-6">
            <AuraExecutionHUD
              auraData={auraData}
              activeTrade={activeAuraTrade}
              quote={marketState.quote}
              m5Candles={marketState.m5Candles}
              m1DualAnalysis={m1DualAnalysis}
              isLiveHydrated={marketState.isLiveHydrated}
              dailyApprovedCount={dailyApprovedCount}
              isEvaluating={isEvaluatingAura}
              onTriggerScan={handleTriggerAuraScan}
              onResetDailyQuota={handleResetDailyQuota}
              canExecuteExternal={unifiedSystem.canOpenNewPosition}
              onRunTradeGuardian={() => handleRunTradeGuardian()}
              guardianAdvice={guardianAdvice}
              isRunningGuardian={isRunningGuardian}
              autoScanOnPurge={autoScanOnPurge}
              onToggleAutoScanOnPurge={handleToggleAutoScanOnPurge}
              lastPurgeEvent={lastPurgeEvent}
              onForceFullRescan={handleScanNextSetup}
              geminiDecision={geminiDecision}
              isVerifyingDecision={isVerifyingDecision}
            />

            {/* Embedded Live TradingView Chart with Africa/Lagos WAT + VWAP */}
            <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-slate-200">
                    SPOT GOLD CHART ({selectedTimeframe.toUpperCase()} · AFRICA/LAGOS WAT + VWAP)
                  </span>
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                    OBSERVED PRICES
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-[11px] text-slate-400">
                    Timezone: <span className="text-amber-300 font-bold">Africa/Lagos (WAT)</span>
                  </span>
                  <span className="font-mono text-[11px] text-amber-400 font-semibold">
                    Symbol: {tvSymbol}
                  </span>
                </div>
              </div>
              <div className="h-[600px] w-full rounded-lg overflow-hidden border border-slate-800/80">
                {tvSymbol.startsWith('SWISSQUOTE:')||tvSymbol.startsWith('MT5:')?
                  <Frame><TacticalQuantChart candles={activeCandles} quote={marketState.quote} confirmedSetup={confirmedSetup} symbol={tvSymbol} timeframe={selectedTimeframe}/></Frame>:
                  <Frame><TradingViewWidget symbol={tvSymbol} interval={selectedTimeframe==='1m'?'1':selectedTimeframe==='5m'?'5':selectedTimeframe==='15m'?'15':'60'} theme="dark" height="100%" onSymbolChange={handleSymbolChange}/></Frame>}

              </div>
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* WORKSPACE 3: CORE VALIDATION (14-GATE TERMINAL / 10 AGENTS / LIVE AUDIT) */}
        {/* ============================================================== */}
        {activeTab === 'validation' && (
          <div className="space-y-6">
            {/* Scoped Validation Workspace Sub-Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900 border border-slate-800 px-4 py-2.5 rounded-lg text-xs">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setValidationSubTab('terminal')}
                  className={`px-3 py-1.5 rounded font-semibold transition-colors ${
                    validationSubTab === 'terminal' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  14-Gate Terminal
                </button>
                <button
                  onClick={() => setValidationSubTab('intelligence')}
                  className={`px-3 py-1.5 rounded font-semibold transition-colors flex items-center gap-1.5 ${
                    validationSubTab === 'intelligence' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Cpu className="w-3.5 h-3.5" />
                  <span>10 Agents Control</span>
                </button>
                <button
                  onClick={() => setValidationSubTab('report')}
                  className={`px-3 py-1.5 rounded font-semibold transition-colors flex items-center gap-1.5 ${
                    validationSubTab === 'report' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Live Audit Report</span>
                </button>
              </div>
              <div className="font-mono text-[11px] text-slate-400">
                Core Status: <span className="text-slate-200 font-semibold">{candidate.status}</span> · Global Exposure:{' '}
                <span className="text-cyan-300 font-semibold">
                  {unifiedSystem.totalOpenPositions}/{unifiedSystem.maxOpenPositions}
                </span>
              </div>
            </div>

            {/* Scoped Decision Engine Verdict Banner (Rule 4 & Stability Contract) */}
            <section
              className={`p-5 rounded-xl border shadow-lg transition-all ${
                confirmedSetup && confirmedSetup.lifecycle !== 'STOPPED_OUT' && confirmedSetup.lifecycle !== 'TP3_COMPLETED'
                  ? confirmedSetup.direction === 'BUY'
                    ? 'bg-emerald-950/80 border-emerald-500/80 text-emerald-300'
                    : 'bg-rose-950/80 border-rose-500/80 text-rose-300'
                  : statusConfig.bg
              }`}
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <div className="p-2.5 rounded-lg bg-slate-950/60 border border-slate-800/80 shrink-0">
                    {confirmedSetup && confirmedSetup.lifecycle !== 'STOPPED_OUT' && confirmedSetup.lifecycle !== 'TP3_COMPLETED' ? (
                      confirmedSetup.direction === 'BUY' ? (
                        <ArrowUpRight className="w-7 h-7 text-emerald-400" />
                      ) : (
                        <ArrowDownRight className="w-7 h-7 text-rose-400" />
                      )
                    ) : (
                      <StatusIcon className="w-7 h-7" />
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-mono tracking-widest text-slate-400 uppercase">
                        Decision Engine Verdict
                      </span>
                      <span className="text-slate-500">·</span>
                      <span className="text-[11px] text-slate-400 font-mono">
                        {confirmedSetup
                          ? `Locked ${new Date(confirmedSetup.confirmedAt).toLocaleTimeString()}`
                          : new Date(candidate.timestamp).toLocaleTimeString()}
                      </span>
                      {confirmedSetup && (
                        <span className="text-[10px] font-mono uppercase bg-amber-500/20 text-amber-400 px-1.5 py-0.5 rounded border border-amber-500/30">
                          STABILITY LATCHED
                        </span>
                      )}
                    </div>

                    <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight mt-0.5">
                      {!marketState.isLiveHydrated
                        ? 'SYNCHRONIZING LIVE SPOT GOLD STREAM...'
                        : confirmedSetup && confirmedSetup.lifecycle !== 'STOPPED_OUT' && confirmedSetup.lifecycle !== 'TP3_COMPLETED'
                          ? confirmedSetup.direction === 'SELL'
                            ? 'SCALP SHORT QUALIFIED · ACTIVE CONTRACT'
                            : 'SCALP LONG QUALIFIED · ACTIVE CONTRACT'
                          : candidate.status}
                    </h1>

                    <p className="text-xs text-slate-300 mt-1">
                      {!marketState.isLiveHydrated ? (
                        <span>
                          Connecting to verified TradingView &amp; live exchange feeds for M1/M5/M15/H1 candles. No unverified or dormant signals are shown prior to live hydration.
                        </span>
                      ) : confirmedSetup && confirmedSetup.lifecycle !== 'STOPPED_OUT' && confirmedSetup.lifecycle !== 'TP3_COMPLETED' ? (
                        confirmedSetup.direction === 'SELL' ? (
                          <span>
                            Scalp Short Roadmap: Entry <strong className="font-mono text-cyan-300">${confirmedSetup.entryPrice.toFixed(2)}</strong> | Invalidation SL <strong className="font-mono text-rose-300">${confirmedSetup.stopLossPrice.toFixed(2)}</strong> | TP1 (Pre-Retracement) <strong className="font-mono text-emerald-300">${confirmedSetup.tp1Price.toFixed(2)}</strong> (Bank 50% &amp; Lock BE at 1:1R) | TP2 (Pre-Reversal) <strong className="font-mono text-emerald-300">${confirmedSetup.tp2Price.toFixed(2)}</strong>. Secure profits ahead of the <strong className="font-mono text-orange-300">${(confirmedSetup.reversalRiskPrice || confirmedSetup.tp2Price - 0.50).toFixed(2)}</strong> demand bounce floor.
                          </span>
                        ) : (
                          <span>
                            Scalp Long Roadmap: Entry <strong className="font-mono text-cyan-300">${confirmedSetup.entryPrice.toFixed(2)}</strong> | Invalidation SL <strong className="font-mono text-rose-300">${confirmedSetup.stopLossPrice.toFixed(2)}</strong> | TP1 (Pre-Retracement) <strong className="font-mono text-emerald-300">${confirmedSetup.tp1Price.toFixed(2)}</strong> (Bank 50% &amp; Lock BE at 1:1R) | TP2 (Pre-Reversal) <strong className="font-mono text-emerald-300">${confirmedSetup.tp2Price.toFixed(2)}</strong>. Secure profits ahead of the <strong className="font-mono text-orange-300">${(confirmedSetup.reversalRiskPrice || confirmedSetup.tp2Price + 0.50).toFixed(2)}</strong> supply ceiling.
                          </span>
                        )
                      ) : candidate.primaryRejectionReason ? (
                        <span>
                          Blocked by Gate Failure: <strong className="font-mono text-rose-300">{candidate.primaryRejectionReason}</strong>. All unverified setup levels and automated orders suppressed.
                        </span>
                      ) : candidate.status === 'WAIT FOR CONFIRMATION' ? (
                        <span>
                          Setup zone identified. Precision analysis active: awaiting current {selectedTimeframe.toUpperCase()} candle to close to prevent repainting.
                        </span>
                      ) : (
                        <span>
                          All 14 mandatory quantitative gates passed. Verified {selectedTimeframe.toUpperCase()} market structure and net RR &ge; 1.5R confirmed at live market prices.
                        </span>
                      )}
                    </p>
                  </div>
                </div>

                {/* Confluence & Risk Telemetry */}
                <div className="flex items-center gap-4 bg-slate-950/60 border border-slate-800/80 px-4 py-2.5 rounded-lg text-xs font-mono self-start md:self-center">
                  <div>
                    <span className="text-[11px] text-slate-500 block">Live Mid Quote</span>
                    <span className="text-amber-300 font-bold text-base">
                      {marketState.quote.mid > 500 ? `$${marketState.quote.mid.toFixed(2)}` : 'Syncing...'}
                    </span>
                  </div>
                  <div className="border-l border-slate-800 pl-4">
                    <span className="text-[11px] text-slate-500 block">Market Regime</span>
                    <span className="text-slate-200 font-semibold">{candidate.regime}</span>
                  </div>
                  <div className="border-l border-slate-800 pl-4">
                    <span className="text-[11px] text-slate-500 block">ATR (14)</span>
                    <span className="text-slate-200 font-bold">
                      {candidate.indicators.atr14 > 0 ? `$${candidate.indicators.atr14.toFixed(2)}` : '--'}
                    </span>
                  </div>
                </div>
              </div>
            </section>

            {validationSubTab === 'terminal' && (
              <div className="space-y-6">
                {/* Top Split: Tactical Chart & Exact Level Specs */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                  {/* Tactical Canvas Chart */}
                  <div className="lg:col-span-7 flex flex-col">
                    <div className="flex items-center justify-between pb-2">
                      <div className="flex items-center gap-2">
                        <BarChart3 className="w-4 h-4 text-cyan-400" />
                        <span className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                          Live Market Tactical Price Visualizer ({selectedTimeframe.toUpperCase()})
                        </span>
                      </div>
                      <span className="text-[11px] text-amber-400 font-mono font-semibold">
                        Current Live Gold: {marketState.quote.mid > 500 ? `$${marketState.quote.mid.toFixed(2)}` : 'Syncing...'}
                      </span>
                    </div>
                    <div className="flex-1 min-h-[420px]">
                      <Frame><TacticalQuantChart
                        candles={activeCandles}
                        quote={marketState.quote}
                        confirmedSetup={confirmedSetup}
                        candidateLevels={candidate.levels}
                        m1ActiveSetup={m1DualAnalysis?.activeSetup}
                        unifiedOverlay={unifiedSystem.primaryChartOverlay}
                        zone={confirmedSetup?.zone || candidate.zone}
                        isProvisional={candidate.isProvisional}
                        symbol={tvSymbol}
                        timeframe={selectedTimeframe}
                      /></Frame>
                    </div>
                  </div>

                  {/* Exact Level Execution Specs */}
                  <div className="lg:col-span-5 flex flex-col">
                    <SetupLevelDetails
                      confirmedSetup={confirmedSetup}
                      candidate={candidate}
                      currentQuote={marketState.quote}
                      timeframe={selectedTimeframe}
                      onDismissSetup={handleDismissSetup}
                      onScanNextSetup={handleScanNextSetup}
                    />
                  </div>
                </div>

                {/* Middle: 14-Point Hard Gates Matrix */}
                <HardGatesMatrix
                  gateResults={candidate.gateResults}
                  status={candidate.status}
                />

                {/* Bottom: Gemini Quantitative Macro & Audit Layer */}
                <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-5 space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                    <div className="flex items-center gap-2">
                      <Cpu className="w-5 h-5 text-purple-400" />
                      <h3 className="text-base font-bold text-slate-100">
                        Market snapshot &amp; gate audit
                      </h3>
                    </div>
                    <button
                      onClick={handleGenerateAiAudit}
                      disabled={isGeneratingAi}
                      className="px-3 py-1.5 bg-purple-900/60 hover:bg-purple-800 text-purple-200 border border-purple-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all disabled:opacity-50"
                    >
                      {isGeneratingAi ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
                      <span>{aiReport ? 'Refresh AI Analysis' : 'Run market audit'}</span>
                    </button>
                  </div>

                  <div className="text-xs text-slate-400 bg-slate-950/40 p-3 rounded border border-slate-800/80">
                    <strong className="text-amber-400">Strict Rule 4 Directive:</strong> The AI model provides explanatory macroeconomic context and post-validation auditing. It is mathematically isolated and <strong className="text-slate-200">CANNOT override</strong> any failed data-integrity or risk gate.
                  </div>

                  {aiReport ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs pt-1">
                      <div className="p-3 bg-slate-950 rounded border border-slate-800 space-y-1">
                        <span className="text-[11px] font-bold text-purple-300 uppercase tracking-wider block">
                          {aiReport.model} / {new Date(aiReport.timestamp).toLocaleTimeString()}
                        </span>
                        <p className="text-slate-300 leading-relaxed">{aiReport.macroContext}</p>
                      </div>

                      <div className="p-3 bg-slate-950 rounded border border-slate-800 space-y-1">
                        <span className="text-[11px] font-bold text-cyan-300 uppercase tracking-wider block">
                          Market Structure &amp; Volatility Regime
                        </span>
                        <p className="text-slate-300 leading-relaxed">{aiReport.regimeAnalysis}</p>
                      </div>

                      <div className="p-3 bg-slate-950 rounded border border-slate-800 space-y-1">
                        <span className="text-[11px] font-bold text-amber-300 uppercase tracking-wider block">
                          Gate Audit Verification Summary
                        </span>
                        <p className="text-slate-300 leading-relaxed">{aiReport.gateAuditSummary}</p>
                      </div>

                      <div className="p-3 bg-slate-950 rounded border border-slate-800 space-y-1">
                        <span className="text-[11px] font-bold text-rose-300 uppercase tracking-wider block">
                          Quantitative Risk Disclosure
                        </span>
                        <p className="text-slate-300 leading-relaxed">{aiReport.riskAdvisory}</p>
                      </div>
                    </div>
                  ) : (
                    <div className="py-6 text-center text-xs text-slate-500">
                      Click &quot;Run market audit&quot; to generate real-time quantitative commentary for this candle.
                    </div>
                  )}
                </div>
              </div>
            )}

            {validationSubTab === 'intelligence' && (
              <IntelligenceControlCentre
                candidate={candidate}
                onScanNextSetup={handleScanNextSetup}
                hasActiveTrade={botState.positions.some(p => p.status === 'OPEN')}
              />
            )}

            {validationSubTab === 'report' && (
              <><Capital key={account?.revision} config={{...riskConfig,balance:botState.balance,equity:botState.equity}}
                apply={settings=>paper.change({settings})} disabled={!account||paper.offline||globalOpenPositionsCount>0||botState.enabled}/>
              <EvidenceImport rows={outcomeRecords} update={setOutcomeRecords}/>
              <RootCauseReport records={outcomeRecords} regime={candidate.regime}
                quote={marketState.quote}
                candidate={candidate}
                livePulse={livePulse}
                orderBookDepth={orderBookDepth}
                wsTelemetry={wsTelemetry}
                spreadProfile={spreadProfile}
                newsCalendar={newsCalendar}
                integrityReport={m1DualAnalysis?.integrityReport}
                outcomeStats={outcomeStats}
                unifiedSystem={unifiedSystem}
                onOpenOutcomeLedger={() => setIsOutcomeModalOpen(true)}
              /></>
            )}
          </div>
        )}

        {/* ============================================================== */}
        {/* WORKSPACE 4: EXECUTION (TP-SHIELD BOT / 8-DAEMON PIPELINE / LIVE CHARTS) */}
        {/* ============================================================== */}
        {activeTab === 'execution' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900 border border-slate-800 px-4 py-2.5 rounded-lg text-xs">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setExecutionSubTab('bot')}
                  className={`px-3 py-1.5 rounded font-semibold transition-colors flex items-center gap-1.5 ${
                    executionSubTab === 'bot' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Bot className="w-3.5 h-3.5" />
                  <span>TP-Shield Bot ({botState.positions.length})</span>
                </button>
                <button
                  onClick={() => setExecutionSubTab('daemons')}
                  className={`px-3 py-1.5 rounded font-semibold transition-colors flex items-center gap-1.5 ${
                    executionSubTab === 'daemons' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Terminal className="w-3.5 h-3.5" />
                  <span>8-Daemon Orchestrator ({activeDaemonOpenCount})</span>
                </button>
                <button
                  onClick={() => setExecutionSubTab('chart')}
                  className={`px-3 py-1.5 rounded font-semibold transition-colors flex items-center gap-1.5 ${
                    executionSubTab === 'chart' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <BarChart3 className="w-3.5 h-3.5" />
                  <span>Live Dual Charts</span>
                </button>
              </div>
              <div className="font-mono text-[11px] text-slate-400">
                Combined Equity: <span className="text-cyan-300 font-bold">${unifiedSystem.combinedEquity.toFixed(2)}</span> · Global Exposure:{' '}
                <span className="text-slate-200 font-bold">
                  {unifiedSystem.totalOpenPositions}/{unifiedSystem.maxOpenPositions}
                </span>
              </div>
            </div>

            {executionSubTab === 'bot' && (
              <BotExecutionPanel
                botState={botState}
                onToggleBot={handleToggleBot}
                onRunTradeGuardian={(pos) => handleRunTradeGuardian(pos)}
                guardianAdvice={guardianAdvice}
                isRunningGuardian={isRunningGuardian}
                brokerConfig={brokerConfig}
                onSaveBrokerConfig={setBrokerConfig}
                lastBrokerResult={lastBrokerResult}
                isDispatchingBroker={isDispatchingBroker}
                onOpenOutcomeLedger={() => setIsOutcomeModalOpen(true)}
                outcomeCount={outcomeStats.totalGenerated}
                maxOpenPositions={unifiedSystem.maxOpenPositions}
                globalOpenPositions={unifiedSystem.totalOpenPositions}
              />
            )}

            {executionSubTab === 'daemons' && (
              <DaemonOrchestratorPanel
                pipeline={daemonPipeline}
                liveGoldPrice={marketState.quote.mid}
                onToggleOrchestrator={handleToggleOrchestrator}
                onStepSingleCycle={handleStepDaemonCycle}
                onToggleDaemon={handleToggleDaemon}
                onToggleStrictLatency={handleToggleStrictLatency}
                onRunSelfHeal={handleRunSelfHeal}
                onRunUpgrader={handleRunUpgrader}
                onRecordTestLoss={handleRecordTestLoss}
                onResetDailyLossCap={handleResetDailyLossCap}
                onCancelOrder={handleCancelDaemonOrder}
              />
            )}

            {executionSubTab === 'chart' && (
              <div className="space-y-4">
                {/* Chart Sub-Tab Switcher & Provider Selector */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900 border border-slate-800 px-4 py-2.5 rounded-lg text-xs">
                  <div className="flex items-center gap-2">
                    <span className="text-slate-400 font-medium">Chart View:</span>
                    <button
                      onClick={() => setChartSubTab('tradingview')}
                      className={`px-3 py-1 rounded font-semibold transition-colors ${
                        chartSubTab === 'tradingview' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      TradingView Live Real-Time Chart
                    </button>
                    <button
                      onClick={() => setChartSubTab('tactical')}
                      className={`px-3 py-1 rounded font-semibold transition-colors ${
                        chartSubTab === 'tactical' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      Tactical Precision Chart (Exact Overlays)
                    </button>
                  </div>

                  {/* TradingView Symbol Selector */}
                  <div className="flex items-center gap-2">
                    <span className="text-slate-400">TV Feed:</span>
                    <select
                      value={tvSymbol}
                      onChange={e => handleSymbolChange(e.target.value)}
                      className="bg-slate-950 border border-slate-800 rounded px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-amber-400 font-mono"
                    >
                      <option value="OANDA:XAUUSD">OANDA:XAUUSD (Spot Gold)</option>
                      <option value="FOREXCOM:XAUUSD">FOREXCOM:XAUUSD (Spot)</option>

                      <option value="TVC:GOLD">TVC:GOLD (Index)</option>
                      <option value="SWISSQUOTE:XAUUSD">Swissquote</option><option value="MT5:XAUUSD">MT5:XAUUSD (GOLDX MT5 Bridge Pro)</option>
                    </select>
                  </div>
                </div>

                {/* Render Selected Chart */}
                <div className="h-[620px] w-full">
                  {chartSubTab === 'tactical' || tvSymbol.startsWith('SWISSQUOTE:') || tvSymbol.startsWith('MT5:') ? (
                    <Frame><TacticalQuantChart
                      candles={activeCandles}
                      quote={marketState.quote}
                      confirmedSetup={confirmedSetup}
                      candidateLevels={candidate.levels}
                      m1ActiveSetup={m1DualAnalysis?.activeSetup}
                      unifiedOverlay={unifiedSystem.primaryChartOverlay}
                      zone={confirmedSetup?.zone || candidate.zone}
                      isProvisional={candidate.isProvisional}
                      symbol={tvSymbol}
                      timeframe={selectedTimeframe}
                    /></Frame>
                  ) : (
                    <Frame><TradingViewWidget
                      symbol={tvSymbol}
                      interval={selectedTimeframe === '1m' ? '1' : selectedTimeframe === '5m' ? '5' : selectedTimeframe === '15m' ? '15' : '60'}
                      theme="dark"
                      height="100%"
                      onSymbolChange={handleSymbolChange}
                    /></Frame>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ============================================================== */}
        {/* WORKSPACE 5: JOURNAL, REPLAY LAB & QA SUITE */}
        {/* ============================================================== */}
        {activeTab === 'analytics' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900 border border-slate-800 px-4 py-2.5 rounded-lg text-xs">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setAnalyticsSubTab('journal')}
                  className={`px-3 py-1.5 rounded font-semibold transition-colors flex items-center gap-1.5 ${
                    analyticsSubTab === 'journal' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Journal &amp; News</span>
                </button>
                <button
                  onClick={() => setAnalyticsSubTab('lab')}
                  className={`px-3 py-1.5 rounded font-semibold transition-colors flex items-center gap-1.5 ${
                    analyticsSubTab === 'lab' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <FlaskConical className="w-3.5 h-3.5" />
                  <span>Replay Lab</span>
                </button>
                <button
                  onClick={() => setAnalyticsSubTab('qa')}
                  className={`px-3 py-1.5 rounded font-semibold transition-colors ${
                    analyticsSubTab === 'qa' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  QA Suite
                </button>
              </div>
              <div className="font-mono text-[11px] text-slate-400">
                Daily Quota: <span className="text-amber-300 font-bold">{unifiedSystem.dailyTradesUsed}/{unifiedSystem.dailyTradesCap}</span> · Outcome Ledger:{' '}
                <span className="text-emerald-300 font-bold">{outcomeStats.totalGenerated}</span>
              </div>
            </div>

            {analyticsSubTab === 'journal' && (
              <TradeJournalAnalyticsPanel spotBook={marketState.quote}
                user={firebaseUser}
                authReady={authReady&&allowedDomain!==false}
                onSignIn={() => void handleSignIn()}
                onSignOut={() => void handleSignOut()}
                journalEntries={effectiveJournalEntries}
                analytics={journalAnalytics}
                cloudQuota={cloudQuota}
                journalError={allowedDomain===false?'Local journal active. Firebase requires project approval for '+location.hostname+'.':journalError}
                onDeleteEntry={(id) => void handleDeleteJournalEntry(id)}
                newsCalendar={newsCalendar}
                onToggleAutoNewsBlackout={handleToggleAutoNewsBlackout}
                onRefreshNewsCalendar={() => void handleRefreshNewsCalendar()}
                spreadProfile={spreadProfile}
                orderBookDepth={orderBookDepth}
                wsTelemetry={wsTelemetry}
                alertPrefs={alertPrefs}
                onUpdateAlertPrefs={handleUpdateAlertPrefs}
                onRequestPushPermission={() => void handleRequestPushPermission()}
                onTestPush={handleTestPushNotification}
                onOpenOutcomeLedger={() => setIsOutcomeModalOpen(true)}
                outcomeCount={outcomeStats.totalGenerated}
                unifiedDailyTradesUsed={unifiedSystem.dailyTradesUsed}
                unifiedDailyTradesCap={unifiedSystem.dailyTradesCap}
              />
            )}

            {analyticsSubTab === 'lab' && (
              <StrategyLabPanel
                liveSpotPrice={marketState.quote.mid}
                fallbackM1Candles={marketState.m1Candles}
                liveSpread={marketState.quote.spread}
                symbol={tvSymbol}
              />
            )}

            {analyticsSubTab === 'qa' && <QASuiteRunner />}
          </div>
        )}
      </main>

      {/* ============================================================== */}
      {/* GENERATED SETUP & TRUE TRADE OUTCOME LEDGER WINDOW */}
      {/* ============================================================== */}
      <SetupOutcomeLedgerModal history={effectiveJournalEntries} paper={account} offline={paper.offline}
        isOpen={isOutcomeModalOpen}
        onClose={() => setIsOutcomeModalOpen(false)}
        records={outcomeRecords}
        stats={outcomeStats}
        onClearResolved={handleClearResolvedOutcomes}
        onDeleteRecord={handleDeleteOutcomeRecord}
        liveSpotPrice={marketState.quote.mid}
      />

      {/* ============================================================== */}
      {/* GOLDX MT5 BRIDGE PRO 2.0 CONNECTION MODAL */}
      {/* ============================================================== */}
      {isMt5ModalOpen && (
        <Mt5BridgeModal
          status={mt5BridgeStatus}
          activeSymbol={tvSymbol}
          onStatusUpdate={setMt5BridgeStatus}
          onSwitchToMt5Feed={() => void handleSymbolChange('MT5:XAUUSD')}
          onClose={() => setIsMt5ModalOpen(false)}
        />
      )}

      {/* ============================================================== */}
      {/* LIVE PUSH NOTIFICATION TOAST STACK (OS + IN-APP DELIVERY) */}
      {/* ============================================================== */}
      <PushToastStack
        toasts={pushToasts}
        onDismiss={handleDismissToast}
        onOpenOutcomes={() => setIsOutcomeModalOpen(true)}
      />

      {/* ============================================================== */}
      {/* FOOTER */}
      {/* ============================================================== */}
      <footer className="border-t border-slate-900 bg-slate-950 px-6 py-4 text-xs text-slate-500 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div>
          <span>GOLDX Quantitative Research &copy; {new Date().getFullYear()}</span>
          <span className="mx-2">·</span>
          <span>XAUUSD paper terminal</span>
        </div>
        <div className="text-slate-500 text-[11px] text-center sm:text-right font-mono">
          Live Feed: {marketState.quote.provider} · Quote:{' '}
          {isQuoteVerifiedFresh
            ? `$${marketState.quote.mid.toFixed(2)}`
            : marketState.quote.mid > 500
              ? 'STALE — RECONNECTING'
              : 'Syncing live market...'}
        </div>
      </footer>
    </div></React.Suspense>
  );
}
