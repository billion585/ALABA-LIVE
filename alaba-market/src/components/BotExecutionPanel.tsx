/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * BOT EXECUTION & ORDERS PANEL
 * Paper trading engine management, open position lifecycle, and trade journal.
 */

import { Bot, CheckCircle, Cpu, Link2, Lock, Play, RefreshCw, Send, Shield, ShieldAlert, ShieldCheck, Square, TrendingUp, X } from 'lucide-react';
import React, { useState } from 'react';
import { BotState } from '../engine/botEngine';
import { DEFAULT_RISK_CONFIG } from '../engine/riskEngine';
import { ActiveTradeGuardianAdvice, BrokerBridgeConfig, BrokerExecutionResult, Position } from '../types/trading';
import { BrokerBridgeModal } from './BrokerBridgeModal';

interface BotExecutionPanelProps {
  botState: BotState;
  onToggleBot: () => void;
  onLockBreakeven?: (positionId: string) => void;
  onSecurePartial?: (positionId: string) => void;
  onRunTradeGuardian?: (position: Position) => void;
  guardianAdvice?: ActiveTradeGuardianAdvice | null;
  isRunningGuardian?: boolean;
  brokerConfig: BrokerBridgeConfig;
  onSaveBrokerConfig: (next: BrokerBridgeConfig) => void;
  lastBrokerResult: BrokerExecutionResult | null;
  isDispatchingBroker: boolean;
  onOpenOutcomeLedger?: () => void;
  outcomeCount?: number;
  maxOpenPositions?: number;
  globalOpenPositions?: number;
}

export const BotExecutionPanel: React.FC<BotExecutionPanelProps> = ({
  botState,
  onToggleBot,
  onLockBreakeven,
  onSecurePartial,
  onRunTradeGuardian,
  guardianAdvice,
  isRunningGuardian = false,
  brokerConfig,
  onSaveBrokerConfig,
  lastBrokerResult,
  isDispatchingBroker,
  onOpenOutcomeLedger,
  outcomeCount = 0,
  maxOpenPositions = DEFAULT_RISK_CONFIG.maxOpenPositions,
  globalOpenPositions,
}) => {
  const [showBridgeModal, setShowBridgeModal] = useState(false);
  const [confirmPos, setConfirmPos] = useState<Position | null>(null);

  return (
    <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-5 space-y-5">
      {/* Header and Control Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
        <div>
          <div className="flex items-center gap-2">
            <Bot className="w-5 h-5 text-cyan-400" />
            <h3 className="text-base font-bold text-slate-100">
              Active TP-Shield Quantitative Execution Bot (Rule 9)
            </h3>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Paper only. The server manages entries, partial targets, stops and exits.
          </p>
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          {onOpenOutcomeLedger && (
            <button
              onClick={onOpenOutcomeLedger}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/40 text-amber-300 rounded-lg text-xs font-semibold whitespace-nowrap"
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>Outcome Ledger ({outcomeCount})</span>
            </button>
          )}
          {/* Live Broker / Webhook Bridge Config Button */}
          

          {/* Toggle Bot Engine */}
          <button
            onClick={onToggleBot}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
              botState.enabled
                ? 'bg-rose-900/60 hover:bg-rose-800 text-rose-200 border border-rose-700'
                : 'bg-emerald-600 hover:bg-emerald-500 text-white'
            }`}
          >
            {botState.enabled ? <Square className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
            {botState.enabled ? 'Pause Bot' : 'Start Bot'}
          </button>

          
        </div>
      </div>

      {/* Account Telemetry Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3 bg-slate-950/70 border border-slate-800 rounded-lg">
          <div className="text-[11px] text-slate-400">Account Balance</div>
          <div className="text-lg font-bold font-mono text-slate-100 mt-1">
            ${botState.balance.toFixed(2)}
          </div>
        </div>

        <div className="p-3 bg-slate-950/70 border border-slate-800 rounded-lg">
          <div className="text-[11px] text-slate-400">Current Equity</div>
          <div className="text-lg font-bold font-mono text-cyan-300 mt-1">
            ${botState.equity.toFixed(2)}
          </div>
        </div>

        <div className="p-3 bg-slate-950/70 border border-slate-800 rounded-lg">
          <div className="text-[11px] text-slate-400">Daily Realized PnL</div>
          <div
            className={`text-lg font-bold font-mono mt-1 ${
              botState.dailyRealizedPnL >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {botState.dailyRealizedPnL >= 0 ? '+' : ''}${botState.dailyRealizedPnL.toFixed(2)}
          </div>
        </div>

        <div className="p-3 bg-slate-950/70 border border-slate-800 rounded-lg">
          <div className="text-[11px] text-slate-400">Global Open Positions</div>
          <div className="text-lg font-bold font-mono text-slate-100 mt-1">
            {globalOpenPositions ?? botState.positions.length} / {maxOpenPositions} Max
          </div>
          {globalOpenPositions !== undefined && globalOpenPositions !== botState.positions.length && (
            <div className="text-[10px] font-mono text-slate-500 mt-0.5">
              Bot: {botState.positions.length} · Cross-Engine: {globalOpenPositions - botState.positions.length}
            </div>
          )}
        </div>
      </div>

      {/* Latest Broker Bridge Dispatch Status */}
      {lastBrokerResult && (
        <div
          className={`p-3 rounded-lg border text-xs font-mono ${
            lastBrokerResult.ok
              ? 'bg-emerald-950/40 border-emerald-700/70 text-emerald-200'
              : 'bg-rose-950/40 border-rose-700/70 text-rose-200'
          }`}
        >
          Broker Bridge [{lastBrokerResult.dispatchId}]: {lastBrokerResult.message}
        </div>
      )}

      {/* Gemini 4 Active Trade Guardian Advisory Banner */}
      {guardianAdvice && (
        <div className={`p-3.5 rounded-lg border text-xs space-y-1.5 ${
          guardianAdvice.urgency === 'HIGH'
            ? 'bg-amber-950/40 border-amber-500/60'
            : 'bg-cyan-950/30 border-cyan-700/60'
        }`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-mono font-bold text-cyan-300">
              <Cpu className="w-4 h-4 text-amber-400" />
              <span>AI ACTIVE TP GUARDIAN ({guardianAdvice.source})</span>
              <span className="px-2 py-0.5 rounded bg-slate-950 text-amber-300 border border-amber-700/60 text-[10px]">
                {guardianAdvice.action}
              </span>
            </div>
            <span className="font-mono text-[11px] text-slate-300">
              Recommended SL: <strong className="text-emerald-300">${guardianAdvice.recommendedStopLoss.toFixed(2)}</strong>
            </span>
          </div>
          <p className="text-slate-200 leading-relaxed">{guardianAdvice.rationale}</p>
          <div className="text-[11px] font-mono text-slate-400">{guardianAdvice.tp1ProbabilityContext}</div>
        </div>
      )}

      {/* Open Positions Table */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Active Open Positions ({botState.positions.length})</span>
          </h4>
          <span className="text-[10px] font-mono text-emerald-400">
            AUTO-SHIELD: +0.40R BE · +0.70R/+1.05R TRAIL · M1 REVERSAL GUARD
          </span>
        </div>

        {botState.positions.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500 bg-slate-950/30 rounded border border-slate-800/80">
            No open positions. Bot executes automatically when a setup qualifies across all 14 deterministic gates or via verified M1 BUY/SELL sniper triggers.
          </div>
        ) : (
          <div className="overflow-x-auto rounded border border-slate-800">
            <table className="w-full text-left text-xs font-mono">
              <thead className="bg-slate-950 text-slate-400 text-[11px] border-b border-slate-800">
                <tr>
                  <th className="py-2 px-3">Direction</th>
                  <th className="py-2 px-3">Entry / Live</th>
                  <th className="py-2 px-3">Protected SL</th>
                  <th className="py-2 px-3">TP1 Progress</th>
                  <th className="py-2 px-3">Lots</th>
                  <th className="py-2 px-3">Unrealized</th>
                  <th className="py-2 px-3">Active TP Shield</th>
                  <th className="py-2 px-3 text-right">Active Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 bg-slate-950/40">
                {botState.positions.map(pos => {
                  const isBuy = pos.direction === 'BUY';
                  const tpProgress = pos.tp1ProgressPercent ?? 0;
                  return (
                    <tr key={pos.id} className="hover:bg-slate-900/40 transition-colors">
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                            isBuy ? 'bg-emerald-950 text-emerald-300' : 'bg-rose-950 text-rose-300'
                          }`}
                        >
                          {pos.direction}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-200">
                        <div>${pos.entryPrice.toFixed(2)}</div>
                        <div className="text-[10px] text-cyan-300">Live: ${pos.currentPrice.toFixed(2)}</div>
                      </td>
                      <td className="py-2.5 px-3 text-rose-400">
                        <div>
                          ${pos.stopLoss.toFixed(2)}
                          {pos.isBreakevenMoved && (
                            <span className="ml-1 text-[10px] text-emerald-300 font-sans font-bold">(LOCKED)</span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-500">Orig: ${pos.originalStopLoss.toFixed(2)}</div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="text-emerald-400">${pos.tp1.toFixed(2)} ({tpProgress}%)</div>
                        <div className="w-24 h-1.5 bg-slate-900 rounded-full overflow-hidden border border-slate-800 mt-1">
                          <div
                            className="h-full bg-emerald-400 transition-all duration-300"
                            style={{ width: `${Math.min(100, Math.max(0, tpProgress))}%` }}
                          />
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-slate-200">
                        {pos.remainingLots} / {pos.initialLots}
                      </td>
                      <td className="py-2.5 px-3 font-bold">
                        <span className={pos.unrealizedPnL >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                          {pos.unrealizedPnL >= 0 ? '+' : ''}${pos.unrealizedPnL.toFixed(2)}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-sans text-[11px]">
                        {pos.m1ReversalGuardTriggered ? (
                          <span className="text-amber-300 font-semibold">M1 Reversal Shield</span>
                        ) : pos.dynamicTrailingActive ? (
                          <span className="text-cyan-300 font-semibold">Profit Trail Active</span>
                        ) : pos.tp1Hit ? (
                          <span className="text-emerald-400 font-semibold">TP1 Hit (Runner BE)</span>
                        ) : pos.earlyBreakevenLocked ? (
                          <span className="text-emerald-300 font-semibold">+0.40R BE Locked</span>
                        ) : (
                          <span className="text-slate-400">Monitoring TP1</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {onRunTradeGuardian && (
                            <button
                              onClick={() => onRunTradeGuardian(pos)}
                              disabled={isRunningGuardian}
                              className="px-2 py-1 bg-cyan-950 hover:bg-cyan-900 text-cyan-300 border border-cyan-800/60 rounded text-[10px] font-semibold flex items-center gap-1 disabled:opacity-50"
                              title="Audit open position with Gemini 4 Active TP Guardian"
                            >
                              <RefreshCw className={`w-2.5 h-2.5 ${isRunningGuardian ? 'animate-spin' : ''}`} />
                              <span>AI Shield</span>
                            </button>
                          )}
                          {onLockBreakeven && !pos.isBreakevenMoved && (
                            <button
                              onClick={() => onLockBreakeven(pos.id)}
                              className="px-2 py-1 bg-emerald-950 hover:bg-emerald-900 text-emerald-300 border border-emerald-800/60 rounded text-[10px] font-semibold"
                              title="Lock Stop Loss to Breakeven immediately if in profit"
                            >
                              Lock BE
                            </button>
                          )}
                          {onSecurePartial && pos.remainingLots > 0.01 && (
                            <button
                              onClick={() => onSecurePartial(pos.id)}
                              className="px-2 py-1 bg-amber-950 hover:bg-amber-900 text-amber-300 border border-amber-800/60 rounded text-[10px] font-semibold"
                              title="Bank 50% partial profit and trail SL to Breakeven"
                            >
                              Bank 50%
                            </button>
                          )}
                          
                          
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Closed Paper Trades History */}
      {botState.closedTrades.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
            <CheckCircle className="w-4 h-4 text-cyan-400" />
            <span>Closed Paper Trades ({botState.closedTrades.length})</span>
          </h4>
          <div className="overflow-x-auto rounded border border-slate-800 max-h-48 overflow-y-auto">
            <table className="w-full text-left text-xs font-mono tabular-nums">
              <thead className="bg-slate-950 text-slate-400 text-[11px] border-b border-slate-800 sticky top-0">
                <tr>
                  <th className="py-2 px-3">Side</th>
                  <th className="py-2 px-3">Entry → Exit</th>
                  <th className="py-2 px-3">Lots</th>
                  <th className="py-2 px-3">Realized PnL</th>
                  <th className="py-2 px-3">Exit Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 bg-slate-950/30">
                {botState.closedTrades.slice(0, 20).map((t) => (
                  <tr key={t.id} className="hover:bg-slate-900/40">
                    <td className={`py-2 px-3 font-bold ${t.direction === 'BUY' ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {t.direction}
                    </td>
                    <td className="py-2 px-3 text-slate-200">
                      ${t.entryPrice.toFixed(2)} → ${t.currentPrice.toFixed(2)}
                    </td>
                    <td className="py-2 px-3 text-slate-300">{t.initialLots.toFixed(2)}</td>
                    <td className={`py-2 px-3 font-bold ${t.realizedPnL >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {t.realizedPnL >= 0 ? '+' : ''}${t.realizedPnL.toFixed(2)}
                    </td>
                    <td className="py-2 px-3 text-slate-400 font-sans">{t.closeReason || t.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Execution Logs Stream */}
      <div className="space-y-1.5">
        <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
          Bot Execution Journal & Audit Stream
        </h4>
        <div className="p-3 bg-slate-950 rounded border border-slate-800 max-h-36 overflow-y-auto font-mono text-[11px] text-slate-400 space-y-1">
          {botState.executionLogs.map((log, idx) => (
            <div key={idx} className="leading-relaxed">
              {log}
            </div>
          ))}
        </div>
      </div>

    </div>
  );
};
