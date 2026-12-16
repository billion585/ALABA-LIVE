/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * GEMINI-NEON TRADING ENGINE v2.0 — REAL-TIME AUTONOMOUS SCALP WORKSTATION
 */

import React from 'react';
import {
  Activity,
  AlertOctagon,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Cpu,
  Database,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Square,
  Zap,
} from 'lucide-react';
import { GeminiNeonEngineState, NeonModelId } from '../types/neonEngine';
import { MarketQuote } from '../types/trading';

interface GeminiNeonEnginePanelProps {
  state: GeminiNeonEngineState;
  quote: MarketQuote;
  autoExecuteEnabled: boolean;
  onToggleRunning: () => void;
  onReinitializeEngine: () => void;
  onManualRetrain: () => void;
  isReinitializing: boolean;
}

export const GeminiNeonEnginePanel: React.FC<GeminiNeonEnginePanelProps> = ({
  state,
  quote,
  autoExecuteEnabled,
  onToggleRunning,
  onReinitializeEngine,
  onManualRetrain,
  isReinitializing,
}) => {
  const observed=quote.timestamp>0&&!quote.isStale&&Date.now()-quote.timestamp<=5000;
  const passedLayers = state.layers.filter((l) => l.passed).length;

  return (
    <div className="space-y-6">
      {/* Top Engine Control & Strict Verdict Header */}
      <section className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <Cpu className="w-5 h-5 text-cyan-400" />
              <h2 className="text-lg font-bold text-slate-100 tracking-tight">
                Gemini-Neon Trading Engine v2.0
              </h2>
              <span
                className={`px-2 py-0.5 rounded text-[11px] font-mono font-semibold border ${
                  state.isRunning
                    ? 'bg-emerald-950/70 text-emerald-300 border-emerald-700/60'
                    : 'bg-slate-800 text-slate-400 border-slate-700'
                }`}
              >
                {state.isRunning ? 'LOOP ACTIVE' : 'PAUSED'}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Hybrid statistical + 3-model adaptive ensemble + rule heuristics gated by 3 independent confirmation layers (≥97% confidence, ±5s cross-market alignment, real-time risk cap).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              onClick={onToggleRunning}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors border ${
                state.isRunning
                  ? 'bg-slate-950 text-amber-300 border-amber-700/60 hover:bg-slate-800'
                  : 'bg-emerald-500 text-slate-950 border-emerald-400 hover:bg-emerald-400'
              }`}
            >
              {state.isRunning ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{state.isRunning ? 'Pause Loop' : 'Start Loop'}</span>
            </button>

            

            <button
              onClick={onManualRetrain}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-950 hover:bg-slate-800 text-slate-200 border border-slate-700 flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5 text-purple-400" />
              <span>Retrain on observed bars</span>
            </button>

            <button
              onClick={onReinitializeEngine}
              disabled={isReinitializing}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-slate-950 flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isReinitializing ? 'animate-spin' : ''}`} />
              <span>{isReinitializing ? 'Reloading Adapters...' : 'Re-Init & Reload Adapters'}</span>
            </button>
          </div>
        </div>

        {/* Live Ingestion Telemetry Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs font-mono tabular-nums">
          <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
            <span className="text-[11px] text-slate-500 block">Live XAUUSD</span>
            <span className={`text-sm font-bold ${!quote.isStale && quote.dataState === 'LIVE_VERIFIED' && quote.ageMs <= 5000 && quote.mid > 500 ? 'text-amber-300' : 'text-rose-400'}`}>
              {!quote.isStale && quote.dataState === 'LIVE_VERIFIED' && quote.ageMs <= 5000 && quote.mid > 500
                ? `$${quote.mid.toFixed(2)}`
                : quote.mid > 500
                  ? 'STALE / BLOCKED'
                  : 'Syncing...'}
            </span>
          </div>
          <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
            <span className="text-[11px] text-slate-500 block">Tick Age / Latency</span>
            <span className={`text-sm font-bold ${state.measuredLatencyMs > 5000 ? 'text-rose-400' : 'text-emerald-400'}`}>
              {quote.timestamp>0?Math.max(0,Date.now()-quote.timestamp)+"ms":"--"}
            </span>
          </div>
          <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
            <span className="text-[11px] text-slate-500 block">Ensemble Prob</span>
            <span
              className={`text-sm font-bold ${
                state.ensembleProbability >= 0.97 ? 'text-emerald-400' : 'text-slate-200'
              }`}
            >
              {observed&&state.cycleCount>0&&state.layers.some(l=>l.passed)?(state.ensembleProbability*100).toFixed(2)+'%':'--'}
            </span>
          </div>
          <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
            <span className="text-[11px] text-slate-500 block">Layers Confirmed</span>
            <span className={`text-sm font-bold ${passedLayers === 3 ? 'text-emerald-400' : 'text-amber-300'}`}>
              {passedLayers} / 3
            </span>
          </div>
          <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
            <span className="text-[11px] text-slate-500 block">Daily Trade Cap</span>
            <span className="text-sm font-bold text-slate-200">
              {state.dailyTradesCount} / {state.maxDailyTrades}
            </span>
          </div>
          <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
            <span className="text-[11px] text-slate-500 block">Data &amp; Manip Shield</span>
            <span
              className={`text-sm font-bold ${
                state.integrityStatusLabel === 'CLEAN'
                  ? 'text-emerald-400'
                  : state.integrityStatusLabel === 'SYNCING'
                    ? 'text-amber-300'
                    : 'text-rose-400'
              }`}
            >
              {state.integrityStatusLabel || 'SYNCING'} ({state.integrityScore ?? 0}%)
            </span>
          </div>
        </div>

        {/* Strict Verdict Banner — Never displays a trade proposal unless ALL 3 layers succeed */}
        {state.activePosition ? (
          <div className="p-4 rounded-xl border bg-cyan-950/40 border-cyan-500/60 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                {state.activePosition.direction === 'BUY' ? (
                  <ArrowUpRight className="w-6 h-6 text-emerald-400" />
                ) : (
                  <ArrowDownRight className="w-6 h-6 text-rose-400" />
                )}
                <div>
                  <div className="text-sm font-bold text-cyan-200">
                    ACTIVE POSITION: {state.activePosition.direction} {state.activePosition.lots.toFixed(2)} lots XAUUSD @ ${state.activePosition.entryPrice.toFixed(2)}
                  </div>
                  <div className="text-xs text-slate-300 font-mono tabular-nums mt-0.5">
                    SL: ${state.activePosition.stopLossPrice.toFixed(2)}{' '}
                    {state.activePosition.profitRatchetLocked
                      ? '(PROFIT RATCHET LOCKED)'
                      : state.activePosition.breakevenLocked
                        ? '(BE SHIELD LOCKED)'
                        : '(ATR Structural · Auto-BE @ +0.30R · Ratchet @ +0.55R)'}{' '}
                    · TP1/TP2: ${state.activePosition.tpMinPrice.toFixed(2)} / ${state.activePosition.tpMaxPrice.toFixed(2)}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="text-right font-mono tabular-nums">
                  <div className={`text-base font-bold ${state.activePosition.unrealizedUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {state.activePosition.unrealizedUsd >= 0 ? '+' : ''}${state.activePosition.unrealizedUsd.toFixed(2)}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {state.activePosition.unrealizedPct >= 0 ? '+' : ''}{state.activePosition.unrealizedPct.toFixed(3)}%
                  </div>
                </div>
                
              </div>
            </div>
          </div>
        ) : state.verifiedProposal && state.currentVerdict === 'READY_FOR_EXECUTION' ? (
          <div className="p-4 rounded-xl border bg-emerald-950/50 border-emerald-500/70 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-emerald-300 font-bold text-sm">
                <ShieldCheck className="w-5 h-5" />
                <span>
                  ALL 3 CONFIRMATION LAYERS PASSED — READY: {state.verifiedProposal.direction} XAUUSD @ ${state.verifiedProposal.entryPrice.toFixed(2)}
                </span>
              </div>
              <div className="text-xs font-mono text-slate-300 tabular-nums">
                Ensemble {(state.verifiedProposal.ensembleProbability * 100).toFixed(2)}% · Size {state.verifiedProposal.lots.toFixed(2)} lots (Risk ${state.verifiedProposal.riskUsd.toFixed(2)}) · ATR SL ${state.verifiedProposal.stopLossPrice.toFixed(2)} · TP1 ${state.verifiedProposal.tpMinPrice.toFixed(2)} · TP2 ${state.verifiedProposal.tpMaxPrice.toFixed(2)}
              </div>
            </div>
            
          </div>
        ) : (
          <div className="p-4 rounded-xl border bg-slate-950 border-slate-700/80 flex items-start gap-3">
            <AlertOctagon className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-bold text-slate-100 font-mono">
                VERDICT: NO TRADE
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                {state.noTradeReason || 'Confidence below 97.00% or independent confirmation layer incomplete. All unconfirmed trade proposals remain suppressed.'}
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Three Independent Confirmation Layers */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {state.layers.map((layer) => (
          <div
            key={layer.layer}
            className={`p-4 rounded-xl border space-y-2 ${
              layer.passed
                ? 'bg-emerald-950/20 border-emerald-700/50'
                : 'bg-slate-900 border-slate-800'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-200">{layer.label}</span>
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-mono font-bold ${
                  layer.passed ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {layer.passed ? <CheckCircle2 className="w-3.5 h-3.5" /> : <ShieldAlert className="w-3.5 h-3.5" />}
                {layer.passed ? 'PASS' : 'HOLD'}
              </span>
            </div>
            <div className="flex items-baseline justify-between font-mono text-xs tabular-nums">
              <span className="text-slate-100 font-semibold">{layer.measuredValue}</span>
              <span className="text-slate-500">Req: {layer.threshold}</span>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">{layer.details}</p>
          </div>
        ))}
      </section>

      {/* Hybrid Pipeline Breakdown: Adaptive ML Models + Statistical & Rule Filters */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* 3 Adaptive ML Models + Self-Audit / Auto-Repair Status */}
        <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 flex items-center gap-2">
              <Activity className="w-4 h-4 text-cyan-400" />
              <span>Adaptive ML Ensemble &amp; Self-Repair Telemetry</span>
            </h3>
            <span className="text-[11px] font-mono text-slate-400">
              Auto-Reset &lt;0.85 for 10m · Online Grad &gt;1% Risk Loss
            </span>
          </div>

          <div className="space-y-3">
            {(Object.keys(state.models) as NeonModelId[]).map((id) => {
              const m = state.models[id];
              const lowConfMins = m.lowConfidenceSinceMs
                ? ((Date.now() - m.lowConfidenceSinceMs) / 60000).toFixed(1)
                : null;
              return (
                <div key={id} className="p-3 bg-slate-950 border border-slate-800 rounded-lg space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-200">{m.name}</span>
                    <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums">
                      <span className={m.directionProbability >= 0.97 ? 'text-emerald-400 font-bold' : 'text-cyan-300'}>
                        Prob: {observed?(m.directionProbability*100).toFixed(1)+'%':'--'}
                      </span>
                      <span className={m.confidence < 0.85 ? 'text-amber-400 font-semibold' : 'text-slate-300'}>
                        Conf: {observed?(m.confidence*100).toFixed(1)+'%':'--'}
                      </span>
                      <span className="text-slate-500">
                        Grad: {m.gradientUpdatesCount} · Repairs: {m.autoRepairCount}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
                    <span>Weights: [{m.weights.map((w) => w.toFixed(2)).join(', ')}]</span>
                    {lowConfMins && (
                      <span className="text-amber-400">Low conf timer: {lowConfMins}m / 10.0m</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Statistical Filters, Rule Heuristics & Cross-Market Feeds */}
        <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
            Statistical Filters, Heuristics &amp; Cross-Market Feeds
          </h3>

          <div className="p-3 bg-slate-950 border border-slate-800 rounded-lg space-y-1 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-200">Statistical Filters</span>
              <span className={`font-mono text-[11px] font-bold ${state.statisticalFilters.passed ? 'text-emerald-400' : 'text-amber-400'}`}>
                {state.statisticalFilters.passed ? 'PASS' : 'FILTERED'}
              </span>
            </div>
            <p className="text-[11px] font-mono text-slate-400 tabular-nums">{state.statisticalFilters.summary}</p>
          </div>

          <div className="p-3 bg-slate-950 border border-slate-800 rounded-lg space-y-1 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-200">Rule-Based Heuristics (VWAP &amp; S/R)</span>
              <span className={`font-mono text-[11px] font-bold ${state.ruleHeuristics.passed ? 'text-emerald-400' : 'text-amber-400'}`}>
                {state.ruleHeuristics.passed ? 'PASS' : 'STANDBY'}
              </span>
            </div>
            <p className="text-[11px] font-mono text-slate-400 tabular-nums">{state.ruleHeuristics.summary}</p>
          </div>

          <div className="p-3 bg-slate-950 border border-slate-800 rounded-lg space-y-2 text-xs">
            <div className="font-semibold text-slate-200">Correlated Live Feeds (±5s Check)</div>
            {state.crossMarketAssets.length === 0 ? (
              <p className="text-[11px] text-slate-500">Synchronizing correlated gold feeds...</p>
            ) : (
              <div className="space-y-1 font-mono text-[11px] tabular-nums">
                {state.crossMarketAssets.map((asset) => {
                  const stalePeer = Boolean(asset.isStale || asset.ageSeconds > 30);
                  return (
                    <div key={asset.symbol} className="flex items-center justify-between">
                      <span className="text-slate-300">{asset.symbol}</span>
                      <span className={stalePeer ? 'text-slate-500' : 'text-slate-200'}>
                        {stalePeer
                          ? 'STALE / UNVERIFIED'
                          : `$${asset.price.toFixed(2)} (${asset.changePercent >= 0 ? '+' : ''}${asset.changePercent}%)`}
                      </span>
                      <span className={asset.aligned ? 'text-emerald-400' : stalePeer ? 'text-rose-400' : 'text-slate-500'}>
                        {stalePeer ? `${asset.ageSeconds}s · STALE` : `${asset.ageSeconds}s · ${asset.aligned ? 'ALIGNED' : 'WAIT'}`}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Post-Trade Human-Readable Summaries (Shown ONLY after a trade closes) */}
      <section className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
            Post-Trade Human-Readable Validation Summaries ({state.closedSummaries.length})
          </h3>
          <span className="text-[11px] text-slate-500">
            Published strictly after position closure with full 3-layer validation &amp; corrective audit
          </span>
        </div>

        {state.closedSummaries.length === 0 ? (
          <div className="p-4 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-500">
            No closed Neon v2.0 trades yet. Summaries appear automatically after a verified position closes.
          </div>
        ) : (
          <div className="space-y-3">
            {state.closedSummaries.map((trade) => (
              <div key={trade.id} className="p-4 bg-slate-950 border border-slate-800 rounded-lg space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono font-bold text-slate-200">
                    {trade.direction} · {trade.exitReason} · {trade.holdDurationSec}s
                  </span>
                  <span className={`font-mono font-bold tabular-nums ${trade.realizedUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {trade.realizedUsd >= 0 ? '+' : ''}${trade.realizedUsd.toFixed(2)} ({trade.realizedPct >= 0 ? '+' : ''}{trade.realizedPct.toFixed(2)}%)
                  </span>
                </div>
                <p className="text-slate-300 leading-relaxed">{trade.humanReadableSummary}</p>
                <div className="text-[11px] font-mono text-slate-500">
                  Trace: {trade.sourceTraceId} · Corrective Action: {trade.correctiveActionTaken}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Timestamped Hash-Chained Immutable Ledger */}
      <section className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 flex items-center gap-2">
            <Database className="w-4 h-4 text-amber-400" />
            <span>Timestamped Immutable Decision Ledger ({state.ledger.length} records)</span>
          </h3>
          <span className="text-[11px] font-mono text-slate-500">Append-Only Hash-Chained Audit Trail</span>
        </div>

        <div className="overflow-x-auto max-h-72 overflow-y-auto rounded-lg border border-slate-800">
          <table className="w-full text-left text-[11px] font-mono tabular-nums">
            <thead className="bg-slate-950 text-slate-400 sticky top-0 border-b border-slate-800">
              <tr>
                <th className="py-2 px-3">#</th>
                <th className="py-2 px-3">UTC Timestamp</th>
                <th className="py-2 px-3">Event</th>
                <th className="py-2 px-3">Verdict</th>
                <th className="py-2 px-3">Details</th>
                <th className="py-2 px-3">Hash</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 bg-slate-950/40">
              {state.ledger.map((row) => (
                <tr key={row.seq}>
                  <td className="py-2 px-3 text-slate-500">{row.seq}</td>
                  <td className="py-2 px-3 text-slate-400 whitespace-nowrap">{row.isoTime.slice(11, 23)}Z</td>
                  <td className="py-2 px-3 text-cyan-300 whitespace-nowrap">{row.eventType}</td>
                  <td className="py-2 px-3 whitespace-nowrap">
                    <span
                      className={
                        row.verdict === 'READY' || row.verdict === 'EXECUTED'
                          ? 'text-emerald-400 font-bold'
                          : row.verdict === 'REPAIRED'
                            ? 'text-purple-400 font-bold'
                            : row.verdict === 'DISCARDED'
                              ? 'text-rose-400 font-bold'
                              : 'text-slate-400'
                      }
                    >
                      {row.verdict}
                    </span>
                  </td>
                  <td className="py-2 px-3 text-slate-300 font-sans">{row.summary}</td>
                  <td className="py-2 px-3 text-slate-500 whitespace-nowrap">{row.hash}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
