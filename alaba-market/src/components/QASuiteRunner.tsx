/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * QA ACCEPTANCE TEST SUITE RUNNER COMPONENT
 * Real-time automated verification of all 12 mandatory acceptance tests.
 */

import { CheckCircle2, ChevronDown, ChevronRight, Play, RefreshCw, ShieldCheck, XCircle } from 'lucide-react';
import React, { useState } from 'react';
import { runAllAcceptanceTests } from '../engine/qaRunner';
import { QATestResult } from '../types/trading';

export const QASuiteRunner: React.FC = () => {
  const [testResults, setTestResults] = useState<QATestResult[]>(() => runAllAcceptanceTests());
  const [isRunning, setIsRunning] = useState(false);
  const [expandedTestId, setExpandedTestId] = useState<string | null>(null);

  const handleRunTests = () => {
    setIsRunning(true);
    setTimeout(() => {
      const results = runAllAcceptanceTests();
      setTestResults(results);
      setIsRunning(false);
    }, 250);
  };

  const passedCount = testResults.filter(t => t.passed).length;
  const totalCount = testResults.length;
  const allPassed = passedCount === totalCount;

  return (
    <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-5 space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            <h3 className="text-base font-bold text-slate-100">
              Mandatory Automated Acceptance Test Suite (Rule 10 & 11)
            </h3>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Programmatically tests corrupt data, mismatched symbols, spread surges, HTF contradictions, inverted stops, repainting, and drawdown limits.
          </p>
        </div>

        {/* Action Button & Summary Pill */}
        <div className="flex items-center gap-3">
          <div className="text-xs font-mono">
            <span className={allPassed ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
              {passedCount}/{totalCount} Passed
            </span>
          </div>

          <button
            onClick={handleRunTests}
            disabled={isRunning}
            className="flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold transition-all disabled:opacity-50"
          >
            {isRunning ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current" />
            )}
            Run All {totalCount} Acceptance Tests
          </button>
        </div>
      </div>

      {/* Tests Table */}
      <div className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-950/40">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-900/90 text-slate-400 border-b border-slate-800 font-mono text-[11px]">
            <tr>
              <th className="py-2.5 px-3">Test ID</th>
              <th className="py-2.5 px-3">Scenario Name & Tested Failure Condition</th>
              <th className="py-2.5 px-3">Engine Rule</th>
              <th className="py-2.5 px-3 text-center">Expected Status</th>
              <th className="py-2.5 px-3 text-center">Actual Status</th>
              <th className="py-2.5 px-3 text-right">Duration</th>
              <th className="py-2.5 px-3 text-center">Result</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60 font-mono">
            {testResults.map(test => {
              const isExpanded = expandedTestId === test.testId;
              return (
                <React.Fragment key={test.testId}>
                  <tr
                    onClick={() => setExpandedTestId(isExpanded ? null : test.testId)}
                    className="hover:bg-slate-900/60 transition-colors cursor-pointer"
                  >
                    <td className="py-3 px-3 font-bold text-slate-300 flex items-center gap-1">
                      {isExpanded ? (
                        <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
                      )}
                      {test.testId}
                    </td>
                    <td className="py-3 px-3 font-sans font-medium text-slate-200">
                      {test.name}
                    </td>
                    <td className="py-3 px-3 font-sans text-slate-400 text-[11px]">
                      {test.ruleReferenced}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span className="text-[11px] text-slate-300 bg-slate-800/80 px-2 py-0.5 rounded">
                        {test.expectedStatus}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span className="text-[11px] text-slate-300 bg-slate-800/80 px-2 py-0.5 rounded">
                        {test.actualStatus}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right text-slate-400 text-[11px]">
                      {test.durationMs.toFixed(2)}ms
                    </td>
                    <td className="py-3 px-3 text-center">
                      {test.passed ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400 bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-800/40">
                          <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                          PASSED
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-300 bg-rose-950/60 px-2 py-0.5 rounded border border-rose-800/40">
                          <XCircle className="w-3 h-3 text-rose-400" />
                          FAILED
                        </span>
                      )}
                    </td>
                  </tr>

                  {/* Expanded Diagnostic Trace */}
                  {isExpanded && (
                    <tr className="bg-slate-900/90 text-xs">
                      <td colSpan={7} className="p-4 space-y-2 border-t border-slate-800">
                        <div className="flex items-center justify-between text-slate-300 text-[11px]">
                          <span className="font-semibold text-amber-400">Diagnostic Verification Evidence:</span>
                          <span className="text-slate-500">Assertion Verified Deterministically</span>
                        </div>
                        <p className="font-sans text-slate-300 bg-slate-950 p-2.5 rounded border border-slate-800">
                          {test.diagnosticDetails}
                        </p>
                        <div className="pt-1">
                          <span className="text-[11px] text-slate-400 block mb-1">Inputs Sample:</span>
                          <pre className="p-2 bg-slate-950 rounded text-[11px] text-slate-400 overflow-x-auto border border-slate-800">
                            {JSON.stringify(test.inputsSample, null, 2)}
                          </pre>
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
    </div>
  );
};
