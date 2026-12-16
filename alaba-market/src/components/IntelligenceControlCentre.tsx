/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * XAUUSD MULTI-AGENT INTELLIGENCE CONTROL CENTRE & AUDITOR MATRIX
 * Visual command deck displaying real-time analytical status of all 10 specialized trading agents,
 * independent auditor veto authority, and the 6 scalping strategy families.
 */

import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Cpu,
  Database,
  Layers,
  RefreshCw,
  Scale,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import React, { useState } from 'react';
import {
  AgentId,
  AgentOperationalStatus,
  AgentReport,
  MultiAgentSystemState,
  SetupLifecycleState,
  StrategyDefinition,
  ValidatedCandidate,
} from '../types/trading';

interface IntelligenceControlCentreProps {
  candidate: ValidatedCandidate;
  onScanNextSetup: () => void;
  onTakeProfitEarly?: () => void;
  hasActiveTrade?: boolean;
}

export const IntelligenceControlCentre: React.FC<IntelligenceControlCentreProps> = ({
  candidate,
  onScanNextSetup,
  onTakeProfitEarly,
  hasActiveTrade = false,
}) => {
  const [selectedAgentId, setSelectedAgentId] = useState<AgentId>('AGENT_9_INDEPENDENT_AUDITOR');
  const multiAgentState = candidate.multiAgentState;
  const activeStrategy = candidate.activeStrategy;
  const quote = candidate.quoteSnapshot;

  if (!multiAgentState) {
    return (
      <div className="bg-slate-900 border border-slate-800 rounded-lg p-6 text-center text-slate-400">
        <Cpu className="w-8 h-8 text-amber-400 mx-auto mb-2 animate-spin" />
        <p className="text-sm font-semibold">Initializing Multi-Agent Intelligence Mesh...</p>
      </div>
    );
  }

  const agentsList = Object.values(multiAgentState.agents);
  const selectedAgent = multiAgentState.agents[selectedAgentId] || agentsList[0];
  const auditorReport = multiAgentState.agents['AGENT_9_INDEPENDENT_AUDITOR'];

  const liveQuoteAgeMs =
    quote.receivedAt || quote.timestamp
      ? Math.max(0, Math.round(Date.now() - (quote.timestamp || 0)))
      : Math.round(quote.ageMs);
  const agentCounts = {
    qualified: agentsList.filter((a) => !a.isVetoTriggered && (a.status === 'QUALIFIED' || a.status === 'HEALTHY')).length,
    analyzing: agentsList.filter((a) => !a.isVetoTriggered && a.status === 'ANALYZING').length,
    warning: agentsList.filter((a) => !a.isVetoTriggered && a.status === 'WARNING').length,
    blocked: agentsList.filter((a) => a.isVetoTriggered || a.status === 'REJECTED').length,
  };

  // Status Badge Colors
  const getStatusBadge = (status: AgentOperationalStatus, hasVeto: boolean, isVetoed: boolean) => {
    if (isVetoed) {
      return (
        <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30 flex items-center gap-1">
          <AlertOctagon className="w-3 h-3 text-rose-400" />
          VETOED
        </span>
      );
    }
    switch (status) {
      case 'QUALIFIED':
      case 'HEALTHY':
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3 text-emerald-400" />
            {status}
          </span>
        );
      case 'WARNING':
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center gap-1">
            <AlertTriangle className="w-3 h-3 text-amber-400" />
            WARNING
          </span>
        );
      case 'REJECTED':
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30 flex items-center gap-1">
            <AlertOctagon className="w-3 h-3 text-rose-400" />
            REJECTED
          </span>
        );
      default:
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-blue-500/20 text-blue-300 border border-blue-500/30 flex items-center gap-1">
            <Activity className="w-3 h-3 text-blue-400" />
            ANALYZING
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner: Auditor Verdict & System Reconciliation */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Independent Auditor Status Card */}
        <div className={`p-4 rounded-lg border col-span-1 lg:col-span-2 flex flex-col justify-between ${
          auditorReport?.isVetoTriggered
            ? 'bg-rose-950/40 border-rose-800'
            : 'bg-slate-900 border-slate-800'
        }`}>
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className={`w-5 h-5 ${auditorReport?.isVetoTriggered ? 'text-rose-400' : 'text-emerald-400'}`} />
                <h3 className="text-sm font-bold text-slate-100 uppercase tracking-wider">
                  Agent 9: Independent Signal Auditor & Veto Authority
                </h3>
              </div>
              <span className={`px-2.5 py-1 rounded text-xs font-mono font-bold ${
                auditorReport?.isVetoTriggered
                  ? 'bg-rose-500/30 text-rose-200 border border-rose-500/50'
                  : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
              }`}>
                {auditorReport?.isVetoTriggered ? 'VETO TRIGGERED (BLOCKED)' : 'AUDIT CLEAR - VERIFIED'}
              </span>
            </div>

            <p className="text-xs text-slate-300 mt-2 leading-relaxed">
              {auditorReport?.summary || 'Independent audit nominal. No correlated indicator bias or premature execution detected.'}
            </p>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between text-xs font-mono text-slate-400">
            <div className="flex items-center gap-4">
              <span>Authority: <strong className="text-amber-400">Autonomous Single-Handed Veto</strong></span>
              <span>Audit Confidence: <strong className="text-emerald-400">{auditorReport?.confidencePercent}%</strong></span>
              <span>Cycle: <strong className="text-slate-200">{auditorReport?.latencyMs}ms</strong></span>
            </div>
            <div className="text-[11px] text-slate-400">
              Invariant: If evidence is insufficient, output is strictly NO TRADE.
            </div>
          </div>
        </div>

        {/* Real-time Reconciled Data Engine Status Card */}
        <div className="bg-slate-900 border border-slate-800 rounded-lg p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                <Database className="w-4 h-4 text-amber-400" />
                Data Reconciliation
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                {quote.dataState || 'LIVE_VERIFIED'}
              </span>
            </div>

            <div className="mt-3 space-y-1.5 text-xs font-mono">
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Symbol / Feed:</span>
                <span className="text-slate-200 font-semibold truncate">{quote.symbol} · {quote.provider}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Live Reconciled Mid:</span>
                <span className="text-amber-400 font-bold">${quote.mid.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Spread / Tick Size:</span>
                <span className="text-emerald-400 font-semibold">${quote.spread.toFixed(2)} / $0.01</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Live Tick Age:</span>
                <span className={liveQuoteAgeMs > 5000 ? 'text-rose-400 font-bold' : 'text-emerald-300'}>
                  {liveQuoteAgeMs}ms
                </span>
              </div>
            </div>
          </div>

          <div className="mt-3 pt-2 border-t border-slate-800 flex items-center justify-between text-[11px]">
            <span className="text-slate-400">Max Cross-Discrepancy:</span>
            <span className={`font-mono font-bold ${
              multiAgentState.dataReconciliation.maxDiscrepancyDollars <= 0.25 ? 'text-emerald-400' : 'text-rose-400'
            }`}>
              ±${multiAgentState.dataReconciliation.maxDiscrepancyDollars.toFixed(2)} ({multiAgentState.dataReconciliation.crossCheckStatus})
            </span>
          </div>
        </div>
      </div>

      {/* 10 Specialized Trading Agents Matrix */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h3 className="text-sm font-bold text-slate-200 uppercase tracking-wider flex items-center gap-2">
            <Cpu className="w-4 h-4 text-amber-400" />
            Specialized Quantitative Trading Agents (10-Node Mesh)
          </h3>
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono tabular-nums">
            <span className="px-2 py-0.5 rounded bg-emerald-950/60 border border-emerald-800/60 text-emerald-300">
              {agentCounts.qualified} Qualified
            </span>
            <span className="px-2 py-0.5 rounded bg-blue-950/60 border border-blue-800/60 text-blue-300">
              {agentCounts.analyzing} Analyzing
            </span>
            {agentCounts.warning > 0 && (
              <span className="px-2 py-0.5 rounded bg-amber-950/60 border border-amber-800/60 text-amber-300">
                {agentCounts.warning} Warning
              </span>
            )}
            <span className={`px-2 py-0.5 rounded border ${
              agentCounts.blocked > 0
                ? 'bg-rose-950/60 border-rose-800/60 text-rose-300'
                : 'bg-slate-900 border-slate-800 text-slate-400'
            }`}>
              {agentCounts.blocked} Blocked/Vetoed
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
          {agentsList.map(agent => {
            const isSelected = selectedAgentId === agent.agentId;
            return (
              <div
                key={agent.agentId}
                onClick={() => setSelectedAgentId(agent.agentId)}
                className={`p-3 rounded-lg border cursor-pointer transition-all ${
                  isSelected
                    ? 'bg-slate-800/90 border-amber-500/60 shadow-lg shadow-amber-500/5'
                    : 'bg-slate-900/80 border-slate-800 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-bold text-slate-200 truncate pr-1">
                    {agent.agentName.split(':')[1] || agent.agentName}
                  </span>
                  {getStatusBadge(agent.status, agent.hasVetoPower, agent.isVetoTriggered)}
                </div>

                <div className="text-[11px] text-slate-400 line-clamp-2 leading-tight h-8">
                  {agent.summary}
                </div>

                <div className="mt-2 pt-2 border-t border-slate-800/80 flex items-center justify-between text-[10px] font-mono text-slate-400">
                  <span>Conf: <strong className="text-emerald-400">{agent.confidencePercent}%</strong></span>
                  <span>{agent.latencyMs}ms</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Selected Agent Deep Telemetry & Structured Evidence Inspector */}
      <div className="bg-slate-900 border border-slate-800 rounded-lg p-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between border-b border-slate-800 pb-3 gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono px-2 py-0.5 bg-amber-500/20 text-amber-300 rounded font-bold">
                {selectedAgent.agentId}
              </span>
              <h4 className="text-sm font-bold text-slate-100">{selectedAgent.agentName}</h4>
            </div>
            <p className="text-xs text-slate-400 mt-1">{selectedAgent.role}</p>
          </div>

          <div className="flex items-center gap-3">
            {getStatusBadge(selectedAgent.status, selectedAgent.hasVetoPower, selectedAgent.isVetoTriggered)}
            <span className="text-xs font-mono text-slate-400">
              Evaluated in {selectedAgent.latencyMs}ms
            </span>
          </div>
        </div>

        {/* Evidence Key-Value Matrix */}
        <div className="mt-4">
          <span className="text-xs font-bold text-slate-300 uppercase tracking-wider block mb-2">
            Structured Evidence & Computational Inputs:
          </span>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            {Object.entries(selectedAgent.evidence).map(([key, val]) => (
              <div key={key} className="bg-slate-950 p-2.5 rounded border border-slate-800/80">
                <span className="text-[10px] font-mono text-slate-400 uppercase block truncate">
                  {key.replace(/([A-Z])/g, ' $1').trim()}
                </span>
                <span className="text-xs font-mono font-bold text-slate-200 mt-0.5 block truncate">
                  {typeof val === 'boolean' ? (val ? 'TRUE' : 'FALSE') : String(val)}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Detailed Summary */}
        <div className="mt-3 p-3 bg-slate-950 rounded border border-slate-800/80 text-xs text-slate-300">
          <strong className="text-slate-200">Analytical Output:</strong> {selectedAgent.summary}
        </div>
      </div>

      {/* Gold Scalping Strategy Engine: 6 Families Matrix */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold text-slate-200 uppercase tracking-wider flex items-center gap-2">
            <Layers className="w-4 h-4 text-emerald-400" />
            Gold Scalping Strategy Families (Strategies A through F)
          </h3>
          <span className="text-xs font-mono text-slate-400">
            Active Strategy: <strong className="text-amber-400">{activeStrategy?.name || 'Awaiting Qualification'}</strong>
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {multiAgentState.allStrategies.map(strat => {
            const isActive = activeStrategy?.id === strat.id;
            const isExhaustion = strat.id === 'STRATEGY_F_MOMENTUM_EXHAUSTION_FILTER';
            return (
              <div
                key={strat.id}
                className={`p-3.5 rounded-lg border flex flex-col justify-between ${
                  isActive
                    ? isExhaustion
                      ? 'bg-rose-950/30 border-rose-600/60'
                      : 'bg-emerald-950/30 border-emerald-500/60 shadow-lg shadow-emerald-500/5'
                    : 'bg-slate-900/80 border-slate-800'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-slate-100 truncate pr-2">
                      {strat.name}
                    </span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                      isActive
                        ? isExhaustion
                          ? 'bg-rose-500/30 text-rose-300 border border-rose-500/50'
                          : 'bg-emerald-500/30 text-emerald-300 border border-emerald-500/50'
                        : strat.isEligible
                        ? 'bg-blue-500/20 text-blue-300'
                        : 'bg-slate-800 text-slate-400'
                    }`}>
                      {isActive ? 'ACTIVE NOW' : strat.isEligible ? 'ELIGIBLE' : 'INACTIVE'}
                    </span>
                  </div>

                  <p className="text-xs text-slate-400 leading-snug mb-2.5">
                    {strat.description}
                  </p>

                  <div className="space-y-1 text-[11px] font-mono bg-slate-950 p-2 rounded border border-slate-800/80 text-slate-300">
                    <div><span className="text-slate-400">Entry:</span> {strat.entryRule}</div>
                    <div><span className="text-slate-400">Target:</span> {strat.targetRule}</div>
                  </div>
                </div>

                <div className="mt-2.5 pt-2 border-t border-slate-800/80 text-[10px] font-mono text-slate-400">
                  Status: <span className={strat.isEligible ? 'text-emerald-400' : 'text-slate-400'}>{strat.qualificationReason}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Control Actions & Lifecycle Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-lg p-4 flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="px-3 py-1.5 bg-slate-950 border border-slate-800 rounded text-xs font-mono">
            <span className="text-slate-400">Candidate Lifecycle State: </span>
            <strong className="text-amber-400 uppercase">{candidate.lifecycleState || 'UNDER_ANALYSIS'}</strong>
          </div>
          <div className="px-3 py-1.5 bg-slate-950 border border-slate-800 rounded text-xs font-mono">
            <span className="text-slate-400">Momentum Phase: </span>
            <strong className={`uppercase ${
              multiAgentState.momentumState === 'MOMENTUM_CONFIRMED'
                ? 'text-emerald-400'
                : multiAgentState.momentumState === 'MOMENTUM_EXHAUSTING'
                ? 'text-rose-400'
                : 'text-amber-400'
            }`}>
              {multiAgentState.momentumState}
            </strong>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {hasActiveTrade && onTakeProfitEarly && (
            <button
              onClick={onTakeProfitEarly}
              className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold rounded flex items-center gap-1.5 shadow-sm transition-all"
            >
              <Zap className="w-3.5 h-3.5" />
              Take Profit Before Reversal
            </button>
          )}

          <button
            onClick={onScanNextSetup}
            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-bold rounded flex items-center gap-1.5 border border-slate-700 transition-all"
          >
            <RefreshCw className="w-3.5 h-3.5 text-amber-400" />
            Scan Next Quality Setup
          </button>
        </div>
      </div>
    </div>
  );
};
