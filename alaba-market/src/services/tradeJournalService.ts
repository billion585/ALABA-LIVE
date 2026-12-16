import {spot} from '../engine/archive';
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * PERSISTENT TRADE JOURNAL & SESSION ANALYTICS SERVICE (FIRESTORE)
 */

import { signInWithPopup, signOut, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import {
  DailySessionQuotaRecord,
  JournalAnalyticsSummary,
  Position,
  SessionAttributionMetric,
  TradeJournalEntry,
  TradingSessionName,
} from '../types/trading';

export function getTradingSessionName(timestampMs: number = Date.now()): TradingSessionName {
  const utcHour = new Date(timestampMs).getUTCHours();
  if (utcHour >= 12 && utcHour < 16) return 'OVERLAP'; // London + New York peak liquidity
  if (utcHour >= 7 && utcHour < 12) return 'LONDON';
  if (utcHour >= 16 && utcHour < 21) return 'NEW_YORK';
  return 'ASIAN';
}

export function getTodayDateKey(): string {
  const d = new Date();
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export async function signInTraderWithGoogle(): Promise<User> {
  try{return (await signInWithPopup(auth,googleProvider)).user}
  catch(error){
    if((error as {code?:string}).code==='auth/unauthorized-domain')
      throw Error('Authorize '+location.hostname+' under Firebase Authentication > Settings > Authorized domains, then retry.');
    throw error;
  }
}

export async function signOutTrader(): Promise<void> {
  await signOut(auth);
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned.length > 0 ? cleaned : `trade_${Date.now()}`;
}

function clampNum(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return Math.max(min, Math.min(max, 0));
  return Number(Math.max(min, Math.min(max, val)).toFixed(4));
}

export async function persistClosedTradeToJournal(params: {
  userId: string;
  position: Position;
  symbol: string;
  spreadAtEntry: number;
  entrySlippage?: number;
  exitSlippage?: number;
  executionMode?: 'PAPER' | 'WEBHOOK_BRIDGE';
}): Promise<void> {
  const { userId, position, symbol, spreadAtEntry } = params;
  const tradeId = sanitizeId(`TRD_${position.id}_${position.closeTime || Date.now()}`);
  const path = `users/${userId}/trades/${tradeId}`;

  const riskDist = Math.max(0.25, Math.abs(position.entryPrice - position.originalStopLoss));
  const riskUsd = Math.max(1, riskDist * position.initialLots * (position.contractAtEntry??100));
  const rMultiple = clampNum(position.realizedPnL / riskUsd, -50, 100);

  const setupId = (String(position.setupId || position.id || 'SETUP').trim() || 'SETUP').slice(0, 128);
  const safeSymbol = (String(symbol || 'OANDA:XAUUSD').trim() || 'OANDA:XAUUSD').slice(0, 32);
  const safeCloseReason = (String(position.closeReason || position.status || 'CLOSED').trim() || 'CLOSED').slice(0, 64);

  const payload = {
    userId: sanitizeId(userId),
    setupId,
    symbol: safeSymbol,
    direction: position.direction === 'SELL' ? 'SELL' : 'BUY',
    entryPrice: clampNum(position.entryPrice, 1, 99999),
    exitPrice: clampNum(position.currentPrice || position.entryPrice, 1, 99999),
    stopLoss: clampNum(position.stopLoss, 1, 99999),
    tp1: clampNum(position.tp1, 1, 99999),
    tp2: clampNum(position.tp2, 1, 99999),
    lots: clampNum(position.initialLots, 0.01, 50),
    entrySlippage: clampNum(params.entrySlippage ?? 0, -50, 50),
    exitSlippage: clampNum(params.exitSlippage ?? 0, -50, 50),
    spreadAtEntry: clampNum(spreadAtEntry, 0, 20),
    realizedPnL: clampNum(position.realizedPnL, -1000000, 1000000),
    rMultiple,
    tp1Hit: Boolean(position.tp1Hit),
    tp2Hit: Boolean(position.tp2Hit),
    closeReason: safeCloseReason,
    session: getTradingSessionName(position.openTime || Date.now()),
    executionMode: params.executionMode === 'WEBHOOK_BRIDGE' ? 'WEBHOOK_BRIDGE' : 'PAPER',
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', userId, 'trades', tradeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteJournalTrade(userId: string, tradeId: string): Promise<void> {
  const path = `users/${userId}/trades/${tradeId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'trades', tradeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncDailyQuotaToCloud(params: {
  userId: string;
  dateKey: string;
  approvedCount: number;
  tradesExecuted: number;
  totalPnL: number;
}): Promise<void> {
  const { userId, dateKey } = params;
  const safeDateKey = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(dateKey) ? dateKey : getTodayDateKey();
  const path = `users/${userId}/dailyQuotas/${safeDateKey}`;
  const payload = {
    userId: sanitizeId(userId),
    dateKey: safeDateKey,
    approvedCount: Math.max(0, Math.min(20, Math.round(params.approvedCount))),
    tradesExecuted: Math.max(0, Math.min(500, Math.round(params.tradesExecuted))),
    totalPnL: clampNum(params.totalPnL, -1000000, 1000000),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', userId, 'dailyQuotas', safeDateKey), payload, { merge: false });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeToTradeJournal(
  userId: string,
  onData: (entries: TradeJournalEntry[]) => void,
  onError?: (err: Error) => void,
  confirm?: (synced:boolean)=>void
): () => void {
  const path = `users/${userId}/trades`;
  const q = query(
    collection(db, 'users', userId, 'trades'),
    orderBy('createdAt', 'desc'),
    limit(200)
  );

  return onSnapshot(
    q, {includeMetadataChanges:true},
    (snapshot) => {
      confirm?.(!snapshot.metadata.fromCache&&!snapshot.metadata.hasPendingWrites);
      const rows: TradeJournalEntry[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        const createdAtMs =
          d.createdAt && typeof d.createdAt.toMillis === 'function'
            ? d.createdAt.toMillis()
            : Date.now();
        return {
          id: docSnap.id,
          userId: String(d.userId || userId),
          setupId: String(d.setupId || ''),
          symbol: String(d.symbol || ''),
          direction: d.direction === 'SELL' ? 'SELL' : 'BUY',
          entryPrice: Number(d.entryPrice || 0),
          exitPrice: Number(d.exitPrice || 0),
          stopLoss: Number(d.stopLoss || 0),
          tp1: Number(d.tp1 || 0),
          tp2: Number(d.tp2 || 0),
          lots: Number(d.lots || 0),
          entrySlippage: Number(d.entrySlippage || 0),
          exitSlippage: Number(d.exitSlippage || 0),
          spreadAtEntry: Number(d.spreadAtEntry || 0),
          realizedPnL: Number(d.realizedPnL || 0),
          rMultiple: Number(d.rMultiple || 0),
          tp1Hit: Boolean(d.tp1Hit),
          tp2Hit: Boolean(d.tp2Hit),
          closeReason: String(d.closeReason || 'CLOSED'),
          session: (['ASIAN', 'LONDON', 'NEW_YORK', 'OVERLAP'].includes(d.session)
            ? d.session
            : 'LONDON') as TradingSessionName,
          executionMode: d.executionMode === 'WEBHOOK_BRIDGE' ? 'WEBHOOK_BRIDGE' : 'PAPER',
          createdAtMs,
        };
      });
      onData(rows.filter(r=>spot(r.symbol)));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeToDailyQuota(
  userId: string,
  dateKey: string,
  onData: (quota: DailySessionQuotaRecord | null) => void,
  onError?: (err: Error) => void,
  confirm?: (synced:boolean)=>void
): () => void {
  const path = `users/${userId}/dailyQuotas/${dateKey}`;
  return onSnapshot(
    doc(db, 'users', userId, 'dailyQuotas', dateKey),
    {includeMetadataChanges:true},
    (snap) => {
      confirm?.(!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites);
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const d = snap.data();
      onData({
        userId: String(d.userId || userId),
        dateKey: String(d.dateKey || dateKey),
        approvedCount: Number(d.approvedCount || 0),
        tradesExecuted: Number(d.tradesExecuted || 0),
        totalPnL: Number(d.totalPnL || 0),
        updatedAtMs:
          d.updatedAt && typeof d.updatedAt.toMillis === 'function'
            ? d.updatedAt.toMillis()
            : Date.now(),
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function computeJournalAnalytics(entries: TradeJournalEntry[]): JournalAnalyticsSummary {
  const totalTrades = entries.length;
  const sessions: TradingSessionName[] = ['ASIAN', 'LONDON', 'OVERLAP', 'NEW_YORK'];

  if (totalTrades === 0) {
    return {
      totalTrades: 0,
      wins: 0,
      losses: 0,
      winRatePct: 0,
      netPnL: 0,
      profitFactor: 0,
      expectancyR: 0,
      expectancyUsd: 0,
      tp1HitRatePct: 0,
      tp2HitRatePct: 0,
      avgEntrySlippage: 0,
      avgExitSlippage: 0,
      avgSpreadAtEntry: 0,
      bySession: sessions.map((session) => ({
        session,
        trades: 0,
        wins: 0,
        winRatePct: 0,
        netPnL: 0,
        avgR: 0,
        tp1HitRatePct: 0,
      })),
    };
  }

  let wins = 0;
  let losses = 0;
  let grossProfit = 0;
  let grossLoss = 0;
  let totalR = 0;
  let tp1Hits = 0;
  let tp2Hits = 0;
  let totalEntrySlip = 0;
  let totalExitSlip = 0;
  let totalSpread = 0;

  for (const e of entries) {
    if (e.realizedPnL >= 0) {
      wins++;
      grossProfit += e.realizedPnL;
    } else {
      losses++;
      grossLoss += Math.abs(e.realizedPnL);
    }
    totalR += e.rMultiple;
    if (e.tp1Hit) tp1Hits++;
    if (e.tp2Hit) tp2Hits++;
    totalEntrySlip += e.entrySlippage;
    totalExitSlip += e.exitSlippage;
    totalSpread += e.spreadAtEntry;
  }

  const netPnL = Number((grossProfit - grossLoss).toFixed(2));
  const profitFactor = grossLoss > 0 ? Number((grossProfit / grossLoss).toFixed(2)) : grossProfit > 0 ? 9.99 : 0;

  const bySession: SessionAttributionMetric[] = sessions.map((session) => {
    const subset = entries.filter((e) => e.session === session);
    const sWins = subset.filter((e) => e.realizedPnL >= 0).length;
    const sTp1 = subset.filter((e) => e.tp1Hit).length;
    const sNet = subset.reduce((acc, e) => acc + e.realizedPnL, 0);
    const sR = subset.reduce((acc, e) => acc + e.rMultiple, 0);
    return {
      session,
      trades: subset.length,
      wins: sWins,
      winRatePct: subset.length > 0 ? Number(((sWins / subset.length) * 100).toFixed(1)) : 0,
      netPnL: Number(sNet.toFixed(2)),
      avgR: subset.length > 0 ? Number((sR / subset.length).toFixed(2)) : 0,
      tp1HitRatePct: subset.length > 0 ? Number(((sTp1 / subset.length) * 100).toFixed(1)) : 0,
    };
  });

  return {
    totalTrades,
    wins,
    losses,
    winRatePct: Number(((wins / totalTrades) * 100).toFixed(1)),
    netPnL,
    profitFactor,
    expectancyR: Number((totalR / totalTrades).toFixed(2)),
    expectancyUsd: Number((netPnL / totalTrades).toFixed(2)),
    tp1HitRatePct: Number(((tp1Hits / totalTrades) * 100).toFixed(1)),
    tp2HitRatePct: Number(((tp2Hits / totalTrades) * 100).toFixed(1)),
    avgEntrySlippage: Number((totalEntrySlip / totalTrades).toFixed(2)),
    avgExitSlippage: Number((totalExitSlip / totalTrades).toFixed(2)),
    avgSpreadAtEntry: Number((totalSpread / totalTrades).toFixed(2)),
    bySession,
  };
}
