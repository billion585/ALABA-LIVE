/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * WALK-FORWARD STRATEGY REPLAY & PARAMETER SENSITIVITY LAB PANEL
 * Runs causal walk-forward simulations over real fetched 1-minute gold sessions (up to 500 bars).
 */

import React, { useEffect, useMemo, useState } from 'react';
import { FlaskConical, Play, RefreshCw } from 'lucide-react';
import { DEFAULT_REPLAY_PARAMS, runWalkForwardReplayLab } from '../engine/replayLab';
import { fetchLiveGoldCandles } from '../services/marketData';
import { Candle, ReplayLabParams } from '../types/trading';

interface StrategyLabPanelProps {
  liveSpotPrice: number;
  fallbackM1Candles: Candle[];
  liveSpread: number;
  symbol?: string;
}

export const StrategyLabPanel: React.FC<StrategyLabPanelProps> = ({
  liveSpotPrice,
  fallbackM1Candles,
  liveSpread,
  symbol = 'XAUUSD',
}) => {
  const [params, setParams] = useState<ReplayLabParams>({
    ...DEFAULT_REPLAY_PARAMS,
    spreadUsd: liveSpread > 0 ? Number(liveSpread.toFixed(2)) : 0.22,
  });
  const [rawHistoricalCandles, setRawHistoricalCandles] = useState<Candle[]>(fallbackM1Candles);
  const [isLoading, setIsLoading] = useState(false);
  const [spreadSyncedOnce, setSpreadSyncedOnce] = useState(liveSpread > 0);

  useEffect(() => {
    if (!spreadSyncedOnce && liveSpread > 0) {
      setSpreadSyncedOnce(true);
      setParams((p) => ({ ...p, spreadUsd: Number(liveSpread.toFixed(2)) }));
    }
  }, [liveSpread, spreadSyncedOnce]);

  const handleLoadRealSession = async () => {
    setIsLoading(true);
    try {
      const fetched = await fetchLiveGoldCandles('1m',500,symbol==='XAUUSD'?'OANDA:XAUUSD':symbol);
      if (fetched && fetched.length > 0) {
        setRawHistoricalCandles(fetched);
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void handleLoadRealSession();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol]);

  const candlesToUse = useMemo(() => {
    const base = rawHistoricalCandles.length >= 35 ? rawHistoricalCandles : fallbackM1Candles;
    if (liveSpotPrice > 500 && base.length > 0) {
      return base;
    }
    return base;
  }, [rawHistoricalCandles, fallbackM1Candles, liveSpotPrice]);

  const result = useMemo(
    () => runWalkForwardReplayLab(candlesToUse, params),
    [candlesToUse, params]
  );

  // Build simple clean SVG polyline for Equity Curve
  const equityPath = useMemo(() => {
    const pts = result.equityCurve;
    if (pts.length < 2) return '';
    const minEq = Math.min(...pts.map((p) => p.equity));
    const maxEq = Math.max(...pts.map((p) => p.equity));
    const span = Math.max(20, maxEq - minEq);
    const width = 480;
    const height = 96;
    return pts
      .map((p, idx) => {
        const x = (idx / (pts.length - 1)) * width;
        const y = height - ((p.equity - minEq) / span) * (height - 12) - 6;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [result.equityCurve]);

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-lg p-5 space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
        <div>
          <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
            <FlaskConical className="w-4 h-4 text-amber-400" />
            <span>Walk-Forward Strategy Replay & Parameter Sensitivity Lab</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Strictly causal bar-by-bar replay over {result.candleCount} real live 1-minute gold candles with realistic spread, slippage, and $7/lot commission deducted.
          </p>
        </div>
        <button
          onClick={handleLoadRealSession}
          disabled={isLoading}
          className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-md text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-amber-400' : ''}`} />
          <span>{isLoading ? 'Fetching 500 M1 Bars...' : 'Refresh 500 Live M1 Bars'}</span>
        </button>
      </div>

      {/* Interactive Parameter Sliders */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 p-4 bg-slate-950 border border-slate-800 rounded">
        <label className="space-y-1.5 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-400">M1 Sweep Depth</span>
            <span className="font-mono font-bold text-amber-300 tabular-nums">{params.sweepDepthAtr.toFixed(2)}x ATR</span>
          </div>
          <input
            type="range"
            min={0.1}
            max={0.5}
            step={0.05}
            value={params.sweepDepthAtr}
            onChange={(e) => setParams((p) => ({ ...p, sweepDepthAtr: Number(e.target.value) }))}
            className="w-full accent-amber-400"
          />
        </label>

        <label className="space-y-1.5 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-400">ATR Stop Multiple</span>
            <span className="font-mono font-bold text-amber-300 tabular-nums">{params.stopAtrMultiple.toFixed(2)}x ATR</span>
          </div>
          <input
            type="range"
            min={1.0}
            max={2.0}
            step={0.05}
            value={params.stopAtrMultiple}
            onChange={(e) => setParams((p) => ({ ...p, stopAtrMultiple: Number(e.target.value) }))}
            className="w-full accent-amber-400"
          />
        </label>

        <label className="space-y-1.5 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-400">Early BE Trigger</span>
            <span className="font-mono font-bold text-cyan-300 tabular-nums">+{params.earlyBeTriggerR.toFixed(2)}R</span>
          </div>
          <input
            type="range"
            min={0.45}
            max={1.0}
            step={0.05}
            value={params.earlyBeTriggerR}
            onChange={(e) => setParams((p) => ({ ...p, earlyBeTriggerR: Number(e.target.value) }))}
            className="w-full accent-cyan-400"
          />
        </label>

        <label className="space-y-1.5 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-400">TP1 Target / Friction</span>
            <span className="font-mono font-bold text-emerald-300 tabular-nums">
              {params.tp1RMultiple.toFixed(2)}R · ${(params.spreadUsd + params.slippageUsd).toFixed(2)}
            </span>
          </div>
          <input
            type="range"
            min={1.4}
            max={2.5}
            step={0.05}
            value={params.tp1RMultiple}
            onChange={(e) => setParams((p) => ({ ...p, tp1RMultiple: Number(e.target.value) }))}
            className="w-full accent-emerald-400"
          />
        </label>
      </div>

      {/* KPI Metrics Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 font-mono tabular-nums">
        <div className="p-3 bg-slate-950 border border-slate-800 rounded">
          <div className="text-[11px] font-sans text-slate-400">Trades</div>
          <div className="text-base font-bold text-slate-100 mt-1">{result.totalTrades}</div>
        </div>
        <div className="p-3 bg-slate-950 border border-slate-800 rounded">
          <div className="text-[11px] font-sans text-slate-400">Win / BE Saves</div>
          <div className="text-base font-bold text-emerald-400 mt-1">
            {result.winRatePct.toFixed(1)}% ({result.beSaves} BE)
          </div>
        </div>
        <div className="p-3 bg-slate-950 border border-slate-800 rounded">
          <div className="text-[11px] font-sans text-slate-400">TP1 Hit Rate</div>
          <div className="text-base font-bold text-cyan-300 mt-1">{result.tp1HitRatePct.toFixed(1)}%</div>
        </div>
        <div className="p-3 bg-slate-950 border border-slate-800 rounded">
          <div className="text-[11px] font-sans text-slate-400">Net Profit Factor</div>
          <div className={`text-base font-bold mt-1 ${result.netProfitFactor >= 1.2 ? 'text-emerald-400' : 'text-amber-300'}`}>
            {result.netProfitFactor.toFixed(2)}
          </div>
        </div>
        <div className="p-3 bg-slate-950 border border-slate-800 rounded">
          <div className="text-[11px] font-sans text-slate-400">Net PnL</div>
          <div className={`text-base font-bold mt-1 ${result.netPnLUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
            {result.netPnLUsd >= 0 ? '+' : ''}${result.netPnLUsd.toFixed(2)}
          </div>
        </div>
        <div className="p-3 bg-slate-950 border border-slate-800 rounded">
          <div className="text-[11px] font-sans text-slate-400">Max Drawdown</div>
          <div className="text-base font-bold text-rose-400 mt-1">{result.maxDrawdownPct.toFixed(2)}%</div>
        </div>
        <div className="p-3 bg-slate-950 border border-slate-800 rounded">
          <div className="text-[11px] font-sans text-slate-400">Expectancy</div>
          <div className={`text-base font-bold mt-1 ${result.expectancyR >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
            {result.expectancyR >= 0 ? '+' : ''}{result.expectancyR.toFixed(2)}R
          </div>
        </div>
      </div>

      {/* Equity Curve + 3x3 Parameter Sensitivity Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="p-4 bg-slate-950 border border-slate-800 rounded space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-200">Walk-Forward Net Equity Curve ($10,000 Base)</span>
            <span className="font-mono text-slate-400 tabular-nums">
              {result.candleCount} M1 Bars Analyzed
            </span>
          </div>
          {equityPath ? (
            <svg viewBox="0 0 480 96" className="w-full h-28 overflow-visible">
              <polyline
                fill="none"
                stroke={result.netPnLUsd >= 0 ? '#34d399' : '#f43f5e'}
                strokeWidth="2"
                points={equityPath}
              />
            </svg>
          ) : (
            <div className="h-28 flex items-center justify-center text-xs text-slate-500">
              No setups triggered under current strict sweep parameters in this 500-minute window. Try lowering Sweep Depth.
            </div>
          )}
        </div>

        <div className="p-4 bg-slate-950 border border-slate-800 rounded space-y-2">
          <div className="text-xs font-semibold text-slate-200">
            Parameter Sensitivity Matrix (Early BE Trigger vs. ATR Stop Multiple)
          </div>
          <div className="grid grid-cols-3 gap-2 font-mono text-[11px] tabular-nums">
            {result.sensitivityGrid.map((cell, idx) => {
              const isProfitable = cell.netPnLUsd >= 0 && cell.trades > 0;
              return (
                <button
                  key={idx}
                  onClick={() =>
                    setParams((p) => ({
                      ...p,
                      earlyBeTriggerR: cell.earlyBeTriggerR,
                      stopAtrMultiple: cell.stopAtrMultiple,
                    }))
                  }
                  className={`p-2 rounded border text-left transition-colors ${
                    isProfitable
                      ? 'bg-emerald-950/30 border-emerald-800/70 hover:border-emerald-500'
                      : 'bg-slate-900 border-slate-800 hover:border-slate-600'
                  }`}
                  title="Click to apply these parameters"
                >
                  <div className="text-slate-400 text-[10px]">
                    BE +{cell.earlyBeTriggerR.toFixed(2)}R · SL {cell.stopAtrMultiple.toFixed(2)}x
                  </div>
                  <div className={`font-bold mt-0.5 ${isProfitable ? 'text-emerald-300' : 'text-rose-300'}`}>
                    PF {cell.profitFactor.toFixed(2)} ({cell.netPnLUsd >= 0 ? '+' : ''}${cell.netPnLUsd.toFixed(0)})
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {cell.trades} tr · {cell.winRatePct.toFixed(0)}% W · DD {cell.maxDrawdownPct.toFixed(1)}%
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Recent Walk-Forward Trades */}
      {result.trades.length > 0 && (
        <div className="overflow-x-auto border border-slate-800 rounded max-h-56 overflow-y-auto">
          <table className="w-full text-left text-xs font-mono tabular-nums">
            <thead className="bg-slate-950 text-slate-400 border-b border-slate-800 sticky top-0">
              <tr>
                <th className="py-2 px-3">#</th>
                <th className="py-2 px-3 font-sans">Direction</th>
                <th className="py-2 px-3 text-right">Entry</th>
                <th className="py-2 px-3 text-right">Exit</th>
                <th className="py-2 px-3 text-right">Outcome</th>
                <th className="py-2 px-3 text-right">Net PnL</th>
                <th className="py-2 px-3 text-right">Bars</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 bg-slate-950/30">
              {result.trades.map((t) => (
                <tr key={t.index} className="hover:bg-slate-900/50">
                  <td className="py-1.5 px-3 text-slate-500">{t.index}</td>
                  <td className={`py-1.5 px-3 font-bold ${t.direction === 'BUY' ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {t.direction}
                  </td>
                  <td className="py-1.5 px-3 text-right text-slate-200">${t.entryPrice.toFixed(2)}</td>
                  <td className="py-1.5 px-3 text-right text-slate-300">${t.exitPrice.toFixed(2)}</td>
                  <td className="py-1.5 px-3 text-right text-cyan-300">{t.outcome.replace('_', ' ')}</td>
                  <td className={`py-1.5 px-3 text-right font-semibold ${t.netPnLUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {t.netPnLUsd >= 0 ? '+' : ''}${t.netPnLUsd.toFixed(2)} ({t.rMultiple >= 0 ? '+' : ''}{t.rMultiple.toFixed(2)}R)
                  </td>
                  <td className="py-1.5 px-3 text-right text-slate-400">{t.barsHeld}m</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
