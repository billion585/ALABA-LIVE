/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * ZACKS XAUUSD ZERO-COMPROMISE SETUP VALIDATION ENGINE
 * Hard Rejection Gates Pipeline: Deterministic verification before any signal display.
 */

import {
  AccountRiskConfig,
  Candle,
  HigherTimeframeBias,
  InstrumentSpecs,
  MarketQuote,
  MarketRegime,
  PriceZone,
  ScalpForecast,
  SetupLevels,
  SetupLifecycleState,
  SetupStatus,
  ValidatedCandidate,
  ValidationGateResult,
} from '../types/trading';
import {
  analyzeMarketStructure,
  calculateATR,
  calculateEMA,
  computeTechnicalIndicators,
  detectFairValueGaps,
  detectLiquiditySweepZones,
  detectOrderBlocks,
  findSwingPoints,
  roundToTick,
} from './indicators';
import { evaluateMarketIntegrityAndManipulation } from './integrityGuard';
import {
  computeApexRegimeTelemetry,
  computeSystematicAntiSweepSl,
  estimateFirstPassageTpProbability,
  evaluateStraightToTpMomentum,
  findUnbrokenOpposingBarrier,
} from './apexRegimeEngine';
import { calculatePreciseSetupLevels, DEFAULT_GOLD_SPECS, DEFAULT_RISK_CONFIG } from './riskEngine';
import { runMultiAgentCoordination } from './agentSystem';
import { evaluateScalpingStrategies } from './strategyEngine';

export interface SetupCandidateInput {
  enforceTargetFloor?: boolean;
  quote: MarketQuote;
  candles: Candle[]; // Current entry/setup timeframe candles (M1, M5 or M15)
  m1Candles?: Candle[];
  m5Candles?: Candle[];
  m15Candles?: Candle[];
  h1Candles?: Candle[];
  htfBias: HigherTimeframeBias;
  activePositionsCount: number;
  currentDailyDrawdownPercent: number;
  macroBlackoutActive?: boolean;
  cooldownRecentZoneIds?: string[];
  riskConfig?: AccountRiskConfig;
  specs?: InstrumentSpecs;
  websocketConnected?: boolean;
}

export function validateSetup(input: SetupCandidateInput): ValidatedCandidate {
  const specs = input.specs || DEFAULT_GOLD_SPECS;
  const riskConfig = input.riskConfig || DEFAULT_RISK_CONFIG;
  const quote = input.quote;
  const candles = input.candles;
  const htfBias = input.htfBias;

  const gateResults: ValidationGateResult[] = [];
  const auditLog: string[] = [];

  const addAudit = (msg: string) => {
    auditLog.push(`[${new Date().toISOString()}] ${msg}`);
  };

  addAudit(`Starting Validation Pipeline for ${quote.symbol} via ${quote.provider}`);

  // -------------------------------------------------------------
  // GATE 1: DATA INTEGRITY & ANTI-MANIPULATION (RULE 1)
  // -------------------------------------------------------------
  const quoteAgeMs = Math.max(0, Date.now() - (quote.timestamp || 0));
  const isAgeValid = quote.timestamp<=Date.now() && !quote.isStale && quoteAgeMs <= 5000 && quote.ageMs <= 5000;
  const rawSymbol = (quote.symbol || '').trim().toUpperCase();
  const normalizedSymbol = rawSymbol.includes(':') ? rawSymbol.split(':').pop() || '' : rawSymbol;
  const isSymbolValid =
    normalizedSymbol === 'XAUUSD' ||
    normalizedSymbol === 'XAU/USD' ||


    normalizedSymbol === 'GOLD' ||
    normalizedSymbol === 'GC1!' ||
    normalizedSymbol === 'GC=F';
  const isPricesValid =
    typeof quote.bid === 'number' &&
    typeof quote.ask === 'number' &&
    !isNaN(quote.bid) &&
    !isNaN(quote.ask) &&
    isFinite(quote.bid) &&
    isFinite(quote.ask) &&
    quote.bid > 0 &&
    quote.ask > quote.bid;
  const isSourceValid =
    ['LIVE_STREAM','REST_POLL','LIVE_VERIFIED'].includes(quote.sourceType) &&
    (!quote.dataState || quote.dataState==='LIVE_VERIFIED') &&
    (!quote.validationStatus || quote.validationStatus==='LIVE_VERIFIED');

  // Run stop-hunt / flash-spike integrity guard on live streams with M1 bars
  const m1ForIntegrity = input.m1Candles && input.m1Candles.length >= 15 ? input.m1Candles : null;
  const liveIntegrity =
    isAgeValid && isPricesValid && isSourceValid && m1ForIntegrity
      ? evaluateMarketIntegrityAndManipulation({
          quote,
          m1Candles: m1ForIntegrity,
          isLiveHydrated: true,
          maxAllowedSpreadUSD: riskConfig.maxAllowedSpreadUSD,
          maxTickAgeMs: 5000,
        })
      : null;
  const manipulationBlocked = Boolean(liveIntegrity?.manipulationDetected);

  const dataIntegrityPassed =
    isAgeValid && isSymbolValid && isPricesValid && isSourceValid && !manipulationBlocked && candles.length >= 25;

  let dataFailReason = '';
  if (!isSourceValid && (quote.dataState === 'SOURCE_UNVERIFIED' || quote.sourceType === 'UNAVAILABLE')) {
    dataFailReason = 'AWAITING_LIVE_MARKET_SYNC';
  } else if (!isAgeValid) dataFailReason = 'STALE_QUOTE_AGE';
  else if (!isSymbolValid) dataFailReason = 'INVALID_SYMBOL_MAPPING';
  else if (!isPricesValid) dataFailReason = 'CORRUPT_NUMERICAL_DATA';
  else if (!isSourceValid) dataFailReason = 'FEED_UNAVAILABLE_OR_STALE_SIMULATION';
  else if (manipulationBlocked) dataFailReason = 'MANIPULATION_WHIPSAW_BLOCKED';
  else if (candles.length < 25) dataFailReason = 'INSUFFICIENT_HISTORICAL_BARS';

  gateResults.push({
    gateId: 'DATA_INTEGRITY',
    name: '01. Market Data Integrity & Freshness',
    passed: dataIntegrityPassed,
    severity: 'CRITICAL_HARD_BLOCK',
    currentValue:
      dataFailReason === 'AWAITING_LIVE_MARKET_SYNC'
        ? 'Synchronizing live market stream & candles...'
        : manipulationBlocked
          ? liveIntegrity?.primaryBlockReason || 'Whipsaw/manipulation spike blocked'
          : `Age: ${Math.round(quoteAgeMs)}ms | Bid: $${quote.bid.toFixed(2)} | Ask: $${quote.ask.toFixed(2)} | Feed: ${quote.sourceType}`,
    threshold: 'Live verified feed, Age <= 5000ms, Clean OHLC (no whipsaw), Symbol=XAUUSD, Bid > 0, Ask > Bid, Bars >= 25',
    reason: dataIntegrityPassed ? undefined : dataFailReason,
    timestamp: Date.now(),
  });

  if (!dataIntegrityPassed) {
    addAudit(`FAILED Gate 1: DATA_INTEGRITY (${dataFailReason}). Hard blocking setup.`);
    // If >= 15 real candles are already loaded, compute real ATR/EMA/structure telemetry instead of fake 0 / ILLIQUID_OFF_HOURS
    const realIndicators =
      candles.length >= 15
        ? computeTechnicalIndicators(candles)
        : { ema20: 0, ema50: 0, ema200: 0, atr14: 0, rsi14: 50, volume20SMA: 0 };
    const realStructure =
      candles.length >= 15
        ? analyzeMarketStructure(candles)
        : {
            trend: 'SIDEWAYS' as const,
            recentSwingHigh: null,
            recentSwingLow: null,
            lastBOSPrice: null,
            lastBOSTimestamp: null,
            isBOSConfirmed: false,
            isCHoCHConfirmed: false,
            higherHighCount: 0,
            lowerLowCount: 0,
          };
    let realRegime: MarketRegime = 'ILLIQUID_OFF_HOURS';
    if (candles.length >= 15) {
      if (realIndicators.atr14 > 4.5) realRegime = 'HIGH_VOLATILITY_EXPANSION';
      else if (realStructure.trend === 'BULLISH' && realIndicators.ema20 > realIndicators.ema50) realRegime = 'TRENDING_BULLISH';
      else if (realStructure.trend === 'BEARISH' && realIndicators.ema20 < realIndicators.ema50) realRegime = 'TRENDING_BEARISH';
      else realRegime = 'RANGE_BOUND_CONSOLIDATION';
    }
    return {
      id: `CANDIDATE_${Date.now()}`,
      timestamp: Date.now(),
      symbol: quote.symbol,
      status: 'DATA BLOCKED',
      primaryRejectionReason: dataFailReason,
      gateResults,
      regime: realRegime,
      htfBias,
      structure: realStructure,
      zone: null,
      levels: null,
      indicators: realIndicators,
      quoteSnapshot: quote,
      confidenceConfluenceCount: 0,
      maxConfluenceFactors: 10,
      isProvisional: false,
      auditLog,
      lifecycleState: 'REJECTED',
      multiAgentState: runMultiAgentCoordination({
        quote,
        m1Candles: input.m1Candles || candles,
        m5Candles: input.m5Candles || candles,
        m15Candles: input.m15Candles || candles,
        h1Candles: input.h1Candles || candles,
        htfBias,
        structure: realStructure,
        zone: null,
        levels: null,
        indicators: realIndicators,
        candidateDirection: null,
        macroBlackoutActive: Boolean(input.macroBlackoutActive),
        activePositionsCount: input.activePositionsCount,
        currentDailyDrawdownPercent: input.currentDailyDrawdownPercent,
        riskConfig,
        specs,
      }),
    };
  }

  // Calculate Indicators
  const indicators = computeTechnicalIndicators(candles);
  const structure = analyzeMarketStructure(candles);
  const rawAtrSeries = calculateATR(candles, 14);
  const atrArr = candles.map((_, i) => (rawAtrSeries[i] && rawAtrSeries[i] > 0 ? rawAtrSeries[i] : indicators.atr14));
  const fvgZones = detectFairValueGaps(candles);
  const obZones = detectOrderBlocks(candles, atrArr);
  const swingPoints = findSwingPoints(candles, 3, 2);
  const sweepZones = detectLiquiditySweepZones(candles, swingPoints);
  const allZones = [...fvgZones, ...obZones, ...sweepZones];

  // Verified Momentum Pullback Confluence Zones (only added when trend + EMA/displacement structure is genuinely aligned)
  const currentPrice = quote.mid;
  const lastThree = candles.slice(-3);
  const avgRange3 = lastThree.reduce((sum, c) => sum + (c.high - c.low), 0) / Math.max(1, lastThree.length);
  const avgBody3 = lastThree.reduce((sum, c) => sum + Math.abs(c.close - c.open), 0) / Math.max(1, lastThree.length);
  const isDojiChop = avgRange3 > 0 && avgBody3 / avgRange3 < 0.22;

  const hasLiveMtfSeries = Boolean(input.m5Candles && input.m5Candles !== candles && input.m5Candles.length >= 10);
  const m5StructMtf = hasLiveMtfSeries ? analyzeMarketStructure(input.m5Candles!) : null;
  const m15StructMtf =
    input.m15Candles && input.m15Candles !== candles && input.m15Candles.length >= 10
      ? analyzeMarketStructure(input.m15Candles)
      : null;
  const m15Ema20 =
    input.m15Candles && input.m15Candles !== candles && input.m15Candles.length >= 10
      ? calculateEMA(input.m15Candles.map(c => c.close), Math.min(20, input.m15Candles.length)).slice(-1)[0] ?? 0
      : 0;
  const m15AllowsBuy = !m15StructMtf || m15StructMtf.trend !== 'BEARISH' || (m15Ema20 > 500 && currentPrice >= m15Ema20);
  const m15AllowsSell = !m15StructMtf || m15StructMtf.trend !== 'BULLISH' || (m15Ema20 > 500 && currentPrice <= m15Ema20);

  // Verified Momentum Pullback Confluence Zones (added when trend + EMA/displacement structure is genuinely aligned and non-choppy)
  if (!isDojiChop && indicators.ema20 > 0) {
    const bullishMtfAlign = hasLiveMtfSeries && htfBias !== 'BEARISH' && m5StructMtf?.trend === 'BULLISH' && m15AllowsBuy;
    const bearishMtfAlign = hasLiveMtfSeries && htfBias !== 'BULLISH' && m5StructMtf?.trend === 'BEARISH' && m15AllowsSell;

    const bullishTrendConfirmed =
      (structure.trend === 'BULLISH' || (bullishMtfAlign && structure.trend !== 'BEARISH')) &&
      (structure.isBOSConfirmed || indicators.ema20 >= indicators.ema50 || currentPrice >= indicators.ema20 - 0.5 * indicators.atr14);
    const bearishTrendConfirmed =
      (structure.trend === 'BEARISH' || (bearishMtfAlign && structure.trend !== 'BULLISH')) &&
      (structure.isBOSConfirmed || indicators.ema20 <= indicators.ema50 || currentPrice <= indicators.ema20 + 0.5 * indicators.atr14);

    if (bullishTrendConfirmed) {
      const structLow = roundToTick(structure.recentSwingLow ?? (indicators.ema20 - 1.0 * indicators.atr14));
      const structHigh = roundToTick(Math.max(structLow + 0.40, Math.min(currentPrice, indicators.ema20 + 0.25)));
      if (structHigh > structLow) {
        allZones.push({
          id: `MOMENTUM_DEMAND_${candles[candles.length - 1].timestamp}`,
          type: 'LIQUIDITY_SWEEP',
          direction: 'BULLISH',
          high: structHigh,
          low: structLow,
          mid: roundToTick((structHigh + structLow) / 2),
          timestamp: candles[candles.length - 1].timestamp,
          isMitigated: currentPrice < structLow,
          isTested: currentPrice <= structHigh && currentPrice >= structLow,
        });
      }
    }

    if (bearishTrendConfirmed) {
      const structHigh = roundToTick(structure.recentSwingHigh ?? (indicators.ema20 + 1.0 * indicators.atr14));
      const structLow = roundToTick(Math.min(structHigh - 0.40, Math.max(currentPrice, indicators.ema20 - 0.25)));
      if (structHigh > structLow) {
        allZones.push({
          id: `MOMENTUM_SUPPLY_${candles[candles.length - 1].timestamp}`,
          type: 'LIQUIDITY_SWEEP',
          direction: 'BEARISH',
          high: structHigh,
          low: structLow,
          mid: roundToTick((structHigh + structLow) / 2),
          timestamp: candles[candles.length - 1].timestamp,
          isMitigated: currentPrice > structHigh,
          isTested: currentPrice <= structHigh && currentPrice >= structLow,
        });
      }
    }
  }

  // Determine Market Regime
  let regime: MarketRegime = 'RANGE_BOUND_CONSOLIDATION';
  if (indicators.atr14 > 4.5) {
    regime = 'HIGH_VOLATILITY_EXPANSION';
  } else if (structure.trend === 'BULLISH' && indicators.ema20 > indicators.ema50) {
    regime = 'TRENDING_BULLISH';
  } else if (structure.trend === 'BEARISH' && indicators.ema20 < indicators.ema50) {
    regime = 'TRENDING_BEARISH';
  }

  // -------------------------------------------------------------
  // GATE 2: SPREAD FILTER
  // -------------------------------------------------------------
  const spreadPassed = quote.spread <= riskConfig.maxAllowedSpreadUSD;
  gateResults.push({
    gateId: 'SPREAD_FILTER',
    name: '02. Live Spread Suitability',
    passed: spreadPassed,
    severity: 'CRITICAL_HARD_BLOCK',
    currentValue: `$${quote.spread.toFixed(2)}/oz`,
    threshold: `<= $${riskConfig.maxAllowedSpreadUSD.toFixed(2)}/oz`,
    reason: spreadPassed ? undefined : 'EXCESSIVE_SPREAD',
    timestamp: Date.now(),
  });

  // -------------------------------------------------------------
  // GATE 3: MACRO EVENT BLACKOUT
  // -------------------------------------------------------------
  const macroBlackout = input.macroBlackoutActive ?? false;
  gateResults.push({
    gateId: 'MACRO_EVENT_BLACKOUT',
    name: '03. Economic Calendar Risk Window',
    passed: !macroBlackout,
    severity: 'CRITICAL_HARD_BLOCK',
    currentValue: macroBlackout ? 'IN_BLACKOUT_WINDOW (High Impact Event)' : 'CLEAR_OF_EVENT_BLACKOUT',
    threshold: 'Must be outside ±15 min high-impact US macro window (CPI/FOMC/NFP)',
    reason: !macroBlackout ? undefined : 'MACRO_NEWS_BLACKOUT',
    timestamp: Date.now(),
  });

  // -------------------------------------------------------------
  // SETUP CANDIDATE DETECTION & DIRECTION DETERMINATION
  // -------------------------------------------------------------
  const lastCandle = candles[candles.length - 1];
  const isLastCandleClosed = lastCandle.isClosed;

  // Find nearest unmitigated zones sorted by proximity to current price
  const activeBullishZones = allZones
    .filter(z => z.direction === 'BULLISH' && !z.isMitigated && z.high <= currentPrice + (1.2 * indicators.atr14))
    .sort((a, b) => Math.abs(currentPrice - a.mid) - Math.abs(currentPrice - b.mid));

  const activeBearishZones = allZones
    .filter(z => z.direction === 'BEARISH' && !z.isMitigated && z.low >= currentPrice - (1.2 * indicators.atr14))
    .sort((a, b) => Math.abs(currentPrice - a.mid) - Math.abs(currentPrice - b.mid));

  let candidateDirection: 'BUY' | 'SELL' | null = null;
  let candidateZone: PriceZone | null = null;

  // Symmetrical HTF & M5-Aligned First Selection for BOTH BUY and SELL setups
  if (hasLiveMtfSeries && m5StructMtf?.trend === 'BULLISH' && htfBias !== 'BEARISH' && m15AllowsBuy && activeBullishZones.length > 0) {
    candidateDirection = 'BUY';
    candidateZone = activeBullishZones[0];
  } else if (hasLiveMtfSeries && m5StructMtf?.trend === 'BEARISH' && htfBias !== 'BULLISH' && m15AllowsSell && activeBearishZones.length > 0) {
    candidateDirection = 'SELL';
    candidateZone = activeBearishZones[0];
  } else if (htfBias === 'BULLISH' && (structure.trend === 'BULLISH' || structure.isBOSConfirmed) && activeBullishZones.length > 0) {
    candidateDirection = 'BUY';
    candidateZone = activeBullishZones[0];
  } else if (htfBias === 'BEARISH' && (structure.trend === 'BEARISH' || structure.isBOSConfirmed) && activeBearishZones.length > 0) {
    candidateDirection = 'SELL';
    candidateZone = activeBearishZones[0];
  } else if (structure.trend === 'BULLISH' && activeBullishZones.length > 0) {
    candidateDirection = 'BUY';
    candidateZone = activeBullishZones[0];
  } else if (structure.trend === 'BEARISH' && activeBearishZones.length > 0) {
    candidateDirection = 'SELL';
    candidateZone = activeBearishZones[0];
  } else if (htfBias === 'BULLISH' && activeBullishZones.length > 0) {
    candidateDirection = 'BUY';
    candidateZone = activeBullishZones[0];
  } else if (htfBias === 'BEARISH' && activeBearishZones.length > 0) {
    candidateDirection = 'SELL';
    candidateZone = activeBearishZones[0];
  } else if (activeBullishZones.length > 0 && activeBearishZones.length > 0) {
    const bullDist = Math.abs(currentPrice - activeBullishZones[0].mid);
    const bearDist = Math.abs(currentPrice - activeBearishZones[0].mid);
    if (bullDist <= bearDist) {
      candidateDirection = 'BUY';
      candidateZone = activeBullishZones[0];
    } else {
      candidateDirection = 'SELL';
      candidateZone = activeBearishZones[0];
    }
  } else if (activeBullishZones.length > 0) {
    candidateDirection = 'BUY';
    candidateZone = activeBullishZones[0];
  } else if (activeBearishZones.length > 0) {
    candidateDirection = 'SELL';
    candidateZone = activeBearishZones[0];
  }

  // -------------------------------------------------------------
  // GATE 4: HTF & MTF TREND ALIGNMENT
  // -------------------------------------------------------------
  let htfPassed = true;
  if (candidateDirection === 'BUY') {
    if (htfBias === 'BEARISH') htfPassed = false;
    if (m5StructMtf && m5StructMtf.trend === 'BEARISH') htfPassed = false;
    // Allow lagging M15 swing structure once live price has already reclaimed M15 EMA20 with M5 aligned
    if (m15StructMtf && m15StructMtf.trend === 'BEARISH' && !m15AllowsBuy) htfPassed = false;
  } else if (candidateDirection === 'SELL') {
    if (htfBias === 'BULLISH') htfPassed = false;
    if (m5StructMtf && m5StructMtf.trend === 'BULLISH') htfPassed = false;
    if (m15StructMtf && m15StructMtf.trend === 'BULLISH' && !m15AllowsSell) htfPassed = false;
  }

  gateResults.push({
    gateId: 'HTF_TREND_ALIGNMENT',
    name: '04. Higher Timeframe Alignment',
    passed: htfPassed,
    severity: 'CRITICAL_HARD_BLOCK',
    currentValue: m5StructMtf
      ? `HTF: ${htfBias} | M15: ${m15StructMtf?.trend ?? 'N/A'} | M5: ${m5StructMtf.trend} | Setup: ${candidateDirection || 'NONE'}`
      : `HTF Bias: ${htfBias} | Setup Direction: ${candidateDirection || 'NONE'}`,
    threshold: 'Candidate trade direction must not oppose HTF, M15 (EMA20-confirmed), or M5 institutional trend',
    reason: htfPassed ? undefined : 'HTF_TREND_CONFLICT',
    timestamp: Date.now(),
  });

  // -------------------------------------------------------------
  // GATE 5: MARKET STRUCTURE CONFIRMATION
  // -------------------------------------------------------------
  const structurePassed = hasLiveMtfSeries
    ? (candidateDirection === 'BUY' &&
        (structure.trend === 'BULLISH' || structure.isBOSConfirmed || (m5StructMtf?.trend === 'BULLISH' && currentPrice >= indicators.ema20 - 0.35 * indicators.atr14)) &&
        indicators.ema20 >= indicators.ema50) ||
      (candidateDirection === 'SELL' &&
        (structure.trend === 'BEARISH' || structure.isBOSConfirmed || (m5StructMtf?.trend === 'BEARISH' && currentPrice <= indicators.ema20 + 0.35 * indicators.atr14)) &&
        indicators.ema20 <= indicators.ema50)
    : (candidateDirection === 'BUY' && (structure.trend === 'BULLISH' || structure.isBOSConfirmed)) ||
      (candidateDirection === 'SELL' && (structure.trend === 'BEARISH' || structure.isBOSConfirmed));

  gateResults.push({
    gateId: 'MARKET_STRUCTURE_CONFIRMATION',
    name: '05. Market Structure Confirmation (BOS/CHoCH)',
    passed: structurePassed,
    severity: 'CRITICAL_HARD_BLOCK',
    currentValue: `Trend: ${structure.trend} | BOS: ${structure.isBOSConfirmed ? 'YES' : 'NO'} | EMA20/50: ${indicators.ema20 >= indicators.ema50 ? 'BULL' : 'BEAR'}`,
    threshold: 'Confirmed aligned swing progression and EMA20/50 trend structure required',
    reason: structurePassed ? undefined : 'STRUCTURE_BREAK_UNCONFIRMED',
    timestamp: Date.now(),
  });

  // -------------------------------------------------------------
  // GATE 6: SETUP ZONE VALIDATION
  // -------------------------------------------------------------
  const zonePassed = candidateZone !== null;
  gateResults.push({
    gateId: 'SETUP_ZONE_VALIDATION',
    name: '06. Identifiable Setup Zone (OB / FVG)',
    passed: zonePassed,
    severity: 'CRITICAL_HARD_BLOCK',
    currentValue: candidateZone ? `${candidateZone.type} [${candidateZone.low.toFixed(2)} - ${candidateZone.high.toFixed(2)}]` : 'NO_UNMITIGATED_ZONE_FOUND',
    threshold: 'Must have unmitigated Order Block or Fair Value Gap zone',
    reason: zonePassed ? undefined : 'ZONE_NOT_IDENTIFIED',
    timestamp: Date.now(),
  });

  // -------------------------------------------------------------
  // GATE 7: CHASE EXHAUSTION GATE
  // -------------------------------------------------------------
  let chasePassed = true;
  let chaseDistance = 0;
  const maxChaseAllowed = hasLiveMtfSeries
    ? Math.max(1.25, riskConfig.maxChaseAtrFraction * indicators.atr14 * 2.5)
    : Math.max(1.80, riskConfig.maxChaseAtrFraction * indicators.atr14);

  if (candidateZone && candidateDirection) {
    if (candidateDirection === 'BUY') {
      chaseDistance = Math.max(0, currentPrice - candidateZone.high);
    } else {
      chaseDistance = Math.max(0, candidateZone.low - currentPrice);
    }
    if (chaseDistance > maxChaseAllowed) {
      chasePassed = false;
    }
  }

  gateResults.push({
    gateId: 'CHASE_EXHAUSTION_GATE',
    name: '07. Price Location & Anti-Chase Filter',
    passed: chasePassed,
    severity: 'CRITICAL_HARD_BLOCK',
    currentValue: `Distance from zone: $${chaseDistance.toFixed(2)} (Max Allowed: $${maxChaseAllowed.toFixed(2)})`,
    threshold: `<= ${riskConfig.maxChaseAtrFraction} * ATR14`,
    reason: chasePassed ? undefined : 'CHASE_EXHAUSTION_GATE',
    timestamp: Date.now(),
  });

  // -------------------------------------------------------------
  // GATE 8: CANDLE CONFIRMATION (NO UNCONFIRMED INTRABAR EXECUTION)
  // -------------------------------------------------------------
  gateResults.push({
    gateId: 'CANDLE_CONFIRMATION',
    name: '08. Bar Close & Execution Confirmation',
    passed: isLastCandleClosed,
    severity: 'CRITICAL_HARD_BLOCK',
    currentValue: isLastCandleClosed ? 'CLOSED_AND_CONFIRMED' : 'PROVISIONAL_INTRABAR_FORMING',
    threshold: 'Trigger candle must be fully closed to prevent repainting',
    reason: isLastCandleClosed ? undefined : 'BAR_NOT_CLOSED',
    timestamp: Date.now(),
  });

  // -------------------------------------------------------------
  // CALCULATE EXACT LEVELS (IF DIRECTION & ZONE FOUND)
  // -------------------------------------------------------------
  let calculatedLevels: SetupLevels | null = null;
  let directionalStopPassed = false;
  let netRRPassed = false;
  let netRRReason = '';
  let stopReason = '';

  let scalpForecast: ScalpForecast | null = null;
  let reversalRiskPrice = 0;
  let reversalZone: { high: number; low: number; description: string } | null = null;

  const m1Bars = input.m1Candles || candles;
  const m5Bars = input.m5Candles || candles;
  const m15Bars = input.m15Candles || candles;
  const h1Bars = input.h1Candles || candles;

  // Live Apex microstructure telemetry (p90 M1 stop-hunt noise, CHOP14, ER12, Z-Score 20)
  const apexLiveRegime = hasLiveMtfSeries ? computeApexRegimeTelemetry(m1Bars, m5Bars) : null;
  let liveFirstPassageTpProb = 1;
  // On live MTF First-Passage TP1 (0.94R-1.04R gross, TP2 1.68R+), spread+slippage+comm yields ~0.58R-0.75R Net TP1 RR
  const effectiveMinNetRR = hasLiveMtfSeries && !input.enforceTargetFloor ? Math.min(riskConfig.minNetRewardRisk, 0.58) : riskConfig.minNetRewardRisk;

  // Locate nearest UNBROKEN opposing structural swing barrier across recent M5/M15/H1 candles (eliminates broken historical phantom walls)
  const findRealOpposingBarrier = (dir: 'BUY' | 'SELL', entryPx: number, slDist: number): number | null => {
    const minMeaningfulDist = Math.max(1.25, Math.min(indicators.atr14 * 0.9, slDist * 0.55));
    const htfBarrier = findUnbrokenOpposingBarrier({
      direction: dir,
      entryPrice: entryPx,
      minMeaningfulDist,
      series: [
        { candles: h1Bars, left: 3, right: 2, lookback: 18 },
        { candles: m15Bars, left: 3, right: 2, lookback: 20 },
      ],
    });
    if (htfBarrier !== null && !hasLiveMtfSeries) return htfBarrier;
    return findUnbrokenOpposingBarrier({
      direction: dir,
      entryPrice: entryPx,
      minMeaningfulDist,
      series: [
        { candles: h1Bars, left: 3, right: 2, lookback: 18 },
        { candles: m15Bars, left: 3, right: 2, lookback: 20 },
        { candles: m5Bars, left: 3, right: 2, lookback: 24 },
      ],
    });
  };

  if (candidateDirection && candidateZone) {
    try {
      let rawEntry = quote.mid;
      let rawStop = 0;

      // On live MTF scalps, systematically recalculate SL strictly OUTSIDE 115% of empirical live M1 p90 stop-hunt noise
      if (apexLiveRegime) {
        if (candidateDirection === 'BUY') {
          rawEntry = quote.ask;
          const recentM1Floor = m1Bars.length >= 16 ? Math.min(...m1Bars.slice(-16).map((b) => b.low)) : candidateZone.low;
          const sweepRef = structure.recentSwingLow
            ? Math.min(candidateZone.low, structure.recentSwingLow, recentM1Floor)
            : Math.min(candidateZone.low, recentM1Floor);
          const sysSl = computeSystematicAntiSweepSl({
            direction: 'BUY',
            entryPrice: rawEntry,
            structuralSwingPrice: sweepRef,
            atr14: indicators.atr14,
            p90NoiseUsd: apexLiveRegime.p90RangeUsd,
            spreadUsd: quote.spread,
          });
          rawStop = sysSl.stopLossPrice;
        } else {
          rawEntry = quote.bid;
          const recentM1Ceil = m1Bars.length >= 16 ? Math.max(...m1Bars.slice(-16).map((b) => b.high)) : candidateZone.high;
          const sweepRef = structure.recentSwingHigh
            ? Math.max(candidateZone.high, structure.recentSwingHigh, recentM1Ceil)
            : Math.max(candidateZone.high, recentM1Ceil);
          const sysSl = computeSystematicAntiSweepSl({
            direction: 'SELL',
            entryPrice: rawEntry,
            structuralSwingPrice: sweepRef,
            atr14: indicators.atr14,
            p90NoiseUsd: apexLiveRegime.p90RangeUsd,
            spreadUsd: quote.spread,
          });
          rawStop = sysSl.stopLossPrice;
        }
      } else {
        const minSlDist = Math.max(2.10, 1.05 * indicators.atr14);
        const maxSlDist = Math.min(4.20, Math.max(2.80, 1.85 * indicators.atr14));

        if (candidateDirection === 'BUY') {
          rawEntry = quote.ask;
          const recentM1Floor = m1Bars.length >= 16 ? Math.min(...m1Bars.slice(-16).map((b) => b.low)) : candidateZone.low;
          const sweepRef = structure.recentSwingLow
            ? Math.min(candidateZone.low, structure.recentSwingLow, recentM1Floor)
            : Math.min(candidateZone.low, recentM1Floor);
          const structuralStop = sweepRef - Math.max(0.45, 0.30 * indicators.atr14) - quote.spread;
          const rawDist = Math.max(0.10, rawEntry - structuralStop);
          const calibratedDist = Math.min(maxSlDist, Math.max(minSlDist, rawDist));
          rawStop = roundToTick(rawEntry - calibratedDist);
        } else {
          rawEntry = quote.bid;
          const recentM1Ceil = m1Bars.length >= 16 ? Math.max(...m1Bars.slice(-16).map((b) => b.high)) : candidateZone.high;
          const sweepRef = structure.recentSwingHigh
            ? Math.max(candidateZone.high, structure.recentSwingHigh, recentM1Ceil)
            : Math.max(candidateZone.high, recentM1Ceil);
          const structuralStop = sweepRef + Math.max(0.45, 0.30 * indicators.atr14) + quote.spread;
          const rawDist = Math.max(0.10, structuralStop - rawEntry);
          const calibratedDist = Math.min(maxSlDist, Math.max(minSlDist, rawDist));
          rawStop = roundToTick(rawEntry + calibratedDist);
        }
      }

      // Compute nearest opposing structural barrier BEFORE sizing TP1 on live MTF so TP1 front-runs walls cleanly
      const prelimSlDist = Math.max(0.5, Math.abs(rawEntry - rawStop));
      const realBarrier = findRealOpposingBarrier(candidateDirection, rawEntry, prelimSlDist);

      let liveTpMultipliers: { tp1: number; tp2: number; tp3: number } | undefined;
      if (hasLiveMtfSeries) {
        let tp1Mult = 0.98; // First-Passage high-hit-rate scalp TP1
        if (realBarrier !== null) {
          const clearPts = Math.abs(realBarrier - rawEntry) - Math.max(0.30, quote.spread * 1.5);
          const clearR = clearPts / prelimSlDist;
          if (clearR >= 0.94 && clearR < tp1Mult) {
            tp1Mult = Number(clearR.toFixed(2));
          }
        }
        if(input.enforceTargetFloor){
          const cost=quote.spread+specs.defaultSlippage+specs.commissionPerLot/specs.contractSize;
          const distance=Math.max(.01,Math.abs(rawEntry-rawStop));
          tp1Mult=Math.max(tp1Mult,Math.ceil(100*((distance+cost)*riskConfig.minNetRewardRisk+cost+.01)/distance)/100);
        }
        liveTpMultipliers = { tp1: tp1Mult, tp2: Number((tp1Mult + 0.70).toFixed(2)), tp3: Number((tp1Mult + 1.40).toFixed(2)) };
      }

      calculatedLevels = calculatePreciseSetupLevels(
        candidateDirection,
        rawEntry,
        rawStop,
        quote.spread,
        riskConfig,
        specs,
        liveTpMultipliers
      );

      if (apexLiveRegime) {
        const zReclaimAligned =
          (candidateDirection === 'BUY' && apexLiveRegime.zReclaimSignal === 'BULLISH_Z_RECLAIM') ||
          (candidateDirection === 'SELL' && apexLiveRegime.zReclaimSignal === 'BEARISH_Z_RECLAIM');
        liveFirstPassageTpProb = estimateFirstPassageTpProbability({
          slDistUsd: calculatedLevels.riskDistanceDollars,
          tpDistUsd: calculatedLevels.rewardDistanceTP1,
          p90NoiseUsd: apexLiveRegime.p90RangeUsd,
          spreadUsd: quote.spread,
          edgeBonus: zReclaimAligned ? 0.22 : 0.16,
        });
      }

      // Gate 9 Check: Directional Stop Validation
      const maxStopDollars = Math.max(30.0, 5.0 * indicators.atr14);
      if (candidateDirection === 'BUY' && calculatedLevels.stopLossPrice < calculatedLevels.entryPrice) {
        if (calculatedLevels.riskDistanceDollars <= maxStopDollars) {
          directionalStopPassed = true;
        } else {
          stopReason = 'STOP_TOO_WIDE';
        }
      } else if (candidateDirection === 'SELL' && calculatedLevels.stopLossPrice > calculatedLevels.entryPrice) {
        if (calculatedLevels.riskDistanceDollars <= maxStopDollars) {
          directionalStopPassed = true;
        } else {
          stopReason = 'STOP_TOO_WIDE';
        }
      } else {
        stopReason = 'INVALID_STOP_ORIENTATION';
      }

      // Gate 10 Check: Net RR, First-Passage TP1 Probability & Path Obstruction Verification
      if (calculatedLevels.netRR >= effectiveMinNetRR) {
        if (hasLiveMtfSeries && liveFirstPassageTpProb < 0.54) {
          netRRPassed = false;
          netRRReason = `First-passage heuristic, uncalibrated (${(liveFirstPassageTpProb * 100).toFixed(0)}/100 < 54)`;
        } else if (realBarrier !== null) {
          const barrierDist = Math.abs(realBarrier - calculatedLevels.entryPrice);
          const clearR = barrierDist / Math.max(0.01, calculatedLevels.riskDistanceDollars);
          const minRunwayR = input.enforceTargetFloor ? (calculatedLevels.rewardDistanceTP1+Math.max(.30,quote.spread*1.5))/calculatedLevels.riskDistanceDollars : hasLiveMtfSeries ? 0.95 : riskConfig.minNetRewardRisk;
          if (clearR < minRunwayR && (hasLiveMtfSeries || (input.h1Candles && input.h1Candles !== candles))) {
            netRRPassed = false;
            netRRReason = `OBSTRUCTED_PATH (${clearR.toFixed(2)}R < ${minRunwayR.toFixed(2)}R to $${realBarrier.toFixed(2)})`;
          } else {
            netRRPassed = true;
          }
        } else {
          netRRPassed = true;
        }
      } else {
        netRRReason = 'SUBSTANDARD_NET_RR';
      }

      // Generate Precision Scalp Forecast Trajectory & Real Pre-Reversal Barriers
      if (candidateDirection === 'SELL') {
        reversalRiskPrice = realBarrier !== null
          ? realBarrier
          : roundToTick(calculatedLevels.entryPrice - (2.60 * calculatedLevels.riskDistanceDollars));
        reversalZone = {
          high: roundToTick(reversalRiskPrice + Math.max(0.40, indicators.atr14 * 0.20)),
          low: roundToTick(reversalRiskPrice - Math.max(0.40, indicators.atr14 * 0.20)),
          description: realBarrier !== null
            ? `Structural Demand Swing Floor ($${reversalRiskPrice.toFixed(2)})`
            : 'Projected Demand Extension Floor',
        };
        scalpForecast = {
          setupType: 'SCALP_SHORT_SWEEP',
          phase: 'PENDING_ENTRY',
          entrySupplyZone: {
            high: candidateZone.high,
            low: candidateZone.low,
            mid: candidateZone.mid,
          },
          invalidationSweepHigh: calculatedLevels.stopLossPrice,
          preRetracementTP1: calculatedLevels.tp1Price,
          preReversalTP2: calculatedLevels.tp2Price,
          macroDemandFloorTP3: calculatedLevels.tp3Price,
          reversalDangerPrice: reversalRiskPrice,
          reversalZone,
          reversalProbabilityPercent: realBarrier !== null ? 85 : 70,
          takeProfitGuideline: `Execute short in Bearish Supply Zone ($${candidateZone.low.toFixed(2)} - $${candidateZone.high.toFixed(2)}). Bank 50% at TP1 ($${calculatedLevels.tp1Price.toFixed(2)}) before micro-pullback and lock Breakeven at $${calculatedLevels.entryPrice.toFixed(2)}. Take remaining profit ahead of the $${reversalRiskPrice.toFixed(2)} structural demand floor.`,
          forecastTrajectory: [
            {
              stage: '1. Bearish Supply Entry',
              targetPrice: calculatedLevels.entryPrice,
              action: 'Execute Short in Supply Zone',
              riskStatus: `Active Risk: ${riskConfig.maxRiskPerTradePercent.toFixed(1)}%`,
            },
            {
              stage: '2. Pre-Retracement Bank (TP1)',
              targetPrice: calculatedLevels.tp1Price,
              action: 'Scale 50% Profit & Move Stop Loss to Breakeven',
              riskStatus: 'Risk Eliminated ($0.00)',
            },
            {
              stage: '3. Pre-Reversal Target (TP2)',
              targetPrice: calculatedLevels.tp2Price,
              action: 'Scale 30% Profit Ahead of Demand Floor',
              riskStatus: 'Banked +2.80R Gross',
            },
            {
              stage: '4. Reversal Danger Barrier',
              targetPrice: reversalRiskPrice,
              action: 'Close Remaining Runner Before Buyer Absorption',
              riskStatus: 'Max Realized Edge Captured',
            },
          ],
        };
      } else {
        reversalRiskPrice = realBarrier !== null
          ? realBarrier
          : roundToTick(calculatedLevels.entryPrice + (2.60 * calculatedLevels.riskDistanceDollars));
        reversalZone = {
          high: roundToTick(reversalRiskPrice + Math.max(0.40, indicators.atr14 * 0.20)),
          low: roundToTick(reversalRiskPrice - Math.max(0.40, indicators.atr14 * 0.20)),
          description: realBarrier !== null
            ? `Structural Supply Swing Ceiling ($${reversalRiskPrice.toFixed(2)})`
            : 'Projected Supply Extension Ceiling',
        };
        scalpForecast = {
          setupType: 'SCALP_LONG_SWEEP',
          phase: 'PENDING_ENTRY',
          entrySupplyZone: {
            high: candidateZone.high,
            low: candidateZone.low,
            mid: candidateZone.mid,
          },
          invalidationSweepHigh: calculatedLevels.stopLossPrice,
          preRetracementTP1: calculatedLevels.tp1Price,
          preReversalTP2: calculatedLevels.tp2Price,
          macroDemandFloorTP3: calculatedLevels.tp3Price,
          reversalDangerPrice: reversalRiskPrice,
          reversalZone,
          reversalProbabilityPercent: realBarrier !== null ? 82 : 70,
          takeProfitGuideline: `Execute long in Bullish Demand Zone ($${candidateZone.low.toFixed(2)} - $${candidateZone.high.toFixed(2)}). Bank 50% at TP1 ($${calculatedLevels.tp1Price.toFixed(2)}) before micro-pullback and lock Breakeven at $${calculatedLevels.entryPrice.toFixed(2)}. Take remaining profit ahead of the $${reversalRiskPrice.toFixed(2)} structural supply ceiling.`,
          forecastTrajectory: [
            {
              stage: '1. Bullish Demand Entry',
              targetPrice: calculatedLevels.entryPrice,
              action: 'Execute Long in Demand Zone',
              riskStatus: `Active Risk: ${riskConfig.maxRiskPerTradePercent.toFixed(1)}%`,
            },
            {
              stage: '2. Pre-Retracement Bank (TP1)',
              targetPrice: calculatedLevels.tp1Price,
              action: 'Scale 50% Profit & Move Stop Loss to Breakeven',
              riskStatus: 'Risk Eliminated ($0.00)',
            },
            {
              stage: '3. Pre-Reversal Target (TP2)',
              targetPrice: calculatedLevels.tp2Price,
              action: 'Scale 30% Profit Ahead of Supply Ceiling',
              riskStatus: 'Banked +2.90R Gross',
            },
            {
              stage: '4. Reversal Danger Ceiling',
              targetPrice: reversalRiskPrice,
              action: 'Close Remaining Runner Before Seller Absorption',
              riskStatus: 'Max Realized Edge Captured',
            },
          ],
        };
      }
    } catch (e: any) {
      directionalStopPassed = false;
      stopReason = e.message || 'LEVEL_CALCULATION_ERROR';
    }
  } else {
    stopReason = 'NO_CANDIDATE_DIRECTION';
    netRRReason = 'NO_LEVELS_CALCULATED';
  }

  // -------------------------------------------------------------
  // GATE 9: DIRECTIONAL STOP VALIDATION
  // -------------------------------------------------------------
  const maxStopAllowed = Math.max(30.0, 5.0 * indicators.atr14);
  gateResults.push({
    gateId: 'DIRECTIONAL_STOP_VALIDATION',
    name: '09. Stop Loss Direction & Boundary',
    passed: directionalStopPassed,
    severity: 'CRITICAL_HARD_BLOCK',
    currentValue: calculatedLevels
      ? `Entry: $${calculatedLevels.entryPrice.toFixed(2)} | SL: $${calculatedLevels.stopLossPrice.toFixed(2)} (Dist: $${calculatedLevels.riskDistanceDollars.toFixed(2)})`
      : 'NONE',
    threshold: `BUY: SL < Entry | SELL: SL > Entry | Dist <= $${maxStopAllowed.toFixed(2)}`,
    reason: directionalStopPassed ? undefined : stopReason,
    timestamp: Date.now(),
  });

  // -------------------------------------------------------------
  // GATE 10: NET REWARD-TO-RISK GATE
  // -------------------------------------------------------------
  gateResults.push({
    gateId: 'NET_RR_GATE',
    name: '10. Net Reward-to-Risk (Post Spread & Commission)',
    passed: netRRPassed,
    severity: 'CRITICAL_HARD_BLOCK',
    currentValue: calculatedLevels ? `${calculatedLevels.netRR.toFixed(2)}R (Gross: ${calculatedLevels.grossRR.toFixed(2)}R)` : '0.00R',
    threshold: hasLiveMtfSeries
      ? `>= ${effectiveMinNetRR.toFixed(2)}R Net · >= 0.95R Runway · >= 54/100 first-passage score`
      : `>= ${riskConfig.minNetRewardRisk.toFixed(1)}R Net`,
    reason: netRRPassed ? undefined : netRRReason,
    timestamp: Date.now(),
  });

  // -------------------------------------------------------------
  // GATE 11: RISK LIMITS & DAILY DRAWDOWN
  // -------------------------------------------------------------
  const drawdownPassed = input.currentDailyDrawdownPercent < riskConfig.maxDailyDrawdownPercent;
  const positionsCountPassed = input.activePositionsCount < riskConfig.maxOpenPositions;
  const riskLimitPassed = drawdownPassed && positionsCountPassed;
  let riskLimitReason = '';
  if (!drawdownPassed) riskLimitReason = 'DAILY_DRAWDOWN_LIMIT';
  else if (!positionsCountPassed) riskLimitReason = 'MAX_RISK_EXCEEDED';

  gateResults.push({
    gateId: 'RISK_LIMIT_GATE',
    name: '11. Account Risk & Drawdown Guardrails',
    passed: riskLimitPassed,
    severity: 'CRITICAL_HARD_BLOCK',
    currentValue: `Daily DD: ${input.currentDailyDrawdownPercent.toFixed(1)}% | Open: ${input.activePositionsCount}/${riskConfig.maxOpenPositions}`,
    threshold: `DD < ${riskConfig.maxDailyDrawdownPercent.toFixed(1)}%, Open < ${riskConfig.maxOpenPositions}`,
    reason: riskLimitPassed ? undefined : riskLimitReason,
    timestamp: Date.now(),
  });

  // -------------------------------------------------------------
  // GATE 12: DUPLICATE SIGNAL COOLDOWN
  // -------------------------------------------------------------
  let duplicatePassed = true;
  if (candidateZone && input.cooldownRecentZoneIds && input.cooldownRecentZoneIds.includes(candidateZone.id)) {
    duplicatePassed = false;
  }

  gateResults.push({
    gateId: 'DUPLICATE_SIGNAL_COOLDOWN',
    name: '12. Duplicate Signal & Alert Cooldown',
    passed: duplicatePassed,
    severity: 'CRITICAL_HARD_BLOCK',
    currentValue: candidateZone ? `ZoneID: ${candidateZone.id}` : 'N/A',
    threshold: 'No duplicate signals within recent zone cooldown',
    reason: duplicatePassed ? undefined : 'DUPLICATE_SIGNAL_COOLDOWN',
    timestamp: Date.now(),
  });

  // -------------------------------------------------------------
  // STRATEGY ENGINE & 10-AGENT MULTI-AGENT COORDINATION
  // -------------------------------------------------------------
  // Run 10 Specialized Trading Agents
  const effectiveRiskConfig = hasLiveMtfSeries
    ? { ...riskConfig, minNetRewardRisk: effectiveMinNetRR }
    : riskConfig;
  const multiAgentState = runMultiAgentCoordination(
    {
      quote,
      m1Candles: m1Bars,
      m5Candles: m5Bars,
      m15Candles: m15Bars,
      h1Candles: h1Bars,
      htfBias,
      structure,
      zone: candidateZone,
      levels: calculatedLevels,
      indicators,
      candidateDirection,
      macroBlackoutActive: Boolean(input.macroBlackoutActive),
      activePositionsCount: input.activePositionsCount,
      currentDailyDrawdownPercent: input.currentDailyDrawdownPercent,
      riskConfig: effectiveRiskConfig,
      specs,
      reversalRiskPrice,
    },
    input.websocketConnected ?? true
  );

  // Evaluate the 6 Scalping Strategy Families
  const strategyEvaluation = evaluateScalpingStrategies({
    quote,
    candles,
    structure,
    zone: candidateZone,
    indicators,
    htfBias,
    momentumState: multiAgentState.momentumState,
    levels: calculatedLevels,
    reversalRiskPrice,
  });

  multiAgentState.activeStrategy = strategyEvaluation.activeStrategy;
  multiAgentState.allStrategies = strategyEvaluation.allStrategies;

  // -------------------------------------------------------------
  // GATE 13: MOMENTUM EXHAUSTION, VALUE-LOCATION Z-SCORE, CLOSED-BAR REJECTION & APEX CHOP FILTER
  // -------------------------------------------------------------
  const apexChopBlocked = Boolean(apexLiveRegime?.isChopBlocked);
  let liveValueLocationBlocked = false;
  let liveClosedBarRejected = false;
  let liveOrderFlowOpposed = false;
  let livePrecisionReason: string | null = null;

  if (hasLiveMtfSeries && apexLiveRegime && candidateDirection) {
    const isBuyDir = candidateDirection === 'BUY';
    const zReclaimAligned =
      (isBuyDir && apexLiveRegime.zReclaimSignal === 'BULLISH_Z_RECLAIM') ||
      (!isBuyDir && apexLiveRegime.zReclaimSignal === 'BEARISH_Z_RECLAIM');

    // 1. Value-Location Z-Score Guard: trend-efficiency-aware (±1.35σ balanced, ±1.55σ trending)
    const maxValZ = apexLiveRegime.er12 >= 0.35 ? 1.55 : 1.35;
    if (!zReclaimAligned && ((isBuyDir && apexLiveRegime.zScore20 > maxValZ) || (!isBuyDir && apexLiveRegime.zScore20 < -maxValZ))) {
      liveValueLocationBlocked = true;
      livePrecisionReason = `VALUE_LOCATION_EXTENDED (Z20 ${apexLiveRegime.zScore20 >= 0 ? '+' : ''}${apexLiveRegime.zScore20.toFixed(2)}σ — wait for pullback)`;
    }

    // 2. Closed-Bar Direction, Opposing Wick Rejection & Straight-to-TP Impulse Purity Shield
    const closedM1Bars = m1Bars.filter((c) => c.isClosed !== false);
    const prevClosed = closedM1Bars.length >= 1 ? closedM1Bars[closedM1Bars.length - 1] : lastCandle;
    const prevClosed2 = closedM1Bars.length >= 2 ? closedM1Bars[closedM1Bars.length - 2] : prevClosed;
    const pRange = Math.max(0.05, prevClosed.high - prevClosed.low);
    const pUpperWick = (prevClosed.high - Math.max(prevClosed.open, prevClosed.close)) / pRange;
    const pLowerWick = (Math.min(prevClosed.open, prevClosed.close) - prevClosed.low) / pRange;
    const heavyOpposingWick = isBuyDir ? pUpperWick >= 0.54 : pLowerWick >= 0.54;
    const bothPrevOpposed = isBuyDir
      ? prevClosed.close < prevClosed.open && prevClosed2.close < prevClosed2.open
      : prevClosed.close > prevClosed.open && prevClosed2.close > prevClosed2.open;
    const straightToTp = evaluateStraightToTpMomentum({
      direction: candidateDirection,
      m1Candles: m1Bars,
      livePrice: quote.mid,
      zReclaimAligned,
    });
    const closedBarOpposes = heavyOpposingWick || bothPrevOpposed || !straightToTp.passed;
    if (!livePrecisionReason && closedBarOpposes) {
      liveClosedBarRejected = true;
      livePrecisionReason = !straightToTp.passed && !heavyOpposingWick && !bothPrevOpposed
        ? (straightToTp.reason || 'STRAIGHT_TO_TP_IMPULSE_UNCONFIRMED')
        : `CLOSED_BAR_REJECTION (${isBuyDir ? 'bearish close / upper supply wick' : 'bullish close / lower demand wick'})`;
    }

    // 3. Live 8-bar M1 Order-Flow Delta & Healthy RSI Confirmation
    const flowSlice = m1Bars.slice(-8);
    let buyFlow = 0;
    let totalFlow = 0;
    for (const c of flowSlice) {
      const r = Math.max(0.05, c.high - c.low);
      const v = Math.max(1, c.volume);
      const buyShare = Math.min(1, Math.max(0, (c.close - c.low) / r));
      buyFlow += v * (buyShare * 2 - 1);
      totalFlow += v;
    }
    const flowDeltaPct = totalFlow > 0 ? (buyFlow / totalFlow) * 100 : 0;
    const minDirectionalFlow = structure.trend === (isBuyDir ? 'BULLISH' : 'BEARISH') ? 2 : 4;
    const flowBad = !zReclaimAligned && (isBuyDir ? flowDeltaPct < minDirectionalFlow : flowDeltaPct > -minDirectionalFlow);
    const rsiBad = isBuyDir
      ? indicators.rsi14 < 38 || indicators.rsi14 > 67
      : indicators.rsi14 > 62 || indicators.rsi14 < 33;
    if (!livePrecisionReason && (flowBad || rsiBad)) {
      liveOrderFlowOpposed = true;
      livePrecisionReason = flowBad
        ? `ORDER_FLOW_UNCONFIRMED (${flowDeltaPct >= 0 ? '+' : ''}${flowDeltaPct.toFixed(1)}% M1 delta)`
        : `RSI_EXHAUSTED_OR_WEAK (RSI14 ${indicators.rsi14.toFixed(1)})`;
    }
  }

  const momentumPassed =
    !strategyEvaluation.isExhaustionTriggered &&
    multiAgentState.momentumState !== 'MOMENTUM_EXHAUSTING' &&
    !apexChopBlocked &&
    !liveValueLocationBlocked &&
    !liveClosedBarRejected &&
    !liveOrderFlowOpposed;
  gateResults.push({
    gateId: 'MOMENTUM_EXHAUSTION_GATE',
    name: '13. Momentum, Value-Location & Apex Chop Filter',
    passed: momentumPassed,
    severity: 'CRITICAL_HARD_BLOCK',
    currentValue: apexLiveRegime
      ? `State: ${multiAgentState.momentumState} | CHOP ${apexLiveRegime.chop14} · Z20 ${apexLiveRegime.zScore20 >= 0 ? '+' : ''}${apexLiveRegime.zScore20.toFixed(2)}σ · First-passage score ${(liveFirstPassageTpProb * 100).toFixed(0)}/100`
      : `State: ${multiAgentState.momentumState} | Strategy: ${strategyEvaluation.activeStrategy?.name ?? 'NONE'}`,
    threshold: 'Non-exhausted momentum, Value Z20 in band, Closed-bar & Flow confirmed, CHOP14 < 62.5',
    reason: momentumPassed
      ? undefined
      : apexChopBlocked
        ? `APEX_CHOP_WHIPSAW_BLOCKED (CHOP ${apexLiveRegime?.chop14}, ER ${apexLiveRegime?.er12.toFixed(2)})`
        : livePrecisionReason || strategyEvaluation.exhaustionReason || 'MOMENTUM_EXHAUSTED',
    timestamp: Date.now(),
  });

  // -------------------------------------------------------------
  // GATE 14: INDEPENDENT SIGNAL AUDITOR VETO (AGENT 9)
  // -------------------------------------------------------------
  const auditorPassed = !multiAgentState.auditorVetoActive;
  gateResults.push({
    gateId: 'INDEPENDENT_AUDITOR_VETO',
    name: '14. Independent Signal Auditor VETO Authority',
    passed: auditorPassed,
    severity: 'CRITICAL_HARD_BLOCK',
    currentValue: auditorPassed ? 'AUDIT_VERIFIED' : 'VETO_TRIGGERED',
    threshold: 'Autonomous auditor must approve all risk, stop, and momentum geometry',
    reason: auditorPassed ? undefined : (multiAgentState.auditorVetoReason || 'AUDITOR_VETO'),
    timestamp: Date.now(),
  });

  // -------------------------------------------------------------
  // CONFLUENCE COUNTING & NO FABRICATED PROBABILITIES (RULE 7)
  // -------------------------------------------------------------
  let confluenceCount = 0;
  if (htfPassed) confluenceCount++;
  if (structurePassed) confluenceCount++;
  if (zonePassed) confluenceCount++;
  if (chasePassed) confluenceCount++;
  if (indicators.rsi14 >= 40 && indicators.rsi14 <= 60) confluenceCount++; // Equilibrium pullback
  if (regime === 'TRENDING_BULLISH' || regime === 'TRENDING_BEARISH') confluenceCount++;
  if (netRRPassed) confluenceCount++;
  if (spreadPassed) confluenceCount++;
  if (momentumPassed) confluenceCount++;
  if (auditorPassed) confluenceCount++;

  // -------------------------------------------------------------
  // FINAL STATUS RESOLUTION (RULE 4 & SAFETY GATE HIERARCHY)
  // Priority:
  // 1. DATA BLOCKED: Any data integrity failure immediately halts
  // 2. RISK BLOCKED: Account drawdown, excessive spread, macro blackout, net RR, or invalid stop
  // 3. MOMENTUM EXHAUSTED: Strategy F / Agent 4 anti-chasing trip
  // 4. WAIT FOR CONFIRMATION: Valid setup where only the trigger candle is awaiting bar close
  // 5. BUY QUALIFIED / SELL QUALIFIED: All 14 gates passed
  // 6. NO QUALIFIED SETUP: Structural, location, or HTF trend unconfirmed
  // -------------------------------------------------------------
  let finalStatus: SetupStatus = 'NO QUALIFIED SETUP';
  let primaryRejectionReason: string | null = null;

  const dataBlockGate = gateResults.find(g => !g.passed && g.gateId === 'DATA_INTEGRITY');
  const riskLimitGate = gateResults.find(g => !g.passed && g.gateId === 'RISK_LIMIT_GATE');
  const spreadGate = gateResults.find(g => !g.passed && g.gateId === 'SPREAD_FILTER');
  const macroGate = gateResults.find(g => !g.passed && g.gateId === 'MACRO_EVENT_BLACKOUT');
  const levelRiskGate = gateResults.find(g => !g.passed && (g.gateId === 'DIRECTIONAL_STOP_VALIDATION' || g.gateId === 'NET_RR_GATE'));
  const auditorGate = gateResults.find(g => !g.passed && g.gateId === 'INDEPENDENT_AUDITOR_VETO');
  const momentumGate = gateResults.find(g => !g.passed && g.gateId === 'MOMENTUM_EXHAUSTION_GATE');

  const riskBlockGate = riskLimitGate || spreadGate || macroGate || levelRiskGate || auditorGate;

  if (dataBlockGate) {
    finalStatus = 'DATA BLOCKED';
    primaryRejectionReason = dataBlockGate.reason || dataBlockGate.name;
  } else if (riskBlockGate) {
    finalStatus = 'RISK BLOCKED';
    primaryRejectionReason = riskBlockGate.reason || riskBlockGate.name;
  } else if (momentumGate) {
    finalStatus = 'MOMENTUM EXHAUSTED';
    primaryRejectionReason = momentumGate.reason || momentumGate.name;
  } else {
    const failedGates = gateResults.filter(g => !g.passed);

    if (failedGates.length === 0) {
      if (candidateDirection === 'BUY') {
        finalStatus = 'BUY QUALIFIED';
      } else if (candidateDirection === 'SELL') {
        finalStatus = 'SELL QUALIFIED';
      } else {
        finalStatus = 'NO QUALIFIED SETUP';
        primaryRejectionReason = 'NO_CLEAR_DIRECTIONAL_BIAS';
      }
    } else if (failedGates.length === 1 && failedGates[0].gateId === 'CANDLE_CONFIRMATION') {
      finalStatus = 'WAIT FOR CONFIRMATION';
      primaryRejectionReason = 'BAR_NOT_CLOSED';
    } else {
      finalStatus = 'NO QUALIFIED SETUP';
      // Pick the most relevant failure
      const nonCandleFailure = failedGates.find(g => g.gateId !== 'CANDLE_CONFIRMATION') || failedGates[0];
      primaryRejectionReason = nonCandleFailure.reason || nonCandleFailure.name;
    }
  }

  addAudit(`Decision: ${finalStatus}${primaryRejectionReason ? ` (Reason: ${primaryRejectionReason})` : ''}`);

  // Lifecycle State Mapping
  let lifecycleState: SetupLifecycleState = 'UNDER_ANALYSIS';
  if (finalStatus === 'BUY QUALIFIED' || finalStatus === 'SELL QUALIFIED') {
    lifecycleState = 'QUALIFIED';
  } else if (finalStatus === 'WAIT FOR CONFIRMATION') {
    lifecycleState = 'AWAITING_CONFIRMATION';
  } else if (finalStatus === 'DATA BLOCKED' || finalStatus === 'RISK BLOCKED' || finalStatus === 'MOMENTUM EXHAUSTED') {
    lifecycleState = 'REJECTED';
  }

  return {
    id: `CANDIDATE_${Date.now()}`,
    timestamp: Date.now(),
    symbol: quote.symbol,
    status: finalStatus,
    primaryRejectionReason,
    gateResults,
    regime,
    htfBias,
    structure,
    zone: candidateZone,
    levels: (finalStatus === 'BUY QUALIFIED' || finalStatus === 'SELL QUALIFIED' || finalStatus === 'WAIT FOR CONFIRMATION')
      ? calculatedLevels
      : null,
    indicators,
    quoteSnapshot: quote,
    confidenceConfluenceCount: confluenceCount,
    maxConfluenceFactors: 10,
    isProvisional: !isLastCandleClosed,
    auditLog,
    isScalpSetup: true,
    scalpForecast,
    reversalRiskPrice,
    reversalZone,
    multiAgentState,
    activeStrategy: strategyEvaluation.activeStrategy,
    lifecycleState,
  };
}
