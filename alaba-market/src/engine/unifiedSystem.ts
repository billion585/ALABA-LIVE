/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * UNIFIED CROSS-ENGINE COORDINATION & CONSENSUS LAYER
 * Single source of truth synchronizing all 5 trading engines (Gemini-Neon v2.0, AURA-CORE v5,
 * M1 10-Stage Scanner, 14-Gate Core Validator, and 8-Daemon Pipeline) for exposure, equity,
 * multi-engine directional consensus, and active tactical chart overlays.
 */

import { BotState } from './botEngine';
import { roundToTick } from './indicators';
import { GeminiNeonEngineState } from '../types/neonEngine';
import {
  AccountRiskConfig,
  AuraResponse,
  AuraTradeCard,
  ConfirmedSetup,
  M1DualScalpAnalysis,
  ScalpBotDaemonPipelineState,
  ValidatedCandidate,
} from '../types/trading';

export type WorkspaceTab =
  | 'command'
  | 'neon'
  | 'aura'
  | 'validation'
  | 'execution'
  | 'analytics';

export type EngineLaneId =
  | 'GEMINI_NEON_V2'
  | 'AURA_CORE_V5'
  | 'M1_10_STAGE'
  | 'DECISION_ENGINE'
  | 'DAEMON_PIPELINE';

export interface UnifiedProposalSpec {
  direction: 'BUY' | 'SELL';
  entryPrice: number;
  stopLossPrice: number;
  tp1Price: number;
  tp2Price?: number;
  rrLabel: string;
  lots?: number;
  isLivePosition?: boolean;
}

export interface UnifiedEngineSummary {
  id: EngineLaneId;
  label: string;
  shortLabel: string;
  tabTarget: WorkspaceTab;
  subTabTarget?: string;
  status: 'ACTIVE_POSITION' | 'QUALIFIED_READY' | 'ARMED_WAIT' | 'NO_TRADE' | 'BLOCKED';
  direction: 'BUY' | 'SELL' | 'NEUTRAL';
  confidenceLabel: string;
  headline: string;
  blocker: string | null;
  proposal: UnifiedProposalSpec | null;
}

export interface UnifiedChartOverlay {
  sourceLabel: string;
  direction: 'BUY' | 'SELL';
  entryPrice: number;
  stopLossPrice: number;
  tp1Price: number;
  tp2Price?: number;
  isLivePosition: boolean;
}

export interface UnifiedSystemState {
  engines: UnifiedEngineSummary[];
  consensusDirection: 'BUY' | 'SELL' | 'MIXED' | 'NEUTRAL';
  alignedBullCount: number;
  alignedBearCount: number;
  qualifiedCount: number;
  totalOpenPositions: number;
  maxOpenPositions: number;
  dailyTradesUsed: number;
  dailyTradesCap: number;
  combinedBalance: number;
  combinedUnrealizedPnL: number;
  combinedEquity: number;
  combinedDailyRealizedPnL: number;
  canOpenNewPosition: boolean;
  exposureBlockerReason: string | null;
  primaryChartOverlay: UnifiedChartOverlay | null;
}

export function buildUnifiedSystemState(params: {
  botState: BotState;
  neonEngineState: GeminiNeonEngineState;
  auraData: AuraResponse | null;
  activeAuraTrade: AuraTradeCard | null;
  m1DualAnalysis: M1DualScalpAnalysis | null;
  candidate: ValidatedCandidate;
  confirmedSetup: ConfirmedSetup | null;
  daemonPipeline: ScalpBotDaemonPipelineState;
  riskConfig: AccountRiskConfig;
  isLiveHydrated: boolean;
  dailyApprovedCount: number;
}): UnifiedSystemState {
  const {
    botState,
    neonEngineState,
    auraData,
    activeAuraTrade,
    m1DualAnalysis,
    candidate,
    confirmedSetup,
    daemonPipeline,
    riskConfig,
    isLiveHydrated,
    dailyApprovedCount,
  } = params;

  // 1. Unified Exposure & Shared Capital Accounting
  const openBotCount = botState.positions.filter((p) => p.status === 'OPEN').length;
  const openNeonCount = neonEngineState.activePosition ? 1 : 0;
  const activeDaemonOrders = daemonPipeline.orders.filter(
    (o) => o.status === 'filled' || o.status === 'pending'
  );
  const openDaemonCount = activeDaemonOrders.length;
  const totalOpenPositions = openBotCount + openNeonCount + openDaemonCount;

  const botUnrealized = botState.positions.reduce((s, p) => s + (p.unrealizedPnL || 0), 0);
  const neonUnrealized = neonEngineState.activePosition?.unrealizedUsd ?? 0;
  const daemonUnrealized = activeDaemonOrders.reduce((s, o) => s + (o.pnlUsd ?? 0), 0);

  const combinedUnrealizedPnL = roundToTick(botUnrealized + neonUnrealized + daemonUnrealized);
  const combinedBalance = roundToTick(botState.balance);
  const combinedEquity = roundToTick(combinedBalance + (botState.equityOffset??0) + combinedUnrealizedPnL);
  const combinedDailyRealizedPnL = roundToTick(botState.dailyRealizedPnL);

  const todayUtc = new Date().toISOString().slice(0, 10);
  const daemonTodaysExecuted = daemonPipeline.orders.filter(
    (o) => o.timestamp.slice(0, 10) === todayUtc && o.status !== 'canceled' && o.status !== 'rejected'
  ).length;
  const dailyTradesCap = Math.max(neonEngineState.maxDailyTrades, 5);
  const dailyTradesUsed = Math.max(
    dailyApprovedCount,
    neonEngineState.dailyTradesCount,
    daemonTodaysExecuted
  );

  const drawdownPct = (Math.abs(Math.min(0, combinedDailyRealizedPnL)) / Math.max(1, combinedBalance)) * 100;
  let exposureBlockerReason: string | null = null;
  if (totalOpenPositions >= riskConfig.maxOpenPositions) {
    exposureBlockerReason = `Global exposure cap reached (${totalOpenPositions}/${riskConfig.maxOpenPositions} open positions across engines)`;
  } else if (drawdownPct >= riskConfig.maxDailyDrawdownPercent) {
    exposureBlockerReason = `Daily drawdown limit reached (${drawdownPct.toFixed(2)}% >= ${riskConfig.maxDailyDrawdownPercent}%)`;
  }
  const canOpenNewPosition = isLiveHydrated && exposureBlockerReason === null;

  // 2. Summarize Each Engine Deterministically
  // 2A. Gemini-Neon v2.0
  const neonPassedLayers = neonEngineState.layers.filter((l) => l.passed).length;
  const neonPos = neonEngineState.activePosition;
  const neonProp = neonEngineState.verifiedProposal;
  const neonSummary: UnifiedEngineSummary = (() => {
    if (!isLiveHydrated) {
      return {
        id: 'GEMINI_NEON_V2',
        label: 'Gemini-Neon v2.0',
        shortLabel: 'Neon v2.0',
        tabTarget: 'neon',
        status: 'BLOCKED',
        direction: 'NEUTRAL',
        confidenceLabel: `${(neonEngineState.ensembleProbability * 100).toFixed(1)}%`,
        headline: 'Awaiting Live Hydration',
        blocker: neonEngineState.noTradeReason || 'Synchronizing spot & correlated feeds',
        proposal: null,
      };
    }
    if (neonPos) {
      const riskPts = Math.max(0.5, Math.abs(neonPos.entryPrice - (neonPos.initialStopLossPrice ?? neonPos.stopLossPrice)));
      const rr = (Math.abs(neonPos.tpMinPrice - neonPos.entryPrice) / riskPts).toFixed(2);
      return {
        id: 'GEMINI_NEON_V2',
        label: 'Gemini-Neon v2.0',
        shortLabel: 'Neon v2.0',
        tabTarget: 'neon',
        status: 'ACTIVE_POSITION',
        direction: neonPos.direction,
        confidenceLabel: `${(neonPos.ensembleProbabilityAtEntry * 100).toFixed(1)}%`,
        headline: `Open ${neonPos.direction} @ $${neonPos.entryPrice.toFixed(2)} (${neonPos.unrealizedUsd >= 0 ? '+' : ''}$${neonPos.unrealizedUsd.toFixed(2)})`,
        blocker: null,
        proposal: {
          direction: neonPos.direction,
          entryPrice: neonPos.entryPrice,
          stopLossPrice: neonPos.stopLossPrice,
          tp1Price: neonPos.tpMinPrice,
          tp2Price: neonPos.tpMaxPrice,
          rrLabel: `1:${rr}R`,
          lots: neonPos.lots,
          isLivePosition: true,
        },
      };
    }
    if (neonProp && neonEngineState.currentVerdict === 'READY_FOR_EXECUTION') {
      const riskPts = Math.max(0.5, Math.abs(neonProp.entryPrice - neonProp.stopLossPrice));
      const rr = (Math.abs(neonProp.tpMinPrice - neonProp.entryPrice) / riskPts).toFixed(2);
      return {
        id: 'GEMINI_NEON_V2',
        label: 'Gemini-Neon v2.0',
        shortLabel: 'Neon v2.0',
        tabTarget: 'neon',
        status: 'QUALIFIED_READY',
        direction: neonProp.direction,
        confidenceLabel: `${(neonProp.ensembleProbability * 100).toFixed(1)}%`,
        headline: `Ready ${neonProp.direction} @ $${neonProp.entryPrice.toFixed(2)}`,
        blocker: null,
        proposal: {
          direction: neonProp.direction,
          entryPrice: neonProp.entryPrice,
          stopLossPrice: neonProp.stopLossPrice,
          tp1Price: neonProp.tpMinPrice,
          tp2Price: neonProp.tpMaxPrice,
          rrLabel: `1:${rr}R`,
          lots: neonProp.lots,
        },
      };
    }
    return {
      id: 'GEMINI_NEON_V2',
      label: 'Gemini-Neon v2.0',
      shortLabel: 'Neon v2.0',
      tabTarget: 'neon',
      status: neonPassedLayers >= 2 ? 'ARMED_WAIT' : 'NO_TRADE',
      direction: neonEngineState.dominantDirection,
      confidenceLabel: `${(neonEngineState.ensembleProbability * 100).toFixed(1)}% (${neonPassedLayers}/3)`,
      headline: `${neonPassedLayers}/3 Layers · ${neonEngineState.dominantDirection}`,
      blocker: neonEngineState.noTradeReason,
      proposal: null,
    };
  })();

  // 2B. AURA-CORE v5
  const auraCard = isLiveHydrated ? activeAuraTrade || auraData?.trade_card || null : null;
  const auraStagesPassed = auraData?.momentum_zones?.stages_passed ?? 0;
  const auraConviction = auraData?.momentum_zones?.conviction_score ?? 0;
  const auraSummary: UnifiedEngineSummary = (() => {
    if (!isLiveHydrated || !auraData) {
      return {
        id: 'AURA_CORE_V5',
        label: 'AURA-CORE v5',
        shortLabel: 'AURA v5',
        tabTarget: 'aura',
        status: 'BLOCKED',
        direction: 'NEUTRAL',
        confidenceLabel: '0/6 Stages',
        headline: 'Awaiting Live Hydration',
        blocker: 'Synchronizing multi-timeframe M5/M15/H1 context',
        proposal: null,
      };
    }
    if (auraCard && auraData.system_telemetry.status === 'APPROVED_HIGH_PRECISION') {
      return {
        id: 'AURA_CORE_V5',
        label: 'AURA-CORE v5',
        shortLabel: 'AURA v5',
        tabTarget: 'aura',
        status: auraCard.lifecycle === 'IN_EXPANSION' ? 'ACTIVE_POSITION' : 'QUALIFIED_READY',
        direction: auraCard.action,
        confidenceLabel: `${auraConviction}/100 (6/6)`,
        headline: `${auraCard.lifecycle === 'IN_EXPANSION' ? 'Active' : 'Verified'} ${auraCard.action} @ $${auraCard.verified_entry.toFixed(2)}`,
        blocker: null,
        proposal: {
          direction: auraCard.action,
          entryPrice: auraCard.verified_entry,
          stopLossPrice: auraCard.structural_stop_loss,
          tp1Price: auraCard.scalp_take_profit_1,
          tp2Price: auraCard.runner_take_profit_2,
          rrLabel: auraCard.calculated_rr,
          isLivePosition: auraCard.lifecycle === 'IN_EXPANSION',
        },
      };
    }
    const buyScore = auraData.momentum_zones?.buy_zone.momentum_score ?? 0;
    const sellScore = auraData.momentum_zones?.sell_zone.momentum_score ?? 0;
    const lean: 'BUY' | 'SELL' | 'NEUTRAL' =
      buyScore > sellScore + 8 ? 'BUY' : sellScore > buyScore + 8 ? 'SELL' : 'NEUTRAL';
    return {
      id: 'AURA_CORE_V5',
      label: 'AURA-CORE v5',
      shortLabel: 'AURA v5',
      tabTarget: 'aura',
      status: auraStagesPassed >= 4 ? 'ARMED_WAIT' : 'NO_TRADE',
      direction: lean,
      confidenceLabel: `${auraStagesPassed}/6 (${auraConviction}/100)`,
      headline: `${auraStagesPassed}/6 Stages Passed`,
      blocker: auraData.rejection_diagnostics?.blocked_reason || null,
      proposal: null,
    };
  })();

  // 2C. M1 10-Stage Sniper Scanner
  const bp = m1DualAnalysis?.activeSetup ?? null;
  const m1Summary: UnifiedEngineSummary = (() => {
    if (!isLiveHydrated || !m1DualAnalysis) {
      return {
        id: 'M1_10_STAGE',
        label: 'M1 10-Stage Scanner',
        shortLabel: 'M1 Scanner',
        tabTarget: 'aura',
        status: 'BLOCKED',
        direction: 'NEUTRAL',
        confidenceLabel: '0/10',
        headline: 'Awaiting M1 Feed',
        blocker: 'Hydrating 1-minute live bars',
        proposal: null,
      };
    }
    if (bp && bp.readiness === 'TRIGGERED_LIVE') {
      return {
        id: 'M1_10_STAGE',
        label: 'M1 10-Stage Scanner',
        shortLabel: 'M1 Scanner',
        tabTarget: 'aura',
        status: 'QUALIFIED_READY',
        direction: bp.direction,
        confidenceLabel: `${bp.confluenceScore}/100 (10/10)`,
        headline: `Grade ${bp.qualityGrade} ${bp.direction} Trigger @ $${bp.entryPrice.toFixed(2)}`,
        blocker: null,
        proposal: {
          direction: bp.direction,
          entryPrice: bp.entryPrice,
          stopLossPrice: bp.stopLossPrice,
          tp1Price: bp.tp1Price,
          tp2Price: bp.tp2Price,
          rrLabel: `1:${bp.netRR.toFixed(2)}R`,
          lots: bp.positionSizeLots,
        },
      };
    }
    if (bp && bp.readiness === 'ARMED_PULLBACK_ZONE') {
      return {
        id: 'M1_10_STAGE',
        label: 'M1 10-Stage Scanner',
        shortLabel: 'M1 Scanner',
        tabTarget: 'aura',
        status: 'ARMED_WAIT',
        direction: bp.direction,
        confidenceLabel: `${bp.checksPassed}/${bp.checksTotal} (${bp.confluenceScore})`,
        headline: `Armed ${bp.direction} Pullback (${bp.checksPassed}/${bp.checksTotal})`,
        blocker: bp.primaryBlocker,
        proposal: {
          direction: bp.direction,
          entryPrice: bp.entryPrice,
          stopLossPrice: bp.stopLossPrice,
          tp1Price: bp.tp1Price,
          tp2Price: bp.tp2Price,
          rrLabel: `1:${bp.netRR.toFixed(2)}R`,
          lots: bp.positionSizeLots,
        },
      };
    }
    return {
      id: 'M1_10_STAGE',
      label: 'M1 10-Stage Scanner',
      shortLabel: 'M1 Scanner',
      tabTarget: 'aura',
      status: 'NO_TRADE',
      direction: 'NEUTRAL',
      confidenceLabel: `Edge ${m1DualAnalysis.edgeScore}/100`,
      headline: m1DualAnalysis.scannerStatusHeadline,
      blocker: m1DualAnalysis.scannerStandbyReason,
      proposal: null,
    };
  })();

  // 2D. 14-Gate Core Validator (+ Confirmed Setup Latch)
  const gatesPassed = candidate.gateResults.filter((g) => g.passed).length;
  const totalGates = candidate.gateResults.length || 14;
  const isConfirmedLive =
    confirmedSetup &&
    confirmedSetup.lifecycle !== 'STOPPED_OUT' &&
    confirmedSetup.lifecycle !== 'TP3_COMPLETED' &&
    confirmedSetup.lifecycle !== 'STRUCTURALLY_INVALIDATED';

  const coreSummary: UnifiedEngineSummary = (() => {
    if (!isLiveHydrated) {
      return {
        id: 'DECISION_ENGINE',
        label: '14-Gate Core Validator',
        shortLabel: '14-Gate Core',
        tabTarget: 'validation',
        subTabTarget: 'terminal',
        status: 'BLOCKED',
        direction: 'NEUTRAL',
        confidenceLabel: `${gatesPassed}/${totalGates}`,
        headline: 'Awaiting Live Hydration',
        blocker: candidate.primaryRejectionReason || 'Syncing klines',
        proposal: null,
      };
    }
    if (isConfirmedLive && confirmedSetup) {
      return {
        id: 'DECISION_ENGINE',
        label: '14-Gate Core Validator',
        shortLabel: '14-Gate Core',
        tabTarget: 'validation',
        subTabTarget: 'terminal',
        status: confirmedSetup.lifecycle === 'TRIGGERED_IN_ZONE' ? 'ACTIVE_POSITION' : 'QUALIFIED_READY',
        direction: confirmedSetup.direction,
        confidenceLabel: `${gatesPassed}/${totalGates} · ${confirmedSetup.confluenceScore}/10`,
        headline: `Locked ${confirmedSetup.direction} @ $${confirmedSetup.entryPrice.toFixed(2)}`,
        blocker: confirmedSetup.suspensionReason || null,
        proposal: {
          direction: confirmedSetup.direction,
          entryPrice: confirmedSetup.entryPrice,
          stopLossPrice: confirmedSetup.stopLossPrice,
          tp1Price: confirmedSetup.tp1Price,
          tp2Price: confirmedSetup.tp2Price,
          rrLabel: `${confirmedSetup.netRR.toFixed(2)}R`,
          lots: confirmedSetup.positionSizeLots,
          isLivePosition: confirmedSetup.lifecycle === 'TRIGGERED_IN_ZONE',
        },
      };
    }
    if (candidate.status === 'BUY QUALIFIED' || candidate.status === 'SELL QUALIFIED') {
      const dir = candidate.status === 'BUY QUALIFIED' ? 'BUY' : 'SELL';
      return {
        id: 'DECISION_ENGINE',
        label: '14-Gate Core Validator',
        shortLabel: '14-Gate Core',
        tabTarget: 'validation',
        subTabTarget: 'terminal',
        status: 'QUALIFIED_READY',
        direction: dir,
        confidenceLabel: `${gatesPassed}/${totalGates}`,
        headline: `${candidate.status} @ $${candidate.levels?.entryPrice.toFixed(2) ?? '--'}`,
        blocker: null,
        proposal: candidate.levels
          ? {
              direction: dir,
              entryPrice: candidate.levels.entryPrice,
              stopLossPrice: candidate.levels.stopLossPrice,
              tp1Price: candidate.levels.tp1Price,
              tp2Price: candidate.levels.tp2Price,
              rrLabel: `${candidate.levels.netRR.toFixed(2)}R`,
              lots: candidate.levels.positionSizeLots,
            }
          : null,
      };
    }
    return {
      id: 'DECISION_ENGINE',
      label: '14-Gate Core Validator',
      shortLabel: '14-Gate Core',
      tabTarget: 'validation',
      subTabTarget: 'terminal',
      status: candidate.status === 'WAIT FOR CONFIRMATION' ? 'ARMED_WAIT' : candidate.status === 'DATA BLOCKED' ? 'BLOCKED' : 'NO_TRADE',
      direction:
        candidate.zone?.direction === 'BULLISH'
          ? 'BUY'
          : candidate.zone?.direction === 'BEARISH'
            ? 'SELL'
            : 'NEUTRAL',
      confidenceLabel: `${gatesPassed}/${totalGates} Gates`,
      headline: candidate.status,
      blocker: candidate.primaryRejectionReason,
      proposal: null,
    };
  })();

  // 2E. 8-Daemon Autonomous Pipeline
  const daemonReport = daemonPipeline.analyzerReport;
  const daemonTrade = daemonPipeline.generatedTrade;
  const activeDaemonOrder = activeDaemonOrders[0] || null;
  const daemonGatesPassed = daemonReport?.confirmationGatesPassed ?? 0;

  const daemonSummary: UnifiedEngineSummary = (() => {
    if (!isLiveHydrated) {
      return {
        id: 'DAEMON_PIPELINE',
        label: '8-Daemon Pipeline',
        shortLabel: '8-Daemon',
        tabTarget: 'execution',
        subTabTarget: 'daemons',
        status: 'BLOCKED',
        direction: 'NEUTRAL',
        confidenceLabel: '0/6 Gates',
        headline: 'Awaiting Live Hydration',
        blocker: 'Daemon pipeline standing by for live feed',
        proposal: null,
      };
    }
    if (activeDaemonOrder) {
      const dir = activeDaemonOrder.side === 'buy' ? 'BUY' : 'SELL';
      const riskPts = Math.max(0.5, Math.abs(activeDaemonOrder.limit_price - (activeDaemonOrder.initial_stop_price ?? activeDaemonOrder.stop_price)));
      const rr = (Math.abs(activeDaemonOrder.tp_price - activeDaemonOrder.limit_price) / riskPts).toFixed(2);
      return {
        id: 'DAEMON_PIPELINE',
        label: '8-Daemon Pipeline',
        shortLabel: '8-Daemon',
        tabTarget: 'execution',
        subTabTarget: 'daemons',
        status: 'ACTIVE_POSITION',
        direction: dir,
        confidenceLabel: '6/6 Gates',
        headline: `Open ${dir} @ $${activeDaemonOrder.limit_price.toFixed(2)} (${(activeDaemonOrder.pnlUsd ?? 0) >= 0 ? '+' : ''}$${(activeDaemonOrder.pnlUsd ?? 0).toFixed(2)})`,
        blocker: null,
        proposal: {
          direction: dir,
          entryPrice: activeDaemonOrder.limit_price,
          stopLossPrice: activeDaemonOrder.stop_price,
          tp1Price: activeDaemonOrder.tp_price,
          rrLabel: `1:${rr}R`,
          lots: activeDaemonOrder.qty,
          isLivePosition: true,
        },
      };
    }
    if (daemonTrade && daemonReport?.zoneDetected) {
      const dir = daemonTrade.direction === 'long' ? 'BUY' : 'SELL';
      return {
        id: 'DAEMON_PIPELINE',
        label: '8-Daemon Pipeline',
        shortLabel: '8-Daemon',
        tabTarget: 'execution',
        subTabTarget: 'daemons',
        status: 'QUALIFIED_READY',
        direction: dir,
        confidenceLabel: `${daemonGatesPassed}/6 (${daemonReport.score})`,
        headline: `Verified ${dir} @ $${daemonTrade.entry.toFixed(2)}`,
        blocker: null,
        proposal: {
          direction: dir,
          entryPrice: daemonTrade.entry,
          stopLossPrice: daemonTrade.stop,
          tp1Price: daemonTrade.tp,
          rrLabel: `1:${daemonTrade.risk_reward}R`,
          lots: daemonTrade.size,
        },
      };
    }
    return {
      id: 'DAEMON_PIPELINE',
      label: '8-Daemon Pipeline',
      shortLabel: '8-Daemon',
      tabTarget: 'execution',
      subTabTarget: 'daemons',
      status: daemonGatesPassed >= 4 ? 'ARMED_WAIT' : 'NO_TRADE',
      direction: daemonReport?.direction === 'long' ? 'BUY' : daemonReport?.direction === 'short' ? 'SELL' : 'NEUTRAL',
      confidenceLabel: `${daemonGatesPassed}/6 Gates`,
      headline: daemonPipeline.orchestratorRunning
        ? `${daemonGatesPassed}/6 Gates · Cycle #${daemonPipeline.totalCycles}`
        : 'Daemons Paused',
      blocker: daemonReport?.blockReason || null,
      proposal: null,
    };
  })();

  const engines = [neonSummary, auraSummary, m1Summary, coreSummary, daemonSummary];

  const alignedBullCount = engines.filter(
    (e) => e.direction === 'BUY' && e.status !== 'NO_TRADE' && e.status !== 'BLOCKED'
  ).length;
  const alignedBearCount = engines.filter(
    (e) => e.direction === 'SELL' && e.status !== 'NO_TRADE' && e.status !== 'BLOCKED'
  ).length;
  const qualifiedCount = engines.filter(
    (e) => e.status === 'ACTIVE_POSITION' || e.status === 'QUALIFIED_READY'
  ).length;

  let consensusDirection: UnifiedSystemState['consensusDirection'] = 'NEUTRAL';
  if (alignedBullCount > 0 && alignedBearCount > 0) {
    consensusDirection = 'MIXED';
  } else if (alignedBullCount > 0) {
    consensusDirection = 'BUY';
  } else if (alignedBearCount > 0) {
    consensusDirection = 'SELL';
  }

  // 3. Determine Primary Unified Chart Overlay (Fallback when ConfirmedSetup & M1 Setup are inactive)
  let primaryChartOverlay: UnifiedChartOverlay | null = null;
  const activeBotPos = botState.positions.find((p) => p.status === 'OPEN');
  if (activeBotPos) {
    primaryChartOverlay = {
      sourceLabel: 'Active Bot Position',
      direction: activeBotPos.direction,
      entryPrice: activeBotPos.entryPrice,
      stopLossPrice: activeBotPos.stopLoss,
      tp1Price: activeBotPos.tp1,
      tp2Price: activeBotPos.tp2,
      isLivePosition: true,
    };
  } else if (neonSummary.proposal) {
    primaryChartOverlay = {
      sourceLabel: 'Gemini-Neon v2.0',
      direction: neonSummary.proposal.direction,
      entryPrice: neonSummary.proposal.entryPrice,
      stopLossPrice: neonSummary.proposal.stopLossPrice,
      tp1Price: neonSummary.proposal.tp1Price,
      tp2Price: neonSummary.proposal.tp2Price,
      isLivePosition: Boolean(neonSummary.proposal.isLivePosition),
    };
  } else if (auraSummary.proposal) {
    primaryChartOverlay = {
      sourceLabel: 'AURA-CORE v5',
      direction: auraSummary.proposal.direction,
      entryPrice: auraSummary.proposal.entryPrice,
      stopLossPrice: auraSummary.proposal.stopLossPrice,
      tp1Price: auraSummary.proposal.tp1Price,
      tp2Price: auraSummary.proposal.tp2Price,
      isLivePosition: Boolean(auraSummary.proposal.isLivePosition),
    };
  } else if (daemonSummary.proposal) {
    primaryChartOverlay = {
      sourceLabel: '8-Daemon Pipeline',
      direction: daemonSummary.proposal.direction,
      entryPrice: daemonSummary.proposal.entryPrice,
      stopLossPrice: daemonSummary.proposal.stopLossPrice,
      tp1Price: daemonSummary.proposal.tp1Price,
      tp2Price: daemonSummary.proposal.tp2Price,
      isLivePosition: Boolean(daemonSummary.proposal.isLivePosition),
    };
  }

  return {
    engines,
    consensusDirection,
    alignedBullCount,
    alignedBearCount,
    qualifiedCount,
    totalOpenPositions,
    maxOpenPositions: riskConfig.maxOpenPositions,
    dailyTradesUsed,
    dailyTradesCap,
    combinedBalance,
    combinedUnrealizedPnL,
    combinedEquity,
    combinedDailyRealizedPnL,
    canOpenNewPosition,
    exposureBlockerReason,
    primaryChartOverlay,
  };
}
