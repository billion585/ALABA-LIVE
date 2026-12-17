/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * LIVE MARKET SYNC, CONTINUOUS PULSE, NEWS COUNTDOWN & ALERT CONTROL BAR
 * Replaces static/frozen daily TradingView ratings with real-time tick-by-tick M1/M5/L2 computed market pulse.
 */

import React from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Bell,
  BellOff,
  Cable,
  CalendarClock,
  ExternalLink,
  RefreshCw,
  ShieldAlert,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AlertPreferences,
  EconomicCalendarState,
  LiveMarketPulse,
  Mt5BridgeStatus,
  OrderBookDepthSnapshot,
  SpreadVolatilityProfile,
  TradingViewSyncState,
} from '../types/trading';

interface TradingViewSyncBarProps {
  syncState: TradingViewSyncState;
  livePulse: LiveMarketPulse;
  orderBookDepth: OrderBookDepthSnapshot | null;
  newsCalendar: EconomicCalendarState;
  spreadProfile: SpreadVolatilityProfile;
  alertPrefs: AlertPreferences;
  mt5BridgeStatus?: Mt5BridgeStatus | null;
  onOpenMt5Bridge: () => void;
  onToggleAudioAlerts: () => void;
  onToggleDesktopAlerts: () => void;
  onToggleAutoSync: () => void;
  onSymbolChange: (symbol: string) => void;
  onForceSync: () => void;
  isSyncing: boolean;
}

const SUPPORTED_SYMBOLS = [
  { id: 'OANDA:XAUUSD', label: 'OANDA XAUUSD', shortLabel: 'OANDA' },
  { id: 'FOREXCOM:XAUUSD', label: 'FOREXCOM XAUUSD', shortLabel: 'FOREX.com' },

  { id:'SWISSQUOTE:XAUUSD',label:'Swissquote XAUUSD',shortLabel:'Swissquote' },
  { id: 'TVC:GOLD', label: 'TVC GOLD', shortLabel: 'TVC' },
  { id: 'MT5:XAUUSD', label: 'GOLDX MT5 Bridge Pro 2.0', shortLabel: 'MT5 Pro' },
];

export const TradingViewSyncBar: React.FC<TradingViewSyncBarProps> = ({
  syncState,
  livePulse,
  orderBookDepth,
  newsCalendar,
  spreadProfile,
  alertPrefs,
  mt5BridgeStatus,
  onOpenMt5Bridge,
  onToggleAudioAlerts,
  onToggleDesktopAlerts,
  onToggleAutoSync,
  onSymbolChange,
  onForceSync,
  isSyncing,
}) => {
  const now = Date.now();
  const currentQuote = syncState.liveQuote;
  const primaryAgeMs = currentQuote?.timestamp ? Math.max(0, now - currentQuote.timestamp) : 99999;
  const isPrimaryFresh = Boolean(
    currentQuote &&
      currentQuote.symbol===syncState.activeSymbol && currentQuote.timestamp<=now && currentQuote.price > 500 &&
      primaryAgeMs <= 5000 &&
      syncState.syncStatus !== 'ERROR'
  );
  const isDepthFresh = Boolean(orderBookDepth && orderBookDepth.isLive && now - orderBookDepth.updatedAt <= 8000);
  const isPositive = currentQuote ? currentQuote.changePercent >= 0 : true;

  const getLivePulseStyle = (pulse: LiveMarketPulse) => {
    if (pulse.label === 'STRONG BUY') return 'text-emerald-300 border-emerald-700/60 bg-emerald-950/60';
    if (pulse.label === 'BUY') return 'text-emerald-400 border-emerald-800/50 bg-emerald-950/40';
    if (pulse.label === 'STRONG SELL') return 'text-rose-300 border-rose-700/60 bg-rose-950/60';
    if (pulse.label === 'SELL') return 'text-rose-400 border-rose-800/50 bg-rose-950/40';
    return 'text-slate-300 border-slate-700 bg-slate-900';
  };

  return (
    <div className="bg-slate-900/95 border-b border-slate-800 px-5 py-2 text-xs text-slate-300 flex flex-wrap items-center justify-between gap-3">
      {/* Left: Live Price, Real-Time Computed Pulse, L2 Imbalance & News Countdown */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 font-mono tabular-nums">
          <span className="text-slate-400 text-[11px] font-medium">{syncState.activeSymbol}</span>
          {isPrimaryFresh && currentQuote ? (
            <>
              <span className="text-base font-bold text-amber-400">
                ${currentQuote.price.toFixed(2)}
              </span>
              {Number.isFinite(currentQuote.changePercent) && currentQuote.symbol!=="MT5:XAUUSD" && <span
                className={`inline-flex items-center text-[11px] font-semibold ${
                  isPositive ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {isPositive ? (
                  <ArrowUpRight className="w-3 h-3 mr-0.5" />
                ) : (
                  <ArrowDownRight className="w-3 h-3 mr-0.5" />
                )}
                {isPositive ? '+' : ''}
                {currentQuote.changePercent.toFixed(2)}%
              </span>}
              <span className="hidden md:inline-flex items-center gap-1.5 text-slate-400 text-[11px]">
                <span aria-hidden="true">·</span>
                <span>B ${currentQuote.bid.toFixed(2)}</span>
                <span>/</span>
                <span>A ${currentQuote.ask.toFixed(2)}</span>
                <span className="text-amber-300/90">
                  Spr ${currentQuote.spread.toFixed(2)} (Min {spreadProfile.dynamicMinNetRR.toFixed(2)}R)
                </span>
              </span>
            </>
          ) : (
            <span className="text-rose-300 font-semibold text-[11px]">
              {currentQuote && currentQuote.price > 500 ? 'STALE QUOTE — RECONNECTING' : 'Syncing live quote...'}
            </span>
          )}
        </div>

        {/* Continuously Recomputed Live Market Pulse (Replaces Frozen TV Daily Rating) */}
        <div
          className={`hidden lg:inline-flex items-center gap-1.5 px-2 py-0.5 rounded border font-mono text-[11px] font-semibold tabular-nums ${getLivePulseStyle(livePulse)}`}
          title={livePulse.summary}
        >
          <span>Pulse {isPrimaryFresh?livePulse.label:"unavailable"}</span>
          <span>
            {isPrimaryFresh&&<>( {livePulse.score >= 0 ? '+' : ''}
            {livePulse.score.toFixed(2)})</>}
          </span>
        </div>

        {/* Live L2 Order-Book Imbalance */}
        {isDepthFresh && orderBookDepth && (
          <div
            className="hidden xl:inline-flex items-center gap-1.5 text-[11px] font-mono tabular-nums text-slate-400"
            title={`Spot L2 Depth · Bid Vol: ${orderBookDepth.totalBidVolume} · Ask Vol: ${orderBookDepth.totalAskVolume}`}
          >
            <span aria-hidden="true">·</span>
            <span>L2 Book:</span>
            <span
              className={
                orderBookDepth.imbalancePct >= 20
                  ? 'text-emerald-400 font-semibold'
                  : orderBookDepth.imbalancePct <= -20
                    ? 'text-rose-400 font-semibold'
                    : 'text-slate-300'
              }
            >
              {orderBookDepth.imbalancePct >= 0 ? '+' : ''}
              {orderBookDepth.imbalancePct.toFixed(0)}%
            </span>
          </div>
        )}

        {/* Automated USD News Blackout Countdown */}
        {newsCalendar.isBlackoutActive && newsCalendar.activeBlackoutEvent ? (
          <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded border border-rose-600/80 bg-rose-950/80 text-rose-200 font-mono text-[11px] font-semibold">
            <ShieldAlert className="w-3.5 h-3.5 text-rose-400 shrink-0" />
            <span>NEWS BLACKOUT: {newsCalendar.activeBlackoutEvent.title}</span>
          </div>
        ) : newsCalendar.nextHighImpactEvent ? (
          <div
            className="hidden 2xl:inline-flex items-center gap-1.5 text-[11px] font-mono text-slate-400 tabular-nums"
            title={`Next High-Impact USD Event: ${newsCalendar.nextHighImpactEvent.title} (${new Date(newsCalendar.nextHighImpactEvent.timestampMs).toUTCString()})`}
          >
            <CalendarClock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="truncate max-w-[180px]">{newsCalendar.nextHighImpactEvent.title}</span>
            {newsCalendar.minutesUntilNext !== null && (
              <span className="text-amber-300">
                in {newsCalendar.minutesUntilNext >= 60
                  ? `${Math.floor(newsCalendar.minutesUntilNext / 60)}h ${newsCalendar.minutesUntilNext % 60}m`
                  : `${newsCalendar.minutesUntilNext}m`}
              </span>
            )}
          </div>
        ) : null}
      </div>

      {/* Right: Symbol Switcher, Alert Controls & Sync Controls */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap items-center gap-0.5 bg-slate-950 p-0.5 rounded border border-slate-800">
          {SUPPORTED_SYMBOLS.map((s) => {
            const symQuote = syncState.allQuotes[s.id];
            const isPeerFresh = Boolean(
              symQuote &&
                symQuote.price > 500 &&
                symQuote.timestamp > 0 &&
                symQuote.timestamp<=now && now-symQuote.timestamp<=5000
            );
            const isSelected = syncState.activeSymbol === s.id;
            return (
              <button
                key={s.id}
                onClick={() => onSymbolChange(s.id)}
                className={`px-2 py-1 rounded text-[11px] font-mono transition-colors flex items-center gap-1 whitespace-nowrap shrink-0 ${
                  isSelected
                    ? 'bg-amber-400 text-slate-950 font-bold'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
                }`}
                title={`Switch live chart and price feed to ${s.label}`}
              >
                <span>{s.shortLabel}</span>
                {isPeerFresh && symQuote && (
                  <span className={`text-[10px] tabular-nums ${isSelected ? 'text-slate-900 font-semibold' : 'text-slate-500'}`}>
                    ${symQuote.price.toFixed(1)}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Audio Alert Toggle */}
        <button
          onClick={onToggleAudioAlerts}
          className={`px-2 py-1 rounded text-[11px] font-medium border transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${
            alertPrefs.audioEnabled
              ? 'bg-emerald-950/60 border-emerald-700/70 text-emerald-300 hover:bg-emerald-900/50'
              : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
          }`}
          title="Toggle audio chimes for live setups, breakeven locks, and TP hits"
        >
          {alertPrefs.audioEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          <span className="hidden sm:inline">{alertPrefs.audioEnabled ? 'Sound On' : 'Muted'}</span>
        </button>

        {/* Desktop Push Notification Toggle */}
        <button
          onClick={onToggleDesktopAlerts}
          className={`px-2 py-1 rounded text-[11px] font-medium border transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${
            alertPrefs.desktopPushEnabled
              ? 'bg-cyan-950/60 border-cyan-700/70 text-cyan-300 hover:bg-cyan-900/50'
              : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
          }`}
          title="Toggle browser push notifications for Grade-A triggers and TP hits"
        >
          {alertPrefs.desktopPushEnabled ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
          <span className="hidden sm:inline">{alertPrefs.desktopPushEnabled ? 'Push On' : 'Push Off'}</span>
        </button>

        <button
          onClick={onToggleAutoSync}
          className={`px-2.5 py-1 text-[11px] font-mono rounded transition-colors border whitespace-nowrap shrink-0 ${
            syncState.isAutoSyncEnabled
              ? 'bg-emerald-950/60 border-emerald-700/70 text-emerald-300 hover:bg-emerald-900/50'
              : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
          }`}
          title="Toggle continuous live synchronization"
        >
          {syncState.isAutoSyncEnabled ? 'Auto-Sync On' : 'Auto-Sync Off'}
        </button>

        <button
          onClick={onForceSync}
          disabled={isSyncing}
          className="px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:text-white bg-slate-950 border border-slate-800 hover:border-slate-700 rounded transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0 disabled:opacity-50"
          title="Force immediate synchronization across all timeframes"
        >
          <RefreshCw className={`w-3 h-3 ${isSyncing ? 'animate-spin text-amber-400' : ''}`} />
          <span className="hidden sm:inline">{isSyncing ? 'Syncing' : 'Sync'}</span>
        </button>

        {/* MT5 Bridge Pro 2.0 Modal Trigger */}
        <button
          onClick={onOpenMt5Bridge}
          className={`px-2.5 py-1 text-[11px] font-mono rounded transition-colors border inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
            mt5BridgeStatus?.connectionStatus === 'CONNECTED'
              ? 'bg-emerald-950/70 border-emerald-600/70 text-emerald-300 hover:bg-emerald-900/50'
              : mt5BridgeStatus?.connectionStatus === 'CONNECTING' || mt5BridgeStatus?.connectionStatus === 'AUTHENTICATING'
                ? 'bg-amber-950/70 border-amber-600/70 text-amber-300'
                : mt5BridgeStatus?.connectionStatus === 'ERROR'
                  ? 'bg-rose-950/70 border-rose-600/70 text-rose-300'
                  : 'bg-slate-950 border-slate-700 text-amber-300 hover:border-amber-500/60'
          }`}
          title="Configure and connect your GOLDX MT5 BRIDGE PRO 2.0 live XAUUSD feed"
        >
          <Cable className="w-3.5 h-3.5" />
          <span>
            {mt5BridgeStatus?.connectionStatus === 'CONNECTED'
              ? `MT5 Live${mt5BridgeStatus.latestSnapshot ? ` (${mt5BridgeStatus.latestSnapshot.symbol})` : ''}`
              : mt5BridgeStatus?.connectionStatus === 'AUTHENTICATING' || mt5BridgeStatus?.connectionStatus === 'CONNECTING'
                ? 'MT5 Linking...'
                : 'MT5 Bridge'}
          </span>
        </button>

        <a
          href={`https://www.tradingview.com/chart/?symbol=${encodeURIComponent(
            syncState.activeSymbol === 'MT5:XAUUSD' ? 'OANDA:XAUUSD' : syncState.activeSymbol
          )}`}
          target="_blank"
          rel="noopener noreferrer"
          className="text-slate-400 hover:text-amber-400 transition-colors p-1 shrink-0"
          title="Open chart on TradingView"
        >
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>
    </div>
  );
};
