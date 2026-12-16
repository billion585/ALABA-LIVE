/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 8-AGENT AUTONOMOUS SCALP-BOT DAEMON ORCHESTRATOR (run.ps1 CONTROL DECK)
 * Interactive visual command center for:
 * collector.py -> validator.py -> analyzer.py -> generator.py -> risk.py -> executor.py
 * backed by self_heal.py & upgrader.py watchdogs.
 */

import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Cpu,
  Database,
  FileCode2,
  Layers,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  RotateCcw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  TrendingUp,
  Wrench,
  Zap,
} from 'lucide-react';
import React, { useState } from 'react';
import {
  DaemonScriptName,
  DaemonStatus,
  ScalpBotDaemonPipelineState,
} from '../types/trading';

interface DaemonOrchestratorPanelProps {
  pipeline: ScalpBotDaemonPipelineState;
  liveGoldPrice: number;
  onToggleOrchestrator: () => void;
  onStepSingleCycle: () => void;
  onToggleDaemon: (script: DaemonScriptName) => void;
  onToggleStrictLatency: () => void;
  onRunSelfHeal: () => void;
  onRunUpgrader: () => void;
  onRecordTestLoss: (lossUsd: number) => void;
  onResetDailyLossCap: () => void;
  onCancelOrder: (orderId: string) => void;
}

export const DaemonOrchestratorPanel: React.FC<DaemonOrchestratorPanelProps> = ({
  pipeline,
  liveGoldPrice,
  onToggleOrchestrator,
  onStepSingleCycle,
  onToggleDaemon,
  onToggleStrictLatency,
  onRunSelfHeal,
  onRunUpgrader,
  onRecordTestLoss,
  onResetDailyLossCap,
  onCancelOrder,
}) => {
  const [logFilterDaemon, setLogFilterDaemon] = useState<'ALL' | DaemonScriptName | 'run.ps1'>('ALL');
  const [logFilterStream, setLogFilterStream] = useState<'ALL' | 'stdout' | 'stderr'>('ALL');

  const daemonList = Object.values(pipeline.daemons);
  const runningCount = daemonList.filter(d => d.status === 'RUNNING').length;

  const filteredLogs = pipeline.logs.filter(log => {
    if (logFilterDaemon !== 'ALL' && log.daemon !== logFilterDaemon) return false;
    if (logFilterStream !== 'ALL' && log.stream !== logFilterStream) return false;
    return true;
  });

  const getStatusBadge = (status: DaemonStatus) => {
    switch (status) {
      case 'RUNNING':
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
            RUNNING
          </span>
        );
      case 'HALTED_CAP':
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-rose-500/20 text-rose-300 border border-rose-500/40 flex items-center gap-1">
            <AlertOctagon className="w-3 h-3 text-rose-400" />
            HALTED (LOSS CAP)
          </span>
        );
      case 'HEALING':
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center gap-1">
            <Wrench className="w-3 h-3 text-amber-400 animate-spin" />
            HEALING
          </span>
        );
      case 'STOPPED':
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-700/60 text-slate-300 border border-slate-600">
            STOPPED
          </span>
        );
      default:
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-rose-500/20 text-rose-300 border border-rose-500/40">
            ERROR
          </span>
        );
    }
  };

  const dailyLossPctUsed = pipeline.riskTracker.dailyLossCapUsd > 0
    ? Math.min(100, (pipeline.riskTracker.dailyLossUsd / pipeline.riskTracker.dailyLossCapUsd) * 100)
    : 0;

  return (
    <div className="space-y-6">
      {/* ============================================================== */}
      {/* HEADER: run.ps1 ORCHESTRATOR CONTROL BAR */}
      {/* ============================================================== */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <Terminal className="w-5 h-5 text-amber-400" />
            <h2 className="text-base font-bold text-slate-100 tracking-tight">
              Autonomous 8-Agent Scalp-Bot Daemon Mesh (`run.ps1`)
            </h2>
            <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${
              pipeline.orchestratorRunning
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                : 'bg-slate-800 text-slate-400 border-slate-700'
            }`}>
              {runningCount}/8 DAEMONS ONLINE
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Synchronized live pipeline anchored to Spot Gold (<span className="text-amber-400 font-mono font-bold">{liveGoldPrice > 500 ? `$${liveGoldPrice.toFixed(2)}` : 'Syncing...'}</span>):
            Dual-Feed SHA-256 Collector → Cross-Feed Validator → EMA/VWAP/Squeeze/Delta Analyzer → ATR(14) Generator → 2%/5% RiskTracker → BrokerClient.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            onClick={onToggleStrictLatency}
            className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold border transition-colors ${
              pipeline.strict200msLatency
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                : 'bg-slate-800 text-slate-300 border-slate-700 hover:border-slate-600'
            }`}
            title="Toggle between strict 200ms HFT validator cutoff and 2000ms live stream window"
          >
            Validator Latency Gate: {pipeline.strict200msLatency ? '200ms (Strict)' : '2000ms (Live Sync)'}
          </button>

          <button
            onClick={onStepSingleCycle}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 flex items-center gap-1.5 transition-colors"
          >
            <Zap className="w-3.5 h-3.5 text-amber-400" />
            <span>Step Pipeline Tick</span>
          </button>

          <button
            onClick={onToggleOrchestrator}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              pipeline.orchestratorRunning
                ? 'bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-500/40'
                : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
            }`}
          >
            {pipeline.orchestratorRunning ? (
              <>
                <PauseCircle className="w-3.5 h-3.5" />
                <span>Pause All Daemons</span>
              </>
            ) : (
              <>
                <PlayCircle className="w-3.5 h-3.5" />
                <span>Launch All Daemons</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* ============================================================== */}
      {/* 8-DAEMON NODE MATRIX */}
      {/* ============================================================== */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {daemonList.map(node => (
          <div
            key={node.script}
            className={`p-3.5 rounded-xl border transition-all flex flex-col justify-between ${
              node.status === 'HALTED_CAP'
                ? 'bg-rose-950/30 border-rose-700/60'
                : node.status === 'RUNNING'
                ? 'bg-slate-900 border-slate-800'
                : 'bg-slate-900/50 border-slate-800/60 opacity-80'
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <FileCode2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span className="text-xs font-mono font-bold text-slate-100 truncate">
                    {node.script}
                  </span>
                </div>
                {getStatusBadge(node.status)}
              </div>
              <div className="text-[11px] font-semibold text-slate-300">{node.title}</div>
              <p className="text-[11px] text-slate-400 mt-1 leading-snug line-clamp-2">{node.role}</p>
            </div>

            <div className="mt-3 pt-2.5 border-t border-slate-800/80 flex items-center justify-between text-[10px] font-mono text-slate-400">
              <span>PID {node.pid} · {node.cycles} cycles</span>
              <button
                onClick={() => onToggleDaemon(node.script)}
                className="text-amber-400 hover:text-amber-300 font-semibold uppercase"
              >
                {node.status === 'RUNNING' ? 'Stop' : 'Start'}
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* ============================================================== */}
      {/* STAGE 1-4: COLLECTOR / VALIDATOR & ANALYZER / GENERATOR */}
      {/* ============================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Stage 1 & 2: Collector + Validator */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-cyan-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                collector.py + validator.py — Dual-Feed SHA-256 Guard
              </h3>
            </div>
            {pipeline.validatorResult && (
              <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                pipeline.validatorResult.valid
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                  : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
              }`}>
                {pipeline.validatorResult.valid ? 'PAIR VALIDATED' : 'PAIR REJECTED'}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs font-mono">
            <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-3 space-y-1">
              <div className="text-[10px] text-slate-400">FEED A (PRIMARY)</div>
              <div className="text-sm font-bold text-amber-400 tabular-nums">
                {pipeline.feedA
                  ? `$${pipeline.feedA.price.toFixed(2)}`
                  : liveGoldPrice > 500
                    ? `$${liveGoldPrice.toFixed(2)}`
                    : 'Syncing...'}
              </div>
              <div className="text-[10px] text-slate-400 truncate">
                {pipeline.feedA?.source || 'OANDA:XAUUSD'}
              </div>
              <div className="text-[10px] text-cyan-400 truncate" title={pipeline.feedA?.checksum}>
                SHA256: {pipeline.feedA?.checksum.slice(0, 16) || 'pending...'}
              </div>
            </div>

            <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-3 space-y-1">
              <div className="text-[10px] text-slate-400">FEED B (CROSS-CHECK)</div>
              <div className="text-sm font-bold text-amber-400">
                ${pipeline.feedB ? pipeline.feedB.price.toFixed(2) : liveGoldPrice.toFixed(2)}
              </div>
              <div className="text-[10px] text-slate-400 truncate">
                {pipeline.feedB?.source || 'FOREXCOM:XAUUSD'}
              </div>
              <div className="text-[10px] text-cyan-400 truncate" title={pipeline.feedB?.checksum}>
                SHA256: {pipeline.feedB?.checksum.slice(0, 16) || 'pending...'}
              </div>
            </div>
          </div>

          {pipeline.validatorResult && (
            <div className="grid grid-cols-3 gap-2 text-[11px] font-mono pt-1">
              <div className="bg-slate-950/50 border border-slate-800/80 rounded px-2.5 py-2">
                <span className="text-slate-400 block text-[10px]">Freshness ({pipeline.validatorResult.maxLatencyMs}ms)</span>
                <span className={pipeline.validatorResult.isFresh ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                  {pipeline.validatorResult.ageMs}ms ({pipeline.validatorResult.isFresh ? 'OK' : 'STALE'})
                </span>
              </div>
              <div className="bg-slate-950/50 border border-slate-800/80 rounded px-2.5 py-2">
                <span className="text-slate-400 block text-[10px]">SHA-256 Match</span>
                <span className={pipeline.validatorResult.checksumsMatch ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                  {pipeline.validatorResult.checksumsMatch ? 'IDENTICAL' : 'MISMATCH'}
                </span>
              </div>
              <div className="bg-slate-950/50 border border-slate-800/80 rounded px-2.5 py-2">
                <span className="text-slate-400 block text-[10px]">Price Agree (&le;0.01%)</span>
                <span className={pipeline.validatorResult.pricesAgree ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                  {(pipeline.validatorResult.discrepancyRatio * 100).toFixed(4)}%
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Stage 3 & 4: Analyzer + Generator */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                analyzer.py + generator.py — Zone &amp; ATR(14) Sizing
              </h3>
            </div>
            {pipeline.analyzerReport && (
              <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                pipeline.analyzerReport.zoneDetected
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                  : 'bg-slate-800 text-slate-300 border border-slate-700'
              }`}>
                SCORE {pipeline.analyzerReport.score.toFixed(2)} / 1.00 (MIN 0.85)
              </span>
            )}
          </div>

          {pipeline.analyzerReport && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
                <div className="bg-slate-950/60 border border-slate-800 rounded p-2">
                  <span className="text-[10px] text-slate-400 block">EMA5 / EMA20</span>
                  <span className="text-slate-200 font-bold">
                    {pipeline.analyzerReport.ema5.toFixed(2)} / {pipeline.analyzerReport.ema20.toFixed(2)}
                  </span>
                </div>
                <div className="bg-slate-950/60 border border-slate-800 rounded p-2">
                  <span className="text-[10px] text-slate-400 block">Session VWAP</span>
                  <span className="text-amber-300 font-bold">${pipeline.analyzerReport.vwap.toFixed(2)}</span>
                </div>
                <div className="bg-slate-950/60 border border-slate-800 rounded p-2">
                  <span className="text-[10px] text-slate-400 block">BB Squeeze (&lt;0.90)</span>
                  <span className={pipeline.analyzerReport.bollingerSqueeze < 0.90 ? 'text-emerald-400 font-bold' : 'text-slate-300'}>
                    {pipeline.analyzerReport.bollingerSqueeze}
                  </span>
                </div>
                <div className="bg-slate-950/60 border border-slate-800 rounded p-2">
                  <span className="text-[10px] text-slate-400 block">Order-Flow Delta</span>
                  <span className={pipeline.analyzerReport.orderFlowDelta >= 0 ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                    {pipeline.analyzerReport.orderFlowDelta > 0 ? '+' : ''}{pipeline.analyzerReport.orderFlowDelta}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono bg-slate-950/60 border border-slate-800 rounded-lg px-3 py-2">
                <span className="text-slate-400">
                  6-Gate Anti-SL Audit:{' '}
                  <strong className={pipeline.analyzerReport.confirmationGatesPassed === 6 ? 'text-emerald-400' : 'text-amber-300'}>
                    {pipeline.analyzerReport.confirmationGatesPassed ?? 0}/{pipeline.analyzerReport.confirmationGatesTotal ?? 6} PASSED
                  </strong>
                  {' · '}M5: <strong className="text-slate-200">{pipeline.analyzerReport.m5Trend || 'SYNC'}</strong>
                  {' · '}RSI: <strong className="text-slate-200">{pipeline.analyzerReport.rsi14 ?? 50}</strong>
                </span>
                {pipeline.analyzerReport.blockReason && (
                  <span className="text-amber-300 truncate max-w-full">{pipeline.analyzerReport.blockReason}</span>
                )}
              </div>

              <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-3">
                <div className="flex items-center justify-between text-[11px] font-mono mb-1.5">
                  <span className="text-slate-400">Generated Trade Parameters (`generator.py` · Structural ATR14):</span>
                  {pipeline.generatedTrade ? (
                    <span className="text-emerald-400 font-bold">
                      {pipeline.generatedTrade.direction.toUpperCase()} · ATR ${pipeline.generatedTrade.atr.toFixed(2)}
                    </span>
                  ) : (
                    <span className="text-slate-500">Blocked until 6/6 Gates &amp; Score &ge; 0.85</span>
                  )}
                </div>

                {pipeline.generatedTrade ? (
                  <div className="grid grid-cols-4 gap-2 text-xs font-mono">
                    <div>
                      <span className="text-[10px] text-slate-500 block">Entry (Bid/Ask)</span>
                      <span className="text-slate-100 font-bold">${pipeline.generatedTrade.entry.toFixed(2)}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 block">Structural SL</span>
                      <span className="text-rose-400 font-bold">${pipeline.generatedTrade.stop.toFixed(2)}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 block">Barrier-Aware TP</span>
                      <span className="text-emerald-400 font-bold">${pipeline.generatedTrade.tp.toFixed(2)}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 block">Size / RR</span>
                      <span className="text-amber-400 font-bold">{pipeline.generatedTrade.size} oz · 1:{pipeline.generatedTrade.risk_reward}</span>
                    </div>
                  </div>
                ) : (
                  <div className="text-[11px] text-slate-400 font-mono">
                    {pipeline.analyzerReport.blockReason || 'No 6/6 verified scalp zone active. Standing aside until MTF, Anti-Chase, Wick, Session & Runway gates all confirm.'}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* ============================================================== */}
      {/* STAGE 5-6: RISKTRACKER (risk.py) & BROKERCLIENT (executor.py) */}
      {/* ============================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* RiskTracker */}
        <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-amber-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                risk.py — RiskTracker Circuit Breaker
              </h3>
            </div>
            <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
              pipeline.riskTracker.capBreached
                ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
            }`}>
              {pipeline.riskTracker.capBreached ? 'HALTED' : 'WITHIN LIMITS'}
            </span>
          </div>

          <div className="space-y-3 text-xs font-mono">
            <div className="flex justify-between">
              <span className="text-slate-400">Account Equity:</span>
              <span className="text-slate-100 font-bold">${pipeline.riskTracker.equity.toLocaleString()}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Max Position Notional (2%):</span>
              <span className="text-amber-300 font-bold">${pipeline.riskTracker.maxPositionUsd.toLocaleString()}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Est. Daily Volume (&ge;$1M min):</span>
              <span className={pipeline.riskTracker.liquidityOk ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                ${pipeline.riskTracker.estimatedDailyVolumeUsd.toLocaleString()}
              </span>
            </div>

            <div className="pt-1">
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-slate-400">Daily Loss Cap (5% = ${pipeline.riskTracker.dailyLossCapUsd.toLocaleString()}):</span>
                <span className={pipeline.riskTracker.capBreached ? 'text-rose-400 font-bold' : 'text-slate-200'}>
                  ${pipeline.riskTracker.dailyLossUsd.toFixed(2)} ({dailyLossPctUsed.toFixed(1)}%)
                </span>
              </div>
              <div className="w-full h-2 bg-slate-950 rounded-full overflow-hidden border border-slate-800">
                <div
                  className={`h-full transition-all ${
                    pipeline.riskTracker.capBreached ? 'bg-rose-500' : 'bg-amber-400'
                  }`}
                  style={{ width: `${dailyLossPctUsed}%` }}
                />
              </div>
            </div>

            <p className="text-[11px] text-slate-400 bg-slate-950/60 border border-slate-800 rounded p-2">
              {pipeline.riskTracker.lastDecisionReason}
            </p>

            <div className="flex items-center gap-2 pt-1">
              <button
                onClick={() => onRecordTestLoss(2000)}
                className="flex-1 px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 text-[11px] font-semibold transition-colors"
              >
                Simulate -$2,000 Loss
              </button>
              <button
                onClick={onResetDailyLossCap}
                className="px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[11px] font-semibold transition-colors"
              >
                Reset UTC Cap
              </button>
            </div>
          </div>
        </div>

        {/* BrokerClient Execution Ledger */}
        <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-emerald-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                executor.py — BrokerClient Order Execution Ledger ({pipeline.orders.length})
              </h3>
            </div>
            <span className="text-[11px] font-mono text-slate-400">
              1-Active-Order · 6/6 Verified · +0.40R BE / +0.70R Ratchet
            </span>
          </div>

          {pipeline.orders.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400 font-mono">
              Zero unconfirmed orders dispatched. Waiting for all 6/6 Anti-SL gates, Score &ge; 0.85, and RiskTracker approval.
            </div>
          ) : (
            <div className="overflow-x-auto max-h-56">
              <table className="w-full text-left text-xs font-mono">
                <thead className="text-[10px] text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="pb-2">Order ID</th>
                    <th className="pb-2">Side</th>
                    <th className="pb-2">Qty</th>
                    <th className="pb-2">Limit</th>
                    <th className="pb-2">Active SL</th>
                    <th className="pb-2">Target TP</th>
                    <th className="pb-2">Outcome</th>
                    <th className="pb-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {pipeline.orders.map(order => (
                    <tr key={order.order_id} className="text-slate-200">
                      <td className="py-2 text-slate-400">{order.order_id}</td>
                      <td className={`py-2 font-bold ${order.side === 'buy' ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {order.side.toUpperCase()}
                      </td>
                      <td className="py-2">{order.qty} oz</td>
                      <td className="py-2">${order.limit_price.toFixed(2)}</td>
                      <td className="py-2 text-rose-400">
                        ${order.stop_price.toFixed(2)}
                        {order.profitRatchetLocked ? ' (R+)' : order.breakevenLocked ? ' (BE)' : ''}
                      </td>
                      <td className="py-2 text-emerald-400">${order.tp_price.toFixed(2)}</td>
                      <td className="py-2">
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                          order.status === 'tp_hit'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : order.status === 'be_saved'
                              ? 'bg-cyan-500/20 text-cyan-300'
                              : order.status === 'sl_hit'
                                ? 'bg-rose-500/20 text-rose-300'
                                : order.status === 'filled'
                                  ? 'bg-amber-500/20 text-amber-300'
                                  : 'bg-slate-800 text-slate-400'
                        }`}>
                          {order.status.toUpperCase()}
                          {order.realizedR !== undefined ? ` (${order.realizedR >= 0 ? '+' : ''}${order.realizedR}R)` : ''}
                        </span>
                      </td>
                      <td className="py-2 text-right">
                        {order.status === 'filled' || order.status === 'pending' ? (
                          <button
                            onClick={() => onCancelOrder(order.order_id)}
                            className="text-[10px] text-rose-400 hover:text-rose-300 underline"
                          >
                            Cancel
                          </button>
                        ) : (
                          <span className="text-[10px] text-slate-500">
                            {order.pnlUsd !== undefined ? `${order.pnlUsd >= 0 ? '+' : ''}$${order.pnlUsd.toFixed(0)}` : '—'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* ============================================================== */}
      {/* STAGE 7-8: SELF_HEAL & UPGRADER WATCHDOGS */}
      {/* ============================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* self_heal.py */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <Wrench className="w-4 h-4 text-cyan-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                self_heal.py — Automated Test &amp; Patch Watchdog
              </h3>
            </div>
            <button
              onClick={onRunSelfHeal}
              className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-700 text-[11px] font-semibold flex items-center gap-1"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Run Self-Heal Cycle</span>
            </button>
          </div>

          <div className="flex items-center justify-between text-xs font-mono">
            <span className="text-slate-400">
              Verification Suite: <strong className="text-emerald-400">{pipeline.selfHeal.testsPassed}/{pipeline.selfHeal.testsTotal} Passed</strong>
            </span>
            <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold">
              {pipeline.selfHeal.statusLabel} (Attempt {pipeline.selfHeal.attempt}/{pipeline.selfHeal.maxRetries})
            </span>
          </div>
          <p className="text-xs text-slate-400 bg-slate-950/60 border border-slate-800 rounded p-2.5 font-mono">
            {pipeline.selfHeal.patchSummary}
          </p>
        </div>

        {/* upgrader.py */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <ArrowUpRight className="w-4 h-4 text-amber-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                upgrader.py — Regression-Guarded Upgrader (&le;3% Drop)
              </h3>
            </div>
            <button
              onClick={onRunUpgrader}
              className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 text-[11px] font-semibold flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Run Backtest Upgrade</span>
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs font-mono">
            <div className="bg-slate-950/60 border border-slate-800 rounded p-2">
              <span className="text-[10px] text-slate-400 block">Before Win Rate</span>
              <span className="text-slate-200 font-bold">{(pipeline.upgrader.winRateBefore * 100).toFixed(1)}%</span>
            </div>
            <div className="bg-slate-950/60 border border-slate-800 rounded p-2">
              <span className="text-[10px] text-slate-400 block">After Win Rate</span>
              <span className="text-emerald-400 font-bold">{(pipeline.upgrader.winRateAfter * 100).toFixed(1)}%</span>
            </div>
            <div className="bg-slate-950/60 border border-slate-800 rounded p-2">
              <span className="text-[10px] text-slate-400 block">Decision</span>
              <span className={pipeline.upgrader.decision === 'ROLLED_BACK' ? 'text-rose-400 font-bold' : 'text-amber-300 font-bold'}>
                {pipeline.upgrader.decision}
              </span>
            </div>
          </div>
          <p className="text-xs text-slate-400 bg-slate-950/60 border border-slate-800 rounded p-2.5 font-mono">
            {pipeline.upgrader.summary}
          </p>
        </div>
      </div>

      {/* ============================================================== */}
      {/* DAEMON LOG TERMINAL (*.out.log / *.err.log) */}
      {/* ============================================================== */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-amber-400" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
              Daemon Log Stream (`*.out.log` / `*.err.log`)
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            <select
              value={logFilterDaemon}
              onChange={e => setLogFilterDaemon(e.target.value as any)}
              className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-slate-200 text-[11px]"
            >
              <option value="ALL">All Daemons</option>
              <option value="run.ps1">run.ps1</option>
              <option value="collector.py">collector.py</option>
              <option value="validator.py">validator.py</option>
              <option value="analyzer.py">analyzer.py</option>
              <option value="generator.py">generator.py</option>
              <option value="risk.py">risk.py</option>
              <option value="executor.py">executor.py</option>
              <option value="self_heal.py">self_heal.py</option>
              <option value="upgrader.py">upgrader.py</option>
            </select>

            <select
              value={logFilterStream}
              onChange={e => setLogFilterStream(e.target.value as any)}
              className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-slate-200 text-[11px]"
            >
              <option value="ALL">stdout + stderr</option>
              <option value="stdout">*.out.log (stdout)</option>
              <option value="stderr">*.err.log (stderr)</option>
            </select>
          </div>
        </div>

        <div className="bg-slate-950 border border-slate-800 rounded-lg p-3 h-56 overflow-y-auto font-mono text-[11px] space-y-1">
          {filteredLogs.length === 0 ? (
            <div className="text-slate-500">No logs matching current filter.</div>
          ) : (
            filteredLogs.map(log => (
              <div key={log.id} className="flex items-start gap-2 leading-relaxed">
                <span className="text-slate-500 shrink-0">{log.timestamp}</span>
                <span className={`shrink-0 px-1 rounded text-[10px] ${
                  log.stream === 'stderr'
                    ? 'bg-rose-500/20 text-rose-300'
                    : 'bg-slate-800 text-amber-300'
                }`}>
                  {log.daemon}
                </span>
                <span className={
                  log.level === 'ERROR'
                    ? 'text-rose-400'
                    : log.level === 'WARNING'
                    ? 'text-amber-300'
                    : 'text-slate-300'
                }>
                  {log.message}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
