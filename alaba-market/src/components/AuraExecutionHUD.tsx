/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * TIER 1: AURA-CORE v5 INSTITUTIONAL EXECUTION HUD & DUAL BUY/SELL MOMENTUM RADAR
 * Real-time HUD displaying verified 2-5 daily scalp setups, live Nigeria WAT session sync,
 * anti-hallucination telemetry, side-by-side BUY & SELL High-Profit Momentum Zones,
 * and the live 6-Stage Real-Time Confirmation Pipeline. Zero dormant/placeholder values.
 */

import React from 'react';
import {
  Activity,
  AlertOctagon,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Compass,
  Cpu,
  Globe,
  Lock,
  RefreshCw,
  Scale,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Target,
  TrendingDown,
  TrendingUp,
  Wifi,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  ActiveTradeGuardianAdvice,
  AuraResponse,
  AuraTradeCard,
  Candle,
  GeminiDecisionVerification,
  M1DualScalpAnalysis,
  M1LiveSetupBlueprint,
  MarketQuote,
  PostTradePurgeEvent,
} from '../types/trading';
import { computeSessionVwap, getNigeriaWatTime } from '../services/auraBridge';

interface AuraExecutionHUDProps {
  auraData: AuraResponse | null;
  activeTrade: AuraTradeCard | null;
  quote: MarketQuote;
  m5Candles: Candle[];
  m1DualAnalysis: M1DualScalpAnalysis | null;
  isLiveHydrated: boolean;
  dailyApprovedCount: number;
  isEvaluating: boolean;
  onTriggerScan: () => void;
  onResetDailyQuota: () => void;
  onExecuteM1Blueprint?: (blueprint: M1LiveSetupBlueprint) => void;
  onExecuteAuraTrade?: (card: AuraTradeCard) => void;
  canExecuteExternal?: boolean;
  onRunTradeGuardian?: () => void;
  guardianAdvice?: ActiveTradeGuardianAdvice | null;
  isRunningGuardian?: boolean;
  autoScanOnPurge: boolean;
  onToggleAutoScanOnPurge: () => void;
  lastPurgeEvent?: PostTradePurgeEvent | null;
  onForceFullRescan?: () => void;
  geminiDecision?: GeminiDecisionVerification | null;
  isVerifyingDecision?: boolean;
}

export const AuraExecutionHUD: React.FC<AuraExecutionHUDProps> = ({
  auraData,
  activeTrade,
  quote,
  m5Candles,
  m1DualAnalysis,
  isLiveHydrated,
  dailyApprovedCount,
  isEvaluating,
  onTriggerScan,
  onResetDailyQuota,
  onExecuteM1Blueprint,
  onExecuteAuraTrade,
  canExecuteExternal = true,
  onRunTradeGuardian,
  guardianAdvice,
  isRunningGuardian = false,
  autoScanOnPurge,
  onToggleAutoScanOnPurge,
  lastPurgeEvent = null,
  onForceFullRescan,
  geminiDecision = null,
  isVerifyingDecision = false,
}) => {
  const liveClock = getNigeriaWatTime();
  const telemetry = auraData?.system_telemetry;
  const riskAudit = auraData?.risk_audit;
  const tradeCard = isLiveHydrated ? (activeTrade || auraData?.trade_card) : null;
  const diagnostics = auraData?.rejection_diagnostics;
  const stages = auraData?.confirmation_stages || [];
  const zones = auraData?.momentum_zones;

  const sessionVwap = zones?.vwap || (m5Candles.length > 0 ? computeSessionVwap(m5Candles) : 0);
  const vwapDiff = sessionVwap > 0 && quote.mid > 0 ? quote.mid - sessionVwap : 0;
  const latestTickTs = (quote.timestamp || 0);
  const liveAgeMs = latestTickTs > 0 ? Math.max(0, Date.now() - latestTickTs) : Infinity;
  const isFeedLive = isLiveHydrated && !quote.isStale && liveAgeMs <= 5000 && quote.mid > 500;

  const isApproved = isLiveHydrated && telemetry?.status === 'APPROVED_HIGH_PRECISION' && Boolean(tradeCard);
  const isDailyLimit = telemetry?.status === 'DAILY_LIMIT_REACHED' || dailyApprovedCount >= 5;
  const isSystemLocked = !isLiveHydrated || telemetry?.status === 'SYSTEM_LOCKED';

  const getStatusColor = () => {
    if (!isLiveHydrated) return 'border-slate-700 bg-slate-900/90 text-slate-300';
    if (isDailyLimit) return 'border-amber-500/80 bg-amber-950/40 text-amber-300';
    if (isSystemLocked) return 'border-purple-500/80 bg-purple-950/40 text-purple-300';
    if (isApproved) {
      return tradeCard?.action === 'BUY'
        ? 'border-emerald-500/80 bg-emerald-950/40 text-emerald-300'
        : 'border-rose-500/80 bg-rose-950/30 text-rose-200';
    }
    return 'border-rose-500/70 bg-rose-950/30 text-rose-300';
  };

  const getStatusBadge = () => {
    if (!isLiveHydrated) {
      return (
        <span className="px-2.5 py-1 rounded text-xs font-mono font-bold bg-slate-800 text-amber-300 border border-slate-700 flex items-center gap-1.5">
          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          SYNCHRONIZING LIVE MARKET FEED
        </span>
      );
    }
    if (isDailyLimit) {
      return (
        <span className="px-2.5 py-1 rounded text-xs font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 flex items-center gap-1.5">
          <Lock className="w-3.5 h-3.5" />
          DAILY LIMIT REACHED (5 of 5)
        </span>
      );
    }
    if (isSystemLocked) {
      return (
        <span className="px-2.5 py-1 rounded text-xs font-mono font-bold bg-purple-500/20 text-purple-300 border border-purple-500/40 flex items-center gap-1.5">
          <ShieldAlert className="w-3.5 h-3.5" />
          SYSTEM LOCKED · FEED GUARD
        </span>
      );
    }
    if (isApproved && tradeCard) {
      return (
        <span className={`px-2.5 py-1 rounded text-xs font-mono font-bold border flex items-center gap-1.5 ${
          tradeCard.action === 'BUY'
            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
            : 'bg-rose-500/20 text-rose-300 border-rose-500/40'
        }`}>
          <CheckCircle2 className="w-3.5 h-3.5" />
          6/6 STAGES VERIFIED · {tradeCard.action} SCALP CONFIRMED
        </span>
      );
    }
    return (
      <span className="px-2.5 py-1 rounded text-xs font-mono font-bold bg-rose-500/20 text-rose-300 border border-rose-500/40 flex items-center gap-1.5">
        <AlertOctagon className="w-3.5 h-3.5 text-rose-400" />
        NO TRADE ({zones ? `${zones.stages_passed}/6 STAGES` : 'PROTECTING CAPITAL'})
      </span>
    );
  };

  return (
    <div className="space-y-4">
      {/* ============================================================== */}
      {/* 1. TOP TELEMETRY BAR: LIVE CLOCK, QUOTA, INTEGRITY & VWAP */}
      {/* ============================================================== */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Card 1: Lagos Nigeria WAT & UTC Clocks */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-1.5">
            <span className="flex items-center gap-1 font-mono font-bold text-slate-300">
              <Globe className="w-3.5 h-3.5 text-blue-400" />
              <span>EXECUTION CLOCK</span>
            </span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-blue-950/80 text-blue-300 border border-blue-800/60">
              LAGOS (WAT = UTC+1)
            </span>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-xl font-mono font-black tracking-tight text-slate-100">
              {telemetry?.nigeria_wat || liveClock.watStr}
            </span>
            <span className="text-xs font-mono text-slate-400">
              {telemetry?.server_utc || liveClock.utcStr}
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-400 truncate font-mono">
            Session: <span className="text-slate-200">{telemetry?.session_label || liveClock.label}</span>
          </div>
        </div>

        {/* Card 2: Daily Hard Quota Tracker */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-1.5">
            <span className="flex items-center gap-1 font-mono font-bold text-slate-300">
              <Scale className="w-3.5 h-3.5 text-amber-400" />
              <span>DAILY SCALP QUOTA</span>
            </span>
            <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-800/60">
              STRICT 2-5 / 24H
            </span>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-xl font-mono font-black tracking-tight text-amber-400">
              {dailyApprovedCount} <span className="text-xs font-normal text-slate-400">of 5 Taken</span>
            </span>
            <button
              onClick={onResetDailyQuota}
              className="text-[10px] text-slate-400 hover:text-amber-400 transition-colors font-mono underline"
              title="Reset 24h counter"
            >
              Reset Cycle
            </button>
          </div>
          <div className="mt-2 w-full bg-slate-950 rounded-full h-1.5 overflow-hidden border border-slate-800">
            <div
              className={`h-full transition-all duration-500 ${
                dailyApprovedCount >= 5 ? 'bg-rose-500' : 'bg-gradient-to-r from-amber-500 to-emerald-400'
              }`}
              style={{ width: `${Math.min(100, (dailyApprovedCount / 5) * 100)}%` }}
            />
          </div>
        </div>

        {/* Card 3: Anti-Hallucination Latency & Spread Guard */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-1.5">
            <span className="flex items-center gap-1 font-mono font-bold text-slate-300">
              <Wifi className="w-3.5 h-3.5 text-emerald-400" />
              <span>DATA INTEGRITY</span>
            </span>
            <span
              className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                !isLiveHydrated
                  ? 'bg-slate-800 text-amber-300 border border-slate-700'
                  : !isFeedLive
                    ? 'bg-rose-950 text-rose-300 border border-rose-800/60'
                    : quote.spread <= 0.45
                      ? 'bg-emerald-950 text-emerald-300 border border-emerald-800/60'
                      : 'bg-rose-950 text-rose-300 border border-rose-800/60'
              }`}
            >
              {!isLiveHydrated ? 'SYNCING' : !isFeedLive ? 'STALE / RECONNECTING' : quote.spread <= 0.45 ? 'VERIFIED PASS' : 'SPREAD HIGH'}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs font-mono">
            <div>
              <span className="text-[10px] text-slate-500 block">SPREAD</span>
              <span className={`font-bold ${!isFeedLive || quote.spread > 0.45 ? 'text-rose-400' : 'text-slate-200'}`}>
                {isFeedLive ? `${quote.spread.toFixed(2)}/oz` : 'STALE'}
              </span>
              <span className="text-[9px] text-slate-500 block">(&lt;= $0.45 limit)</span>
            </div>
            <div>
              <span className="text-[10px] text-slate-500 block">LATENCY</span>
              <span className={`font-bold ${!isFeedLive || (telemetry?.latency_ms && telemetry.latency_ms > 2000) ? 'text-rose-400' : 'text-emerald-400'}`}>
                {isFeedLive
                  ? `${Math.round(telemetry?.latency_ms ?? quote.ageMs ?? 0)}ms`
                  : latestTickTs>0?Math.round(liveAgeMs)+"ms":"--"}
              </span>
              <span className="text-[9px] text-slate-500 block">(&lt;= 2000ms limit)</span>
            </div>
          </div>
        </div>

        {/* Card 4: Session VWAP & Feed Status */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3.5 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="flex items-center gap-1 font-mono font-bold text-slate-300">
              <Compass className="w-3.5 h-3.5 text-cyan-400" />
              <span>SESSION VWAP ANCHOR</span>
            </span>
            <span className="text-[10px] font-mono text-cyan-400 truncate max-w-[130px]" title={quote.provider}>
              {quote.provider}
            </span>
          </div>
          <div className="flex items-baseline justify-between mt-1">
            <span className="text-xl font-mono font-extrabold text-cyan-300">
              {isFeedLive && sessionVwap > 500 ? `$${sessionVwap.toFixed(2)}` : 'Syncing...'}
            </span>
            <span className="text-xs font-mono text-slate-400">
              Diff:{' '}
              <span className={vwapDiff >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                {isFeedLive && sessionVwap > 500 ? `${vwapDiff >= 0 ? '+' : ''}${vwapDiff.toFixed(2)}` : '--'}
              </span>
            </span>
          </div>
          <div className="mt-1 flex items-center justify-between text-[11px] font-mono text-slate-500">
            <span>Live Stream: {isFeedLive ? 'Verified' : 'Syncing'}</span>
            <span className={isFeedLive ? 'text-emerald-400' : 'text-amber-400'}>
              {isFeedLive ? '● Live Sync' : '● Connecting'}
            </span>
          </div>
        </div>
      </div>

      {/* ============================================================== */}
      {/* 2. MAIN DECISION CARD: APPROVED BUY/SELL OR STRICT REJECTION */}
      {/* ============================================================== */}
      <div className={`p-5 rounded-xl border shadow-lg transition-all ${getStatusColor()}`}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-800/80">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-slate-950/80 border border-slate-800">
              <Cpu className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono uppercase tracking-widest text-slate-400">
                  AURA-CORE v5 PROTOCOL · DUAL BUY/SELL ENGINE
                </span>
                <span className="text-slate-600">·</span>
                <span className="text-[10px] font-mono text-slate-400">
                  {telemetry?.nigeria_wat || liveClock.watStr}
                </span>
                {zones && (
                  <>
                    <span className="text-slate-600">·</span>
                    <span className="text-[10px] font-mono text-amber-300 font-bold">
                      Conviction {zones.conviction_score}/100
                    </span>
                  </>
                )}
              </div>
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-100 tracking-tight">
                {!isLiveHydrated
                  ? 'Synchronizing Verified Live Spot Gold Feeds...'
                  : isApproved && tradeCard
                    ? `Grade-A Verified Scalp: ${tradeCard.action} @ $${tradeCard.verified_entry.toFixed(2)}`
                    : isDailyLimit
                      ? 'Daily Limit Reached (5 of 5) — Stand Aside'
                      : 'Trade Disqualified — Baseline State: NO TRADE'}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {getStatusBadge()}
            <button
              onClick={onTriggerScan}
              disabled={isEvaluating || !isLiveHydrated}
              className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-slate-950 transition-colors flex items-center gap-1.5 shadow-sm disabled:opacity-50"
              title="Evaluate live multi-timeframe market structure through all 6 AURA-CORE v5 confirmation stages"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isEvaluating ? 'animate-spin' : ''}`} />
              <span>{isEvaluating ? 'Analyzing...' : 'Scan Live Setup'}</span>
            </button>
          </div>
        </div>

        {/* APPROVED TRADE CARD */}
        {isApproved && tradeCard && (() => {
          const isBuy = tradeCard.action === 'BUY';
          const riskPts = Math.max(0.25, Math.abs(tradeCard.verified_entry - tradeCard.structural_stop_loss));
          const earlyBePrice = isBuy
            ? tradeCard.verified_entry + riskPts * 0.40
            : tradeCard.verified_entry - riskPts * 0.40;
          const liveDelta = isBuy
            ? quote.bid - tradeCard.verified_entry
            : tradeCard.verified_entry - quote.ask;
          const tp1Dist = Math.max(0.25, Math.abs(tradeCard.scalp_take_profit_1 - tradeCard.verified_entry));
          const tp1Progress = Math.max(0, Math.min(100, Math.round((liveDelta / tp1Dist) * 100)));

          return (
            <div className="mt-4 space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs font-mono">
                <div className="p-2.5 bg-slate-950/80 rounded-lg border border-slate-800">
                  <span className="text-[10px] text-slate-500 block uppercase">Action / Type</span>
                  <span className={`text-base font-black flex items-center gap-1 ${isBuy ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {isBuy ? <ArrowUpRight className="w-4 h-4" /> : <ArrowDownRight className="w-4 h-4" />}
                    {tradeCard.action}
                  </span>
                  <span className="text-[10px] text-slate-500 block">{tradeCard.order_type}</span>
                </div>

                <div className="p-2.5 bg-slate-950/80 rounded-lg border border-slate-800">
                  <span className="text-[10px] text-slate-500 block uppercase">Verified Entry</span>
                  <span className="text-base font-black text-amber-400">
                    ${tradeCard.verified_entry.toFixed(2)}
                  </span>
                  <span className={`text-[10px] block ${liveDelta >= 0 ? 'text-emerald-400' : 'text-slate-400'}`}>
                    Live: {liveDelta >= 0 ? '+' : ''}{liveDelta.toFixed(2)} pts
                  </span>
                </div>

                <div className="p-2.5 bg-slate-950/80 rounded-lg border border-slate-800">
                  <span className="text-[10px] text-slate-500 block uppercase">Structural SL</span>
                  <span className="text-base font-black text-rose-400">
                    ${tradeCard.structural_stop_loss.toFixed(2)}
                  </span>
                  <span className="text-[10px] text-slate-500 block">Risk: ${riskPts.toFixed(2)}</span>
                </div>

                <div className="p-2.5 bg-slate-950/80 rounded-lg border border-slate-800">
                  <span className="text-[10px] text-slate-500 block uppercase">Scalp TP1 (50%)</span>
                  <span className="text-base font-black text-emerald-400">
                    ${tradeCard.scalp_take_profit_1.toFixed(2)}
                  </span>
                  <span className="text-[10px] text-slate-500 block">BE Shield @ ${earlyBePrice.toFixed(2)}</span>
                </div>

                <div className="p-2.5 bg-slate-950/80 rounded-lg border border-slate-800">
                  <span className="text-[10px] text-slate-500 block uppercase">Runner TP2</span>
                  <span className="text-base font-black text-emerald-300">
                    ${tradeCard.runner_take_profit_2.toFixed(2)}
                  </span>
                  <span className="text-[10px] text-slate-500 block">Ahead of barrier</span>
                </div>

                <div className="p-2.5 bg-slate-950/80 rounded-lg border border-slate-800">
                  <span className="text-[10px] text-slate-500 block uppercase">Calculated RR</span>
                  <span className="text-base font-black text-cyan-300">
                    {tradeCard.calculated_rr}
                  </span>
                  <span className="text-[10px] text-emerald-400 block">TP1: {tp1Progress}%</span>
                </div>
              </div>

              {/* Active TP-Shield & Invalidation Banner */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs bg-slate-950/60 p-3 rounded-lg border border-slate-800">
                <div>
                  <span className="text-[11px] font-mono font-bold text-amber-400 block mb-0.5">
                    ACTIVE +0.40R BREAKEVEN &amp; +0.70R PROFIT RATCHET SHIELD
                  </span>
                  <p className="text-slate-300 leading-relaxed text-[11px]">
                    {tradeCard.breakeven_triggered ? (
                      <span className="text-emerald-400 font-bold">
                        SHIELD ARMED: Stop Loss locked at ${tradeCard.structural_stop_loss.toFixed(2)} — zero principal risk riding to TP1 (${tradeCard.scalp_take_profit_1.toFixed(2)}).
                      </span>
                    ) : (
                      <span>
                        Auto-locks SL to Breakeven once spot reaches ${earlyBePrice.toFixed(2)} (+0.40R), ratchets +0.35R at +0.70R, and banks 50% at TP1 (${tradeCard.scalp_take_profit_1.toFixed(2)}).
                      </span>
                    )}
                  </p>
                </div>

                <div>
                  <span className="text-[11px] font-mono font-bold text-rose-400 block mb-0.5">
                    STRUCTURAL INVALIDATION THESIS
                  </span>
                  <p className="text-slate-300 leading-relaxed text-[11px]">
                    {tradeCard.invalidation_trigger}
                  </p>
                </div>
              </div>

              {/* Live Active Trade Lifecycle & Gemini 4 TP Guardian Strip */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
                <div className="flex items-center gap-2 font-mono text-[11px]">
                  <span className="text-slate-500">LIVE LIFECYCLE:</span>
                  <span
                    className={`px-2.5 py-0.5 rounded font-bold uppercase ${
                      tradeCard.lifecycle === 'IN_EXPANSION'
                        ? 'bg-emerald-950 text-emerald-300 border border-emerald-700'
                        : tradeCard.lifecycle === 'PURGED_TARGET_HIT'
                          ? 'bg-blue-950 text-blue-300 border border-blue-700'
                          : tradeCard.lifecycle === 'PURGED_STOPPED'
                            ? 'bg-rose-950 text-rose-300 border border-rose-700'
                            : 'bg-amber-950 text-amber-300 border border-amber-700'
                    }`}
                  >
                    {tradeCard.lifecycle || 'PENDING_LIMIT'}
                  </span>
                  <span className="text-slate-400 text-[10px]">
                    ID: {tradeCard.trade_id}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {onExecuteAuraTrade && (
                    <button
                      onClick={() => onExecuteAuraTrade(tradeCard)}
                      disabled={!canExecuteExternal}
                      className={`px-3 py-1 rounded-lg text-[11px] font-mono font-bold flex items-center gap-1.5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                        isBuy
                          ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                          : 'bg-rose-500 hover:bg-rose-400 text-slate-950'
                      }`}
                    >
                      <Target className="w-3.5 h-3.5" />
                      <span>Execute AURA {tradeCard.action} &amp; Purge</span>
                    </button>
                  )}
                  {onRunTradeGuardian && (
                    <button
                      onClick={onRunTradeGuardian}
                      disabled={isRunningGuardian}
                      className="px-3 py-1 rounded-lg bg-cyan-950 hover:bg-cyan-900 text-cyan-200 border border-cyan-700/70 text-[11px] font-mono font-bold flex items-center gap-1.5 transition-colors disabled:opacity-50"
                    >
                      <ShieldCheck className={`w-3.5 h-3.5 text-emerald-400 ${isRunningGuardian ? 'animate-spin' : ''}`} />
                      <span>{isRunningGuardian ? 'Auditing TP Path...' : 'Run Gemini 4 Active TP Guardian'}</span>
                    </button>
                  )}
                </div>
              </div>

              {guardianAdvice && (
                <div className="p-3 rounded-lg bg-cyan-950/30 border border-cyan-700/60 text-xs space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
                    <span className="text-cyan-300 font-bold">
                      AI TP GUARDIAN ({guardianAdvice.source}) · {guardianAdvice.action}
                    </span>
                    <span className="text-emerald-300 font-bold">
                      Protected SL: ${guardianAdvice.recommendedStopLoss.toFixed(2)}
                    </span>
                  </div>
                  <p className="text-slate-200 text-[11px] leading-relaxed">{guardianAdvice.rationale}</p>
                  <div className="text-[10px] font-mono text-slate-400">{guardianAdvice.tp1ProbabilityContext}</div>
                </div>
              )}
            </div>
          );
        })()}

        {/* REJECTED / PRE-HYDRATION DIAGNOSTICS */}
        {!isApproved && (
          <div className="mt-4 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="p-3 bg-slate-950/80 rounded-lg border border-slate-800">
                <span className="text-[11px] font-mono font-bold text-rose-400 block mb-1">
                  {!isLiveHydrated ? 'LIVE HYDRATION STATUS' : 'REASON FOR ELIMINATION'}
                </span>
                <p className="text-slate-200 leading-relaxed">
                  {!isLiveHydrated
                    ? 'Awaiting real-time XAU/USD quotes and M1/M5/M15/H1 klines from TradingView & exchange books. Zero dormant or unverified setups displayed.'
                    : diagnostics?.blocked_reason || 'Disqualified under 6-Stage Real-Time Confirmation Pipeline.'}
                </p>
                {isLiveHydrated && diagnostics?.rule_violated && (
                  <span className="inline-block mt-2 text-[10px] font-mono px-2 py-0.5 rounded bg-rose-950/80 text-rose-300 border border-rose-800/60">
                    Rule: {diagnostics.rule_violated}
                  </span>
                )}
              </div>

              <div className="p-3 bg-slate-950/80 rounded-lg border border-slate-800">
                <span className="text-[11px] font-mono font-bold text-amber-400 block mb-1">
                  WHAT TO WAIT FOR (NEXT VERIFIED TRIGGER)
                </span>
                <p className="text-slate-200 leading-relaxed">
                  {!isLiveHydrated
                    ? 'Once verified live candles synchronize, AURA-CORE v5 automatically maps both BUY Demand and SELL Supply momentum zones.'
                    : diagnostics?.what_to_wait_for || 'Wait for price to enter a verified BUY Demand or SELL Supply momentum zone with 6/6 confirmation stages passed.'}
                </p>
                {isLiveHydrated && riskAudit?.zone_valuation && (
                  <span className="inline-block mt-2 text-[10px] font-mono px-2 py-0.5 rounded bg-amber-950/80 text-amber-300 border border-amber-800/60">
                    Zone Valuation: {riskAudit.zone_valuation}
                  </span>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ============================================================== */}
      {/* 2B. SINGLE ACTIVE LIVE 1-MINUTE (M1) ANALYZED SCALP SETUP      */}
      {/* NEVER displays BUY & SELL simultaneously — inactive is hidden  */}
      {/* ============================================================== */}
      {isLiveHydrated && m1DualAnalysis && (() => {
        const bp = m1DualAnalysis.activeSetup;
        const isBuyBp = bp?.direction === 'BUY';
        const isTriggered = bp?.readiness === 'TRIGGERED_LIVE';
        const isArmed = bp?.readiness === 'ARMED_PULLBACK_ZONE';
        const recentPurge = lastPurgeEvent && Date.now() - lastPurgeEvent.timestamp < 90000 ? lastPurgeEvent : null;

        return (
          <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 space-y-3.5 shadow-md">
            {/* Header & Live M1 Microstructure Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-800 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <Zap className="w-4 h-4 text-amber-400" />
                <span className="font-bold text-slate-100 uppercase tracking-wider font-mono">
                  1-Minute (M1) Live Active Setup Scanner
                </span>
                <span className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold border ${
                  bp?.direction === 'BUY'
                    ? 'bg-emerald-950 text-emerald-300 border-emerald-700/60'
                    : bp?.direction === 'SELL'
                      ? 'bg-rose-950 text-rose-300 border-rose-700/60'
                      : 'bg-slate-800 text-amber-300 border-slate-700'
                }`}>
                  {bp
                    ? `ACTIVE: ${bp.direction} (${bp.direction === 'BUY' ? 'SELL HIDDEN' : 'BUY HIDDEN'})`
                    : 'SCANNING LIVE MARKET · NO CHASING'}
                </span>
                <span className="px-2 py-0.5 rounded font-mono text-[10px] font-bold bg-slate-950 text-cyan-300 border border-slate-800">
                  Edge Score: {m1DualAnalysis.edgeScore}/100
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-slate-400">
                <span>Live Spot: <strong className={isFeedLive ? 'text-amber-300' : 'text-rose-400'}>{isFeedLive ? `$${m1DualAnalysis.liveMid.toFixed(2)}` : 'STALE / RECONNECTING'}</strong></span>
                <span>M1 EMA9/21: <strong className="text-slate-200">${m1DualAnalysis.m1Ema9.toFixed(2)} / ${m1DualAnalysis.m1Ema21.toFixed(2)}</strong></span>
                <span>M1 ATR: <strong className="text-amber-300">${m1DualAnalysis.m1Atr14.toFixed(2)}</strong></span>
                <span>Vol: <strong className="text-cyan-300">{m1DualAnalysis.m1VolumeSurgeRatio.toFixed(2)}x</strong></span>
                <span>
                  M1 Delta:{' '}
                  <strong className={m1DualAnalysis.m1OrderFlowDeltaPct >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                    {m1DualAnalysis.m1OrderFlowDeltaPct >= 0 ? '+' : ''}{m1DualAnalysis.m1OrderFlowDeltaPct.toFixed(1)}%
                  </strong>
                </span>
              </div>
            </div>

            {/* Post-Trade Purge & Immediate Re-Scan Notification */}
            {recentPurge && (
              <div className="p-3 rounded-lg bg-cyan-950/35 border border-cyan-700/60 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <RefreshCw className={`w-3.5 h-3.5 text-cyan-400 ${recentPurge.isRescanning ? 'animate-spin' : ''}`} />
                  <span className="font-mono text-cyan-200">
                    <strong>PURGED ({recentPurge.reason}):</strong> {recentPurge.setupLabel} cleared at{' '}
                    {new Date(recentPurge.timestamp).toLocaleTimeString()} · Immediately scanning live M1/M5/M15/H1 market for next distinct Grade-A setup.
                  </span>
                </div>
                {onForceFullRescan && (
                  <button
                    onClick={onForceFullRescan}
                    className="px-2.5 py-1 rounded bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border border-cyan-600/60 font-mono text-[10px] font-bold transition-colors"
                  >
                    Re-Scan Live Market Now
                  </button>
                )}
              </div>
            )}

            {/* STRICT SINGLE ACTIVE SETUP CARD — ONLY SHOWN WHEN CURRENTLY ACTIVE IN LIVE MARKET */}
            {bp ? (
              <div
                className={`p-4 rounded-xl border space-y-3 transition-all text-xs ${
                  isTriggered
                    ? isBuyBp
                      ? 'bg-emerald-950/30 border-emerald-500/70 shadow-lg shadow-emerald-950/40'
                      : 'bg-rose-950/30 border-rose-500/70 shadow-lg shadow-rose-950/40'
                    : 'bg-slate-950/85 border-amber-600/50'
                }`}
              >
                {/* Blueprint Header */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {isBuyBp ? (
                      <TrendingUp className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <TrendingDown className="w-4 h-4 text-rose-400" />
                    )}
                    <span className={`font-mono font-black text-sm ${isBuyBp ? 'text-emerald-300' : 'text-rose-300'}`}>
                      ACTIVE LIVE M1 {bp.direction} SCALP
                    </span>
                    <span className="text-[11px] font-mono text-slate-400">
                      ({bp.zoneName})
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40">
                      GRADE {bp.qualityGrade}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${
                      isTriggered
                        ? isBuyBp
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                          : 'bg-rose-500/20 text-rose-300 border-rose-500/50'
                        : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                    }`}>
                      {bp.readiness.replace(/_/g, ' ')}
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-900 text-cyan-300 border border-slate-700">
                      {bp.confluenceScore}/100
                    </span>
                  </div>
                </div>

                {/* Exact Live Coordinates Grid */}
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 font-mono text-[11px] tabular-nums bg-slate-900/80 p-3 rounded-lg border border-slate-800/90">
                  <div>
                    <span className="text-[9px] text-slate-500 block uppercase">Sniper Entry</span>
                    <span className="font-bold text-amber-300">${bp.entryPrice.toFixed(2)}</span>
                  </div>
                  <div>
                    <span className="text-[9px] text-slate-500 block uppercase">Anti-Sweep SL</span>
                    <span className="font-bold text-rose-400">${bp.stopLossPrice.toFixed(2)}</span>
                  </div>
                  <div>
                    <span className="text-[9px] text-slate-500 block uppercase">BE (+0.30R / +0.40R)</span>
                    <span className="font-bold text-cyan-300">${bp.breakevenTriggerPrice.toFixed(2)}</span>
                  </div>
                  <div>
                    <span className="text-[9px] text-slate-500 block uppercase">TP1 (50%)</span>
                    <span className="font-bold text-emerald-400">${bp.tp1Price.toFixed(2)}</span>
                  </div>
                  <div>
                    <span className="text-[9px] text-slate-500 block uppercase">TP2 Runner</span>
                    <span className="font-bold text-emerald-300">${bp.tp2Price.toFixed(2)}</span>
                  </div>
                  <div>
                    <span className="text-[9px] text-slate-500 block uppercase">Net RR</span>
                    <span className={`font-bold ${bp.netRR >= 1.30 ? 'text-emerald-300' : 'text-amber-300'}`}>
                      1:{bp.netRR.toFixed(2)}
                    </span>
                  </div>
                </div>

                {/* 10-Point Live M1 Confluence Matrix */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-1.5 text-[10px] font-mono">
                  {bp.checks.map((chk) => (
                    <div
                      key={chk.id}
                      className={`px-2 py-1.5 rounded border flex items-center justify-between gap-2 ${
                        chk.passed
                          ? 'bg-emerald-950/20 border-emerald-900/60 text-emerald-300'
                          : 'bg-slate-950 border-slate-800 text-slate-400'
                      }`}
                    >
                      <span className="flex items-center gap-1 truncate">
                        {chk.passed ? (
                          <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                        ) : (
                          <XCircle className="w-3 h-3 text-rose-400 shrink-0" />
                        )}
                        <span className="truncate">{chk.label}</span>
                      </span>
                      <span className="text-[9px] text-slate-400 shrink-0">{chk.measured}</span>
                    </div>
                  ))}
                </div>

                {/* Calibrated Gemini Decisions API Verification Gate */}
                {(isVerifyingDecision || geminiDecision) && (
                  <div
                    className={`p-3 rounded-lg border text-[11px] font-mono space-y-2 ${
                      isVerifyingDecision
                        ? 'bg-slate-900/90 border-cyan-700/60 text-cyan-200'
                        : geminiDecision?.status === 'VERIFIED'
                          ? 'bg-emerald-950/30 border-emerald-600/60 text-emerald-200'
                          : geminiDecision?.status === 'VETOED'
                            ? 'bg-rose-950/35 border-rose-600/70 text-rose-200'
                            : 'bg-amber-950/25 border-amber-700/60 text-amber-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 font-bold uppercase tracking-wide">
                        {isVerifyingDecision ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin text-cyan-400" />
                        ) : geminiDecision?.status === 'VERIFIED' ? (
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
                        )}
                        <span>
                          CALIBRATED AI SETUP AUDITOR ({geminiDecision?.model || 'gemini-decision-1'})
                        </span>
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                          isVerifyingDecision
                            ? 'bg-cyan-950 text-cyan-300 border-cyan-700'
                            : geminiDecision?.status === 'VERIFIED'
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                              : geminiDecision?.status === 'VETOED'
                                ? 'bg-rose-500/20 text-rose-300 border-rose-500/50'
                                : 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                        }`}
                      >
                        {isVerifyingDecision
                          ? 'CALIBRATING PROBABILITIES...'
                          : geminiDecision?.status === 'VERIFIED'
                            ? `VERIFIED · ${(geminiDecision.compositeConfidence * 100).toFixed(1)}%`
                            : geminiDecision?.status === 'VETOED'
                              ? `VETOED · ${(geminiDecision.compositeConfidence * 100).toFixed(1)}%`
                              : geminiDecision?.status || 'UNAVAILABLE'}
                      </span>
                    </div>

                    {geminiDecision && (geminiDecision.status === 'VERIFIED' || geminiDecision.status === 'VETOED') && (
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[10px] tabular-nums">
                        <div className="px-2 py-1 rounded bg-slate-950/70 border border-slate-800/80">
                          <span className="text-slate-400 block">Edge Prob</span>
                          <span className={geminiDecision.edgeProbability >= 0.65 ? 'text-emerald-300 font-bold' : 'text-rose-300 font-bold'}>
                            {(geminiDecision.edgeProbability * 100).toFixed(1)}%
                          </span>
                        </div>
                        <div className="px-2 py-1 rounded bg-slate-950/70 border border-slate-800/80">
                          <span className="text-slate-400 block">SL Safe</span>
                          <span className={geminiDecision.slProtectionProbability >= 0.65 ? 'text-emerald-300 font-bold' : 'text-rose-300 font-bold'}>
                            {(geminiDecision.slProtectionProbability * 100).toFixed(1)}%
                          </span>
                        </div>
                        <div className="px-2 py-1 rounded bg-slate-950/70 border border-slate-800/80">
                          <span className="text-slate-400 block">TP Clear</span>
                          <span className={geminiDecision.tpClearPathProbability >= 0.65 ? 'text-emerald-300 font-bold' : 'text-rose-300 font-bold'}>
                            {(geminiDecision.tpClearPathProbability * 100).toFixed(1)}%
                          </span>
                        </div>
                        <div className="px-2 py-1 rounded bg-slate-950/70 border border-slate-800/80">
                          <span className="text-slate-400 block">Clean Flow</span>
                          <span className={geminiDecision.noManipulationProbability >= 0.70 ? 'text-emerald-300 font-bold' : 'text-rose-300 font-bold'}>
                            {(geminiDecision.noManipulationProbability * 100).toFixed(1)}%
                          </span>
                        </div>
                        <div className="px-2 py-1 rounded bg-slate-950/70 border border-slate-800/80">
                          <span className="text-slate-400 block">Rubric Grade</span>
                          <span className={geminiDecision.precisionGradeScore >= 2.0 ? 'text-cyan-300 font-bold' : 'text-rose-300 font-bold'}>
                            {geminiDecision.precisionGradeScore.toFixed(2)} / 3.00
                          </span>
                        </div>
                      </div>
                    )}

                    {geminiDecision && geminiDecision.vetoReasons.length > 0 && (
                      <div className="text-[10px] text-rose-300 leading-snug">
                        Veto: {geminiDecision.vetoReasons.join(' | ')}
                      </div>
                    )}
                    {geminiDecision?.errorMessage && (
                      <div className="text-[10px] text-amber-300 leading-snug">
                        Status: {geminiDecision.errorMessage}
                      </div>
                    )}
                  </div>
                )}

                {/* Execution Thesis & Verified Paper Execution Button */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-800/80">
                  <p className="text-[11px] text-slate-300 leading-snug flex-1 min-w-[220px]">
                    {bp.executionNote}
                  </p>
                  {onExecuteM1Blueprint && (
                    <button
                      onClick={() => onExecuteM1Blueprint(bp)}
                      disabled={!isTriggered || geminiDecision?.status === 'VETOED'}
                      className={`px-3.5 py-1.5 rounded-lg text-[11px] font-mono font-bold flex items-center gap-1.5 transition-all shrink-0 ${
                        isTriggered && geminiDecision?.status !== 'VETOED'
                          ? isBuyBp
                            ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-sm'
                            : 'bg-rose-500 hover:bg-rose-400 text-slate-950 shadow-sm'
                          : 'bg-slate-900 text-slate-400 border border-slate-800 cursor-not-allowed'
                      }`}
                      title={
                        geminiDecision?.status === 'VETOED'
                          ? 'Blocked by Calibrated Gemini Decisions Auditor — wait for clean confirmation'
                          : isTriggered
                            ? `Execute verified M1 ${bp.direction} (${bp.positionSizeLots} lots), purge setup, and activate 4-layer +0.40R BE / +0.70R / +1.05R profit shield`
                            : isArmed
                              ? 'Armed pullback zone — wait for live M1 confirmation trigger (No Chasing)'
                              : bp.primaryBlocker || 'Awaiting full M1 live verification'
                      }
                    >
                      <Target className="w-3.5 h-3.5" />
                      <span>
                        {geminiDecision?.status === 'VETOED'
                          ? 'Vetoed by AI Auditor'
                          : isTriggered
                            ? `Execute M1 ${bp.direction} (${bp.positionSizeLots}L) & Purge`
                            : `Armed · Awaiting Trigger (${bp.checksPassed}/${bp.checksTotal})`}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              /* BOTH BUY & SELL HIDDEN — LIVE ANTI-CHASE STANDBY SCANNER */
              <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-amber-400" />
                    <span className="font-mono font-bold text-slate-100 uppercase">
                      {m1DualAnalysis.scannerStatusHeadline}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-900 text-slate-400 border border-slate-800">
                    BUY &amp; SELL HIDDEN UNTIL ACTIVE
                  </span>
                </div>
                <p className="text-slate-300 leading-relaxed text-[11px]">
                  {m1DualAnalysis.scannerStandbyReason}
                </p>
                <div className="flex flex-wrap items-center gap-4 pt-1 text-[10px] font-mono text-slate-400">
                  <span>HTF Bias: <strong className="text-amber-300">{m1DualAnalysis.htfBias}</strong></span>
                  <span>M5 Trend: <strong className="text-slate-200">{m1DualAnalysis.m5Trend}</strong></span>
                  <span>M1 Trend: <strong className="text-slate-200">{m1DualAnalysis.m1Trend}</strong></span>
                  <span>M1 RSI14: <strong className="text-cyan-300">{m1DualAnalysis.m1Rsi14.toFixed(1)}</strong></span>
                  <span>Spread: <strong className="text-emerald-300">${m1DualAnalysis.spread.toFixed(2)}/oz</strong></span>
                </div>
              </div>
            )}

            {/* Real-Time Data Integrity & Anti-Manipulation Shield Telemetry (Zero Dormant Labels) */}
            {m1DualAnalysis.integrityReport && (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1 text-[10px] font-mono tabular-nums">
                {m1DualAnalysis.integrityReport.checks.map((chk) => (
                  <div
                    key={chk.id}
                    className={`p-2 rounded-lg border ${
                      chk.passed
                        ? 'bg-slate-950/70 border-slate-800/80'
                        : 'bg-rose-950/35 border-rose-700/70'
                    }`}
                  >
                    <span className="text-slate-500 block uppercase truncate">{chk.label}</span>
                    <span className={`font-bold truncate block ${chk.passed ? 'text-emerald-400' : 'text-rose-300'}`}>
                      {chk.measured}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })()}

      {/* ============================================================== */}
      {/* 3. ACTIVE MOMENTUM ZONE RADAR (SHOWS ONLY ACTIVE ANALYZED SIDE) */}
      {/* ============================================================== */}
      {isLiveHydrated && zones && (() => {
        const activeDir =
          m1DualAnalysis?.activeSetup?.direction ||
          (zones.buy_zone.status === 'ACTIVE_HIGH_PROB' && zones.sell_zone.status !== 'ACTIVE_HIGH_PROB'
            ? 'BUY'
            : zones.sell_zone.status === 'ACTIVE_HIGH_PROB' && zones.buy_zone.status !== 'ACTIVE_HIGH_PROB'
              ? 'SELL'
              : null);

        const activeZone =
          activeDir === 'BUY' ? zones.buy_zone : activeDir === 'SELL' ? zones.sell_zone : null;
        const isBuyZone = activeDir === 'BUY';

        return (
          <div className="bg-slate-900/85 border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-800 text-xs">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-cyan-400" />
                <span className="font-bold text-slate-100 uppercase tracking-wider font-mono">
                  Live Active Institutional Momentum Zone Radar
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-slate-400">
                <span>HTF: <strong className="text-amber-300">{zones.htf_bias}</strong></span>
                <span>M15: <strong className="text-slate-200">{zones.m15_trend}</strong></span>
                <span>M5: <strong className="text-slate-200">{zones.m5_trend}</strong></span>
                <span>RSI14: <strong className="text-cyan-300">{zones.rsi14.toFixed(1)}</strong></span>
                <span>EMA20: <strong className="text-slate-200">${zones.ema20.toFixed(2)}</strong></span>
                <span>
                  M5 Order Flow:{' '}
                  <strong className={zones.order_flow_delta_pct >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                    {zones.order_flow_delta_pct >= 0 ? '+' : ''}{zones.order_flow_delta_pct.toFixed(1)}%
                  </strong>
                </span>
              </div>
            </div>

            {activeZone ? (
              <div
                className={`p-3.5 rounded-lg border space-y-2 text-xs ${
                  isBuyZone
                    ? 'bg-emerald-950/20 border-emerald-800/60'
                    : 'bg-rose-950/20 border-rose-800/60'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className={`flex items-center gap-1.5 font-mono font-bold ${isBuyZone ? 'text-emerald-300' : 'text-rose-300'}`}>
                    {isBuyZone ? (
                      <TrendingUp className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <TrendingDown className="w-4 h-4 text-rose-400" />
                    )}
                    <span>
                      ACTIVE {activeDir} MOMENTUM ZONE ({activeZone.zone_source})
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono text-slate-400">
                      Opposing {isBuyZone ? 'SELL' : 'BUY'} zone hidden
                    </span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${
                      activeZone.status === 'ACTIVE_HIGH_PROB'
                        ? isBuyZone
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                          : 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                        : 'bg-slate-900 text-slate-300 border-slate-700'
                    }`}>
                      {activeZone.status} · {activeZone.momentum_score}/100
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 font-mono text-[11px] bg-slate-950/70 p-2.5 rounded border border-slate-800/80">
                  <div>
                    <span className="text-[10px] text-slate-500 block">
                      {isBuyZone ? 'DEMAND BAND' : 'SUPPLY BAND'}
                    </span>
                    <span className={`font-bold ${isBuyZone ? 'text-emerald-300' : 'text-rose-300'}`}>
                      ${activeZone.zone_low.toFixed(2)} – ${activeZone.zone_high.toFixed(2)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">CLEAR RUNWAY</span>
                    <span className={`font-bold ${(activeZone.clear_runway_r ?? 0) >= 1.5 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {activeZone.clear_runway_r !== null ? `${activeZone.clear_runway_r.toFixed(2)}R` : 'Open'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">
                      {isBuyZone ? 'SUPPLY CEILING' : 'DEMAND FLOOR'}
                    </span>
                    <span className="font-bold text-slate-200">
                      {activeZone.opposing_barrier ? `$${activeZone.opposing_barrier.toFixed(2)}` : 'Clear'}
                    </span>
                  </div>
                </div>

                <div className="text-[11px] text-slate-300 flex items-center justify-between">
                  <span className="truncate">{activeZone.rationale}</span>
                  <span className="font-mono text-[10px] text-slate-400 shrink-0 ml-2">
                    Dist: ${activeZone.distance_pts.toFixed(2)}
                  </span>
                </div>
              </div>
            ) : (
              <div className="p-3.5 rounded-lg bg-slate-950/70 border border-slate-800 text-xs flex flex-wrap items-center justify-between gap-2">
                <span className="text-slate-300">
                  No directional liquidity zone is currently active at live spot <strong className={`font-mono ${isFeedLive ? 'text-amber-300' : 'text-rose-400'}`}>{isFeedLive ? `$${quote.mid.toFixed(2)}` : 'STALE / RECONNECTING'}</strong>. Both BUY and SELL cards remain hidden until live price reacts cleanly inside a verified institutional zone.
                </span>
                <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-slate-900 text-amber-300 border border-slate-700 shrink-0">
                  RADAR SCANNING LIVE
                </span>
              </div>
            )}
          </div>
        );
      })()}

      {/* ============================================================== */}
      {/* 4. REAL-TIME 6-STAGE MANDATORY CONFIRMATION PIPELINE */}
      {/* ============================================================== */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800 mb-3 text-xs">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-amber-400" />
            <span className="font-bold text-slate-100 uppercase tracking-wider font-mono">
              AURA-CORE v5 Real-Time 6-Stage Confirmation Pipeline
            </span>
            {zones && (
              <span className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold border ${
                zones.stages_passed === 6
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  : 'bg-slate-800 text-amber-300 border-slate-700'
              }`}>
                {zones.stages_passed} / {zones.stages_total} PASSED
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-1.5 cursor-pointer text-slate-400 hover:text-slate-200 text-[11px] font-mono">
              <input
                type="checkbox"
                checked={autoScanOnPurge}
                onChange={onToggleAutoScanOnPurge}
                className="rounded border-slate-700 text-amber-500 focus:ring-0 bg-slate-950"
              />
              <span>Auto-Scan Next on Purge</span>
            </label>
          </div>
        </div>

        {stages.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
            {stages.map(stage => {
              const isPassed = stage.status === 'PASSED';
              const isBlocked = stage.status === 'BLOCKED';
              return (
                <div
                  key={stage.stage_id}
                  className={`p-3 rounded-lg bg-slate-950 border space-y-1.5 ${
                    isPassed
                      ? 'border-emerald-900/70'
                      : isBlocked
                        ? 'border-rose-800/70'
                        : 'border-amber-800/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-slate-200 text-[11px] truncate">
                      {stage.stage_number}. {stage.name}
                    </span>
                    <span
                      className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded flex items-center gap-1 shrink-0 ${
                        isPassed
                          ? 'bg-emerald-950 text-emerald-300 border border-emerald-800/60'
                          : isBlocked
                            ? 'bg-rose-950 text-rose-300 border border-rose-800/60'
                            : 'bg-amber-950 text-amber-300 border border-amber-800/60'
                      }`}
                    >
                      {isPassed ? (
                        <CheckCircle2 className="w-3 h-3" />
                      ) : isBlocked ? (
                        <XCircle className="w-3 h-3" />
                      ) : (
                        <Clock className="w-3 h-3" />
                      )}
                      {stage.status}
                    </span>
                  </div>
                  <div className="font-mono text-[10px] text-cyan-300 truncate" title={stage.measured_value}>
                    Live: {stage.measured_value}
                  </div>
                  <p className="text-[11px] text-slate-400 leading-snug">
                    {stage.detail}
                  </p>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="py-6 text-center text-xs font-mono text-slate-400 bg-slate-950/60 rounded-lg border border-dashed border-slate-800">
            Synchronizing live market stream to execute all 6 real-time confirmation stages...
          </div>
        )}
      </div>
    </div>
  );
};
