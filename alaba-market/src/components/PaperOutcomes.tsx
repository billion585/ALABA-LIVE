import React from 'react';
import type {Report} from './PaperDesk';
import type {TradeJournalEntry} from '../types/trading';
const money=(v:number)=>'$'+v.toFixed(2);
export function PaperOutcomes({paper,offline,history}:{paper:Report|null;offline:boolean;history:TradeJournalEntry[]}){
  const fills=[...(paper?.positions??[]),...(paper?.closedTrades??[])];
  const ids=new Set(fills.map(p=>p.setupId));
  const prior=history.filter(t=>t.executionMode==='PAPER'&&!ids.has(t.setupId));
  return <div className="p-4 overflow-auto space-y-3 text-xs text-slate-300" data-testid="paper-outcomes">
    <p className="text-teal-300">{offline||!paper?'Server unavailable · last known positions':paper.reason}</p>
    <p>{paper?.positions.length??0} open · {paper?.total??0} closed · {paper?.wins??0} profitable · Closed P&amp;L {paper?money(paper.net):'—'}</p>
    {!fills.length&&<p>No server paper fills recorded. Check Setup research for signals that did not become orders.</p>}
    {fills.map(p=><article key={p.id} className="rounded-xl bg-slate-900 border border-slate-700 p-3 space-y-1">
      <div className="flex flex-wrap gap-3 justify-between"><strong>{p.direction} {p.symbol} · {p.closeReason||p.status}</strong>
      <b className={p.realizedPnL+p.unrealizedPnL>=0?'text-teal-300':'text-rose-300'}>Realized {money(p.realizedPnL)} · Open {money(p.unrealizedPnL)}</b></div>
      <p>{new Date(p.openTime).toISOString()} → {p.closeTime?new Date(p.closeTime).toISOString():'Open'} · {p.initialLots} lots</p>
      <p>Entry {money(p.entryPrice)} · Original SL {money(p.originalStopLoss)} · Final/current SL {money(p.stopLoss)} · {p.closeTime?'Exit':'Mark'} {money(p.currentPrice)}</p>
      <p>TP1 {money(p.tp1)} {p.tp1Hit?'✓':''} · TP2 {money(p.tp2)} {p.tp2Hit?'✓':''} · TP3 {money(p.tp3)} {p.tp3Hit?'✓':''}</p>
      <p>{p.confirmedBy?.join(' + ')||'Legacy paper'} · {p.setupId}</p>
    </article>)}
    {prior.length>0&&<h3>Earlier cloud paper trades · separate from server totals</h3>}
    {prior.map(t=><p key={t.id}>{new Date(t.createdAtMs).toISOString()} · {t.direction} {t.symbol} · {t.closeReason} · {money(t.realizedPnL)}</p>)}
  </div>
}
