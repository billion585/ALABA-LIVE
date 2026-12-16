/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * UNIFIED COMMAND OVERVIEW
 * Single-pane institutional cockpit synchronizing all 5 engines (Gemini-Neon v2.0, AURA-CORE v5,
 * M1 10-Stage Scanner, 14-Gate Core Validator, 8-Daemon Pipeline), shared capital accounting,
 * global open exposure, multi-engine directional consensus, and live chart execution.
 */

import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Bot,
  CheckCircle2,
  Compass,
  Cpu,
  ShieldAlert,
  ShieldCheck,
  Target,
  TrendingUp,
} from 'lucide-react';
import React from 'react';
import { BotState } from '../engine/botEngine';
import { UnifiedSystemState, WorkspaceTab } from '../engine/unifiedSystem';
import { GeminiNeonEngineState } from '../types/neonEngine';
import {
  AuraTradeCard,
  Candle,
  ConfirmedSetup,
  M1DualScalpAnalysis,
  M1LiveSetupBlueprint,
  MarketQuote,
  ScalpBotDaemonPipelineState,
  SetupOutcomeStats,
  ValidatedCandidate,
} from '../types/trading';
import { TacticalQuantChart } from './TacticalQuantChart';

interface UnifiedCommandOverviewProps {
  unifiedSystem: UnifiedSystemState;
  paper:import('./PaperDesk').Report|null;offline:boolean;
  quote: MarketQuote;
  candles: Candle[];
  timeframe: string;
  confirmedSetup: ConfirmedSetup | null;
  candidate: ValidatedCandidate;
  m1DualAnalysis: M1DualScalpAnalysis | null;
  botState: BotState;
  neonEngineState: GeminiNeonEngineState;
  auraTradeCard: AuraTradeCard | null;
  daemonPipeline: ScalpBotDaemonPipelineState;
  outcomeStats: SetupOutcomeStats;
  onNavigateWorkspace: (tab: WorkspaceTab, subTab?: string) => void;
  onOpenOutcomeLedger: () => void;
}

export const UnifiedCommandOverview: React.FC<UnifiedCommandOverviewProps> = ({
  unifiedSystem,paper,offline,
  quote,
  candles,
  timeframe,
  confirmedSetup,
  candidate,
  m1DualAnalysis,
  botState,
  neonEngineState,
  auraTradeCard,
  daemonPipeline,
  outcomeStats,
  onNavigateWorkspace,
  onOpenOutcomeLedger,
}) => {
  const m1ActiveSetup = m1DualAnalysis?.activeSetup ?? null;
  const activeDaemonOrders = daemonPipeline.orders.filter(
    (o) => o.status === 'filled' || o.status === 'pending'
  );
  const netDailyTotal = unifiedSystem.combinedDailyRealizedPnL + unifiedSystem.combinedUnrealizedPnL;

  const getStatusChipStyle = (status: UnifiedSystemState['engines'][number]['status']) => {
    switch (status) {
      case 'ACTIVE_POSITION':
        return 'bg-cyan-950/90 text-cyan-300 border-cyan-600/70';
      case 'QUALIFIED_READY':
        return 'bg-emerald-950/90 text-emerald-300 border-emerald-600/70';
      case 'ARMED_WAIT':
        return 'bg-amber-950/80 text-amber-300 border-amber-700/70';
      case 'BLOCKED':
        return 'bg-rose-950/80 text-rose-300 border-rose-700/70';
      default:
        return 'bg-slate-950 text-slate-400 border-slate-800';
    }
  };

  return (
    <div className="space-y-6">
      {/* Row 1: Unified Portfolio, Risk & Directional Consensus KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 font-mono tabular-nums">
        <div className="bg-slate-900 border border-slate-800 rounded-lg p-4">
          <div className="text-[11px] font-sans font-medium text-slate-400 uppercase tracking-wider">
            Combined Account Equity
          </div>
          <div className="text-2xl font-bold text-slate-100 mt-1">
            ${unifiedSystem.combinedEquity.toFixed(2)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            Balance: <span className="text-slate-200">${unifiedSystem.combinedBalance.toFixed(2)}</span>
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-lg p-4">
          <div className="text-[11px] font-sans font-medium text-slate-400 uppercase tracking-wider">
            Daily Net PnL (Realized + Open)
          </div>
          <div
            className={`text-2xl font-bold mt-1 ${
              netDailyTotal >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {netDailyTotal >= 0 ? '+' : ''}${netDailyTotal.toFixed(2)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            Realized: {unifiedSystem.combinedDailyRealizedPnL >= 0 ? '+' : ''}$
            {unifiedSystem.combinedDailyRealizedPnL.toFixed(2)} · Open:{' '}
            {unifiedSystem.combinedUnrealizedPnL >= 0 ? '+' : ''}$
            {unifiedSystem.combinedUnrealizedPnL.toFixed(2)}
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-lg p-4">
          <div className="text-[11px] font-sans font-medium text-slate-400 uppercase tracking-wider">
            Global Exposure &amp; Daily Quota
          </div>
          <div className="flex items-baseline justify-between mt-1">
            <span className="text-2xl font-bold text-cyan-300">
              {unifiedSystem.totalOpenPositions} / {unifiedSystem.maxOpenPositions}
            </span>
            <span className="text-xs text-amber-300">
              Quota {unifiedSystem.dailyTradesUsed}/{unifiedSystem.dailyTradesCap}
            </span>
          </div>
          <div className="text-[11px] text-slate-400 mt-1 truncate">
            {unifiedSystem.exposureBlockerReason
              ? unifiedSystem.exposureBlockerReason
              : `${unifiedSystem.maxOpenPositions - unifiedSystem.totalOpenPositions} open slots available`}
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-lg p-4">
          <div className="text-[11px] font-sans font-medium text-slate-400 uppercase tracking-wider">
            5-Engine Directional Consensus
          </div>
          <div className="flex items-center justify-between mt-1">
            <span
              className={`text-2xl font-bold flex items-center gap-1.5 ${
                unifiedSystem.consensusDirection === 'BUY'
                  ? 'text-emerald-400'
                  : unifiedSystem.consensusDirection === 'SELL'
                    ? 'text-rose-400'
                    : unifiedSystem.consensusDirection === 'MIXED'
                      ? 'text-amber-300'
                      : 'text-slate-300'
              }`}
            >
              {unifiedSystem.consensusDirection === 'BUY' && <ArrowUpRight className="w-5 h-5" />}
              {unifiedSystem.consensusDirection === 'SELL' && <ArrowDownRight className="w-5 h-5" />}
              {unifiedSystem.consensusDirection}
            </span>
            <span className="text-xs text-slate-300">
              {unifiedSystem.qualifiedCount}/5 Ready
            </span>
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            Bull: {unifiedSystem.alignedBullCount} · Bear: {unifiedSystem.alignedBearCount} · Outcome:{' '}
            {outcomeStats.resolvedCount > 0 ? `${outcomeStats.trueWinRatePct.toFixed(1)}% Win` : 'Pending (0 resolved)'}
          </div>
        </div>
      </section>

      {/* Row 2: 5-Engine Live Synchronization Matrix */}
      <section className="bg-slate-900 border border-slate-800 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            <h2 className="text-sm font-bold text-slate-100 uppercase tracking-wider flex items-center gap-2">
              <Compass className="w-4 h-4 text-amber-400" />
              <span>Synchronized 5-Engine Decision Matrix</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Live confluence status, directional alignment, and direct drill-down across all deterministic validation engines.
            </p>
          </div>
          <button
            onClick={onOpenOutcomeLedger}
            className="px-3 py-1.5 bg-slate-950 hover:bg-slate-800 border border-slate-700 text-amber-300 rounded text-xs font-mono font-semibold inline-flex items-center gap-1.5"
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>
              Outcome Audit ({outcomeStats.totalGenerated} ·{' '}
              {outcomeStats.resolvedCount > 0
                ? `${outcomeStats.nonLossRatePct.toFixed(1)}% Non-Loss`
                : 'Pending'})
            </span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
          {unifiedSystem.engines.map((engine) => (
            <div
              key={engine.id}
              className="p-3.5 bg-slate-950/70 border border-slate-800 rounded-lg flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-100 truncate">{engine.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold shrink-0 ${getStatusChipStyle(
                      engine.status
                    )}`}
                  >
                    {engine.status.replace(/_/g, ' ')}
                  </span>
                </div>

                <div className="flex items-baseline justify-between font-mono text-xs tabular-nums">
                  <span
                    className={`font-bold ${
                      engine.direction === 'BUY'
                        ? 'text-emerald-400'
                        : engine.direction === 'SELL'
                          ? 'text-rose-400'
                          : 'text-slate-400'
                    }`}
                  >
                    {engine.direction}
                  </span>
                  <span className="text-slate-300 text-[11px]">{quote.isStale||quote.mid<=500?'--':engine.confidenceLabel}</span>
                </div>

                <div className="text-xs font-medium text-slate-200 leading-snug">{engine.headline}</div>
                {engine.blocker && (
                  <p className="text-[11px] text-slate-400 leading-snug line-clamp-2" title={engine.blocker}>
                    {engine.blocker}
                  </p>
                )}
                {engine.proposal && (
                  <div className="pt-1.5 border-t border-slate-800/80 font-mono text-[10px] text-slate-300 tabular-nums space-y-0.5">
                    <div>
                      Entry ${engine.proposal.entryPrice.toFixed(2)} · {engine.proposal.rrLabel}
                    </div>
                    <div className="text-slate-400">
                      SL ${engine.proposal.stopLossPrice.toFixed(2)} · TP1 ${engine.proposal.tp1Price.toFixed(2)}
                    </div>
                  </div>
                )}
              </div>

              <button
                onClick={() => onNavigateWorkspace(engine.tabTarget, engine.subTabTarget)}
                className="w-full py-1.5 px-2.5 bg-slate-900 hover:bg-slate-800 border border-slate-700/80 rounded text-[11px] font-medium text-slate-200 flex items-center justify-between transition-colors"
              >
                <span>Open {engine.shortLabel}</span>
                <ArrowRight className="w-3.5 h-3.5 text-amber-400" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Row 3: Asymmetric Split — Live Tactical Chart (7 cols) + Active Exposure & Verified Execution Deck (5 cols) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7">
          <TacticalQuantChart
            candles={candles}
            quote={quote}
            confirmedSetup={confirmedSetup}
            candidateLevels={candidate.levels}
            m1ActiveSetup={m1ActiveSetup}
            unifiedOverlay={unifiedSystem.primaryChartOverlay}
            zone={candidate.zone ? { high: candidate.zone.high, low: candidate.zone.low, type: candidate.zone.type } : null}
            isProvisional={candidate.status === 'WAIT FOR CONFIRMATION'}
            timeframe={timeframe}
          />
        </div>

        <div className="lg:col-span-5 space-y-4">
          {/* Open Positions Across All Engines */}
          <div className="bg-slate-900 border border-slate-800 rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 flex items-center gap-2">
                <Bot className="w-4 h-4 text-cyan-400" />
                <span>Unified Open Exposure ({unifiedSystem.totalOpenPositions})</span>
              </h3>
              <button
                onClick={() => onNavigateWorkspace('execution', 'bot')}
                className="text-[11px] font-mono text-cyan-300 hover:text-cyan-200"
              >
                Manage Bot &amp; Daemons →
              </button>
            </div>

            {unifiedSystem.totalOpenPositions === 0 ? (
              <div className="p-4 bg-slate-950/60 border border-slate-800 rounded text-xs text-slate-400">
                Zero open positions across Bot, Neon v2.0, and 8-Daemon lanes. Standby capital protected.
              </div>
            ) : (
              <div className="space-y-2.5 text-xs font-mono tabular-nums">
                {botState.positions.map((pos) => (
                  <div
                    key={pos.id}
                    className="p-3 bg-slate-950 border border-slate-800 rounded flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-bold text-slate-100">
                        BOT · {pos.direction} {pos.remainingLots.toFixed(2)}L @ ${pos.entryPrice.toFixed(2)}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        SL ${pos.stopLoss.toFixed(2)} · TP1 ${pos.tp1.toFixed(2)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`font-bold ${
                          pos.unrealizedPnL >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {pos.unrealizedPnL >= 0 ? '+' : ''}${pos.unrealizedPnL.toFixed(2)}
                      </span>
                      
                    </div>
                  </div>
                ))}

                {neonEngineState.activePosition && (
                  <div className="p-3 bg-slate-950 border border-cyan-800/70 rounded flex items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-cyan-200">
                        NEON v2.0 · {neonEngineState.activePosition.direction}{' '}
                        {neonEngineState.activePosition.lots.toFixed(2)}L @ $
                        {neonEngineState.activePosition.entryPrice.toFixed(2)}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        SL ${neonEngineState.activePosition.stopLossPrice.toFixed(2)} · TP1 $
                        {neonEngineState.activePosition.tpMinPrice.toFixed(2)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`font-bold ${
                          neonEngineState.activePosition.unrealizedUsd >= 0
                            ? 'text-emerald-400'
                            : 'text-rose-400'
                        }`}
                      >
                        {neonEngineState.activePosition.unrealizedUsd >= 0 ? '+' : ''}$
                        {neonEngineState.activePosition.unrealizedUsd.toFixed(2)}
                      </span>
                      
                    </div>
                  </div>
                )}

                {activeDaemonOrders.map((ord) => (
                  <div
                    key={ord.order_id}
                    className="p-3 bg-slate-950 border border-slate-800 rounded flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-bold text-amber-200">
                        8-DAEMON · {ord.side.toUpperCase()} {ord.qty.toFixed(2)}L @ $
                        {ord.limit_price.toFixed(2)}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        SL ${ord.stop_price.toFixed(2)} · TP ${ord.tp_price.toFixed(2)}
                      </div>
                    </div>
                    <span
                      className={`font-bold ${
                        (ord.pnlUsd ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {(ord.pnlUsd ?? 0) >= 0 ? '+' : ''}${(ord.pnlUsd ?? 0).toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Ready-to-Execute Verified Proposals Across Engines */}
          <div className="bg-slate-900 border border-slate-800 rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 flex items-center gap-2">
                <Target className="w-4 h-4 text-emerald-400" />
                <span>Verified Setup Execution Deck</span>
              </h3>
              <span className="text-[11px] font-mono text-slate-400">
                {!paper||offline?'Offline':paper.enabled?'Paper auto':'Paused'}
              </span>
            </div>
            <p className="text-xs text-amber-200">{offline?'Server unavailable':paper?.reason}</p>
            <div className="grid gap-2 text-xs">
              {Object.entries({DECISION_ENGINE:'Core',M1_10_STAGE:'M1',AURA_CORE_V5:'AURA',GEMINI_NEON_V2:'Neon',DAEMON_PIPELINE:'Daemon'}).map(([id,name])=>
                <div key={id} className="flex justify-between bg-slate-950 rounded-lg p-2"><span>{name}</span><b>{offline?'Offline':paper?.votes?.[id]??'No confirmation'}</b></div>)}
            </div>
            <p className="text-xs text-slate-400">One paper order per qualified setup. Requires Core, another aligned engine, sustained momentum, risk checks and positive holdout evidence.</p>
            <button onClick={onOpenOutcomeLedger} className="text-xs text-teal-300">View paper outcomes</button>
          </div>
        </div>
      </section>
    </div>
  );
};
