import {PaperOutcomes} from './PaperOutcomes';
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * SETUP OUTCOME LEDGER WINDOW
 * Real-time verifiable audit window recording every setup generated across all engines
 * and tracking its TRUE FINAL OUTCOME (TP1/TP2/TP3 Hit, Breakeven Saved, or SL Hit).
 */

import React, { useMemo, useState } from 'react';
import {
  Activity,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  ShieldCheck,
  Target,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
  XCircle,
} from 'lucide-react';
import {
  SetupOutcomeEngineSource,
  SetupOutcomeRecord,
  SetupOutcomeStats,
  SetupTrueOutcomeStatus,
} from '../types/trading';

interface SetupOutcomeLedgerModalProps {
  isOpen: boolean;
  onClose: () => void;
  records: SetupOutcomeRecord[];
  stats: SetupOutcomeStats;
  onClearResolved: () => void;
  onDeleteRecord: (id: string) => void;
  paper:import('./PaperDesk').Report|null;offline:boolean;history:import('../types/trading').TradeJournalEntry[];
  liveSpotPrice: number;
}

const ENGINE_LABELS: Record<SetupOutcomeEngineSource, string> = {
  M1_10_STAGE: 'M1 10-Stage',
  AURA_CORE_V5: 'AURA v5',
  DECISION_ENGINE: '14-Gate Core',
  GEMINI_NEON_V2: 'Neon v2.0',
  DAEMON_PIPELINE: '8-Daemon',
};

export const SetupOutcomeLedgerModal: React.FC<SetupOutcomeLedgerModalProps> = ({
  isOpen,
  onClose,
  records,
  stats,
  onClearResolved,
  onDeleteRecord,
  paper,offline,history,
  liveSpotPrice,
}) => {
  const [research,setResearch]=useState(false);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'LIVE' | 'WINS' | 'BE' | 'LOSSES'>('ALL');
  const [engineFilter, setEngineFilter] = useState<'ALL' | SetupOutcomeEngineSource>('ALL');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      if (engineFilter !== 'ALL' && r.engineSource !== engineFilter) return false;
      if (statusFilter === 'LIVE') return !!r.provider && r.status === 'TRACKING_LIVE';
      if (statusFilter === 'WINS') return !!r.provider && !!r.resolvedAt && r.realizedR > 0;
      if (statusFilter === 'BE') return !!r.provider && !!r.resolvedAt && r.realizedR === 0;
      if (statusFilter === 'LOSSES') return !!r.provider && !!r.resolvedAt && r.realizedR < 0;
      return true;
    });
  }, [records, statusFilter, engineFilter]);

  if (!isOpen) return null;

  const getStatusBadge = (rec: SetupOutcomeRecord) => {
    switch (rec.status) {
      case 'TRACKING_LIVE':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-cyan-950/80 text-cyan-300 border border-cyan-700/70">
            <Activity className="w-3 h-3" />
            TRACKING LIVE
          </span>
        );
      case 'HIT_TP3':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/50">
            <Award className="w-3 h-3" />
            FULL TP3 HIT
          </span>
        );
      case 'HIT_TP2':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-950/90 text-emerald-300 border border-emerald-600/60">
            <CheckCircle2 className="w-3 h-3" />
            TP2 HIT
          </span>
        );
      case 'HIT_TP1_BE':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-950/70 text-emerald-400 border border-emerald-700/50">
            <CheckCircle2 className="w-3 h-3" />
            {rec.tp1Hit ? 'TP1 WON + BE' : 'BE LOCK WIN'}
          </span>
        );
      case 'BREAKEVEN_SAVED':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-950/70 text-amber-300 border border-amber-700/60">
            <ShieldCheck className="w-3 h-3" />
            ENTRY BE SAVED
          </span>
        );
      case 'PROFIT_LOCK':return <span className="text-teal-300">AUTO PROFIT LOCK</span>;
      case 'BE_SLIPPAGE':return <span className="text-rose-300">PROTECTED STOP LOSS</span>;
      case 'STALL_EXIT':return <span>STALL EXIT</span>;
      case 'TIME_EXIT':return <span>TIME STOP</span>;
      case 'HIT_SL':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-rose-950/80 text-rose-300 border border-rose-700/70">
            <XCircle className="w-3 h-3" />
            SL HIT
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-800 text-slate-300 border border-slate-700">
            {rec.outcomeSummary?.includes('BE LOCK WIN')?'AUTO PROFIT LOCK':rec.outcomeSummary?.includes('TIME-STOP')?'TIME STOP':rec.outcomeSummary?.includes('STALL')?'STALL EXIT':'LEGACY CLOSE'}
          </span>
        );
    }
  };

  const handleExportCsv = () => {
    const header = [
      'ID',
      'UTC Time',
      'Engine',
      'Symbol',
      'Direction',
      'Grade',
      'Confidence',
      'Entry',
      'SL',
      'TP1',
      'TP2',
      'TP3',
      'Status',
      'Exit Price',
      'Realized R',
      'Est PnL USD',
      'MFE R',
      'MAE R',
      'Summary',
    ].join(',');
    const rows = records.map((r) =>
      [
        r.id,
        new Date(r.generatedAt).toISOString(),
        r.engineSource,
        r.symbol,
        r.direction,
        r.grade,
        r.confidenceScore,
        r.entryPrice.toFixed(2),
        r.stopLossPrice.toFixed(2),
        r.tp1Price.toFixed(2),
        r.tp2Price.toFixed(2),
        r.tp3Price.toFixed(2),
        r.status,
        r.exitPrice !== null ? r.exitPrice.toFixed(2) : '',
        r.realizedR.toFixed(2),
        r.estimatedPnlUsd.toFixed(2),
        r.mfeR.toFixed(2),
        r.maeR.toFixed(2),
        `"${r.outcomeSummary.replace(/"/g, '""')}"`,
      ].join(',')
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zacks-setup-outcomes-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-3 sm:p-6">
      <div className="w-full max-w-6xl max-h-[90vh] bg-slate-900 border border-slate-700/90 rounded-xl shadow-2xl flex flex-col overflow-hidden">
        {/* Window Header */}
        <div className="px-5 py-4 bg-slate-950 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Target className="w-5 h-5 text-amber-400" />
              <h2 className="text-base font-bold text-slate-100">
                Paper outcomes
              </h2>
              <span className="px-2 py-0.5 rounded bg-cyan-950/80 border border-cyan-700/60 text-cyan-300 font-mono text-[11px] font-semibold">
                AUTOMATIC EXITS
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Executed positions and analytical signals are counted separately.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {research && records.length > 0 && (
              <>
                <button
                  onClick={handleExportCsv}
                  className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-md text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5 text-amber-400" />
                  <span>Export CSV</span>
                </button>
                {stats.resolvedCount > 0 && (
                  <button
                    onClick={onClearResolved}
                    className="px-2.5 py-1.5 bg-slate-900 hover:bg-rose-950/70 text-slate-400 hover:text-rose-300 border border-slate-800 rounded-md text-xs font-medium"
                  >
                    Clear Resolved
                  </button>
                )}
              </>
            )}
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white bg-slate-900 hover:bg-slate-800 rounded-lg border border-slate-800"
              title="Close window"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex gap-3 p-3 text-xs">
          <button className={research?'text-slate-400':'text-teal-300'} onClick={()=>setResearch(false)}>Paper trades ({(paper?.total??0)+(paper?.positions.length??0)})</button>
          <button className={research?'text-teal-300':'text-slate-400'} onClick={()=>setResearch(true)}>Setup research ({records.length})</button>
        </div>
        {!research?<PaperOutcomes paper={paper} offline={offline} history={history}/>:<>
        <p className="px-5 text-xs text-amber-200">Hypothetical setups, including simultaneous engine calls. Estimated gross results exclude trading costs.</p>
        <div className="px-5 py-3.5 bg-slate-900/90 border-b border-slate-800 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 font-mono tabular-nums">
          <div className="p-2.5 bg-slate-950 border border-slate-800 rounded-lg">
            <div className="text-[10px] font-sans text-slate-400">Total Generated</div>
            <div className="text-base font-bold text-slate-100 mt-0.5">
              {stats.totalGenerated}{' '}
              <span className="text-[11px] font-normal text-cyan-400">({stats.liveTracking} live)</span>
            </div>
          </div>
          <div className="p-2.5 bg-slate-950 border border-slate-800 rounded-lg">
            <div className="text-[10px] font-sans text-slate-400">Positive R (research)</div>
            <div className={`text-base font-bold mt-0.5 ${stats.trueWinRatePct >= 55 ? 'text-emerald-400' : 'text-amber-300'}`}>
              {stats.resolvedCount?stats.trueWinRatePct.toFixed(1)+'%':'No results'}
            </div>
          </div>
          <div className="p-2.5 bg-slate-950 border border-slate-800 rounded-lg">
            <div className="text-[10px] font-sans text-slate-400">Non-Loss (TP + BE)</div>
            <div className="text-base font-bold text-cyan-300 mt-0.5">{stats.nonLossRatePct.toFixed(1)}%</div>
          </div>
          <div className="p-2.5 bg-slate-950 border border-slate-800 rounded-lg">
            <div className="text-[10px] font-sans text-slate-400">TP / BE / SL Split</div>
            <div className="text-sm font-bold mt-1">
              <span className="text-emerald-400">{stats.tpWins}W</span>
              <span className="text-slate-600"> / </span>
              <span className="text-amber-300">{stats.beSaves}B</span>
              <span className="text-slate-600"> / </span>
              <span className="text-rose-400">{stats.slLosses}L</span>
            </div>
          </div>
          <div className="p-2.5 bg-slate-950 border border-slate-800 rounded-lg">
            <div className="text-[10px] font-sans text-slate-400">Net Expectancy</div>
            <div className={`text-base font-bold mt-0.5 ${stats.netExpectancyR >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
              {stats.netExpectancyR >= 0 ? '+' : ''}
              {stats.netExpectancyR.toFixed(2)}R
            </div>
          </div>
          <div className="p-2.5 bg-slate-950 border border-slate-800 rounded-lg">
            <div className="text-[10px] font-sans text-slate-400">Est. Outcome PnL</div>
            <div className={`text-base font-bold mt-0.5 ${stats.totalEstimatedPnlUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
              {stats.totalEstimatedPnlUsd >= 0 ? '+' : ''}${stats.totalEstimatedPnlUsd.toFixed(0)}
            </div>
          </div>
          <div className="p-2.5 bg-slate-950 border border-slate-800 rounded-lg">
            <div className="text-[10px] font-sans text-slate-400">Avg MFE / MAE</div>
            <div className="text-xs font-bold mt-1">
              <span className="text-emerald-400">+{stats.avgMfeR.toFixed(2)}R</span>
              <span className="text-slate-500"> / </span>
              <span className="text-rose-400">-{stats.avgMaeR.toFixed(2)}R</span>
            </div>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="px-5 py-2.5 bg-slate-950/60 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1">
            {(
              [
                { id: 'ALL', label: `All (${records.length})` },
                { id: 'LIVE', label: `Tracking Live (${stats.liveTracking})` },
                { id: 'WINS', label: `Wins (${stats.tpWins})` },
                { id: 'BE', label: `BE Saved (${stats.beSaves})` },
                { id: 'LOSSES', label: `Losses (${stats.slLosses})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                onClick={() => setStatusFilter(tab.id)}
                className={`px-2.5 py-1 rounded font-medium transition-colors ${
                  statusFilter === tab.id
                    ? 'bg-amber-400 text-slate-950 font-bold'
                    : 'text-slate-400 hover:text-white bg-slate-900 border border-slate-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 text-[11px]">Engine:</span>
            <select
              value={engineFilter}
              onChange={(e) => setEngineFilter(e.target.value as 'ALL' | SetupOutcomeEngineSource)}
              className="bg-slate-900 border border-slate-800 text-slate-200 rounded px-2 py-1 text-xs focus:outline-none focus:border-amber-400"
            >
              <option value="ALL">All Engines</option>
              <option value="M1_10_STAGE">M1 10-Stage Scanner</option>
              <option value="AURA_CORE_V5">AURA-CORE v5</option>
              <option value="DECISION_ENGINE">14-Gate Core</option>
              <option value="GEMINI_NEON_V2">Gemini-Neon v2.0</option>
            </select>
          </div>
        </div>

        {/* Setup Outcome Records Table */}
        <div className="flex-1 overflow-y-auto p-4">
          {filteredRecords.length === 0 ? (
            <div className="py-16 text-center space-y-2 text-slate-400">
              <Target className="w-8 h-8 text-slate-600 mx-auto" />
              <p className="text-sm font-semibold text-slate-300">
                No verified setups recorded for this filter yet
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Whenever a Grade-A M1 setup (10/10), AURA-CORE v5 setup (6/6), 14-Gate setup, or Gemini-Neon 3-Layer setup triggers on live data, it is automatically logged here and audited until TP, BE, or SL hits.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-800">
              <table className="w-full text-left text-xs font-mono tabular-nums">
                <thead className="bg-slate-950 text-slate-400 text-[11px] border-b border-slate-800 sticky top-0">
                  <tr>
                    <th className="py-2.5 px-3 font-sans">Time / Engine</th>
                    <th className="py-2.5 px-3 font-sans">Setup & Symbol</th>
                    <th className="py-2.5 px-3 text-right">Entry / SL</th>
                    <th className="py-2.5 px-3 text-right">TP1 / TP2</th>
                    <th className="py-2.5 px-3 text-right">Peak MFE / MAE</th>
                    <th className="py-2.5 px-3 text-right">Outcome (R)</th>
                    <th className="py-2.5 px-3 text-center font-sans">True Outcome</th>
                    <th className="py-2.5 px-3 text-right font-sans">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 bg-slate-950/40">
                  {filteredRecords.map((rec) => {
                    const isExpanded = expandedId === rec.id;
                    const isBuy = rec.direction === 'BUY';
                    const durationSec = Math.max(
                      1,
                      Math.round(((rec.resolvedAt ?? Date.now()) - rec.generatedAt) / 1000)
                    );
                    const durationStr =
                      durationSec >= 3600
                        ? `${Math.floor(durationSec / 3600)}h ${Math.floor((durationSec % 3600) / 60)}m`
                        : durationSec >= 60
                          ? `${Math.floor(durationSec / 60)}m ${durationSec % 60}s`
                          : `${durationSec}s`;

                    return (
                      <React.Fragment key={rec.id}>
                        <tr
                          onClick={() => setExpandedId(isExpanded ? null : rec.id)}
                          className="hover:bg-slate-900/70 transition-colors cursor-pointer"
                        >
                          <td className="py-2.5 px-3">
                            <div className="flex items-center gap-1.5 text-slate-200">
                              {isExpanded ? (
                                <ChevronDown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                              )}
                              <span>{new Date(rec.generatedAt).toISOString().slice(11, 19)}Z</span>
                            </div>
                            <div className="text-[10px] font-sans text-slate-500 pl-5">
                              {ENGINE_LABELS[rec.engineSource]} · {durationStr}
                            </div>
                          </td>

                          <td className="py-2.5 px-3 font-sans">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${
                                  isBuy
                                    ? 'bg-emerald-950 text-emerald-300 border border-emerald-800/60'
                                    : 'bg-rose-950 text-rose-300 border border-rose-800/60'
                                }`}
                              >
                                {isBuy ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                                {rec.direction}
                              </span>
                              <span className="font-mono text-[11px] font-bold text-amber-300">
                                {rec.grade}
                              </span>
                              <span className="text-[11px] text-slate-300">{rec.symbol}</span>
                            </div>
                            <div className="text-[10px] text-slate-500 truncate max-w-[190px] mt-0.5">
                              {rec.zoneLabel}
                            </div>
                          </td>

                          <td className="py-2.5 px-3 text-right">
                            <div className="text-slate-100 font-semibold">${rec.entryPrice.toFixed(2)}</div>
                            <div className={`text-[10px] ${rec.breakevenLocked ? 'text-amber-300' : 'text-rose-400'}`}>
                              SL ${rec.activeStopLossPrice.toFixed(2)}
                              {rec.breakevenLocked
                                ? (() => {
                                    const tp1Dist = Math.max(0.5, Math.abs(rec.tp1Price - rec.entryPrice));
                                    const lockedDist = isBuy
                                      ? rec.activeStopLossPrice - rec.entryPrice
                                      : rec.entryPrice - rec.activeStopLossPrice;
                                    const pct = Math.round((lockedDist / tp1Dist) * 100);
                                    return pct>0?' (locked '+pct+'% TP1)':' (entry stop)';
                                  })()
                                : ''}
                            </div>
                          </td>

                          <td className="py-2.5 px-3 text-right">
                            <div className={rec.tp1Hit ? 'text-emerald-300 font-bold' : 'text-emerald-400/80'}>
                              ${rec.tp1Price.toFixed(2)} {rec.tp1Hit ? '✓' : ''}
                            </div>
                            <div className={`text-[10px] ${rec.tp2Hit ? 'text-emerald-300 font-bold' : 'text-slate-400'}`}>
                              TP2 ${rec.tp2Price.toFixed(2)} {rec.tp2Hit ? '✓' : ''}
                            </div>
                          </td>

                          <td className="py-2.5 px-3 text-right">
                            <div className="text-emerald-400">+{rec.mfeR.toFixed(2)}R</div>
                            <div className="text-[10px] text-rose-400">-{rec.maeR.toFixed(2)}R</div>
                          </td>

                          <td className="py-2.5 px-3 text-right font-bold">
                            <div className={rec.realizedR >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                              {rec.realizedR >= 0 ? '+' : ''}
                              {rec.realizedR.toFixed(2)}R
                            </div>
                            <div className="text-[10px] font-normal text-slate-400">
                              {rec.estimatedPnlUsd >= 0 ? '+' : ''}${rec.estimatedPnlUsd.toFixed(0)}
                            </div>
                          </td>

                          <td className="py-2.5 px-3 text-center">{getStatusBadge(rec)}</td>

                          <td
                            className="py-2.5 px-3 text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="flex items-center justify-end gap-1">
                              
                              <button
                                onClick={() => onDeleteRecord(rec.id)}
                                className="p-1 text-slate-500 hover:text-rose-400"
                                title="Remove record"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>

                        {isExpanded && (
                          <tr className="bg-slate-900/90">
                            <td colSpan={8} className="p-4 border-t border-slate-800 space-y-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-sans">
                                <span className="text-amber-300 font-semibold">{rec.outcomeSummary}</span>
                                <span className="font-mono text-slate-400">
                                  Regime: {rec.marketRegime} · Spread: ${rec.spreadAtSignal.toFixed(2)} · Conf: {rec.confidenceScore}% · Planned RR: {rec.plannedNetRR.toFixed(2)}R
                                </span>
                              </div>
                              <div className="p-2.5 bg-slate-950 border border-slate-800 rounded font-mono text-[11px] text-slate-300 space-y-1">
                                <div className="text-[10px] text-slate-500 uppercase font-sans font-semibold mb-1">
                                  Immutable Tick-by-Tick Audit Trail
                                </div>
                                {rec.auditTrail.map((line, i) => (
                                  <div key={i} className="leading-relaxed">
                                    {line}
                                  </div>
                                ))}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
        </>}
      </div>
    </div>
  );
};
