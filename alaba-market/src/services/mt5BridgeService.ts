/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * ZACKSBOT MT5 BRIDGE PRO 2.0 CLIENT SERVICE
 * Communicates strictly with server-side /api/mt5-bridge/* proxy routes so tokens
 * remain isolated in server memory/environment variables and never expose CORS or credentials.
 */

import { Mt5BridgeStatus, Mt5BridgeTickSnapshot } from '../types/trading';

export interface Mt5BridgeActionResponse {
  ok: boolean;
  message: string;
  status?: Mt5BridgeStatus;
  health?: {
    service?: string;
    version?: string;
    server_status?: string;
    token_configured?: boolean;
    mode?: string;
    stream_interval_seconds?: number;
  };
  snapshot?: Mt5BridgeTickSnapshot | null;
}

export async function fetchMt5BridgeStatus(): Promise<Mt5BridgeStatus | null> {
  try {
    const res = await fetch('/api/mt5-bridge/status');
    if (!res.ok) return null;
    return (await res.json()) as Mt5BridgeStatus;
  } catch {
    return null;
  }
}

export async function testMt5BridgeConnection(params: {
  bridgeUrl: string;
  token?: string;
}): Promise<Mt5BridgeActionResponse> {
  const res = await fetch('/api/mt5-bridge/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return (await res.json()) as Mt5BridgeActionResponse;
}

export async function connectMt5Bridge(params: {
  bridgeUrl: string;
  token?: string;
}): Promise<Mt5BridgeActionResponse> {
  const res = await fetch('/api/mt5-bridge/connect', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return (await res.json()) as Mt5BridgeActionResponse;
}

export async function disconnectMt5Bridge(): Promise<Mt5BridgeActionResponse> {
  const res = await fetch('/api/mt5-bridge/disconnect', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });
  return (await res.json()) as Mt5BridgeActionResponse;
}

export async function requestMt5BridgeSnapshot(): Promise<Mt5BridgeActionResponse> {
  const res = await fetch('/api/mt5-bridge/snapshot', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });
  return (await res.json()) as Mt5BridgeActionResponse;
}
