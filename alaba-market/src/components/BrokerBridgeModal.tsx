/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * LIVE BROKER / WEBHOOK EXECUTION BRIDGE MODAL
 * Supports MetaTrader 5 Bridge, cTrader Open API Relay, and HTTPS Webhooks with server-enforced risk caps.
 */

import React, { useState } from 'react';
import { CheckCircle2, Link2, ShieldCheck, X } from 'lucide-react';
import {
  BrokerBridgeConfig,
  BrokerBridgePlatform,
  BrokerExecutionResult,
} from '../types/trading';

interface BrokerBridgeModalProps {
  config: BrokerBridgeConfig;
  onSaveConfig: (next: BrokerBridgeConfig) => void;
  onClose: () => void;
}

export const BrokerBridgeModal: React.FC<BrokerBridgeModalProps> = ({
  config,
  onSaveConfig,
  onClose,
}) => {
  const [draft, setDraft] = useState<BrokerBridgeConfig>(config);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<BrokerExecutionResult | null>(null);

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/broker/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          webhookUrl: draft.webhookUrl,
          platform: draft.platform,
          accountLabel: draft.accountLabel,
        }),
      });
      const data = await res.json();
      setTestResult({
        ok: Boolean(data.ok),
        dispatchId: data.dispatchId || `TEST_${Date.now()}`,
        platform: draft.platform,
        httpStatus: data.httpStatus,
        message: data.message || (res.ok ? 'Bridge verified.' : 'Bridge check failed.'),
        timestamp: Date.now(),
      });
    } catch {
      setTestResult({
        ok: false,
        dispatchId: `TEST_ERR_${Date.now()}`,
        platform: draft.platform,
        message: 'Could not reach local broker proxy route.',
        timestamp: Date.now(),
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = () => {
    onSaveConfig({
      ...draft,
      maxLotCap: Math.max(0.01, Math.min(2.0, draft.maxLotCap)),
      maxRiskUsdCap: Math.max(10, Math.min(500, draft.maxRiskUsdCap)),
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-xl p-6 max-w-lg w-full space-y-4">
        <div className="flex items-start justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Link2 className="w-5 h-5 text-amber-400" />
            <div>
              <h3 className="text-base font-bold text-slate-100">Broker & Webhook Execution Bridge</h3>
              <p className="text-xs text-slate-400">
                Server-side HTTPS execution relay with hard lot & risk caps and mandatory confirmation.
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white p-1">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3 text-xs">
          <label className="flex items-center justify-between p-3 bg-slate-950 border border-slate-800 rounded cursor-pointer">
            <div>
              <div className="font-semibold text-slate-200">Enable External Bridge Dispatch</div>
              <div className="text-[11px] text-slate-400">When off, all executions stay strictly inside the local paper engine.</div>
            </div>
            <input
              type="checkbox"
              checked={draft.enabled}
              onChange={(e) => setDraft((d) => ({ ...d, enabled: e.target.checked }))}
              className="accent-amber-400 w-4 h-4"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-slate-400 block">Bridge Protocol</span>
              <select
                value={draft.platform}
                onChange={(e) => setDraft((d) => ({ ...d, platform: e.target.value as BrokerBridgePlatform }))}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded text-slate-100"
              >
                <option value="MT5_BRIDGE">MetaTrader 5 Webhook Bridge</option>
                <option value="CTRADER_OPEN_API">cTrader Open API Relay</option>
                <option value="WEBHOOK_GENERIC">Generic HTTPS Execution Webhook</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-slate-400 block">Account Label</span>
              <input
                type="text"
                value={draft.accountLabel}
                maxLength={48}
                onChange={(e) => setDraft((d) => ({ ...d, accountLabel: e.target.value }))}
                placeholder="e.g. XAUUSD-Live-01"
                className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded text-slate-100"
              />
            </label>
          </div>

          <label className="space-y-1 block">
            <span className="text-slate-400 block">External HTTPS Webhook URL</span>
            <input
              type="url"
              value={draft.webhookUrl}
              onChange={(e) => setDraft((d) => ({ ...d, webhookUrl: e.target.value }))}
              placeholder="https://your-broker-bridge.example.com/orders"
              className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded text-slate-100 font-mono text-[11px]"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-slate-400 block">Max Lot Cap (Server Max 2.00)</span>
              <input
                type="number"
                step={0.05}
                min={0.01}
                max={2.0}
                value={draft.maxLotCap}
                onChange={(e) => setDraft((d) => ({ ...d, maxLotCap: Number(e.target.value) }))}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded text-slate-100 font-mono tabular-nums"
              />
            </label>

            <label className="space-y-1">
              <span className="text-slate-400 block">Max Risk / Order (Server Max $500)</span>
              <input
                type="number"
                step={10}
                min={10}
                max={500}
                value={draft.maxRiskUsdCap}
                onChange={(e) => setDraft((d) => ({ ...d, maxRiskUsdCap: Number(e.target.value) }))}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded text-slate-100 font-mono tabular-nums"
              />
            </label>
          </div>

          <div className="p-3 bg-slate-950 border border-slate-800 rounded text-[11px] text-slate-400 flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>
              Server enforces HTTPS-only external destinations, blocks internal network addresses, verifies Stop Loss & Take Profit geometry, and signs payloads with HMAC-SHA256 when configured on the server.
            </span>
          </div>

          {testResult && (
            <div
              className={`p-3 rounded border text-xs font-mono ${
                testResult.ok
                  ? 'bg-emerald-950/50 border-emerald-700 text-emerald-200'
                  : 'bg-rose-950/50 border-rose-700 text-rose-200'
              }`}
            >
              {testResult.message}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-slate-800">
          <button
            onClick={handleTestConnection}
            disabled={testing || !draft.webhookUrl.trim()}
            className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-medium disabled:opacity-50"
          >
            {testing ? 'Testing Endpoint...' : 'Test Bridge Connectivity'}
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-medium"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              className="px-4 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 rounded-lg text-xs font-bold inline-flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Save Bridge Config</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
