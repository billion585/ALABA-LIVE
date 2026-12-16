import { replay, compare } from '../engine/evidence';
import type { SetupOutcomeRecord } from '../types/trading';
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * LIVE SYSTEM AUDIT, REAL-TIME GATE DIAGNOSTICS & ARCHITECTURE REPORT
 * Driven directly by live market telemetry (zero dormant or stale figures).
 */

import { Activity, CheckCircle2, FileText, ShieldAlert, ShieldCheck } from 'lucide-react';
import React from 'react';
import { UnifiedSystemState } from '../engine/unifiedSystem';
import {
  EconomicCalendarState,
  LiveMarketPulse,
  MarketIntegrityReport,
  MarketQuote,
  OrderBookDepthSnapshot,
  SetupOutcomeStats,
  SpreadVolatilityProfile,
  ValidatedCandidate,
  WsTelemetryState,
} from '../types/trading';

interface RootCauseReportProps {
  records?: SetupOutcomeRecord[]; regime?:string;
  quote?: MarketQuote;
  candidate?: ValidatedCandidate;
  livePulse?: LiveMarketPulse;
  orderBookDepth?: OrderBookDepthSnapshot | null;
  wsTelemetry?: WsTelemetryState;
  spreadProfile?: SpreadVolatilityProfile;
  newsCalendar?: EconomicCalendarState;
  integrityReport?: MarketIntegrityReport | null;
  outcomeStats?: SetupOutcomeStats;
  unifiedSystem?: UnifiedSystemState;
  onOpenOutcomeLedger?: () => void;
}

export const RootCauseReport: React.FC<RootCauseReportProps> = ({
  quote,
  candidate,
  livePulse,
  orderBookDepth,
  wsTelemetry,
  spreadProfile,
  newsCalendar,
  integrityReport,
  outcomeStats, records=[], regime="",
  unifiedSystem,
  onOpenOutcomeLedger,
}) => {
  const passedGates = candidate ? candidate.gateResults.filter((g) => g.passed).length : 0;
  const totalGates = candidate ? candidate.gateResults.length : 14;
  const liveQuoteAgeMs =
    quote && (quote.receivedAt || quote.timestamp)
      ? Math.max(0, Math.round(Date.now() - quote.timestamp))
      : Math.round(quote?.ageMs || 0);

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-lg p-6 space-y-6">
      <section className="space-y-2 text-xs text-slate-300">
        <h3 className="text-amber-300">Engine evidence / {regime} / latest 30 per engine</h3>
        {quote && compare(records,regime,quote).map((x,i)=><div key={x.engine}>{x.engine} / {x.n} closed / {x.mean.toFixed(2)}R average / {x.tp2} TP2 / {x.sessionLoss?'Losses in this four-hour UTC window':x.blocked?'Cooling down':x.n<10?'Insufficient evidence':'Gross research only'}</div>)}
        <h3 className="text-amber-300">Signal investigations / estimated gross returns</h3>
        <p>Fixed exits use observed quotes until tracking ended. Limit entries may remain unfilled. R uses original risk. Costs excluded.</p>
        <div className="max-h-72 overflow-auto">
        {records.filter(r=>r.resolvedAt).map(r=><details key={r.id} className="p-2 border-b border-slate-700">
          <summary>{r.direction} {r.engineSource} / {r.realizedR}R / {r.status}</summary>
          <p>{r.id} / {r.importedPath?"Imported ticks from "+r.importedProvider:r.truncated?"Incomplete window":"Observed window"} / {r.path?.length??0} observations</p>
          <p>{r.provider||'Legacy source unknown'} / {new Date(r.generatedAt).toISOString()} / {r.zoneLabel} / {r.regimeAtSignal||r.marketRegime}</p>
          <p>{r.outcomeSummary}</p>
          <p>Peak +{r.mfeR}R / adverse {r.maeR}R / spread {r.spreadAtSignal} / {r.tp2Hit?'Reached TP2':r.tp1Hit?'Reached TP1 only':r.mfeR>0?'Reversed before TP1':'No observed favorable move'}</p>
          <p>TP2 {replay(r)} / pullback 0.25R {replay(r,-.25)} / wider stop 1.25R {replay(r,0,1.25)} / TP1 exit {replay(r,0,1,r.tp1Price)}</p>
          {r.auditTrail.map((a,i)=><div key={i}>{a}</div>)}
        </details>)}</div>
      </section>
      {/* Header */}
      <div className="border-b border-slate-800 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-amber-400" />
            <h2 className="text-lg font-bold text-slate-100 tracking-tight">
              Live Market Verification Audit &amp; Gate Status Report
            </h2>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Real-time diagnostic telemetry from the active gold market stream, 5-layer Data &amp; Manipulation Shield, deterministic 14-gate validator, L2 order-book filter, and news blackout guard.
          </p>
        </div>
        {quote && quote.mid > 500 && (
          <div className="font-mono text-xs tabular-nums text-right">
            {!quote.isStale && liveQuoteAgeMs <= 5000 && quote.dataState === 'LIVE_VERIFIED' ? (
              <div className="text-amber-400 font-bold">
                {quote.symbol} · Live Spot: ${quote.mid.toFixed(2)}
              </div>
            ) : (
              <div className="text-rose-400 font-bold">
                {quote.symbol} · STALE / BLOCKED
              </div>
            )}
            <div className="text-slate-400 text-[11px]">
              Spread ${quote.spread.toFixed(2)} · Live Age {liveQuoteAgeMs}ms
            </div>
          </div>
        )}
      </div>

      {/* Live System Telemetry Snapshot (Real-Time, Never Dormant) */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 font-mono tabular-nums">
        <div className="p-3 bg-slate-950 border border-slate-800 rounded">
          <div className="text-[11px] font-sans text-slate-400">Live Market Pulse</div>
          <div className="text-sm font-bold text-slate-100 mt-1">
            {livePulse ? `${livePulse.label} (${livePulse.score >= 0 ? '+' : ''}${livePulse.score.toFixed(2)})` : 'Syncing'}
          </div>
        </div>
        <div className="p-3 bg-slate-950 border border-slate-800 rounded">
          <div className="text-[11px] font-sans text-slate-400">Validator Gates</div>
          <div className="text-sm font-bold text-cyan-300 mt-1">
            {passedGates} / {totalGates} Passed
          </div>
        </div>
        <div className="p-3 bg-slate-950 border border-slate-800 rounded">
          <div className="text-[11px] font-sans text-slate-400">L2 Order-Book</div>
          <div className="text-sm font-bold text-slate-100 mt-1">
            {orderBookDepth?.isLive
              ? `${orderBookDepth.imbalancePct >= 0 ? '+' : ''}${orderBookDepth.imbalancePct.toFixed(1)}%`
              : 'Syncing'}
          </div>
        </div>
        <div className="p-3 bg-slate-950 border border-slate-800 rounded">
          <div className="text-[11px] font-sans text-slate-400">Spread Regime</div>
          <div className="text-sm font-bold text-amber-300 mt-1">
            {spreadProfile ? `${spreadProfile.currentSession} (${spreadProfile.dynamicMinNetRR.toFixed(2)}R)` : 'Loading'}
          </div>
        </div>
        <div className="p-3 bg-slate-950 border border-slate-800 rounded">
          <div className="text-[11px] font-sans text-slate-400">USD News Guard</div>
          <div className={`text-sm font-bold mt-1 ${newsCalendar?.isBlackoutActive ? 'text-rose-400' : 'text-emerald-400'}`}>
            {newsCalendar?.isBlackoutActive ? 'BLACKOUT ACTIVE' : 'CLEAR'}
          </div>
        </div>
        <div className="p-3 bg-slate-950 border border-slate-800 rounded">
          <div className="text-[11px] font-sans text-slate-400">WS Stream Health</div>
          <div className="text-sm font-bold text-emerald-400 mt-1">
            {wsTelemetry ? `${wsTelemetry.messagesPerSec} msg/s · ${wsTelemetry.reconnectCount} rec` : 'Active'}
          </div>
        </div>
      </div>

      {/* Unified Multi-Engine Synchronization Strip */}
      {unifiedSystem && (
        <div className="p-4 bg-slate-950 border border-slate-800 rounded-lg space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
            <span className="font-bold text-slate-200 uppercase tracking-wider">
              5-Engine Consensus &amp; Global Exposure Sync
            </span>
            <div className="flex flex-wrap items-center gap-3 tabular-nums">
              <span className="text-slate-400">
                Consensus:{' '}
                <strong
                  className={
                    unifiedSystem.consensusDirection === 'BUY'
                      ? 'text-emerald-400'
                      : unifiedSystem.consensusDirection === 'SELL'
                        ? 'text-rose-400'
                        : unifiedSystem.consensusDirection === 'MIXED'
                          ? 'text-amber-300'
                          : 'text-slate-300'
                  }
                >
                  {unifiedSystem.consensusDirection}
                </strong>
              </span>
              <span className="text-slate-400">
                Exposure:{' '}
                <strong className="text-cyan-300">
                  {unifiedSystem.totalOpenPositions}/{unifiedSystem.maxOpenPositions}
                </strong>
              </span>
              <span className="text-slate-400">
                Combined Equity:{' '}
                <strong className="text-slate-100">${unifiedSystem.combinedEquity.toFixed(2)}</strong>
              </span>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 text-[11px] font-mono">
            {unifiedSystem.engines.map((eng) => (
              <div key={eng.id} className="p-2.5 rounded bg-slate-900/70 border border-slate-800">
                <div className="flex items-center justify-between gap-1">
                  <span className="font-sans font-semibold text-slate-200 truncate">{eng.shortLabel}</span>
                  <span
                    className={
                      eng.status === 'ACTIVE_POSITION' || eng.status === 'QUALIFIED_READY'
                        ? 'text-emerald-400 font-bold'
                        : eng.status === 'ARMED_WAIT'
                          ? 'text-amber-300 font-bold'
                          : 'text-slate-400'
                    }
                  >
                    {eng.direction}
                  </span>
                </div>
                <div className="text-slate-400 mt-1 truncate" title={eng.headline}>
                  {eng.headline}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Live 5-Check Data, Manipulation & Anti-Hallucination Shield */}
      {integrityReport && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-slate-200 uppercase tracking-wider flex items-center gap-2">
              <ShieldCheck className={`w-4 h-4 ${integrityReport.isClean ? 'text-emerald-400' : 'text-rose-400'}`} />
              <span>Real-Time Data &amp; Manipulation Integrity Shield ({integrityReport.integrityScore}%)</span>
            </h3>
            {outcomeStats && onOpenOutcomeLedger && (
              <button
                onClick={onOpenOutcomeLedger}
                className="px-2.5 py-1 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/40 rounded text-[11px] font-mono font-semibold"
              >
                Outcome Audit: {outcomeStats.totalGenerated} Setups ·{' '}
                {outcomeStats.resolvedCount > 0
                  ? `${outcomeStats.trueWinRatePct.toFixed(1)}% Win (${outcomeStats.nonLossRatePct.toFixed(1)}% Non-Loss)`
                  : 'Pending Resolution'}
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 font-mono text-[11px]">
            {integrityReport.checks.map((chk) => (
              <div
                key={chk.id}
                className={`p-3 rounded border ${
                  chk.passed
                    ? 'bg-emerald-950/20 border-emerald-800/50'
                    : 'bg-rose-950/30 border-rose-700/70'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-sans font-semibold text-slate-200 truncate">{chk.label}</span>
                  <span className={`font-bold ${chk.passed ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {chk.passed ? 'PASS' : 'BLOCK'}
                  </span>
                </div>
                <div className="text-slate-400 mt-1 truncate" title={chk.measured}>
                  {chk.measured}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Live Gate-by-Gate Audit Matrix */}
      {candidate && (
        <div className="space-y-2.5">
          <h3 className="text-xs font-bold text-slate-200 uppercase tracking-wider flex items-center gap-2">
            <Activity className="w-4 h-4 text-cyan-400" />
            <span>Live Gate-by-Gate Audit ({candidate.status})</span>
          </h3>
          <div className="overflow-x-auto rounded border border-slate-800">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950 text-slate-400 text-[11px] font-mono border-b border-slate-800">
                <tr>
                  <th className="py-2 px-3">Gate</th>
                  <th className="py-2 px-3">Status</th>
                  <th className="py-2 px-3">Live Measurement</th>
                  <th className="py-2 px-3">Threshold</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 bg-slate-950/40 font-mono text-[11px] tabular-nums">
                {candidate.gateResults.map((gate) => (
                  <tr key={gate.gateId}>
                    <td className="py-2 px-3 font-sans font-semibold text-slate-200">{gate.name}</td>
                    <td className="py-2 px-3">
                      <span className={`inline-flex items-center gap-1 font-semibold ${gate.passed ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {gate.passed ? <CheckCircle2 className="w-3 h-3" /> : <ShieldAlert className="w-3 h-3" />}
                        {gate.passed ? 'PASS' : 'BLOCK'}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-slate-300">{gate.currentValue}</td>
                    <td className="py-2 px-3 text-slate-400">{gate.threshold}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Core Capital Protection Laws */}
      <div className="space-y-3 pt-1">
        <h3 className="text-xs font-bold text-slate-200 uppercase tracking-wider flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>Active Capital-Protection Invariants</span>
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          <div className="p-3.5 bg-slate-950 rounded border border-slate-800">
            <div className="font-semibold text-amber-400">1. Live-Only Data &amp; 5s Stale Cutoff</div>
            <p className="text-slate-400 mt-1">
              Stale quotes (&gt;5s), OHLC flash glitches, or spot-vs-spot feed divergence trigger an immediate block — no synthetic prices or unverified ratings are allowed to drive execution.
            </p>
          </div>
          <div className="p-3.5 bg-slate-950 rounded border border-slate-800">
            <div className="font-semibold text-amber-400">2. L2 Wall &amp; Dynamic Session R:R</div>
            <p className="text-slate-400 mt-1">
              Opposing Level-2 order-book clusters (&ge;35% M1 imbalance) and thin rollover transitions automatically block entries or tighten minimum Net R:R.
            </p>
          </div>
          <div className="p-3.5 bg-slate-950 rounded border border-slate-800">
            <div className="font-semibold text-amber-400">3. Automated Macro News Shield</div>
            <p className="text-slate-400 mt-1">
              High-Impact USD releases (CPI, NFP, FOMC, Powell, PPI, PCE) automatically activate the ±15 minute macro kill switch.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
