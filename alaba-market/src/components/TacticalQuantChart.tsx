import {usable} from '../engine/evidence';
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * ZACKS TACTICAL QUANTITATIVE LEVEL CHART
 * Canvas-rendered candlestick chart displaying exact calculated Entry, SL, TP1/2/3 coordinates.
 * Eliminates display conflicts and provides rock-solid coordinate overlays.
 */

import { CandlestickSeries, ColorType, createChart, IChartApi, ISeriesApi, LineStyle } from 'lightweight-charts';
import React, { useEffect, useRef } from 'react';
import { UnifiedChartOverlay } from '../engine/unifiedSystem';
import { Candle, ConfirmedSetup, M1LiveSetupBlueprint, MarketQuote, SetupLevels } from '../types/trading';

interface TacticalQuantChartProps {
  candles: Candle[];
  quote: MarketQuote;
  confirmedSetup: ConfirmedSetup | null;
  candidateLevels?: SetupLevels | null;
  m1ActiveSetup?: M1LiveSetupBlueprint | null;
  unifiedOverlay?: UnifiedChartOverlay | null;
  zone?: { high: number; low: number; type: string } | null;
  isProvisional?: boolean;
  symbol?: string;
  timeframe?: string;
}

export const TacticalQuantChart: React.FC<TacticalQuantChartProps> = ({
  candles,
  quote,
  confirmedSetup,
  candidateLevels,
  m1ActiveSetup,
  unifiedOverlay = null,
  zone,
  isProvisional = false,
  symbol,
  timeframe = '1m',
}) => {
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const chartInstanceRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<any> | null>(null);
  const priceLinesRef = useRef<any[]>([]);
  const displaySymbol = symbol || quote.symbol || 'XAUUSD';

  useEffect(() => {
    if (!chartContainerRef.current) return;

    const chart = createChart(chartContainerRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: '#030712' },
        textColor: '#94a3b8',
        fontSize: 12,
        fontFamily: "'JetBrains Mono', monospace",
      },
      grid: {
        vertLines: { color: '#0f172a' },
        horzLines: { color: '#0f172a' },
      },
      crosshair: {
        vertLine: { color: '#334155', width: 1, style: LineStyle.Dashed },
        horzLine: { color: '#334155', width: 1, style: LineStyle.Dashed },
      },
      rightPriceScale: {
        borderColor: '#1e293b',
        scaleMargins: { top: 0.15, bottom: 0.15 },
      },
      timeScale: {
        borderColor: '#1e293b',
        timeVisible: true,
        secondsVisible: false,
      },
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#10b981',
      downColor: '#f43f5e',
      borderVisible: true,
      borderColor: '#10b981',
      borderUpColor: '#10b981',
      borderDownColor: '#f43f5e',
      wickUpColor: '#10b981',
      wickDownColor: '#f43f5e',
    });

    chartInstanceRef.current = chart;
    candleSeriesRef.current = candleSeries;

    const handleResize = () => {
      if (chartContainerRef.current && chartInstanceRef.current) {
        const w = chartContainerRef.current.clientWidth;
        const h = chartContainerRef.current.clientHeight;
        if (w > 0 && h > 0) {
          chartInstanceRef.current.applyOptions({ width: w, height: h });
        }
      }
    };

    handleResize();
    window.addEventListener('resize', handleResize);
    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && chartContainerRef.current) {
      resizeObserver = new ResizeObserver(handleResize);
      resizeObserver.observe(chartContainerRef.current);
    }

    return () => {
      window.removeEventListener('resize', handleResize);
      resizeObserver?.disconnect();
      chart.remove();
      chartInstanceRef.current = null;
    };
  }, []);

  // Sync Candlestick Data
  useEffect(() => {
    if (!candleSeriesRef.current || candles.length === 0) return;

    const formattedData = candles
      .map(c => ({
        time: Math.floor(c.timestamp / 1000) as any,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      }))
      .filter((v, i, a) => i === 0 || v.time > a[i - 1].time);

    candleSeriesRef.current.setData(formattedData);
  }, [candles]);

  // Fit time scale cleanly when timeframe or symbol switches
  useEffect(() => {
    chartInstanceRef.current?.timeScale().fitContent();
  }, [timeframe, displaySymbol]);

  // Sync Precise Price Lines for Bid/Ask, Entry, SL, TP1, TP2, TP3
  useEffect(() => {
    if (!candleSeriesRef.current) return;

    priceLinesRef.current.forEach(line => {
      try {
        candleSeriesRef.current?.removePriceLine(line);
      } catch {}
    });
    priceLinesRef.current = [];

    // Live Bid & Ask lines ONLY when quote is fresh & verified (> $500 and <= 5s)
    const isQuoteLive=usable(quote);

    if (isQuoteLive && quote.ask > 500) {
      const askLine = candleSeriesRef.current.createPriceLine({
        price: quote.ask,
        color: '#38bdf8',
        lineWidth: 1,
        lineStyle: LineStyle.SparseDotted,
        axisLabelVisible: true,
        title: `ASK $${quote.ask.toFixed(2)}`,
      });
      priceLinesRef.current.push(askLine);
    }
    if (isQuoteLive && quote.bid > 500) {
      const bidLine = candleSeriesRef.current.createPriceLine({
        price: quote.bid,
        color: '#fbbf24',
        lineWidth: 1,
        lineStyle: LineStyle.SparseDotted,
        axisLabelVisible: false,
        title: `BID $${quote.bid.toFixed(2)}`,
      });
      priceLinesRef.current.push(bidLine);
    }

    // PRIORITY 1: Confirmed Setup takes absolute precedence (LOCKED & IMMUTABLE)
    if (confirmedSetup) {
      const entryLine = candleSeriesRef.current.createPriceLine({
        price: confirmedSetup.entryPrice,
        color: '#06b6d4',
        lineWidth: 2,
        lineStyle: LineStyle.Solid,
        axisLabelVisible: true,
        title: `LOCKED ENTRY: $${confirmedSetup.entryPrice.toFixed(2)} [${confirmedSetup.direction}]`,
      });
      const slLine = candleSeriesRef.current.createPriceLine({
        price: confirmedSetup.stopLossPrice,
        color: '#f43f5e',
        lineWidth: 2,
        lineStyle: LineStyle.Solid,
        axisLabelVisible: true,
        title: `STOP LOSS: $${confirmedSetup.stopLossPrice.toFixed(2)} (-$${confirmedSetup.riskDistanceDollars.toFixed(2)})`,
      });
      const tp1Line = candleSeriesRef.current.createPriceLine({
        price: confirmedSetup.tp1Price,
        color: '#10b981',
        lineWidth: 2,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: `TP1 (50% & BE LOCK): $${confirmedSetup.tp1Price.toFixed(2)}`,
      });
      const tp2Line = candleSeriesRef.current.createPriceLine({
        price: confirmedSetup.tp2Price,
        color: '#34d399',
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: `TP2 (30%): $${confirmedSetup.tp2Price.toFixed(2)}`,
      });
      const tp3Line = candleSeriesRef.current.createPriceLine({
        price: confirmedSetup.tp3Price,
        color: '#6ee7b7',
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: `TP3 (RUNNER 20%): $${confirmedSetup.tp3Price.toFixed(2)}`,
      });
      priceLinesRef.current.push(entryLine, slLine, tp1Line, tp2Line, tp3Line);

      if (confirmedSetup.reversalRiskPrice) {
        const revLine = candleSeriesRef.current.createPriceLine({
          price: confirmedSetup.reversalRiskPrice,
          color: '#f97316',
          lineWidth: 2,
          lineStyle: LineStyle.LargeDashed,
          axisLabelVisible: true,
          title: `REVERSAL FLOOR: $${confirmedSetup.reversalRiskPrice.toFixed(2)}`,
        });
        priceLinesRef.current.push(revLine);
      }
    } else if (m1ActiveSetup && m1ActiveSetup.entryPrice > 500) {
      // PRIORITY 2: Active Grade-A M1 Sniper Setup Overlay
      const isTriggered = m1ActiveSetup.readiness === 'TRIGGERED_LIVE';
      const entryLine = candleSeriesRef.current.createPriceLine({
        price: m1ActiveSetup.entryPrice,
        color: isTriggered ? '#22d3ee' : '#f59e0b',
        lineWidth: 2,
        lineStyle: isTriggered ? LineStyle.Solid : LineStyle.Dashed,
        axisLabelVisible: true,
        title: `M1 ${m1ActiveSetup.direction} ENTRY: $${m1ActiveSetup.entryPrice.toFixed(2)}`,
      });
      const slLine = candleSeriesRef.current.createPriceLine({
        price: m1ActiveSetup.stopLossPrice,
        color: '#f43f5e',
        lineWidth: 2,
        lineStyle: LineStyle.Solid,
        axisLabelVisible: true,
        title: `M1 SL: $${m1ActiveSetup.stopLossPrice.toFixed(2)}`,
      });
      const tp1Line = candleSeriesRef.current.createPriceLine({
        price: m1ActiveSetup.tp1Price,
        color: '#10b981',
        lineWidth: 2,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: `M1 TP1 (${m1ActiveSetup.netRR.toFixed(2)}R): $${m1ActiveSetup.tp1Price.toFixed(2)}`,
      });
      const tp2Line = candleSeriesRef.current.createPriceLine({
        price: m1ActiveSetup.tp2Price,
        color: '#34d399',
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: `M1 TP2: $${m1ActiveSetup.tp2Price.toFixed(2)}`,
      });
      priceLinesRef.current.push(entryLine, slLine, tp1Line, tp2Line);
    } else if (unifiedOverlay && unifiedOverlay.entryPrice > 500) {
      const entryLine = candleSeriesRef.current.createPriceLine({
        price: unifiedOverlay.entryPrice,
        color: unifiedOverlay.isLivePosition ? '#22d3ee' : '#a78bfa',
        lineWidth: 2,
        lineStyle: unifiedOverlay.isLivePosition ? LineStyle.Solid : LineStyle.Dashed,
        axisLabelVisible: true,
        title: `${unifiedOverlay.sourceLabel.toUpperCase()} ${unifiedOverlay.direction}: $${unifiedOverlay.entryPrice.toFixed(2)}`,
      });
      const slLine = candleSeriesRef.current.createPriceLine({
        price: unifiedOverlay.stopLossPrice,
        color: '#f43f5e',
        lineWidth: 2,
        lineStyle: LineStyle.Solid,
        axisLabelVisible: true,
        title: `SL: $${unifiedOverlay.stopLossPrice.toFixed(2)}`,
      });
      const tp1Line = candleSeriesRef.current.createPriceLine({
        price: unifiedOverlay.tp1Price,
        color: '#10b981',
        lineWidth: 2,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: `TP1: $${unifiedOverlay.tp1Price.toFixed(2)}`,
      });
      priceLinesRef.current.push(entryLine, slLine, tp1Line);
      if (unifiedOverlay.tp2Price && unifiedOverlay.tp2Price > 500) {
        const tp2Line = candleSeriesRef.current.createPriceLine({
          price: unifiedOverlay.tp2Price,
          color: '#34d399',
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: `TP2: $${unifiedOverlay.tp2Price.toFixed(2)}`,
        });
        priceLinesRef.current.push(tp2Line);
      }
    } else if (candidateLevels && isProvisional) {
      // PRIORITY 3: Provisional Levels (Awaiting Bar Close)
      const provEntryLine = candleSeriesRef.current.createPriceLine({
        price: candidateLevels.entryPrice,
        color: '#eab308',
        lineWidth: 1,
        lineStyle: LineStyle.Dotted,
        axisLabelVisible: true,
        title: `PROVISIONAL ENTRY: $${candidateLevels.entryPrice.toFixed(2)} [AWAITING CLOSE]`,
      });
      const provSlLine = candleSeriesRef.current.createPriceLine({
        price: candidateLevels.stopLossPrice,
        color: '#f87171',
        lineWidth: 1,
        lineStyle: LineStyle.Dotted,
        axisLabelVisible: true,
        title: `PROVISIONAL SL: $${candidateLevels.stopLossPrice.toFixed(2)}`,
      });
      priceLinesRef.current.push(provEntryLine, provSlLine);
    }

    // Active Zone Boundaries
    const activeZone = confirmedSetup?.zone || zone;
    if (activeZone) {
      const zoneHighLine = candleSeriesRef.current.createPriceLine({
        price: activeZone.high,
        color: '#eab308',
        lineWidth: 1,
        lineStyle: LineStyle.Dotted,
        axisLabelVisible: false,
        title: `${activeZone.type} TOP $${activeZone.high.toFixed(2)}`,
      });
      const zoneLowLine = candleSeriesRef.current.createPriceLine({
        price: activeZone.low,
        color: '#eab308',
        lineWidth: 1,
        lineStyle: LineStyle.Dotted,
        axisLabelVisible: false,
        title: `${activeZone.type} BASE $${activeZone.low.toFixed(2)}`,
      });
      priceLinesRef.current.push(zoneHighLine, zoneLowLine);
    }
  }, [confirmedSetup, m1ActiveSetup, unifiedOverlay, candidateLevels, quote, zone, isProvisional]);

  return (
    <div className="relative w-full h-full min-h-[480px] bg-slate-950 rounded-lg overflow-hidden border border-slate-800 flex flex-col">
      {/* Top Floating Telemetry Overlay Badge */}
      <div className="absolute top-3 left-4 z-10 flex flex-wrap items-center gap-2.5 bg-slate-900/90 backdrop-blur-md px-3 py-1.5 rounded border border-slate-700/60 text-xs">
        <span className="font-bold text-amber-400">
          {displaySymbol} {timeframe.toUpperCase()}
        </span>
        <span className="text-slate-500">·</span>
        <span className="text-slate-300 font-mono">Bid: {usable(quote)?"$"+quote.bid.toFixed(2):"--"}</span>
        <span className="text-slate-500">·</span>
        <span className="text-slate-300 font-mono">Ask: {usable(quote)?"$"+quote.ask.toFixed(2):"--"}</span>
        <span className="text-slate-500">·</span>
        <span className="text-amber-300 font-mono">Spread: {usable(quote)?"$"+quote.spread.toFixed(2):"--"}</span>
        {confirmedSetup ? (
          <span className="text-cyan-300 bg-cyan-950/80 px-2 py-0.5 rounded text-[11px] font-mono font-semibold border border-cyan-700/60">
            CONFIRMED SETUP LOCKED
          </span>
        ) : m1ActiveSetup ? (
          <span className="text-emerald-300 bg-emerald-950/80 px-2 py-0.5 rounded text-[11px] font-mono font-semibold border border-emerald-700/60">
            M1 {m1ActiveSetup.direction} · {m1ActiveSetup.readiness.replace(/_/g, ' ')}
          </span>
        ) : unifiedOverlay ? (
          <span className="text-cyan-300 bg-cyan-950/80 px-2 py-0.5 rounded text-[11px] font-mono font-semibold border border-cyan-700/60">
            {unifiedOverlay.sourceLabel} · {unifiedOverlay.direction}
          </span>
        ) : isProvisional ? (
          <span className="text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded text-[11px] font-semibold border border-amber-500/30">
            Intrabar Forming
          </span>
        ) : null}
      </div>

      {confirmedSetup ? (
        <div className="absolute top-3 right-4 z-10 hidden sm:flex items-center gap-3 bg-slate-900/90 backdrop-blur-md px-3 py-1.5 rounded border border-slate-700/60 text-xs font-mono">
          <span className="text-cyan-400 font-semibold">Entry: ${confirmedSetup.entryPrice.toFixed(2)}</span>
          <span className="text-slate-500">|</span>
          <span className="text-rose-400">SL: ${confirmedSetup.stopLossPrice.toFixed(2)}</span>
          <span className="text-slate-500">|</span>
          <span className="text-emerald-400">TP1: ${confirmedSetup.tp1Price.toFixed(2)}</span>
          <span className="text-slate-500">|</span>
          <span className="text-purple-300 font-semibold">Net RR: {confirmedSetup.netRR.toFixed(2)}R</span>
        </div>
      ) : m1ActiveSetup ? (
        <div className="absolute top-3 right-4 z-10 hidden sm:flex items-center gap-3 bg-slate-900/90 backdrop-blur-md px-3 py-1.5 rounded border border-slate-700/60 text-xs font-mono">
          <span className="text-cyan-400 font-semibold">Entry: ${m1ActiveSetup.entryPrice.toFixed(2)}</span>
          <span className="text-slate-500">|</span>
          <span className="text-rose-400">SL: ${m1ActiveSetup.stopLossPrice.toFixed(2)}</span>
          <span className="text-slate-500">|</span>
          <span className="text-emerald-400">TP1: ${m1ActiveSetup.tp1Price.toFixed(2)}</span>
          <span className="text-slate-500">|</span>
          <span className="text-purple-300 font-semibold">Net RR: {m1ActiveSetup.netRR.toFixed(2)}R</span>
        </div>
      ) : unifiedOverlay ? (
        <div className="absolute top-3 right-4 z-10 hidden sm:flex items-center gap-3 bg-slate-900/90 backdrop-blur-md px-3 py-1.5 rounded border border-slate-700/60 text-xs font-mono">
          <span className="text-cyan-400 font-semibold">Entry: ${unifiedOverlay.entryPrice.toFixed(2)}</span>
          <span className="text-slate-500">|</span>
          <span className="text-rose-400">SL: ${unifiedOverlay.stopLossPrice.toFixed(2)}</span>
          <span className="text-slate-500">|</span>
          <span className="text-emerald-400">TP1: ${unifiedOverlay.tp1Price.toFixed(2)}</span>
        </div>
      ) : null}

      {/* Chart Canvas */}
      <div ref={chartContainerRef} className="w-full flex-1" />
    </div>
  );
};
