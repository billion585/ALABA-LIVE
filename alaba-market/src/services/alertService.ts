/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * AUDIO CHIME, BROWSER OS PUSH & IN-APP LIVE TOAST ALERT ENGINE
 * Works reliably both in standalone tabs (native Web Notifications API)
 * and inside sandboxed iframes (live institutional Push Toast + audio chimes).
 */

import { AlertEventType, AlertPreferences, InAppPushNotification } from '../types/trading';

const ALERT_PREFS_STORAGE_KEY = 'zacks_xauusd_alert_prefs_v2';

export const DEFAULT_ALERT_PREFERENCES: AlertPreferences = {
  audioEnabled: true,
  desktopPushEnabled: true, // Activated by default so Grade-A triggers & TP hits push immediately
  volume: 0.55,
  onSetupTrigger: true,
  onBreakevenLock: true,
  onTpHit: true,
  onNewsBlackout: true,
};

export function loadSavedAlertPreferences(): AlertPreferences {
  if (typeof window === 'undefined') return DEFAULT_ALERT_PREFERENCES;
  try {
    const raw = window.localStorage.getItem(ALERT_PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_ALERT_PREFERENCES;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_ALERT_PREFERENCES,
      ...parsed,
    };
  } catch {
    return DEFAULT_ALERT_PREFERENCES;
  }
}

export function saveAlertPreferences(prefs: AlertPreferences): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ALERT_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {}
}

let sharedAudioCtx: AudioContext | null = null;
const firedEventKeys = new Map<string, number>();

type PushToastListener = (toast: InAppPushNotification) => void;
const pushToastListeners = new Set<PushToastListener>();

export function subscribeToPushNotifications(listener: PushToastListener): () => void {
  pushToastListeners.add(listener);
  return () => {
    pushToastListeners.delete(listener);
  };
}

const historyKey='goldx.alerts.v1';
let memory:InAppPushNotification[]=[];
export function readAlertHistory():InAppPushNotification[]{
 try{const rows=JSON.parse(localStorage.getItem(historyKey)||'null');if(Array.isArray(rows))return rows.filter(t=>t&&typeof t.id==='string'&&typeof t.title==='string'&&typeof t.body==='string')}catch{}
 return memory;
}
function broadcastPushToast(toast: InAppPushNotification) {
 memory=[toast,...readAlertHistory()].slice(0,500);
 try{localStorage.setItem(historyKey,JSON.stringify(memory))}catch{}
  for (const listener of pushToastListeners) {
    try {
      listener(toast);
    } catch {}
  }
}

export function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function playToneSequence(
  freqs: number[],
  durationSec: number,
  gapSec: number,
  gainLevel: number,
  type: OscillatorType = 'triangle'
) {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  freqs.forEach((freq, idx) => {
    const start = now + idx * (durationSec + gapSec);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.02, gainLevel * 0.28), start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(start);
    osc.stop(start + durationSec + 0.02);
  });
}

export function playAlertSound(eventType: AlertEventType, volume: number = 0.55): void {
  const clampedVol = Math.max(0.1, Math.min(1.0, volume));
  try {
    switch (eventType) {
      case 'TRIGGERED_LIVE':
        // Crisp institutional ascending triad (C5 -> E5 -> G5)
        playToneSequence([523.25, 659.25, 783.99], 0.11, 0.04, clampedVol, 'triangle');
        break;
      case 'BE_LOCKED':
        // Clean protective double-ping (A5 -> C6)
        playToneSequence([880, 1046.5], 0.08, 0.05, clampedVol * 0.85, 'sine');
        break;
      case 'TP_HIT':
        // Reward harmonic chord (C5 -> G5 -> C6)
        playToneSequence([523.25, 783.99, 1046.5], 0.14, 0.04, clampedVol, 'sine');
        break;
      case 'SL_HIT':
        // Descending alert tone (E4 -> C4)
        playToneSequence([329.63, 261.63], 0.15, 0.05, clampedVol * 0.9, 'triangle');
        break;
      case 'NEWS_BLACKOUT':
        // Attention low pulse (D4 -> A3)
        playToneSequence([293.66, 220.0], 0.16, 0.06, clampedVol, 'sawtooth');
        break;
      case 'SYSTEM_INFO':
        // Soft single confirmation chime (G5)
        playToneSequence([783.99], 0.09, 0.02, clampedVol * 0.65, 'sine');
        break;
    }
  } catch {
    // Browser autoplay policies may block audio prior to first user click
  }
}

export async function requestDesktopNotificationPermission(): Promise<
  'granted' | 'denied' | 'default' | 'unsupported'
> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') return 'granted';
  try {
    const perm = await Notification.requestPermission();
    return perm;
  } catch {
    return 'denied';
  }
}

export function getDesktopNotificationPermission(): 'granted' | 'denied' | 'default' | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

export function triggerTradingAlert(params: {
  dedupeKey: string;
  eventType: AlertEventType;
  title: string;
  body: string;
  prefs: AlertPreferences;
  cooldownMs?: number;
  forcePushToast?: boolean;
}): boolean {
  const {
    dedupeKey,
    eventType,
    title,
    body,
    prefs,
    cooldownMs = 60_000,
    forcePushToast = false,
  } = params;

  const isEventEnabled =
    eventType === 'SYSTEM_INFO' ||
    eventType === 'SL_HIT' ||
    (eventType === 'TRIGGERED_LIVE' && prefs.onSetupTrigger) ||
    (eventType === 'BE_LOCKED' && prefs.onBreakevenLock) ||
    (eventType === 'TP_HIT' && prefs.onTpHit) ||
    (eventType === 'NEWS_BLACKOUT' && prefs.onNewsBlackout);

  if (!isEventEnabled && !forcePushToast) return false;

  const now = Date.now();
  const prevTs = firedEventKeys.get(dedupeKey);
  if (prevTs && now - prevTs < cooldownMs) {
    return false;
  }
  firedEventKeys.set(dedupeKey, now);

  if (firedEventKeys.size > 150) {
    for (const [k, ts] of firedEventKeys.entries()) {
      if (now - ts > 600_000) firedEventKeys.delete(k);
    }
  }

  if (isEventEnabled && prefs.audioEnabled) {
    playAlertSound(eventType, prefs.volume);
  }

  let osDelivered = false;
  if (
    isEventEnabled && prefs.desktopPushEnabled &&
    typeof window !== 'undefined' &&
    'Notification' in window &&
    Notification.permission === 'granted'
  ) {
    try {
      new Notification(title, {
        body,
        tag: dedupeKey,
        silent: prefs.audioEnabled,
      });
      osDelivered = true;
    } catch {
      osDelivered = false;
      if('serviceWorker' in navigator)void navigator.serviceWorker.register('/goldx-notifications.js')
        .then(()=>navigator.serviceWorker.ready).then(reg=>reg.showNotification(title,{body,tag:dedupeKey,silent:prefs.audioEnabled}))
        .catch(()=>console.warn('Desktop delivery unavailable. See Outcomes.'));
    }
  }

  // Always emit a live in-app Push Toast when Push is enabled (guarantees delivery even in sandboxed iframes)
  if (prefs.desktopPushEnabled || forcePushToast) {
    broadcastPushToast({
      id: `${dedupeKey}_${now}`,
      eventType,
      title,
      body,
      timestamp: now,
      osDelivered,
    });
  }

  return true;
}
