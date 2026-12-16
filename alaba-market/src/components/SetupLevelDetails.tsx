/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * SETUP LEVEL DETAILS COMPONENT
 * Institutional trade coordinate engine, lifecycle tracker, and cost economics.
 */

import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Calculator,
  CheckCircle2,
  Clock,
  Crosshair,
  Lock,
  PauseCircle,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import React from 'react';
import {
  ConfirmedSetup,
  MarketQuote,
  SetupLevels,
  SetupStatus,
  ValidatedCandidate,
} from '../types/trading';

interface SetupLevelDetailsProps {
  confirmedSetup: ConfirmedSetup | null;
  candidate: ValidatedCandidate;
  currentQuote: MarketQuote;
  timeframe?: string;
  onExecuteTrade?: (setup: ConfirmedSetup) => void;
  onDismissSetup?: () => void;
  onTakeProfitBeforeReversal?: () => void;
  onScanNextSetup?: () => void;
  onTriggerConfirmationForTest?: () => void;
}

export const SetupLevelDetails: React.FC<SetupLevelDetailsProps> = ({
  confirmedSetup,
  candidate,
  currentQuote,
  timeframe = '1m',
  onExecuteTrade,
  onDismissSetup,
  onTakeProfitBeforeReversal,
  onScanNextSetup,
}) => {
  const tfLabel = timeframe.toUpperCase();
  // --------------------------------------------------------------------------
  // STATE 1: ACTIVE CONFIRMED SETUP (LOCKED & STABLE)
  // --------------------------------------------------------------------------
  if (confirmedSetup) {
    const isBuy = confirmedSetup.direction === 'BUY';
    const currentPrice = isBuy ? currentQuote.ask : currentQuote.bid;
    const distanceToEntry = Math.abs(currentPrice - confirmedSetup.entryPrice);
    const distanceToSL = Math.abs(currentPrice - confirmedSetup.stopLossPrice);
    const distanceToTP1 = Math.abs(currentPrice - confirmedSetup.tp1Price);

    const getLifecycleBadge = () => {
      switch (confirmedSetup.lifecycle) {
        case 'PENDING_ENTRY':
          return {
            label: 'PENDING ENTRY (LIMIT IN ZONE)',
            bg: 'bg-cyan-950/80 text-cyan-300 border-cyan-700/60',
            icon: Clock,
          };
        case 'TRIGGERED_IN_ZONE':
          return {
            label: 'TRIGGERED & ACTIVE IN ZONE',
            bg: 'bg-emerald-950/80 text-emerald-300 border-emerald-700/60',
            icon: Play,
          };
        case 'TP1_HIT_SCALED':
          return {
            label: 'TP1 PRE-RETRACEMENT BANKED (+1.85R) · SL AT BREAKEVEN',
            bg: 'bg-purple-950/80 text-purple-300 border-purple-700/60',
            icon: CheckCircle2,
          };
        case 'TP2_HIT_SCALED':
          return {
            label: 'TP2 PRE-REVERSAL BANKED (+2.80R) · RUNNER OPEN',
            bg: 'bg-purple-950/80 text-purple-300 border-purple-700/60',
            icon: CheckCircle2,
          };
        case 'TAKE_PROFIT_BEFORE_REVERSAL':
          return {
            label: 'REVERSAL DANGER ZONE · TAKE PROFIT BEFORE BOUNCE',
            bg: 'bg-orange-950/90 text-orange-200 border-orange-500',
            icon: AlertTriangle,
          };
        case 'TP3_COMPLETED':
          return {
            label: 'TP3 COMPLETED (+4.20R) · SETUP FINISHED',
            bg: 'bg-emerald-900/90 text-emerald-200 border-emerald-500',
            icon: CheckCircle2,
          };
        case 'STOPPED_OUT':
          return {
            label: 'STOP LOSS HIT · STRUCTURALLY CLOSED',
            bg: 'bg-rose-950/90 text-rose-300 border-rose-700/60',
            icon: XCircle,
          };
        case 'RISK_SUSPENDED':
          return {
            label: 'EXECUTION SUSPENDED (SPREAD/DATA)',
            bg: 'bg-amber-950/90 text-amber-300 border-amber-600',
            icon: PauseCircle,
          };
        default:
          return {
            label: 'LOCKED SETUP',
            bg: 'bg-slate-900 text-slate-300 border-slate-700',
            icon: Lock,
          };
      }
    };

    const lifecycleBadge = getLifecycleBadge();
    const LifecycleIcon = lifecycleBadge.icon;

    return (
      <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-5 space-y-4 shadow-xl">
        {/* Header with Direction & Stability Lock Badge */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Lock className="w-5 h-5 text-amber-400" />
            <div>
              <h3 className="text-base font-bold text-slate-100 flex items-center gap-1.5">
                <span>Confirmed Setup Contract</span>
                <span className="text-[10px] font-mono uppercase bg-amber-500/20 text-amber-400 px-1.5 py-0.5 rounded border border-amber-500/30">
                  LOCKED
                </span>
              </h3>
              <p className="text-[11px] text-slate-400">
                All 14 mandatory gates verified on closed {tfLabel} candle. Coordinates immutable across ticks.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded font-bold text-xs ${
                isBuy
                  ? 'bg-emerald-950 text-emerald-300 border border-emerald-700/60'
                  : 'bg-rose-950 text-rose-300 border border-rose-700/60'
              }`}
            >
              {isBuy ? <ArrowUpRight className="w-4 h-4" /> : <ArrowDownRight className="w-4 h-4" />}
              {confirmedSetup.direction} ORDER
            </span>
          </div>
        </div>

        {/* Lifecycle Status Strip */}
        <div className={`px-3.5 py-2 rounded-lg border flex items-center justify-between text-xs ${lifecycleBadge.bg}`}>
          <div className="flex items-center gap-2 font-mono font-bold">
            <LifecycleIcon className="w-4 h-4 shrink-0" />
            <span>{lifecycleBadge.label}</span>
          </div>
          <div className="text-[11px] font-mono opacity-80">
            Locked at: {new Date(confirmedSetup.confirmedAt).toLocaleTimeString()}
          </div>
        </div>

        {confirmedSetup.suspensionReason && (
          <div className="p-2.5 rounded bg-amber-950/40 border border-amber-600/60 text-xs text-amber-300 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>{confirmedSetup.suspensionReason}</span>
          </div>
        )}

        {/* Primary Coordinates Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {/* Entry Price */}
          <div className="p-3 bg-slate-950/80 border border-cyan-900/60 rounded-lg relative overflow-hidden">
            <div className="text-[11px] text-cyan-400 font-semibold uppercase tracking-wider flex items-center justify-between">
              <span>Verified Entry</span>
              <span className="text-[10px] font-mono text-cyan-500">{tfLabel} Close</span>
            </div>
            <div className="text-xl font-bold font-mono text-cyan-300 mt-1">
              ${confirmedSetup.entryPrice.toFixed(2)}
            </div>
            <div className="text-[11px] text-slate-400 mt-1 font-mono">
              Dist: ${distanceToEntry.toFixed(2)}
            </div>
          </div>

          {/* Stop Loss */}
          <div className="p-3 bg-slate-950/80 border border-rose-900/60 rounded-lg">
            <div className="text-[11px] text-rose-400 font-semibold uppercase tracking-wider flex items-center justify-between">
              <span>Invalidation SL</span>
              <span className="text-[10px] font-mono text-rose-500">Structural</span>
            </div>
            <div className="text-xl font-bold font-mono text-rose-300 mt-1">
              ${confirmedSetup.stopLossPrice.toFixed(2)}
            </div>
            <div className="text-[11px] text-slate-400 mt-1 font-mono">
              Risk: ${confirmedSetup.riskDistanceDollars.toFixed(2)} ({confirmedSetup.riskDistancePoints} pts)
            </div>
          </div>

          {/* Target 1 (1.85R) */}
          <div className="p-3 bg-slate-950/80 border border-emerald-900/60 rounded-lg">
            <div className="text-[11px] text-emerald-400 font-semibold uppercase tracking-wider flex items-center justify-between">
              <span>Take Profit 1</span>
              <span className="text-[10px] font-mono text-emerald-500">50% Scale</span>
            </div>
            <div className="text-xl font-bold font-mono text-emerald-300 mt-1">
              ${confirmedSetup.tp1Price.toFixed(2)}
            </div>
            <div className="text-[11px] text-slate-400 mt-1 font-mono">
              +${confirmedSetup.rewardDistanceTP1.toFixed(2)} ({confirmedSetup.grossRR.toFixed(2)}R)
            </div>
          </div>

          {/* Net RR */}
          <div className="p-3 bg-slate-950/80 border border-purple-900/60 rounded-lg">
            <div className="text-[11px] text-purple-400 font-semibold uppercase tracking-wider flex items-center justify-between">
              <span>Net Reward-to-Risk</span>
              <span className="text-[10px] font-mono text-purple-400">Post-Friction</span>
            </div>
            <div className="text-xl font-bold font-mono text-purple-300 mt-1">
              {confirmedSetup.netRR.toFixed(2)}R
            </div>
            <div className="text-[11px] text-slate-400 mt-1 font-mono">
              Gross: {confirmedSetup.grossRR.toFixed(2)}R
            </div>
          </div>
        </div>

        {/* Secondary Target Coordinates */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
          <div className="p-3 bg-slate-950/50 border border-slate-800 rounded-lg flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold text-slate-300">Take Profit 2 (30% Scale Out)</div>
              <div className="text-[11px] text-slate-500 mt-0.5 font-mono">Opposing Liquidity Pool / 2.80R</div>
            </div>
            <div className="text-right">
              <div className="text-base font-bold font-mono text-emerald-400">
                ${confirmedSetup.tp2Price.toFixed(2)}
              </div>
              <div className="text-[11px] text-slate-400 font-mono">
                +${confirmedSetup.rewardDistanceTP2.toFixed(2)}/oz
              </div>
            </div>
          </div>

          <div className="p-3 bg-slate-950/50 border border-slate-800 rounded-lg flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold text-slate-300">Take Profit 3 (20% Full Runner)</div>
              <div className="text-[11px] text-slate-500 mt-0.5 font-mono">Macro Trend Expansion / 4.20R</div>
            </div>
            <div className="text-right">
              <div className="text-base font-bold font-mono text-emerald-300">
                ${confirmedSetup.tp3Price.toFixed(2)}
              </div>
              <div className="text-[11px] text-slate-400 font-mono">
                +${confirmedSetup.rewardDistanceTP3.toFixed(2)}/oz
              </div>
            </div>
          </div>
        </div>

        {/* Lot Allocation & Margin Specs */}
        <div className="bg-slate-950/60 border border-slate-800/80 rounded-lg p-3.5 space-y-2.5">
          <div className="flex items-center justify-between text-xs font-bold text-slate-300">
            <div className="flex items-center gap-1.5">
              <Calculator className="w-4 h-4 text-amber-400" />
              <span>Capital Risk &amp; Allocation Sizing (100 oz Standard Gold Lot)</span>
            </div>
            <span className="text-[11px] font-mono text-slate-400">
              Zone: {confirmedSetup.zone.type} [${confirmedSetup.zone.low.toFixed(2)} - ${confirmedSetup.zone.high.toFixed(2)}]
            </span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs pt-1 font-mono">
            <div>
              <span className="text-slate-500 block text-[11px]">Recommended Lots:</span>
              <span className="text-slate-200 font-bold text-sm">
                {confirmedSetup.positionSizeLots.toFixed(2)} Lots
              </span>
            </div>
            <div>
              <span className="text-slate-500 block text-[11px]">Max Dollar Risk:</span>
              <span className="text-rose-300 font-bold text-sm">
                ${confirmedSetup.riskDollars.toFixed(2)}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block text-[11px]">Required Margin:</span>
              <span className="text-slate-200 font-bold text-sm">
                ${confirmedSetup.requiredMarginDollars.toFixed(2)}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block text-[11px]">Confluence Score:</span>
              <span className="text-amber-400 text-sm font-semibold">
                {confirmedSetup.confluenceScore}/{candidate.maxConfluenceFactors || 10} Confluences
              </span>
            </div>
          </div>
        </div>

        {/* ============================================================== */}
        {/* SYMMETRICAL SCALPING FORECAST & PRE-RETRACEMENT / REVERSAL GUARD */}
        {/* ============================================================== */}
        {(() => {
          const reversalBarrier =
            confirmedSetup.reversalRiskPrice ??
            (isBuy ? confirmedSetup.tp2Price + 0.50 : confirmedSetup.tp2Price - 0.50);
          const sweepRef = isBuy
            ? confirmedSetup.stopLossPrice + 0.20
            : confirmedSetup.stopLossPrice - 0.20;
          const reversalProb = confirmedSetup.scalpForecast?.reversalProbabilityPercent ?? null;

          return (
            <div className="bg-slate-950/70 border border-amber-900/40 rounded-lg p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                  <Crosshair className="w-4 h-4 text-amber-400" />
                  <span>
                    {isBuy ? 'Scalping Long Forecast Engine' : 'Scalping Short Forecast Engine'} &amp; Pre-Retracement Roadmap
                  </span>
                </div>
                <span
                  className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded border font-bold ${
                    isBuy
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                      : 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                  }`}
                >
                  {isBuy ? 'SCALP LONG MODE' : 'SCALP SHORT MODE'}
                </span>
              </div>

              {/* Stepped Trajectory Pipeline */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-2 text-xs">
                {/* Step 1: Entry */}
                <div className="p-2.5 rounded bg-slate-900/80 border border-cyan-800/50">
                  <div className="text-[10px] font-mono text-cyan-400 uppercase font-semibold">
                    {isBuy ? '1. Demand Entry' : '1. Supply Entry'}
                  </div>
                  <div className="font-mono font-bold text-slate-100 text-sm mt-0.5">
                    ${confirmedSetup.entryPrice.toFixed(2)}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-1">
                    {isBuy
                      ? `SSL invalidation below $${sweepRef.toFixed(2)}. Buy in demand.`
                      : `BSL invalidation above $${sweepRef.toFixed(2)}. Sell in supply.`}
                  </div>
                </div>

                {/* Step 2: TP1 Pre-Retracement */}
                <div className="p-2.5 rounded bg-slate-900/80 border border-emerald-800/50">
                  <div className="text-[10px] font-mono text-emerald-400 uppercase font-semibold">2. Pre-Retracement (TP1)</div>
                  <div className="font-mono font-bold text-emerald-300 text-sm mt-0.5">
                    ${confirmedSetup.tp1Price.toFixed(2)}
                  </div>
                  <div className="text-[10px] text-emerald-400/90 mt-1 font-semibold">
                    Bank 50% &amp; Move SL to BE at 1:1R before pullback!
                  </div>
                </div>

                {/* Step 3: TP2 Pre-Reversal */}
                <div className="p-2.5 rounded bg-slate-900/80 border border-emerald-800/50">
                  <div className="text-[10px] font-mono text-emerald-400 uppercase font-semibold">3. Pre-Reversal (TP2)</div>
                  <div className="font-mono font-bold text-emerald-300 text-sm mt-0.5">
                    ${confirmedSetup.tp2Price.toFixed(2)}
                  </div>
                  <div className="text-[10px] text-slate-300 mt-1">
                    Bank 30% ahead of ${reversalBarrier.toFixed(2)} {isBuy ? 'supply ceiling' : 'demand floor'}.
                  </div>
                </div>

                {/* Step 4: Reversal Danger Barrier */}
                <div className="p-2.5 rounded bg-orange-950/40 border border-orange-700/60">
                  <div className="text-[10px] font-mono text-orange-400 uppercase font-semibold flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3 text-orange-400" />
                    <span>4. Reversal Danger</span>
                  </div>
                  <div className="font-mono font-bold text-orange-300 text-sm mt-0.5">
                    ${reversalBarrier.toFixed(2)}
                  </div>
                  <div className="text-[10px] text-orange-200 mt-1 font-medium">
                    {reversalProb !== null ? `${reversalProb}%` : 'High'} {isBuy ? 'Rejection' : 'Bounce'} Risk! Close runner.
                  </div>
                </div>
              </div>

              {/* Reversal Warning Banner with 1-Click Exit */}
              <div className="p-2.5 bg-orange-950/30 border border-orange-700/40 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 text-orange-400 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold text-orange-300 block">Take Profit Before Reversal / Retracement Policy:</span>
                    <span className="text-[11px] text-slate-300">
                      {isBuy
                        ? `Institutional sellers absorb buying above $${reversalBarrier.toFixed(2)}. Lock profitable long scalp ahead of supply rejection.`
                        : `Institutional buyers absorb selling below $${reversalBarrier.toFixed(2)}. Lock profitable short scalp ahead of demand bounce.`}
                    </span>
                  </div>
                </div>

                {onTakeProfitBeforeReversal && (
                  <button
                    onClick={onTakeProfitBeforeReversal}
                    className="px-3 py-1.5 bg-orange-500 hover:bg-orange-400 text-slate-950 font-bold text-xs rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 shadow"
                    title="Immediately close scalp position to lock profits before expected opposing barrier reaction"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Take Profit Before Reversal</span>
                  </button>
                )}
              </div>
            </div>
          );
        })()}

        {/* Action Controls for Confirmed Setup */}
        <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800">
          <div className="text-[11px] text-slate-500 font-mono">
            Contract ID: <span className="text-slate-400">{confirmedSetup.id}</span>
          </div>
          <div className="flex items-center gap-2">
            {onScanNextSetup && (
              <button
                onClick={onScanNextSetup}
                className="px-3.5 py-1.5 text-xs font-semibold text-emerald-950 bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
                title={`Remove current setup and scan fresh ${tfLabel} quality scalp setup`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Scan Next {tfLabel} Scalp Setup</span>
              </button>
            )}
            {onDismissSetup && (
              <button
                onClick={onDismissSetup}
                className="px-3 py-1.5 text-xs text-slate-400 hover:text-rose-300 bg-slate-950 border border-slate-800 hover:border-rose-900 rounded-lg transition-colors flex items-center gap-1.5"
                title="Dismiss confirmed setup and resume looking for new structural zones"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>Dismiss Setup</span>
              </button>
            )}
            {onExecuteTrade && (
              <button
                onClick={() => onExecuteTrade(confirmedSetup)}
                disabled={confirmedSetup.lifecycle === 'RISK_SUSPENDED' || confirmedSetup.lifecycle === 'STOPPED_OUT' || confirmedSetup.lifecycle === 'TP3_COMPLETED'}
                className={`px-4 py-1.5 text-xs font-semibold text-slate-950 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm disabled:opacity-50 ${
                  isBuy ? 'bg-emerald-400 hover:bg-emerald-300' : 'bg-amber-400 hover:bg-amber-300'
                }`}
              >
                <Play className="w-3.5 h-3.5" />
                <span>{isBuy ? 'Execute Scalp Long' : 'Execute Scalp Short'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // --------------------------------------------------------------------------
  // STATE 2: AWAITING BAR CLOSE CONFIRMATION (PROVISIONAL ANALYSIS)
  // --------------------------------------------------------------------------
  if (candidate.status === 'WAIT FOR CONFIRMATION') {
    return (
      <div className="bg-slate-900/80 border border-amber-900/40 rounded-lg p-5 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-amber-400" />
            <div>
              <h3 className="text-base font-bold text-slate-100">Precision Analysis in Progress</h3>
              <p className="text-[11px] text-slate-400">
                Setup zone and structural alignment identified. Awaiting closed candle confirmation.
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded font-mono font-bold text-xs bg-amber-950 text-amber-300 border border-amber-700/60">
            AWAITING BAR CLOSE
          </span>
        </div>

        <div className="py-6 px-4 bg-slate-950/60 border border-dashed border-amber-900/50 rounded-lg text-center space-y-3">
          <p className="font-semibold text-slate-200 text-sm">
            {tfLabel} TRIGGER CANDLE ACTIVELY FORMING INTRABAR
          </p>
          <p className="text-xs text-slate-400 max-w-lg mx-auto">
            Rule 5 (Anti-Repaint Guarantee): To eliminate false breakouts and signal relocation, exact trade execution coordinates (Entry, SL, and TP targets) lock strictly when the current candle closes with confirmed displacement.
          </p>

          {candidate.zone && (
            <div className="inline-flex items-center gap-2 bg-slate-900 border border-slate-800 px-3 py-1.5 rounded text-xs font-mono text-slate-300">
              <span className="text-amber-400 font-semibold">{candidate.zone.type}:</span>
              <span>${candidate.zone.low.toFixed(2)} – ${candidate.zone.high.toFixed(2)}</span>
              <span className="text-slate-500">|</span>
              <span className="text-cyan-400">Direction: {candidate.zone.direction}</span>
            </div>
          )}
        </div>

        <div className="text-[11px] text-slate-500 flex items-center justify-between">
          <span>Gate 08: Candle Confirmation awaiting bar close event</span>
          <span className="font-mono text-amber-400/80">Order Execution Blocked Until Confirmation</span>
        </div>
      </div>
    );
  }

  // --------------------------------------------------------------------------
  // STATE 3: NO QUALIFIED SETUP / GATES HARD BLOCKING DISPLAY
  // --------------------------------------------------------------------------
  return (
    <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-5">
      <div className="flex items-center gap-2 mb-3">
        <Crosshair className="w-5 h-5 text-slate-400" />
        <h3 className="text-base font-bold text-slate-100">Deterministic Setup Execution Specs</h3>
      </div>
      <div className="py-10 text-center text-slate-400 text-sm bg-slate-950/40 rounded border border-dashed border-slate-800">
        <div className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-slate-900 border border-slate-800 text-slate-400 mb-2">
          <ShieldCheck className="w-5 h-5" />
        </div>
        <p className="font-semibold text-slate-300">NO EXECUTABLE LEVELS DISPLAYED</p>
        <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
          Rule 6 &amp; Rule 8: Zero-Compromise Policy. Never display unverified, weak, or conflicting coordinates. Orders and levels appear only when market data, structure, and net reward-to-risk qualify completely.
        </p>
        {candidate.primaryRejectionReason && (
          <div className="mt-3.5 inline-block bg-slate-800/80 text-rose-300 px-3.5 py-1.5 rounded text-xs font-mono border border-rose-900/40">
            Hard Rejection Gate: <strong className="font-bold">{candidate.primaryRejectionReason}</strong>
          </div>
        )}
      </div>
    </div>
  );
};
