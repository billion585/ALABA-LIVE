/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * LIVE PUSH NOTIFICATION TOAST STACK
 * Renders instant institutional push alerts for Grade-A triggers, TP hits,
 * Breakeven locks, SL hits, and USD News Blackouts (works in both OS desktop & iframe previews).
 */

import React from 'react';
import {
  AlertOctagon,
  Bell,
  CheckCircle2,
  ShieldAlert,
  ShieldCheck,
  X,
  Zap,
} from 'lucide-react';
import { InAppPushNotification } from '../types/trading';

interface PushToastStackProps {
  toasts: InAppPushNotification[];
  onDismiss: (id: string) => void;
  onOpenOutcomes?: () => void;
}

export const PushToastStack: React.FC<PushToastStackProps> = ({
  toasts,
  onDismiss,
  onOpenOutcomes,
}) => {
  if (toasts.length === 0) return null;

  const getStyle = (eventType: InAppPushNotification['eventType']) => {
    switch (eventType) {
      case 'TRIGGERED_LIVE':
        return {
          wrap: 'bg-slate-900/95 border-amber-500/70 shadow-amber-500/10',
          icon: <Zap className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />,
          badge: 'text-amber-300',
        };
      case 'TP_HIT':
        return {
          wrap: 'bg-emerald-950/95 border-emerald-500/70 shadow-emerald-500/10',
          icon: <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />,
          badge: 'text-emerald-300',
        };
      case 'BE_LOCKED':
        return {
          wrap: 'bg-cyan-950/95 border-cyan-500/70 shadow-cyan-500/10',
          icon: <ShieldCheck className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />,
          badge: 'text-cyan-300',
        };
      case 'SL_HIT':
        return {
          wrap: 'bg-rose-950/95 border-rose-500/70 shadow-rose-500/10',
          icon: <AlertOctagon className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />,
          badge: 'text-rose-300',
        };
      case 'NEWS_BLACKOUT':
        return {
          wrap: 'bg-rose-950/95 border-amber-500/70 shadow-rose-500/10',
          icon: <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />,
          badge: 'text-amber-300',
        };
      default:
        return {
          wrap: 'bg-slate-900/95 border-cyan-700/70 shadow-cyan-500/10',
          icon: <Bell className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />,
          badge: 'text-cyan-300',
        };
    }
  };

  return (
    <div className="fixed top-4 right-4 z-50 flex flex-col gap-2.5 w-80 sm:w-96 max-w-[calc(100vw-2rem)] pointer-events-none">
      {toasts.map((t) => {
        const style = getStyle(t.eventType);
        return (
          <div
            key={t.id}
            className={`pointer-events-auto rounded-lg border p-3.5 shadow-xl backdrop-blur-md transition-all ${style.wrap}`}
          >
            <div className="flex items-start gap-2.5">
              {style.icon}
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-xs font-bold truncate ${style.badge}`}>{t.title}</span>
                  <button
                    onClick={() => onDismiss(t.id)}
                    className="text-slate-400 hover:text-white p-0.5 shrink-0"
                    title="Dismiss notification"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-[11px] text-slate-200 mt-1 leading-snug">{t.body}</p>
                <div className="mt-2 flex items-center justify-between text-[10px] font-mono text-slate-400">
                  <span>
                    {new Date(t.timestamp).toLocaleTimeString()} ·{' '}
                    {t.osDelivered ? 'Browser OS + Live Push' : 'Live In-App Push'}
                  </span>
                  {onOpenOutcomes && t.eventType !== 'SYSTEM_INFO' && (
                    <button
                      onClick={() => {
                        onOpenOutcomes();
                        onDismiss(t.id);
                      }}
                      className="text-amber-300 hover:text-amber-200 font-sans font-semibold underline"
                    >
                      View Outcome Ledger
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};
