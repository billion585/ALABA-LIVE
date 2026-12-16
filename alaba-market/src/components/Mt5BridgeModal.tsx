/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * ZACKSBOT MT5 BRIDGE PRO 2.0 CONNECTION MODAL
 * Connects the hosted quant terminal to the user's Read-Only FastAPI + MetaTrader5 bridge (bridge.py)
 * via server-side HTTPS/WSS proxy routes. Tokens stay strictly in server memory / env vars.
 */

import React, { useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Download,
  KeyRound,
  Link2,
  Power,
  RefreshCw,
  ShieldCheck,
  Terminal,
  Wifi,
  X,
} from 'lucide-react';
import { Mt5BridgeStatus } from '../types/trading';
import {
  connectMt5Bridge,
  disconnectMt5Bridge,
  requestMt5BridgeSnapshot,
  testMt5BridgeConnection,
} from '../services/mt5BridgeService';

interface Mt5BridgeModalProps {
  status: Mt5BridgeStatus | null;
  activeSymbol: string;
  onStatusUpdate: (next: Mt5BridgeStatus) => void;
  onSwitchToMt5Feed: () => void;
  onClose: () => void;
}

export const Mt5BridgeModal: React.FC<Mt5BridgeModalProps> = ({
  status,
  activeSymbol,
  onStatusUpdate,
  onSwitchToMt5Feed,
  onClose,
}) => {
  const [bridgeUrl, setBridgeUrl] = useState<string>(status?.bridgeUrl || '');
  const [token, setToken] = useState<string>('');
  const [switchToMt5OnConnect, setSwitchToMt5OnConnect] = useState<boolean>(true);
  const [showGuide, setShowGuide] = useState<boolean>(!status?.configured);
  const [busyAction, setBusyAction] = useState<'test' | 'connect' | 'disconnect' | 'snapshot' | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const isConnected = status?.connectionStatus === 'CONNECTED';
  const latest = status?.latestSnapshot;

  const getBadgeStyle = (connStatus?: Mt5BridgeStatus['connectionStatus']) => {
    if (connStatus === 'CONNECTED') return 'bg-emerald-950/70 border-emerald-600/60 text-emerald-300';
    if (connStatus === 'AUTHENTICATING' || connStatus === 'CONNECTING') {
      return 'bg-amber-950/70 border-amber-600/60 text-amber-300';
    }
    if (connStatus === 'STALE' || connStatus === 'ERROR') {
      return 'bg-rose-950/70 border-rose-600/60 text-rose-300';
    }
    return 'bg-slate-950 border-slate-700 text-slate-400';
  };

  const handleTest = async () => {
    setBusyAction('test');
    setFeedback(null);
    try {
      const res = await testMt5BridgeConnection({
        bridgeUrl: bridgeUrl.trim(),
        token: token.trim() || undefined,
      });
      if (res.status) onStatusUpdate(res.status);
      setFeedback({ ok: Boolean(res.ok), message: res.message });
    } catch {
      setFeedback({ ok: false, message: 'Failed to reach local MT5 bridge proxy.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleConnect = async () => {
    setBusyAction('connect');
    setFeedback(null);
    try {
      const res = await connectMt5Bridge({
        bridgeUrl: bridgeUrl.trim(),
        token: token.trim() || undefined,
      });
      if (res.status) onStatusUpdate(res.status);
      setFeedback({ ok: Boolean(res.ok), message: res.message });
      if (res.ok) {
        setToken('');
        if (switchToMt5OnConnect) {
          onSwitchToMt5Feed();
        }
      }
    } catch {
      setFeedback({ ok: false, message: 'Failed to initiate MT5 bridge WebSocket connection.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleDisconnect = async () => {
    setBusyAction('disconnect');
    setFeedback(null);
    try {
      const res = await disconnectMt5Bridge();
      if (res.status) onStatusUpdate(res.status);
      setFeedback({ ok: Boolean(res.ok), message: res.message });
    } catch {
      setFeedback({ ok: false, message: 'Failed to disconnect MT5 bridge.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleRefreshSnapshot = async () => {
    setBusyAction('snapshot');
    setFeedback(null);
    try {
      const res = await requestMt5BridgeSnapshot();
      if (res.status) onStatusUpdate(res.status);
      setFeedback({ ok: Boolean(res.ok), message: res.message });
    } catch {
      setFeedback({ ok: false, message: 'Failed to refresh MT5 snapshot.' });
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-700 rounded-xl p-6 max-w-2xl w-full space-y-4 my-6">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-800 pb-3 gap-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/30">
              <Link2 className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base font-bold text-slate-100">ZACKSBOT MT5 Bridge Pro 2.0</h3>
                <span className="px-1.5 py-0.5 rounded border border-cyan-700/60 bg-cyan-950/60 text-cyan-300 font-mono text-[10px]">
                  READ ONLY
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded border font-mono text-[10px] font-semibold ${getBadgeStyle(
                    status?.connectionStatus
                  )}`}
                >
                  {status?.connectionStatus || 'DISCONNECTED'}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Live authenticated WebSocket (/ws) + snapshot proxy to your MetaTrader 5 FastAPI bridge.
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white p-1 shrink-0" aria-label="Close">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Live Telemetry Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          <div className="bg-slate-950 border border-slate-800 rounded-lg p-2.5">
            <span className="text-[10px] text-slate-500 uppercase block">MT5 Symbol</span>
            <span className="font-mono font-bold text-slate-100">{latest?.symbol || 'Awaiting tick'}</span>
          </div>
          <div className="bg-slate-950 border border-slate-800 rounded-lg p-2.5">
            <span className="text-[10px] text-slate-500 uppercase block">Bid / Ask</span>
            <span className="font-mono font-bold text-amber-300 tabular-nums">
              {latest && latest.bid > 500 ? `$${latest.bid.toFixed(2)} / $${latest.ask.toFixed(2)}` : '--'}
            </span>
          </div>
          <div className="bg-slate-950 border border-slate-800 rounded-lg p-2.5">
            <span className="text-[10px] text-slate-500 uppercase block">Spread / Tick Age</span>
            <span className="font-mono font-semibold text-slate-200 tabular-nums">
              {latest && latest.bid > 500
                ? `$${latest.spread.toFixed(2)} · ${latest.tick_age_seconds.toFixed(1)}s`
                : '--'}
            </span>
          </div>
          <div className="bg-slate-950 border border-slate-800 rounded-lg p-2.5">
            <span className="text-[10px] text-slate-500 uppercase block">MT5 Terminal</span>
            <span
              className={`font-mono font-semibold ${
                latest?.account_connected ? 'text-emerald-400' : 'text-slate-400'
              }`}
            >
              {latest?.account_connected ? 'ACCOUNT ONLINE' : status?.wsConnected ? 'WS LINKED' : 'OFFLINE'}
            </span>
          </div>
        </div>

        {/* Connection Form */}
        <div className="space-y-3 text-xs">
          <label className="space-y-1 block">
            <span className="text-slate-300 font-medium flex items-center justify-between">
              <span>Bridge HTTPS Endpoint URL</span>
              <span className="text-[10px] text-slate-500 font-mono">
                Tunnel to port 8000 (Cloudflare Tunnel / ngrok / HTTPS proxy)
              </span>
            </span>
            <input
              type="url"
              value={bridgeUrl}
              onChange={(e) => setBridgeUrl(e.target.value)}
              placeholder="https://your-mt5-bridge.trycloudflare.com"
              className="w-full px-3 py-2 bg-slate-950 border border-slate-700 focus:border-amber-400 rounded text-slate-100 font-mono text-[11px] focus:outline-none"
            />
          </label>

          <label className="space-y-1 block">
            <span className="text-slate-300 font-medium flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                <span>MT5_BRIDGE_TOKEN (32+ chars)</span>
              </span>
              {status?.tokenConfigured && (
                <span className="text-[10px] text-emerald-400 font-mono">
                  {status.envConfigured ? 'Loaded via server Secrets' : 'Active in server memory'}
                </span>
              )}
            </span>
            <input
              type="password"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              autoComplete="off"
              placeholder={
                status?.tokenConfigured
                  ? 'Leave blank to reuse active server token, or paste a new 32+ char token'
                  : 'Paste exact MT5_BRIDGE_TOKEN configured in your bridge.py .env'
              }
              className="w-full px-3 py-2 bg-slate-950 border border-slate-700 focus:border-amber-400 rounded text-slate-100 font-mono text-[11px] focus:outline-none"
            />
          </label>

          <label className="flex items-center justify-between p-2.5 bg-slate-950 border border-slate-800 rounded-lg cursor-pointer">
            <div>
              <div className="font-semibold text-slate-200">
                Use MT5:XAUUSD as Primary Feed on Connect
              </div>
              <div className="text-[11px] text-slate-400">
                Streams your live MT5 Bid/Ask/Spread directly into all 5 engines while basis-syncing M1/M5/M15 candles.
              </div>
            </div>
            <input
              type="checkbox"
              checked={switchToMt5OnConnect}
              onChange={(e) => setSwitchToMt5OnConnect(e.target.checked)}
              className="accent-amber-400 w-4 h-4 shrink-0 ml-3"
            />
          </label>

          <div className="p-3 bg-slate-950 border border-slate-800 rounded-lg text-[11px] text-slate-400 flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>
              All HTTP snapshot calls (<code className="text-slate-300">X-Bridge-Token</code>) and authenticated WebSocket streams run through our Node.js backend relay. Your bridge token stays strictly on the server and is never stored in browser storage.
            </span>
          </div>

          {(feedback || status?.lastError) && (
            <div
              className={`p-3 rounded-lg border text-xs font-mono ${
                feedback
                  ? feedback.ok
                    ? 'bg-emerald-950/50 border-emerald-700 text-emerald-200'
                    : 'bg-rose-950/50 border-rose-700 text-rose-200'
                  : 'bg-rose-950/50 border-rose-700 text-rose-200'
              }`}
            >
              {feedback ? feedback.message : status?.lastError}
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => void handleTest()}
              disabled={busyAction !== null || (!bridgeUrl.trim() && !status?.configured)}
              className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Activity className="w-3.5 h-3.5 text-cyan-400" />
              <span>{busyAction === 'test' ? 'Testing...' : 'Test Health & Snapshot'}</span>
            </button>

            {status?.enabled && (
              <>
                <button
                  onClick={() => void handleRefreshSnapshot()}
                  disabled={busyAction !== null}
                  className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${busyAction === 'snapshot' ? 'animate-spin' : ''}`} />
                  <span>Snapshot</span>
                </button>
                <button
                  onClick={() => void handleDisconnect()}
                  disabled={busyAction !== null}
                  className="px-3 py-2 bg-rose-950/80 hover:bg-rose-900 border border-rose-700/60 text-rose-200 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Power className="w-3.5 h-3.5" />
                  <span>Disconnect</span>
                </button>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            {isConnected && activeSymbol !== 'MT5:XAUUSD' && (
              <button
                onClick={() => {
                  onSwitchToMt5Feed();
                  onClose();
                }}
                className="px-3 py-2 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/50 text-emerald-300 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Wifi className="w-3.5 h-3.5" />
                <span>Switch Feed to MT5</span>
              </button>
            )}
            <button
              onClick={() => void handleConnect()}
              disabled={busyAction !== null || (!bridgeUrl.trim() && !status?.configured)}
              className="px-4 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{busyAction === 'connect' ? 'Connecting...' : isConnected ? 'Reconnect Stream' : 'Connect Live Stream'}</span>
            </button>
          </div>
        </div>

        {/* Host Setup Checklist */}
        <div className="border-t border-slate-800 pt-3">
          <div className="flex items-center justify-between">
            <button
              onClick={() => setShowGuide((g) => !g)}
              className="text-xs font-semibold text-slate-300 hover:text-amber-300 inline-flex items-center gap-1.5"
            >
              <Terminal className="w-3.5 h-3.5 text-amber-400" />
              <span>{showGuide ? 'Hide bridge.py Windows Host Setup' : 'Show bridge.py Windows Host Setup'}</span>
            </button>
            <a
              href="/assets/aistudio/bridge_269d46da.py"
              download="bridge.py"
              className="text-[11px] font-mono text-cyan-300 hover:text-cyan-200 inline-flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download bridge.py</span>
            </a>
          </div>

          {showGuide && (
            <div className="mt-2.5 p-3 bg-slate-950 border border-slate-800 rounded-lg space-y-2 text-[11px] font-mono text-slate-300">
              <div className="text-slate-400 font-sans">
                1. Create a <code className="text-amber-300">.env</code> next to <code className="text-amber-300">bridge.py</code> on your Windows MT5 host:
              </div>
              <pre className="bg-slate-900 p-2 rounded border border-slate-800 overflow-x-auto text-emerald-300">
{`MT5_BRIDGE_TOKEN=replace-with-32-plus-char-random-secret-key
STREAM_INTERVAL=1.0
MAX_TICK_AGE=15`}
              </pre>
              <div className="text-slate-400 font-sans">
                2. Start FastAPI + expose over HTTPS with Cloudflare Tunnel (or ngrok), then paste the HTTPS URL above:
              </div>
              <pre className="bg-slate-900 p-2 rounded border border-slate-800 overflow-x-auto text-cyan-300">
{`uvicorn bridge:app --host 127.0.0.1 --port 8000
cloudflared tunnel --url http://127.0.0.1:8000`}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
