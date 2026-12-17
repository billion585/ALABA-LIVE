import React from 'react';
import type {Watch} from '../engine/approvalWatch';
import {pendingCount} from '../services/approvalQueue';
export type ApprovalReport={rows:Watch[];count:number;error:string};
export function LiveApprovals({data,offline,history=false}:{data?:ApprovalReport;offline:boolean;history?:boolean}){
 const items=data?.rows??[],queued=pendingCount();
 const watching=items.filter(w=>w.stage==='Tracking'||w.stage==='Pending');
 const last=items.filter(w=>!watching.includes(w));
 const rows=history?items:[...watching,...last.slice(0,1)];
 return <section className="my-3 rounded-xl border border-cyan-900 bg-slate-950 p-3 text-xs" data-testid={history?'approval-history':'approval-live'}>
 <div className="flex flex-wrap gap-3 items-center"><strong className="text-cyan-300">Engine approvals / {watching.length} active</strong>
 <span>{data?.count??0} recorded</span><a className="ml-auto text-teal-300" href="/api/paper/approvals" download>Download full journal</a></div>
 <p className="my-2 text-slate-400">Observation only · Paper fills have their own ledger. Pending entries expire after 60s. Times are local.</p>
 {(offline||data?.error||queued>0)&&<p className="text-amber-300">{offline?'Service offline · last known data ':''}{data?.error} {queued?queued+' approvals waiting to sync':''}</p>}
 {!rows.length&&<p>No recorded approvals yet.</p>}
 <div className="max-h-96 overflow-auto">{rows.map(w=>{
 const r=w.result,live=w.stage==='Tracking'||w.stage==='Pending',stale=live&&(offline||!w.last||Date.now()-w.last>5000);
 const prices=[r?.entryPrice??w.entry,r?.activeStopLossPrice??w.stop,r?.breakevenTriggerPrice,r?.tp1Price??w.tp1,r?.tp2Price??w.tp2,r?.tp3Price??w.tp3];
 return <article key={w.id} className="border-t border-slate-800 py-3">
 <div className="flex justify-between gap-2 flex-wrap"><strong>{w.engine} / {w.direction} {w.symbol}</strong>
 <span className={stale?'text-amber-300':'text-cyan-200'}>{w.stage} · {stale?'Quote stale':w.note}</span></div>
 <p className="text-slate-400 my-1 break-all">{new Date(w.at).toLocaleString()} · {w.fingerprint} · {w.provider}</p>
 <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">{['Entry','SL','BE trigger','TP1','TP2',w.tp3?'TP3':'TP3 projected'].map((label,i)=><div key={label} className={[!!r,false,r?.breakevenLocked,r?.tp1Hit,r?.tp2Hit,r?.tp3Hit][i]?'text-teal-300':'text-slate-400'}>{label}<br/>{prices[i]?.toFixed(2)??'—'}</div>)}</div>
 {r&&<progress className="w-full mt-2 accent-teal-400" max={1} value={Math.min(1,Math.max(0,(r.lastTrackedPrice-r.entryPrice)/(r.tp3Price-r.entryPrice)))}/>}
 <p className="mt-1">{r?.resolvedAt?'Exit':stale?'Last mark':'Mark'} {(r?.exitPrice??w.mark)?.toFixed(2)??'—'} · {w.last?new Date(w.last).toLocaleTimeString():'No tick yet'} {r&&' / '+r.realizedR.toFixed(2)+'R gross'} {r?.truncated&&' / Incomplete quote path'}</p>
 </article>})}</div></section>
}
