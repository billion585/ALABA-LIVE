import {LiveApprovals} from './LiveApprovals';
import {AlertHistory} from './AlertHistory';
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
    <AlertHistory/>
    <LiveApprovals history data={paper?.approvals} offline={offline}/>
    {!fills.length&&<p>No server paper fills recorded. Check Setup research for signals that did not become orders.</p>}
    {fills.map(p=><article key={p.id} className="rounded-xl bg-slate-900 border border-slate-700 p-3 space-y-1">
      <div className="flex flex-wrap gap-3 justify-between"><strong>{p.direction} {p.symbol} · {p.closeReason||p.status}</strong>
      <b className={p.realizedPnL+p.unrealizedPnL>=0?'text-teal-300':'text-rose-300'}>Realized {money(p.realizedPnL)} · Open {money(p.unrealizedPnL)}</b></div>
      <p>{new Date(p.openTime).toISOString()} → {p.closeTime?new Date(p.closeTime).toISOString():'Open'} · {p.initialLots} lots</p>
      <p>Entry {money(p.entryPrice)} · Original SL {money(p.originalStopLoss)} · Final/current SL {money(p.stopLoss)} · {p.closeTime?'Exit':'Mark'} {money(p.currentPrice)}</p>
      <p>TP1 {money(p.tp1)} {p.tp1Hit?'✓':''} · TP2 {money(p.tp2)} {p.tp2Hit?'✓':''} · TP3 {money(p.tp3)} {p.tp3Hit?'✓':''}</p>
      <p>{p.confirmedBy?.join(' + ')||'Legacy paper'} · {p.setupId}</p>
    </article>)}
    <h3>Server setups / active and latest 25</h3>
    {paper?.signals?.map(s=><article key={s.id} className="rounded-xl border border-slate-700 p-3"><b>{s.direction} {s.symbol} / {s.status} / {ids.has(s.id)?"Paper fill linked":"Research"} </b><p>{s.id} / {new Date(s.generatedAt).toISOString()}</p>Entry {money(s.entryPrice)} / SL {money(s.activeStopLossPrice)} / BE trigger {money(s.breakevenTriggerPrice)} / Targets {[s.tp1Price,s.tp2Price,s.tp3Price].map(money).join(" / ")}</article>)}
    {prior.length>0&&<h3>Earlier cloud paper trades · separate from server totals</h3>}
    {prior.map(t=><p key={t.id}>{new Date(t.createdAtMs).toISOString()} · {t.direction} {t.symbol} · {t.closeReason} · {money(t.realizedPnL)}</p>)}
  </div>
}
