/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * AUTOMATED ECONOMIC NEWS BLACKOUT CALENDAR CLIENT SERVICE
 */

import { EconomicCalendarEvent, EconomicCalendarState } from '../types/trading';

const BLACKOUT_WINDOW_MS = 15 * 60 * 1000; // +-15 minutes around High-Impact USD releases

export function evaluateCalendarBlackoutWindow(
  events: EconomicCalendarEvent[],
  autoBlackoutEnabled: boolean,
  source: string,
  lastFetchedAt: number,
  status: EconomicCalendarState['status']
): EconomicCalendarState {
  const now = Date.now();
  if (!Number.isFinite(lastFetchedAt) || lastFetchedAt > now || now-lastFetchedAt >= 900000) status='UNAVAILABLE';
  const highImpactUsd = events
    .filter((e) => e.impact === 'High' && e.country === 'USD')
    .sort((a, b) => a.timestampMs - b.timestampMs);

  let activeBlackoutEvent: EconomicCalendarEvent | null = null;
  let nextHighImpactEvent: EconomicCalendarEvent | null = null;

  for (const ev of highImpactUsd) {
    const delta = ev.timestampMs - now;
    if (Math.abs(delta) <= BLACKOUT_WINDOW_MS) {
      activeBlackoutEvent ??= ev;
      continue;
    }
    if (delta > 0 && !nextHighImpactEvent) {
      nextHighImpactEvent = ev;
    }
  }

  const upcomingEvents = highImpactUsd
    .filter((ev) => ev.timestampMs >= now - BLACKOUT_WINDOW_MS)
    .slice(0, 8);

  const minutesUntilNext = nextHighImpactEvent
    ? Math.max(0, Math.round((nextHighImpactEvent.timestampMs - now) / 60000))
    : null;

  return {
    autoBlackoutEnabled,
    isBlackoutActive: Boolean(autoBlackoutEnabled && activeBlackoutEvent),
    activeBlackoutEvent,
    nextHighImpactEvent,
    minutesUntilNext,
    upcomingEvents,
    lastFetchedAt,
    source,
    status,
  };
}

export async function fetchEconomicCalendarState(
  autoBlackoutEnabled: boolean
): Promise<EconomicCalendarState> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8500);
    const res = await fetch('/api/economic-calendar', { signal: controller.signal });
    clearTimeout(timer);

    if (res.ok) {
      const data = await res.json();
      const events: EconomicCalendarEvent[] = Array.isArray(data.events) ? data.events : [];
      if (!events.length || !events.every(e=>Number.isFinite(e.timestampMs))) throw Error();
      return evaluateCalendarBlackoutWindow(
        events,
        autoBlackoutEnabled,
        data.source || 'ForexFactory Live USD Calendar',
        data.fetchedAt,
        'LIVE'
      );
    }
  } catch {
    // Fall through to honest unavailable state
  }

  return {
    autoBlackoutEnabled,
    isBlackoutActive: false,
    activeBlackoutEvent: null,
    nextHighImpactEvent: null,
    minutesUntilNext: null,
    upcomingEvents: [],
    lastFetchedAt: Date.now(),
    source: 'Calendar Feed Reconnecting',
    status: 'UNAVAILABLE',
  };
}
