/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HARD GATES VALIDATION MATRIX
 * Renders all 12 hard rejection gates with metric values, thresholds, and diagnostic failure codes.
 */

import { AlertOctagon, CheckCircle2, Filter, ShieldAlert } from 'lucide-react';
import React, { useState } from 'react';
import { ValidationGateResult } from '../types/trading';

interface HardGatesMatrixProps {
  gateResults: ValidationGateResult[];
  status: string;
}

export const HardGatesMatrix: React.FC<HardGatesMatrixProps> = ({ gateResults, status }) => {
  const [filterMode, setFilterMode] = useState<'ALL' | 'FAILED_ONLY'>('ALL');

  const failedCount = gateResults.filter(g => !g.passed).length;
  const passedCount = gateResults.filter(g => g.passed).length;

  const displayedGates = filterMode === 'FAILED_ONLY'
    ? gateResults.filter(g => !g.passed)
    : gateResults;

  return (
    <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
        <div>
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-amber-400" />
            <h3 className="text-base font-bold text-slate-100 tracking-tight">
              {gateResults.length}-Point Zero-Compromise Hard Rejection Gate Pipeline
            </h3>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Rule 4: One critical gate failure blocks the trade. A high confluence score never overrides a failed safety gate.
          </p>
        </div>

        {/* Filter Controls & Stats */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-400 font-mono">
            <span className="text-emerald-400 font-semibold">{passedCount} Passed</span>
            <span>·</span>
            <span className={failedCount > 0 ? 'text-rose-400 font-semibold' : 'text-slate-500'}>
              {failedCount} Blocked
            </span>
          </div>

          <div className="flex items-center p-0.5 bg-slate-950 rounded border border-slate-800 text-xs font-medium">
            <button
              onClick={() => setFilterMode('ALL')}
              className={`px-2.5 py-1 rounded transition-colors ${
                filterMode === 'ALL' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              All ({gateResults.length})
            </button>
            <button
              onClick={() => setFilterMode('FAILED_ONLY')}
              className={`px-2.5 py-1 rounded transition-colors ${
                filterMode === 'FAILED_ONLY' ? 'bg-rose-950/80 text-rose-300' : 'text-slate-400 hover:text-white'
              }`}
            >
              Failed ({failedCount})
            </button>
          </div>
        </div>
      </div>

      {/* Grid of Gates */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 mt-4">
        {displayedGates.map(gate => {
          const isPass = gate.passed;
          return (
            <div
              key={gate.gateId}
              className={`p-3.5 rounded-lg border transition-all ${
                isPass
                  ? 'bg-slate-950/50 border-slate-800/80 hover:border-slate-700'
                  : 'bg-rose-950/20 border-rose-900/60 shadow-sm shadow-rose-950/50'
              }`}
            >
              {/* Gate Title and Status */}
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs font-semibold text-slate-200 leading-tight">
                  {gate.name}
                </span>
                <span className="shrink-0">
                  {isPass ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400 bg-emerald-950/40 border border-emerald-800/40 px-2 py-0.5 rounded">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                      PASSED
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-300 bg-rose-950/70 border border-rose-800/60 px-2 py-0.5 rounded">
                      <AlertOctagon className="w-3.5 h-3.5 text-rose-400" />
                      BLOCKED
                    </span>
                  )}
                </span>
              </div>

              {/* Evaluated Value */}
              <div className="mt-2.5 space-y-1 text-xs">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-slate-400 text-[11px]">Value:</span>
                  <span className="font-mono text-slate-200 text-right truncate max-w-[200px]" title={gate.currentValue}>
                    {gate.currentValue}
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-slate-500 text-[11px]">Rule:</span>
                  <span className="text-slate-400 text-right text-[11px] truncate max-w-[200px]" title={gate.threshold}>
                    {gate.threshold}
                  </span>
                </div>
              </div>

              {/* Failure Diagnostic code */}
              {!isPass && gate.reason && (
                <div className="mt-2.5 pt-2 border-t border-rose-900/40 flex items-center justify-between text-[11px]">
                  <span className="text-rose-400 font-medium">Failure Code:</span>
                  <code className="text-rose-200 bg-rose-950 px-1.5 py-0.5 rounded font-mono font-semibold">
                    {gate.reason}
                  </code>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {displayedGates.length === 0 && (
        <div className="py-8 text-center text-xs text-slate-400">
          No gates match current filter.
        </div>
      )}
    </div>
  );
};
