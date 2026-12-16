/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * TRADINGVIEW ADVANCED REAL-TIME CHART EMBED WIDGET
 * Embedded live chart for institutional XAUUSD analysis with real-time WebSocket feeds.
 */

import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, Maximize2, ShieldCheck, Sparkles, TrendingUp } from 'lucide-react';

interface TradingViewWidgetProps {
  symbol?: string;
  interval?: string;
  theme?: 'dark' | 'light';
  height?: number | string;
  onSymbolChange?: (symbol: string) => void;
}

export const TradingViewWidget: React.FC<TradingViewWidgetProps> = ({
  symbol = 'OANDA:XAUUSD',
  interval = '1',
  theme = 'dark',
  height = '100%',
  onSymbolChange,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [activeInterval, setActiveInterval] = useState<string>(interval);

  useEffect(() => {
    setActiveInterval((prev) => (prev === interval ? prev : interval));
  }, [interval]);

  const uniqueId = `tv_chart_${symbol.replace(/[^a-zA-Z0-9]/g, '_')}_${activeInterval}`;

  useEffect(() => {
    if (!containerRef.current) return;
    let cancelled = false;

    const mountWidget = () => {
      if (cancelled || !containerRef.current || typeof (window as any).TradingView === 'undefined') return;
      containerRef.current.replaceChildren();
      new (window as any).TradingView.widget({
        autosize: true,
        symbol,
        interval: activeInterval,
        timezone: 'Africa/Lagos', // Hard-locked to Nigeria (WAT)
        theme,
        style: '1',
        locale: 'en',
        toolbar_bg: '#020617',
        enable_publishing: false,
        allow_symbol_change: true,
        container_id: uniqueId,
        studies: [
          'VWAP@tv-basicstudies',
          'Volume@tv-basicstudies',
          'STD;Average_True_Range',
          'STD;RSI',
        ],
        disabled_features: ['header_saveload'],
        enabled_features: ['move_logo_to_main_pane', 'side_toolbar_in_fullscreen_mode'],
        overrides: {
          'paneProperties.background': '#030712',
          'paneProperties.vertGridProperties.color': '#111827',
          'paneProperties.horzGridProperties.color': '#111827',
          'symbolWatermarkProperties.transparency': 90,
          'scalesProperties.textColor': '#94a3b8',
          'mainSeriesProperties.candleStyle.upColor': '#10b981',
          'mainSeriesProperties.candleStyle.downColor': '#f43f5e',
          'mainSeriesProperties.candleStyle.drawWick': true,
          'mainSeriesProperties.candleStyle.drawBorder': true,
          'mainSeriesProperties.candleStyle.borderColor': '#10b981',
          'mainSeriesProperties.candleStyle.borderUpColor': '#10b981',
          'mainSeriesProperties.candleStyle.borderDownColor': '#f43f5e',
          'mainSeriesProperties.candleStyle.wickUpColor': '#10b981',
          'mainSeriesProperties.candleStyle.wickDownColor': '#f43f5e',
        },
      });
    };

    if (typeof (window as any).TradingView !== 'undefined') {
      mountWidget();
    } else {
      let script = document.getElementById('zacks-tradingview-tvjs') as HTMLScriptElement | null;
      if (!script) {
        script = document.createElement('script');
        script.id = 'zacks-tradingview-tvjs';
        script.src = 'https://s3.tradingview.com/tv.js';
        script.type = 'text/javascript';
        script.async = true;
        document.head.appendChild(script);
      }
      script.addEventListener('load', mountWidget, { once: true });
    }

    return () => {
      cancelled = true;
      if (containerRef.current) {
        containerRef.current.replaceChildren();
      }
    };
  }, [symbol, activeInterval, theme, uniqueId]);

  return (
    <div className="relative w-full h-full min-h-[540px] flex flex-col bg-slate-950 rounded-xl overflow-hidden border border-slate-800 shadow-xl">
      {/* Chart Control Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-slate-900/90 border-b border-slate-800 text-xs">
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/20 text-amber-400 font-mono font-bold">
            <TrendingUp className="w-3.5 h-3.5" />
            <span>{symbol}</span>
          </div>
          <span className="text-slate-400 font-medium hidden sm:inline">
            Official TradingView Live Feed
          </span>
          <span className="px-2 py-0.5 rounded bg-blue-950/80 text-blue-300 border border-blue-800/60 font-mono text-[11px] flex items-center gap-1">
            <span>🇳🇬 WAT (Africa/Lagos)</span>
          </span>
          <span className="text-[11px] text-emerald-400 font-mono font-medium">
            Live Sync
          </span>
        </div>

        {/* Interval Switcher */}
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-slate-500 font-mono">TF:</span>
          <div className="flex items-center gap-1 bg-slate-950 p-0.5 rounded border border-slate-800">
            {[
              { id: '1', label: '1m' },
              { id: '5', label: '5m' },
              { id: '15', label: '15m' },
              { id: '60', label: '1h' },
              { id: '240', label: '4h' },
              { id: 'D', label: '1D' },
            ].map((tf) => (
              <button
                key={tf.id}
                onClick={() => setActiveInterval(tf.id)}
                className={`px-2 py-0.5 rounded text-[11px] font-mono transition-colors ${
                  activeInterval === tf.id
                    ? 'bg-amber-400 text-slate-950 font-bold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {tf.label}
              </button>
            ))}
          </div>

          <a
            href={`https://www.tradingview.com/chart/?symbol=${encodeURIComponent(symbol)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="p-1 text-slate-400 hover:text-amber-400 transition-colors"
            title="Open in full TradingView interface"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* Embed Container */}
      <div className="relative flex-1 w-full h-[calc(100%-42px)] min-h-[500px]">
        <div id={uniqueId} ref={containerRef} className="w-full h-full" style={{ height }} />
      </div>
    </div>
  );
};
