import {usable} from '../engine/evidence';
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * PERSISTENT TRADE JOURNAL, SESSION ATTRIBUTION, SPREAD PROFILER & ECONOMIC CALENDAR PANEL
 */

import React, { useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  CalendarClock,
  Cloud,
  CloudOff,
  Database,
  LogIn,
  LogOut,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Volume2,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  AlertPreferences,
  DailySessionQuotaRecord,
  EconomicCalendarState,
  JournalAnalyticsSummary,
  OrderBookDepthSnapshot,
  SpreadVolatilityProfile,
  TradeJournalEntry,
  TradingSessionName,
  WsTelemetryState,
} from '../types/trading';
import { getDesktopNotificationPermission, playAlertSound } from '../services/alertService';

interface TradeJournalAnalyticsPanelProps {
  user: User | null;
  authReady: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  journalEntries: TradeJournalEntry[];
  analytics: JournalAnalyticsSummary;
  cloudQuota: DailySessionQuotaRecord | null;
  journalError: string | null;
  onDeleteEntry: (tradeId: string) => void;
  newsCalendar: EconomicCalendarState;
  onToggleAutoNewsBlackout: () => void;
  onRefreshNewsCalendar: () => void;
  spreadProfile: SpreadVolatilityProfile;
  spotBook:import("../types/trading").MarketQuote;
  orderBookDepth: OrderBookDepthSnapshot | null;
  wsTelemetry: WsTelemetryState;
  alertPrefs: AlertPreferences;
  onUpdateAlertPrefs: (next: Partial<AlertPreferences>) => void;
  onRequestPushPermission: () => void;
  onTestPush?: () => void;
  onOpenOutcomeLedger?: () => void;
  outcomeCount?: number;
  unifiedDailyTradesUsed?: number;
  unifiedDailyTradesCap?: number;
}

export const TradeJournalAnalyticsPanel: React.FC<TradeJournalAnalyticsPanelProps> = ({
  user,
  authReady,
  onSignIn,
  onSignOut,
  journalEntries,
  analytics,
  cloudQuota,
  journalError,
  onDeleteEntry,
  newsCalendar,
  onToggleAutoNewsBlackout,
  onRefreshNewsCalendar,
  spreadProfile,
  spotBook,orderBookDepth,
  wsTelemetry,
  alertPrefs,
  onUpdateAlertPrefs,
  onRequestPushPermission,
  onTestPush,
  onOpenOutcomeLedger,
  outcomeCount = 0,
  unifiedDailyTradesUsed,
  unifiedDailyTradesCap = 5,
}) => {
  const [sessionFilter, setSessionFilter] = useState<'ALL' | TradingSessionName>('ALL');
  const osPushPerm = getDesktopNotificationPermission();

  const filteredEntries = useMemo(() => {
    if (sessionFilter === 'ALL') return journalEntries;
    return journalEntries.filter((e) => e.session === sessionFilter);
  }, [journalEntries, sessionFilter]);

  return (
    <div className="space-y-6">
      {/* 1. Persistent Cloud Trade Journal & Session Attribution Header */}
      <div className="bg-slate-900 border border-slate-800 rounded-lg p-5 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-800">
          <div>
            <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
              <Database className="w-4 h-4 text-amber-400" />
              <span>Persistent Trade Journal & Session Analytics</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Session trade ledger with optional Firestore sync tracking real expectancy, entry/exit slippage, TP1/TP2 hit ratios, daily AURA quotas, and session attribution across reloads.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {onOpenOutcomeLedger && (
              <button
                onClick={onOpenOutcomeLedger}
                className="px-3 py-1.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/40 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Setup Outcome Ledger ({outcomeCount})</span>
              </button>
            )}
            {user ? (
              <>
                <div className="text-right">
                  <div className="text-xs font-medium text-slate-200 flex items-center justify-end gap-1.5">
                    <Cloud className="w-3.5 h-3.5 text-emerald-400" />
                    <span>{user.displayName || user.email}</span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                    Daily Quota Used: {unifiedDailyTradesUsed ?? cloudQuota?.approvedCount ?? 0}/{unifiedDailyTradesCap} · {journalEntries.length} Journal Entries
                  </div>
                </div>
                <button
                  onClick={onSignOut}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-md text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </>
            ) : (
              <button
                onClick={onSignIn}
                disabled={!authReady}
                className="px-4 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-xs rounded-md inline-flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-50"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In with Google to Sync Cloud Journal</span>
              </button>
            )}
          </div>
        </div>

        {journalError && (
          <div className="p-3 rounded border border-rose-800/80 bg-rose-950/40 text-xs text-rose-200 font-mono">
            {journalError}
          </div>
        )}

        {/* Expectancy & Slippage KPI Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 font-mono tabular-nums">
          <div className="p-3 bg-slate-950 border border-slate-800 rounded">
            <div className="text-[11px] font-sans text-slate-400">Trades</div>
            <div className="text-base font-bold text-slate-100 mt-1">{analytics.totalTrades}</div>
          </div>
          <div className="p-3 bg-slate-950 border border-slate-800 rounded">
            <div className="text-[11px] font-sans text-slate-400">Win Rate</div>
            <div className={`text-base font-bold mt-1 ${analytics.winRatePct >= 50 ? 'text-emerald-400' : 'text-amber-300'}`}>
              {analytics.winRatePct.toFixed(1)}%
            </div>
          </div>
          <div className="p-3 bg-slate-950 border border-slate-800 rounded">
            <div className="text-[11px] font-sans text-slate-400">Net PnL</div>
            <div className={`text-base font-bold mt-1 ${analytics.netPnL >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
              {analytics.netPnL >= 0 ? '+' : ''}${analytics.netPnL.toFixed(2)}
            </div>
          </div>
          <div className="p-3 bg-slate-950 border border-slate-800 rounded">
            <div className="text-[11px] font-sans text-slate-400">Profit Factor</div>
            <div className="text-base font-bold text-cyan-300 mt-1">{analytics.profitFactor.toFixed(2)}</div>
          </div>
          <div className="p-3 bg-slate-950 border border-slate-800 rounded">
            <div className="text-[11px] font-sans text-slate-400">Expectancy</div>
            <div className={`text-base font-bold mt-1 ${analytics.expectancyR >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
              {analytics.expectancyR >= 0 ? '+' : ''}{analytics.expectancyR.toFixed(2)}R
            </div>
          </div>
          <div className="p-3 bg-slate-950 border border-slate-800 rounded">
            <div className="text-[11px] font-sans text-slate-400">TP1 / TP2 Hit</div>
            <div className="text-base font-bold text-slate-100 mt-1">
              {analytics.tp1HitRatePct.toFixed(0)}% / {analytics.tp2HitRatePct.toFixed(0)}%
            </div>
          </div>
          <div className="p-3 bg-slate-950 border border-slate-800 rounded">
            <div className="text-[11px] font-sans text-slate-400">Avg Slippage</div>
            <div className="text-base font-bold text-amber-300 mt-1">
              ${(analytics.avgEntrySlippage + analytics.avgExitSlippage).toFixed(2)}
            </div>
          </div>
          <div className="p-3 bg-slate-950 border border-slate-800 rounded">
            <div className="text-[11px] font-sans text-slate-400">Avg Spread</div>
            <div className="text-base font-bold text-slate-200 mt-1">${analytics.avgSpreadAtEntry.toFixed(2)}</div>
          </div>
        </div>

        {/* Session Attribution Table */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
              <BarChart3 className="w-3.5 h-3.5 text-cyan-400" />
              <span>Session Attribution (Asian · London · Overlap · New York)</span>
            </h3>
            <span className="text-[11px] text-slate-400 font-mono">
              {user ? 'Synced with Firestore' : 'Local session view — sign in to persist'}
            </span>
          </div>
          <div className="overflow-x-auto border border-slate-800 rounded">
            <table className="w-full text-left text-xs font-mono tabular-nums">
              <thead className="bg-slate-950 text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-2 px-3 font-sans">Trading Session</th>
                  <th className="py-2 px-3 text-right">Trades</th>
                  <th className="py-2 px-3 text-right">Win Rate</th>
                  <th className="py-2 px-3 text-right">TP1 Hit %</th>
                  <th className="py-2 px-3 text-right">Avg R</th>
                  <th className="py-2 px-3 text-right">Net PnL</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 bg-slate-950/40">
                {analytics.bySession.map((row) => (
                  <tr key={row.session} className="hover:bg-slate-900/60">
                    <td className="py-2 px-3 font-sans font-semibold text-slate-200">{row.session.replace('_', ' ')}</td>
                    <td className="py-2 px-3 text-right text-slate-300">{row.trades}</td>
                    <td className="py-2 px-3 text-right text-slate-200">{row.winRatePct.toFixed(1)}%</td>
                    <td className="py-2 px-3 text-right text-cyan-300">{row.tp1HitRatePct.toFixed(1)}%</td>
                    <td className={`py-2 px-3 text-right ${row.avgR >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {row.avgR >= 0 ? '+' : ''}{row.avgR.toFixed(2)}R
                    </td>
                    <td className={`py-2 px-3 text-right font-semibold ${row.netPnL >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {row.netPnL >= 0 ? '+' : ''}${row.netPnL.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Persisted Trade Ledger */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-slate-300">Closed Trade Ledger ({filteredEntries.length})</h3>
            <div className="flex items-center gap-1 p-0.5 bg-slate-950 border border-slate-800 rounded">
              {(['ALL', 'ASIAN', 'LONDON', 'OVERLAP', 'NEW_YORK'] as const).map((s) => (
                <button
                  key={s}
                  onClick={() => setSessionFilter(s)}
                  className={`px-2 py-1 text-[11px] rounded transition-colors whitespace-nowrap ${
                    sessionFilter === s
                      ? 'bg-slate-800 text-amber-300 font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {s === 'ALL' ? 'All' : s.replace('_', ' ')}
                </button>
              ))}
            </div>
          </div>

          {filteredEntries.length === 0 ? (
            <div className="p-8 text-center bg-slate-950/50 border border-slate-800 rounded text-xs text-slate-400 space-y-2">
              {!user ? (
                <>
                  <CloudOff className="w-5 h-5 text-slate-500 mx-auto" />
                  <p>Sign in with Google to persist every closed trade and session quota automatically to Firestore.</p>
                </>
              ) : (
                <p>No closed trades logged for this filter yet. Executed and closed positions automatically save here.</p>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-800 rounded max-h-72 overflow-y-auto">
              <table className="w-full text-left text-xs font-mono tabular-nums">
                <thead className="bg-slate-950 text-slate-400 border-b border-slate-800 sticky top-0">
                  <tr>
                    <th className="py-2 px-3 font-sans">Time (UTC)</th>
                    <th className="py-2 px-3 font-sans">Side</th>
                    <th className="py-2 px-3 text-right">Entry / Exit</th>
                    <th className="py-2 px-3 text-right">Lots</th>
                    <th className="py-2 px-3 text-right">Slip / Spr</th>
                    <th className="py-2 px-3 text-right">Result (R)</th>
                    <th className="py-2 px-3 font-sans">Session</th>
                    <th className="py-2 px-3 font-sans">Reason</th>
                    {user && <th className="py-2 px-2 text-right font-sans">Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 bg-slate-950/30">
                  {filteredEntries.map((entry) => (
                    <tr key={entry.id} className="hover:bg-slate-900/50">
                      <td className="py-2 px-3 text-slate-400">
                        {new Date(entry.createdAtMs).toISOString().slice(5, 16).replace('T', ' ')}
                      </td>
                      <td className={`py-2 px-3 font-bold ${entry.direction === 'BUY' ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {entry.direction}
                      </td>
                      <td className="py-2 px-3 text-right text-slate-200">
                        ${entry.entryPrice.toFixed(2)} → ${entry.exitPrice.toFixed(2)}
                      </td>
                      <td className="py-2 px-3 text-right text-slate-300">{entry.lots.toFixed(2)}</td>
                      <td className="py-2 px-3 text-right text-slate-400">
                        ${(entry.entrySlippage + entry.exitSlippage).toFixed(2)} / ${entry.spreadAtEntry.toFixed(2)}
                      </td>
                      <td className={`py-2 px-3 text-right font-semibold ${entry.realizedPnL >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {entry.realizedPnL >= 0 ? '+' : ''}${entry.realizedPnL.toFixed(2)} ({entry.rMultiple >= 0 ? '+' : ''}{entry.rMultiple.toFixed(2)}R)
                      </td>
                      <td className="py-2 px-3 font-sans text-slate-300">{entry.session}</td>
                      <td className="py-2 px-3 font-sans text-slate-400 truncate max-w-[140px]">{entry.closeReason}</td>
                      {user && (
                        <td className="py-2 px-2 text-right">
                          <button
                            onClick={() => onDeleteEntry(entry.id)}
                            className="p-1 text-slate-500 hover:text-rose-400 transition-colors"
                            title="Delete trade journal entry"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* 2. Automated USD Economic News Blackout Calendar + Multi-Session Spread Profiler */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Automated High-Impact USD Economic News Blackout Calendar */}
        <div className="bg-slate-900 border border-slate-800 rounded-lg p-5 space-y-4">
          <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-800">
            <div>
              <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-amber-400" />
                <span>Automated USD News Blackout Calendar</span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Auto-engages macro kill switch ±15 min around High-Impact USD events (CPI, NFP, FOMC, Powell, PPI, PCE).
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={onToggleAutoNewsBlackout}
                className={`px-2.5 py-1.5 rounded text-xs font-medium border whitespace-nowrap ${
                  newsCalendar.autoBlackoutEnabled
                    ? 'bg-emerald-950/60 border-emerald-700 text-emerald-300'
                    : 'bg-slate-950 border-slate-700 text-slate-400'
                }`}
              >
                {newsCalendar.autoBlackoutEnabled ? 'Auto-Kill: ON' : 'Auto-Kill: OFF'}
              </button>
              <button
                onClick={onRefreshNewsCalendar}
                className="p-1.5 bg-slate-950 border border-slate-800 hover:border-slate-700 rounded text-slate-300"
                title="Refresh economic calendar"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {newsCalendar.isBlackoutActive && newsCalendar.activeBlackoutEvent && (
            <div className="p-3 rounded border border-rose-700 bg-rose-950/50 text-xs text-rose-200 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
              <span>
                <strong>KILL SWITCH ACTIVE:</strong> {newsCalendar.activeBlackoutEvent.title} is inside the ±15m execution blackout window.
              </span>
            </div>
          )}

          <div className="space-y-1.5 max-h-60 overflow-y-auto">
            {newsCalendar.upcomingEvents.length === 0 ? (
              <div className="p-4 text-xs text-slate-400 bg-slate-950/50 border border-slate-800 rounded">
                {newsCalendar.status === 'LOADING'
                  ? 'Loading live USD economic calendar...'
                  : 'No remaining High-Impact USD releases scheduled in the current feed window.'}
              </div>
            ) : (
              newsCalendar.upcomingEvents.map((ev) => {
                const mins = Math.round((ev.timestampMs - Date.now()) / 60000);
                const isInsideWindow = Math.abs(mins) <= 15;
                return (
                  <div
                    key={ev.id}
                    className={`p-2.5 rounded border text-xs flex items-center justify-between gap-3 ${
                      isInsideWindow
                        ? 'bg-rose-950/40 border-rose-700/70'
                        : 'bg-slate-950/60 border-slate-800'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-200 truncate">{ev.title}</div>
                      <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                        {new Date(ev.timestampMs).toUTCString().slice(0, 22)} UTC · Fcst: {ev.forecast} · Prev: {ev.previous}
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums shrink-0">
                      <div className={isInsideWindow ? 'text-rose-300 font-bold' : 'text-amber-300'}>
                        {isInsideWindow
                          ? 'BLACKOUT'
                          : mins >= 1440
                            ? `${Math.floor(mins / 1440)}d ${Math.floor((mins % 1440) / 60)}h`
                            : mins >= 60
                              ? `${Math.floor(mins / 60)}h ${mins % 60}m`
                              : `${mins}m`}
                      </div>
                      <div className="text-[10px] text-slate-500">{ev.impact} USD</div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
          <div className="text-[11px] text-slate-500 font-mono">
            Source: {newsCalendar.source} · Updated{' '}
            {newsCalendar.lastFetchedAt > 0
              ? new Date(newsCalendar.lastFetchedAt).toLocaleTimeString()
              : 'Syncing...'}
          </div>
        </div>

        {/* Multi-Session Volatility & Spread Profiler */}
        <div className="bg-slate-900 border border-slate-800 rounded-lg p-5 space-y-4">
          <div className="pb-3 border-b border-slate-800">
            <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
              <Activity className="w-4 h-4 text-cyan-400" />
              <span>Multi-Session Volatility & Spread Profiler</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">{spreadProfile.advisory}</p>
          </div>

          <div className="grid grid-cols-4 gap-2.5 font-mono tabular-nums">
            <div className="p-2.5 bg-slate-950 border border-slate-800 rounded">
              <div className="text-[10px] font-sans text-slate-400">Live Spread</div>
              <div className="text-sm font-bold text-amber-300 mt-0.5">${spreadProfile.liveSpread.toFixed(2)}</div>
            </div>
            <div className="p-2.5 bg-slate-950 border border-slate-800 rounded">
              <div className="text-[10px] font-sans text-slate-400">p50 / p90</div>
              <div className="text-sm font-bold text-slate-200 mt-0.5">
                ${spreadProfile.p50Spread.toFixed(2)} / ${spreadProfile.p90Spread.toFixed(2)}
              </div>
            </div>
            <div className="p-2.5 bg-slate-950 border border-slate-800 rounded">
              <div className="text-[10px] font-sans text-slate-400">Min Net R:R</div>
              <div className="text-sm font-bold text-cyan-300 mt-0.5">{spreadProfile.dynamicMinNetRR.toFixed(2)}R</div>
            </div>
            <div className="p-2.5 bg-slate-950 border border-slate-800 rounded">
              <div className="text-[10px] font-sans text-slate-400">Regime</div>
              <div className="text-xs font-bold text-slate-200 mt-1 truncate">
                {spreadProfile.liveSpread<=0?"UNAVAILABLE":spreadProfile.liquidityRegime.replace('_', ' ')}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-800 rounded">
            <table className="w-full text-left text-xs font-mono tabular-nums">
              <thead className="bg-slate-950 text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-2 px-3 font-sans">Session Bucket</th>
                  <th className="py-2 px-3 text-right">Samples</th>
                  <th className="py-2 px-3 text-right">p50 Spr</th>
                  <th className="py-2 px-3 text-right">p95 Spr</th>
                  <th className="py-2 px-3 text-right">Min Net R:R</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 bg-slate-950/30">
                {spreadProfile.buckets.map((b) => (
                  <tr key={b.session} className={b.session === spreadProfile.currentSession ? 'bg-slate-800/40' : ''}>
                    <td className="py-2 px-3 font-sans font-semibold text-slate-200">
                      {b.session} {b.session === spreadProfile.currentSession ? '(Active)' : ''}
                    </td>
                    <td className="py-2 px-3 text-right text-slate-400">{b.sampleCount}</td>
                    <td className="py-2 px-3 text-right text-slate-200">{b.sampleCount?"$"+b.p50Spread.toFixed(2):"--"}</td>
                    <td className="py-2 px-3 text-right text-amber-300">{b.sampleCount?"$"+b.p95Spread.toFixed(2):"--"}</td>
                    <td className="py-2 px-3 text-right text-cyan-300 font-semibold">{b.minRequiredNetRR.toFixed(2)}R</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* 3. Level-2 Order-Book Depth Imbalance, WS Telemetry & Alert Preferences */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Level-2 Order-Book Depth & WS Telemetry */}
        <div className="bg-slate-900 border border-slate-800 rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <div>
              <h3 className="text-sm font-bold text-slate-100">Spot order book</h3>
              <p className="text-xs text-slate-400">{usable(spotBook)?spotBook.provider+" / "+spotBook.symbol:"Waiting for a verified quote"}</p>
            </div>
            <div className="text-right font-mono text-[11px] tabular-nums text-slate-400">
              <div>{wsTelemetry.messagesPerSec} msg/s · {wsTelemetry.lastTickLatencyMs}ms gap</div>
              <div>Reconnects: {wsTelemetry.reconnectCount}</div>
            </div>
          </div>

          {usable(spotBook)&&<div className="grid grid-cols-3 gap-2 rounded-lg p-3 bg-slate-950 font-mono text-xs"><span className="text-teal-300">BID {spotBook.bid.toFixed(2)}</span><span>Spread {spotBook.spread.toFixed(2)}</span><span className="text-rose-300">ASK {spotBook.ask.toFixed(2)}</span></div>}
          {orderBookDepth && orderBookDepth.isLive && Date.now() - orderBookDepth.updatedAt <= 8000 ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                <span className="text-emerald-400">Bid Depth: {orderBookDepth.totalBidVolume.toFixed(2)} oz</span>
                <span
                  className={`font-bold ${
                    orderBookDepth.wallAlert === 'HEAVY_ASK_WALL_ABOVE'
                      ? 'text-rose-400'
                      : orderBookDepth.wallAlert === 'HEAVY_BID_WALL_BELOW'
                        ? 'text-emerald-400'
                        : 'text-slate-300'
                  }`}
                >
                  Imbalance: {orderBookDepth.imbalancePct >= 0 ? '+' : ''}
                  {orderBookDepth.imbalancePct.toFixed(1)}% ({orderBookDepth.wallAlert.replace(/_/g, ' ')})
                </span>
                <span className="text-rose-400">Ask Depth: {orderBookDepth.totalAskVolume.toFixed(2)} oz</span>
              </div>

              <div className="grid grid-cols-2 gap-3 font-mono text-xs tabular-nums">
                <div className="bg-slate-950 border border-slate-800 rounded p-2.5 space-y-1">
                  <div className="text-[10px] font-sans text-emerald-400 font-semibold">Top 5 Bids (Support)</div>
                  {orderBookDepth.bids.map((lvl, i) => (
                    <div key={i} className="flex justify-between text-[11px]">
                      <span className="text-emerald-300">${lvl.price.toFixed(2)}</span>
                      <span className="text-slate-300">{lvl.size.toFixed(3)} oz</span>
                    </div>
                  ))}
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded p-2.5 space-y-1">
                  <div className="text-[10px] font-sans text-rose-400 font-semibold">Top 5 Asks (Resistance)</div>
                  {orderBookDepth.asks.map((lvl, i) => (
                    <div key={i} className="flex justify-between text-[11px]">
                      <span className="text-rose-300">${lvl.price.toFixed(2)}</span>
                      <span className="text-slate-300">{lvl.size.toFixed(3)} oz</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="p-4 text-xs text-slate-400 bg-slate-950/60 border border-slate-800 rounded">
              {orderBookDepth && orderBookDepth.isLive
                ? 'L2 Order-Book snapshot stale (> 8s) — awaiting live refresh...'
                : 'Top of book only. No volume or liquidity signal.'}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono text-slate-400 pt-1">
            <span>Spot quote: {usable(spotBook)?'Fresh':'Unavailable'}</span>
            <span>M1: observed quotes</span>
            <span>L2 Depth: {wsTelemetry.depthConnected ? 'Connected' : 'Unavailable'}</span>
          </div>
        </div>

        {/* Configurable Audio & Browser Push Alert Center */}
        <div className="bg-slate-900 border border-slate-800 rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <div>
              <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                <Bell className="w-4 h-4 text-amber-400" />
                <span>Audio Chime & Desktop Push Alert Rules</span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Instant non-spam alerts when live setups trigger, breakeven locks, or TP1/TP2 hits.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {onTestPush && (
                <button
                  onClick={onTestPush}
                  className="px-2.5 py-1.5 bg-cyan-950 hover:bg-cyan-900 text-cyan-200 border border-cyan-700/70 rounded text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Bell className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Test Push</span>
                </button>
              )}
              <button
                onClick={() => playAlertSound('TRIGGERED_LIVE', alertPrefs.volume)}
                className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Volume2 className="w-3.5 h-3.5 text-amber-400" />
                <span>Test Chime</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="flex items-center justify-between p-2.5 bg-slate-950 border border-slate-800 rounded cursor-pointer">
              <span className="text-slate-300">Setup Triggered Live</span>
              <input
                type="checkbox"
                checked={alertPrefs.onSetupTrigger}
                onChange={(e) => onUpdateAlertPrefs({ onSetupTrigger: e.target.checked })}
                className="accent-amber-400"
              />
            </label>
            <label className="flex items-center justify-between p-2.5 bg-slate-950 border border-slate-800 rounded cursor-pointer">
              <span className="text-slate-300">Breakeven Locked</span>
              <input
                type="checkbox"
                checked={alertPrefs.onBreakevenLock}
                onChange={(e) => onUpdateAlertPrefs({ onBreakevenLock: e.target.checked })}
                className="accent-amber-400"
              />
            </label>
            <label className="flex items-center justify-between p-2.5 bg-slate-950 border border-slate-800 rounded cursor-pointer">
              <span className="text-slate-300">TP1 / TP2 Target Hit</span>
              <input
                type="checkbox"
                checked={alertPrefs.onTpHit}
                onChange={(e) => onUpdateAlertPrefs({ onTpHit: e.target.checked })}
                className="accent-amber-400"
              />
            </label>
            <label className="flex items-center justify-between p-2.5 bg-slate-950 border border-slate-800 rounded cursor-pointer">
              <span className="text-slate-300">USD News Blackout</span>
              <input
                type="checkbox"
                checked={alertPrefs.onNewsBlackout}
                onChange={(e) => onUpdateAlertPrefs({ onNewsBlackout: e.target.checked })}
                className="accent-amber-400"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-3 text-xs text-slate-300">
              <span>Chime Volume</span>
              <input
                type="range"
                min={0.1}
                max={1.0}
                step={0.05}
                value={alertPrefs.volume}
                onChange={(e) => onUpdateAlertPrefs({ volume: Number(e.target.value) })}
                className="w-28 accent-amber-400"
              />
              <span className="font-mono tabular-nums text-slate-400">{Math.round(alertPrefs.volume * 100)}%</span>
            </div>

            <button
              onClick={onRequestPushPermission}
              className={`px-3 py-1.5 rounded text-xs font-medium border whitespace-nowrap ${
                alertPrefs.desktopPushEnabled
                  ? 'bg-emerald-950/80 hover:bg-emerald-900/70 text-emerald-200 border-emerald-700/70'
                  : 'bg-cyan-950 hover:bg-cyan-900 text-cyan-200 border-cyan-700/70'
              }`}
            >
              {alertPrefs.desktopPushEnabled
                ? osPushPerm === 'granted'
                  ? 'Push Active (OS + In-App)'
                  : 'Push Active (In-App Live)'
                : 'Enable Push Notifications'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
