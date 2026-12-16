/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * ZACKS XAUUSD MARKET DATA SERVICE
 * Direct real-time WebSocket feed (bookTicker + kline_1m + L2 depth5@100ms) and live Spot Gold proxy integration.
 */

import { roundToTick } from '../engine/indicators';
import { generateTestCandles } from '../engine/qaRunner';
import {
  Candle,
  DataState,
  DataSourceType,
  MarketQuote,
  Mt5BridgeStatus,
  Mt5BridgeTickSnapshot,
  OrderBookDepthSnapshot,
  OrderBookLevel,
  TradingViewQuote,
  VerifiedMarketDataRecord,
  WsTelemetryState,
} from '../types/trading';

export type FeedMode =
  | 'LIVE_GOLD_STREAM'
  | 'SIMULATED_STALE_FEED'
  | 'SIMULATED_HIGH_SPREAD'
  | 'SIMULATED_HTF_CONFLICT'
  | 'HISTORICAL_OUT_OF_SAMPLE';

export interface MarketDataState {
  quote: MarketQuote;
  m1Candles: Candle[];
  m5Candles: Candle[];
  m15Candles: Candle[];
  h1Candles: Candle[];
  feedMode: FeedMode;
  lastUpdated: number;
  connectionStatus: 'CONNECTED' | 'RECONNECTING' | 'DISCONNECTED';
  activeTimeframe: '1m' | '5m' | '15m' | '1h';
  isLiveHydrated: boolean;
}

// Current live market gold baseline (0 until real live feed hydrates; never uses dormant hardcoded prices in live mode)
export let CURRENT_LIVE_GOLD_BASELINE = 0;

export function updateLiveGoldBaseline(newPrice: number) {
  if (typeof newPrice === 'number' && !isNaN(newPrice) && newPrice > 500) {
    CURRENT_LIVE_GOLD_BASELINE = roundToTick(newPrice);
  }
}


export const SPOT_FEED_SYMBOLS = new Set([
  'OANDA:XAUUSD',
  'FOREXCOM:XAUUSD',
  'TVC:GOLD',
  'SWISSQUOTE:XAUUSD',
  'MT5:XAUUSD',
]);

export function pruneStaleQuotes(
  allQuotes: Record<string, TradingViewQuote>,
  maxAgeMs: number = 25000
): Record<string, TradingViewQuote> {
  const now = Date.now();
  const pruned: Record<string, TradingViewQuote> = {};
  for (const [sym, q] of Object.entries(allQuotes || {})) {
    if (
      q &&
      typeof q.price === 'number' &&
      Number.isFinite(q.price) &&
      q.price > 500 &&
      typeof q.timestamp === 'number' &&
      q.timestamp > 0 && q.timestamp<=now && sym===q.symbol && SPOT_FEED_SYMBOLS.has(sym) &&
      now - q.timestamp <= maxAgeMs
    ) {
      pruned[sym] = q;
    }
  }
  return pruned;
}

export function computeSpotConsensusFromQuotes(
  allQuotes?: Record<string, TradingViewQuote>,
  maxAgeMs: number = 15000
): { consensusPrice: number; peerCount: number; quotesUsed: TradingViewQuote[] } | null {
  if (!allQuotes) return null;
  const now = Date.now();
  const spotQuotes = Object.values(allQuotes).filter(
    (q) =>
      q &&
      SPOT_FEED_SYMBOLS.has(q.symbol) &&
      Number.isFinite(q.price) &&
      q.price > 500 &&
      q.timestamp > 0 &&
      now - q.timestamp <= maxAgeMs
  );
  if (spotQuotes.length === 0) return null;
  const sorted = [...spotQuotes].sort((a, b) => a.price - b.price);
  const consensusPrice = roundToTick(sorted[Math.floor(sorted.length / 2)].price);
  return { consensusPrice, peerCount: sorted.length, quotesUsed: sorted };
}



/**
 * Deterministically aggregates real live M1 candles into higher-timeframe OHLCV bars (M5/M15/H1)
 * ONLY when a higher-timeframe candle endpoint transiently returns null during hydration.
 * Never fabricates prices — every OHLCV value is derived strictly from real live M1 bars.
 */
export function aggregateCandlesFromM1(m1Candles: Candle[], intervalMinutes: number): Candle[] {
  if (!m1Candles || m1Candles.length === 0 || intervalMinutes <= 1) return m1Candles || [];
  const bucketMs = intervalMinutes * 60 * 1000;
  const buckets = new Map<number, Candle>();
  for (const bar of m1Candles) {
    if (!Number.isFinite(bar.close) || bar.close <= 500) continue;
    const bucketTs = Math.floor(bar.timestamp / bucketMs) * bucketMs;
    const existing = buckets.get(bucketTs);
    if (!existing) {
      buckets.set(bucketTs, {
        timestamp: bucketTs,
        open: bar.open,
        high: bar.high,
        low: bar.low,
        close: bar.close,
        volume: bar.volume,
        isClosed: bar.isClosed,
      });
    } else {
      existing.high = roundToTick(Math.max(existing.high, bar.high));
      existing.low = roundToTick(Math.min(existing.low, bar.low));
      existing.close = bar.close;
      existing.volume += bar.volume;
      existing.isClosed = bar.isClosed;
    }
  }
  return Array.from(buckets.values()).sort((a, b) => a.timestamp - b.timestamp);
}

// In-memory cache for ultra-fast streaming and fallback synchronization
let latestLiveQuoteCache: Partial<MarketQuote> | null = null;
let latestWsConnection: WebSocket | null = null;
let latestKlineWsConnection: WebSocket | null = null;
let latestDepthWsConnection: WebSocket | null = null;

/**
 * Generates realistic gold candlesticks adhering to market structure culminating at live market price
 */
export function generateRealisticGoldCandles(
  count: number = 60,
  targetEndPrice: number = CURRENT_LIVE_GOLD_BASELINE,
  intervalMinutes: number = 1
): Candle[] {
  const candles: Candle[] = [];
  const barMs = intervalMinutes * 60 * 1000;
  const now = Date.now();

  for (let i = 0; i < count; i++) {
    const timestamp = now - (count - 1 - i) * barMs;
    const progress = i / (count - 1);
    
    // Wave progression with lower highs and lower lows towards targetEndPrice ($3927.50)
    const waveScale = intervalMinutes === 1 ? 3.0 : 4.8;
    const baseWave = waveScale * (1 - progress) + Math.sin(i * 0.7) * (intervalMinutes === 1 ? 0.75 : 1.1);
    let centerPrice = targetEndPrice + baseWave;
    let openOffset = intervalMinutes === 1 ? 0.15 : 0.20;
    let closeOffset = intervalMinutes === 1 ? -0.15 : -0.20;
    let highWick = intervalMinutes === 1 ? 0.25 : 0.40;
    let lowWick = intervalMinutes === 1 ? 0.25 : 0.40;

    // Specific institutional 1M/5M Scalp Short structure over the last 6 bars:
    if (i === count - 6) {
      // Prior swing high consolidation
      centerPrice = targetEndPrice + (intervalMinutes === 1 ? 0.85 : 1.20);
    } else if (i === count - 5) {
      // Bullish run-up towards liquidity sweep
      centerPrice = targetEndPrice + (intervalMinutes === 1 ? 1.20 : 1.60);
      openOffset = -0.20;
      closeOffset = 0.30;
    } else if (i === count - 4) {
      // LIQUIDITY SWEEP CANDLE (Wicks up to sweep stops)
      centerPrice = targetEndPrice + (intervalMinutes === 1 ? 1.35 : 1.80);
      openOffset = -0.15;
      closeOffset = 0.10;
      highWick = intervalMinutes === 1 ? 1.45 : 1.40; // High reaches ~$3929.80
      lowWick = 0.20;
    } else if (i === count - 3) {
      // BEARISH DISPLACEMENT IMPULSE (Creates 1m Bearish Order Block & FVG)
      centerPrice = targetEndPrice + (intervalMinutes === 1 ? 0.60 : 0.80);
      openOffset = 0.75;
      closeOffset = -0.70;
      highWick = 0.20;
      lowWick = 0.25;
    } else if (i === count - 2) {
      // RETEST OF BEARISH SUPPLY ZONE ($3927.80 - $3928.60)
      centerPrice = targetEndPrice + (intervalMinutes === 1 ? 0.35 : 0.40);
      openOffset = -0.15;
      closeOffset = 0.12;
      highWick = intervalMinutes === 1 ? 0.65 : 0.80; // Upper wick rejection off the supply zone
      lowWick = 0.18;
    } else if (i === count - 1) {
      // TRIGGER CONFIRMATION BAR: Rejection confirmed, closing right at live market price ($3927.50)
      centerPrice = targetEndPrice;
      openOffset = 0.15;
      closeOffset = -0.15;
      highWick = 0.25;
      lowWick = 0.20;
    }

    const open = roundToTick(centerPrice + openOffset);
    const close = roundToTick(centerPrice + closeOffset);
    const high = roundToTick(Math.max(open, close) + highWick);
    const low = roundToTick(Math.min(open, close) - lowWick);
    const volume = 800 + Math.floor(Math.sin(i) * 250) + (i >= count - 4 ? 450 : 0);

    candles.push({
      timestamp,
      open,
      high,
      low,
      close,
      volume,
      isClosed: true,
    });
  }

  return candles;
}

/**
 * Initializes market state. In LIVE_GOLD_STREAM mode, returns strictly unhydrated state
 * until live real-world gold feeds respond (zero dormant or synthetic prices).
 */
export function initializeMarketState(mode: FeedMode = 'LIVE_GOLD_STREAM'): MarketDataState {
  const basePrice = CURRENT_LIVE_GOLD_BASELINE > 500 ? CURRENT_LIVE_GOLD_BASELINE : 3927.50;
  const now = Date.now();

  // In LIVE_GOLD_STREAM mode, NEVER mark pre-sync state as LIVE_VERIFIED or expose dormant synthetic setups.
  // Keep empty/unverified state until live spot candles hydrate cleanly.
  if (mode === 'LIVE_GOLD_STREAM') {
    return {
      quote: {
        symbol: 'XAUUSD',
        bid: 0,
        ask: 0,
        mid: 0,
        spread: 0,
        timestamp: 0,
        receivedAt: now,
        provider: 'Connecting to Live TradingView / XAUUSD Stream...',
        sourceType: 'UNAVAILABLE',
        dataState: 'SOURCE_UNVERIFIED',
        validationStatus: 'BLOCKED',
        isStale: true,
        ageMs: 99999,
        tickCount: 0,
      },
      m1Candles: [],
      m5Candles: [],
      m15Candles: [],
      h1Candles: [],
      feedMode: mode,
      lastUpdated: now,
      connectionStatus: 'RECONNECTING',
      activeTimeframe: '1m',
      isLiveHydrated: false,
    };
  }

  const m1Candles = generateRealisticGoldCandles(60, basePrice, 1);
  const m5Candles = generateRealisticGoldCandles(45, basePrice, 5);
  const m15Candles = generateRealisticGoldCandles(30, basePrice - 0.5, 15);
  const h1Candles = generateRealisticGoldCandles(24, basePrice - 1.0, 60);

  const lastClose = m1Candles[m1Candles.length - 1].close;
  const spread = mode === 'SIMULATED_HIGH_SPREAD' ? 1.85 : 0.22;
  const bid = roundToTick(lastClose - spread / 2);
  const ask = roundToTick(lastClose + spread / 2);

  const isStale = mode === 'SIMULATED_STALE_FEED';
  const ageMs = isStale ? 42000 : 0;

  let sourceType: DataSourceType = 'SIMULATED';
  let dataState: DataState = 'SIMULATED';
  let validationStatus: MarketQuote['validationStatus'] = 'FLAGGED';

  if (isStale) {
    sourceType = 'SIMULATED_STALE';
    dataState = 'STALE';
    validationStatus = 'STALE';
  } else if (mode === 'SIMULATED_HIGH_SPREAD') {
    sourceType = 'SIMULATED_HIGH_SPREAD';
    dataState = 'SIMULATED';
    validationStatus = 'FLAGGED';
  } else if (mode === 'HISTORICAL_OUT_OF_SAMPLE') {
    sourceType = 'HISTORICAL_BACKTEST';
    dataState = 'HISTORICAL';
    validationStatus = 'FLAGGED';
  }

  return {
    quote: {
      symbol: 'XAUUSD',
      bid,
      ask,
      mid: roundToTick((bid + ask) / 2),
      spread: roundToTick(ask - bid),
      timestamp: now - ageMs,
      receivedAt: now,
      provider: `QA Mode (${mode})`,
      sourceType,
      dataState,
      validationStatus,
      isStale,
      ageMs,
      tickCount: 1,
    },
    m1Candles,
    m5Candles,
    m15Candles,
    h1Candles,
    feedMode: mode,
    lastUpdated: now,
    connectionStatus: 'CONNECTED',
    activeTimeframe: '1m',
    isLiveHydrated: true,
  };
}

/**
 * Builds an immutable verified market data record carrying all 8 mandated audit properties:
 * SOURCE, INSTRUMENT, PRICE, TIMESTAMP, RECEIVED_AT, TIMEFRAME, DATA_STATUS, VALIDATION_STATUS
 */
export function buildVerifiedMarketDataRecord(
  quote: MarketQuote,
  timeframe: string = '1m'
): VerifiedMarketDataRecord {
  const quoteAge = Date.now() - quote.timestamp;
  let dataStatus: DataState = quote.dataState || 'SOURCE_UNVERIFIED';
  let validationStatus: VerifiedMarketDataRecord['validationStatus'] = 'PASSED';

  if (quote.isStale || quoteAge < 0 || quoteAge > 5000) {
    dataStatus = 'STALE';
    validationStatus = 'FAILED_STALE';
  } else if (quote.spread > 0.35) {
    validationStatus = 'FAILED_SPREAD';
  } else if (quote.bid <= 0 || quote.ask < quote.bid) {
    validationStatus = 'FAILED_PRECISION';
  }

  return {
    source: quote.provider,
    instrument: quote.symbol,
    price: quote.mid,
    timestamp: quote.timestamp,
    receivedAt: quote.receivedAt || Date.now(),
    timeframe,
    dataStatus,
    validationStatus,
    bid: quote.bid,
    ask: quote.ask,
    spread: quote.spread,
    tickCount: quote.tickCount,
  };
}

/**
 * Fetches real-world live candlesticks directly from API proxy or live gold market
 * Properly parses response into high-precision OHLCV candles
 */
export async function fetchLiveGoldCandles(
  interval: '1m' | '5m' | '15m' | '1h' = '1m',
  limit: number = 60, symbol='OANDA:XAUUSD'
): Promise<Candle[] | null> {
  const endpoints = [`/api/gold-klines?symbol=${encodeURIComponent(symbol)}&interval=${interval}&limit=${limit}`];

  for (const url of endpoints) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);

      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timeoutId);

      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) {
          const now = Date.now();
          const candles: Candle[] = data.map((k: any) => {
            const openTime = Number(k[0]);
            const closeTime = Number(k[6]);
            const rawOpen = parseFloat(k[1]);
            const rawHigh = parseFloat(k[2]);
            const rawLow = parseFloat(k[3]);
            const rawClose = parseFloat(k[4]);
            const rawVolume = parseFloat(k[5]);

            return {
              timestamp: openTime,
              open: roundToTick(rawOpen),
              high: roundToTick(rawHigh),
              low: roundToTick(rawLow),
              close: roundToTick(rawClose),
              volume: rawVolume,
              isClosed: now >= closeTime,
            };
          });

          return candles;
        }
      }
    } catch {
      // Continue to next endpoint if failed
    }
  }

  // Never fabricate synthetic candles when real live market feeds are unreachable
  return null;
}

/**
 * Fetches real-time quote directly from TradingView Scanner API or local server proxy
 */
export async function fetchTradingViewQuote(symbol: string = 'OANDA:XAUUSD'): Promise<TradingViewQuote | null> {
  const endpoints = [
    `/api/tradingview/quote?symbol=${encodeURIComponent(symbol)}`,
  ];

  for (const url of endpoints) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3500);
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timeoutId);

      if (res.ok) {
        const data = await res.json();
        if (data && typeof data.price === 'number' && data.price > 1000) {
          const ratingVal = data.technicalRating || 0;
          let ratingLabel: TradingViewQuote['ratingLabel'] = 'NEUTRAL';
          if (ratingVal > 0.5) ratingLabel = 'STRONG BUY';
          else if (ratingVal > 0.1) ratingLabel = 'BUY';
          else if (ratingVal < -0.5) ratingLabel = 'STRONG SELL';
          else if (ratingVal < -0.1) ratingLabel = 'SELL';

          const hasRealBidAsk =
            typeof data.bid === 'number' &&
            typeof data.ask === 'number' &&
            Number.isFinite(data.bid) &&
            Number.isFinite(data.ask) &&
            data.bid > 500 &&
            data.ask >= data.bid;
          if (!hasRealBidAsk || !data.provider || data.symbol !== symbol ||
              !Number.isFinite(data.timestamp) || data.timestamp>Date.now() || Date.now()-data.timestamp>5000) return null;
          const realBid = roundToTick(data.bid);
          const realAsk = roundToTick(data.ask);
          const realHigh24h =
            typeof data.high24h === 'number' && Number.isFinite(data.high24h) && data.high24h > 500
              ? roundToTick(data.high24h)
              : roundToTick(data.price);
          const realLow24h =
            typeof data.low24h === 'number' && Number.isFinite(data.low24h) && data.low24h > 500
              ? roundToTick(data.low24h)
              : roundToTick(data.price);

          const quote: TradingViewQuote = {
            symbol: data.symbol || symbol,
            price: roundToTick(data.price),
            bid: realBid,
            ask: realAsk,
            spread: roundToTick(realAsk - realBid),
            high24h: realHigh24h,
            low24h: realLow24h,
            changePercent: typeof data.changePercent === 'number' && Number.isFinite(data.changePercent) ? data.changePercent : 0,
            technicalRating: ratingVal,
            ratingLabel,
            timestamp: data.timestamp,
            source: data.source || 'TradingView Scanner API',
            provider: data.provider,
          };

          // Dynamically synchronize the baseline price
          updateLiveGoldBaseline(quote.price);
          return quote;
        }
      }
    } catch {}
  }

  return null;
}

/**
 * Fetches all gold symbols from TradingView / Swissquote in parallel (strictly excludes stale > 15s)
 */
export async function fetchTradingViewMultiQuotes(): Promise<Record<string, TradingViewQuote>> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch('/api/tradingview/multi-quotes', { signal: controller.signal });
    clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      return pruneStaleQuotes(data, 5000);
    }
  } catch {}
  return {};
}

/**
 * Fetches real-world live quote synchronized with TradingView and live exchange books
 */
export async function fetchLiveGoldQuote(
  currentQuote: MarketQuote,
  targetSymbol: string = 'OANDA:XAUUSD'
): Promise<Partial<MarketQuote>> {
  // 1. Try TradingView quote first for 100% chart synchronization
  const tvQuote = await fetchTradingViewQuote(targetSymbol);
  if (tvQuote && tvQuote.timestamp <= Date.now() && Date.now()-tvQuote.timestamp<=5000) {
    const liveQuote: Partial<MarketQuote> = {
      symbol: targetSymbol,
      bid: tvQuote.bid,
      ask: tvQuote.ask,
      mid: tvQuote.price,
      spread: tvQuote.spread,
      timestamp: tvQuote.timestamp,
      receivedAt: Date.now(),
      provider: tvQuote.provider,
      sourceType: 'REST_POLL',
      dataState: 'LIVE_VERIFIED',
      validationStatus: 'LIVE_VERIFIED',
      isStale: false,
      ageMs: 0,
      tickCount: currentQuote.tickCount + 1,
    };
    latestLiveQuoteCache = liveQuote;
    return liveQuote;
  }

  // 2. If we have an active sub-second WebSocket tick cached in the last 1500ms, use it directly
  if (latestLiveQuoteCache && latestLiveQuoteCache.symbol===targetSymbol && Date.now() - (latestLiveQuoteCache.timestamp || 0) < 1500) {
    return {
      ...latestLiveQuoteCache,
      ageMs: Date.now() - (latestLiveQuoteCache.timestamp || Date.now()),
      tickCount: currentQuote.tickCount + 1,
    };
  }


  // 4. Honest disconnected / stale reporting — NEVER fabricate synthetic baseline prices in live mode
  const lastValidTs = currentQuote.timestamp > 0 ? currentQuote.timestamp : 0;
  const ageMs = lastValidTs > 0 ? Date.now() - lastValidTs : 99999;
  return {
    dataState: currentQuote.mid > 500 ? 'STALE' : 'DISCONNECTED',
    validationStatus: 'BLOCKED',
    isStale: true,
    ageMs,
    provider: 'Live Market Feed Reconnecting...',
  };
}


export function connectLiveGoldWebSocket(
  onQuote: (quote: Partial<MarketQuote>) => void,
  onCandle: (candle: Candle) => void,
  onStatusChange?: (status: 'CONNECTED' | 'RECONNECTING' | 'DISCONNECTED') => void,
  onDepth?: (depth: OrderBookDepthSnapshot) => void,
  onTelemetry?: (telemetry: WsTelemetryState) => void,
  onTvMultiQuotes?: (quotes: Record<string, TradingViewQuote>) => void,
  onMt5BridgeEvent?: (payload: {
    type: 'mt5_bridge_tick' | 'mt5_bridge_status';
    status?: Mt5BridgeStatus;
    tick?: Mt5BridgeTickSnapshot | null;
    quote?: TradingViewQuote | null;
  }) => void,
  selected?:()=>string
): () => void {
  let isCleanedUp = false;
  let mt5BridgeLiveAt = 0;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let telemetryTimer: ReturnType<typeof setInterval> | null = null;
  let watchdogTimer: ReturnType<typeof setInterval> | null = null;
  let msgCountWindow = 0;
  let attemptIndex = 0;

  const telemetry: WsTelemetryState = {
    bookTickerConnected: false,
    klineConnected: false,
    depthConnected: false,
    reconnectCount: 0,
    messagesPerSec: 0,
    lastTickLatencyMs: 0,
    lastMessageAt: 0,
    connectedSince: null,
    relayMode: 'SERVER_WS_HUB',
  };

  const emitTelemetry = () => {
    if (!isCleanedUp && onTelemetry) {
      onTelemetry({ ...telemetry });
    }
  };

  telemetryTimer = setInterval(() => {
    telemetry.messagesPerSec = msgCountWindow;
    msgCountWindow = 0;
    emitTelemetry();
  }, 1000);


  const getCandidateSocketUrls = (): { url: string; mode: 'SERVER_WS_HUB' }[] => {
    const list: { url: string; mode: 'SERVER_WS_HUB' }[] = [];
    if (typeof window !== 'undefined' && window.location?.host) {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      list.push({
        url: `${proto}//${window.location.host}/ws/market-stream`,
        mode: 'SERVER_WS_HUB',
      });
    }

    return list;
  };

  function closeExistingSockets() {
    if (latestWsConnection) {
      try { latestWsConnection.close(); } catch {}
      latestWsConnection = null;
    }
    if (latestKlineWsConnection) {
      try { latestKlineWsConnection.close(); } catch {}
      latestKlineWsConnection = null;
    }
    if (latestDepthWsConnection) {
      try { latestDepthWsConnection.close(); } catch {}
      latestDepthWsConnection = null;
    }
  }

  let statusDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  let clientPingTimer: ReturnType<typeof setInterval> | null = null;
  let hasEverConnected = false;

  function emitConnected() {
    if (statusDebounceTimer) {
      clearTimeout(statusDebounceTimer);
      statusDebounceTimer = null;
    }
    hasEverConnected = true;
    onStatusChange?.('CONNECTED');
  }

  function emitReconnectingDebounced() {
    if (isCleanedUp) return;
    if (!hasEverConnected) {
      onStatusChange?.('RECONNECTING');
      return;
    }
    // Debounce transient proxy recycles (< 3.5s) so WS status never flickers ON/OFF during seamless handovers
    if (statusDebounceTimer) return;
    statusDebounceTimer = setTimeout(() => {
      statusDebounceTimer = null;
      if (!isCleanedUp && (!latestWsConnection || latestWsConnection.readyState !== WebSocket.OPEN)) {
        onStatusChange?.('RECONNECTING');
      }
    }, 3500);
  }

  function scheduleReconnect(delayMs?: number) {
    if (isCleanedUp || reconnectTimer) return;
    const backoff = delayMs ?? Math.min(3000, 350 * Math.pow(1.6, Math.min(4, attemptIndex)));
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      connect(true);
    }, backoff);
  }

  function connect(isReconnect: boolean = false) {
    if (isCleanedUp) return;
    if (isReconnect) {
      telemetry.reconnectCount++;
      emitTelemetry();
    }

    closeExistingSockets();

    const candidates = getCandidateSocketUrls();

    const chosen =
      candidates.length > 0 && attemptIndex < 5
        ? candidates[0]
        : candidates[attemptIndex % candidates.length];
    attemptIndex++;
    telemetry.relayMode = chosen.mode;

    try {
      const ws = new WebSocket(chosen.url);
      latestWsConnection = ws;

      ws.onopen = () => {
        if (isCleanedUp || latestWsConnection !== ws) return;
        if (chosen.mode === 'SERVER_WS_HUB') attemptIndex = 0;

        if (!telemetry.connectedSince) telemetry.connectedSince = Date.now();
        telemetry.lastMessageAt = Date.now();
        emitConnected();
        emitTelemetry();
        // Immediate bidirectional handshake ping
        if (chosen.mode === 'SERVER_WS_HUB') {
          try {
            ws.send(JSON.stringify({ type: 'client_ping', ts: Date.now() }));
          } catch {}
        }
      };

      ws.onmessage = (event) => {
        if (isCleanedUp) return;
        const recvTs = Date.now();
        msgCountWindow++;
        telemetry.lastMessageAt = recvTs;

        try {
          const parsed = JSON.parse(event.data);

          if (chosen.mode === 'SERVER_WS_HUB') {
            if (parsed.type === 'heartbeat' || parsed.type === 'hub_status' || parsed.type === 'pong') {
              emitConnected();

            } else if (parsed.type === 'tv_quotes' && parsed.quotes && onTvMultiQuotes) {
              emitConnected();
              const quotes=pruneStaleQuotes(parsed.quotes,5000);
              telemetry.bookTickerConnected=Object.keys(quotes).length>0;
              const active=selected?.();
              const book=active&&quotes[active];
              if(book && active!=='MT5:XAUUSD'){
                onQuote({symbol:book.symbol,provider:book.provider,timestamp:book.timestamp,
                  receivedAt:recvTs,ageMs:recvTs-book.timestamp,bid:book.bid,ask:book.ask,
                  mid:book.price,spread:book.spread,isStale:false,validationStatus:'LIVE_VERIFIED',
                  dataState:'LIVE_VERIFIED',sourceType:'REST_POLL'});
              }
              onTvMultiQuotes(quotes);
            } else if ((parsed.type === 'mt5_bridge_tick' || parsed.type === 'mt5_bridge_status') && onMt5BridgeEvent) {
              if (parsed.type === 'mt5_bridge_tick' && parsed.tick?.status === 'connected') {
                mt5BridgeLiveAt = recvTs;
              } else if (parsed.status?.connectionStatus !== 'CONNECTED') {
                mt5BridgeLiveAt = 0;
              }
              emitConnected();
              onMt5BridgeEvent({
                type: parsed.type,
                status: parsed.status,
                tick: parsed.tick,
                quote: parsed.quote,
              });
            }

          }
        } catch {}
      };

      ws.onerror = () => {
        if (isCleanedUp || latestWsConnection !== ws) return;
        emitReconnectingDebounced();
      };

      ws.onclose = () => {
        if (latestWsConnection !== ws) return;
        latestWsConnection = null;
        telemetry.bookTickerConnected = false;
        telemetry.klineConnected = false;
        telemetry.depthConnected = false;
        emitTelemetry();
        if (!isCleanedUp) {
          emitReconnectingDebounced();
          scheduleReconnect();
        }
      };
    } catch {
      if (!isCleanedUp) {
        emitReconnectingDebounced();
        scheduleReconnect(1200);
      }
    }
  }

  // Bidirectional client -> server keepalive every 10s so Cloud Run / proxy layers never idle-drop the WebSocket
  clientPingTimer = setInterval(() => {
    if (isCleanedUp) return;
    if (
      latestWsConnection &&
      latestWsConnection.readyState === WebSocket.OPEN &&
      telemetry.relayMode === 'SERVER_WS_HUB'
    ) {
      try {
        latestWsConnection.send(JSON.stringify({ type: 'client_ping', ts: Date.now() }));
      } catch {}
    }
  }, 10000);

  // Stale-stream watchdog: if no heartbeat/pong/tick arrives for > 20s, cleanly reconnect
  watchdogTimer = setInterval(() => {
    if (isCleanedUp) return;
    if (
      latestWsConnection &&
      latestWsConnection.readyState === WebSocket.OPEN &&
      telemetry.lastMessageAt > 0 &&
      Date.now() - telemetry.lastMessageAt > 20000
    ) {
      emitReconnectingDebounced();
      connect(true);
    }
  }, 4000);

  connect(false);

  return () => {
    isCleanedUp = true;
    if (reconnectTimer) clearTimeout(reconnectTimer);
    if (statusDebounceTimer) clearTimeout(statusDebounceTimer);
    if (clientPingTimer) clearInterval(clientPingTimer);
    if (telemetryTimer) clearInterval(telemetryTimer);
    if (watchdogTimer) clearInterval(watchdogTimer);
    closeExistingSockets();
    onStatusChange?.('DISCONNECTED');
  };
}


export function updateCandlesWithTick(candles: Candle[], tickPrice: number): Candle[] {
  if (candles.length === 0 || !Number.isFinite(tickPrice) || tickPrice <= 500) return candles;
  const lastExisting = candles[candles.length - 1];
  if(lastExisting.isClosed) return candles;
  // Never stretch a candle or shift historical bars on an unconfirmed >$12 basis/outlier spike
  if (Math.abs(tickPrice - lastExisting.close) > 12) {
    return candles;
  }
  const newCandles = [...candles];
  const lastIndex = newCandles.length - 1;
  const lastBar = { ...newCandles[lastIndex] };

  lastBar.high = roundToTick(Math.max(lastBar.high, tickPrice));
  lastBar.low = roundToTick(Math.min(lastBar.low, tickPrice));
  lastBar.close = roundToTick(tickPrice);

  newCandles[lastIndex] = lastBar;
  return newCandles;
}
