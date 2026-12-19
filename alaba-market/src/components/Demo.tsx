import React,{useEffect,useState} from 'react';
import type {Report} from './PaperDesk';
export type Desk={storage?:string;reportIssue?:string;daily?:Array<{date:string;brokerExits:number;booked:number;notifications:number;n:number;wins:number;gaps:number;net:number;engines:Array<{engine:string;approvals:number;closed:number;score:number}>}>;active:boolean;ready:boolean;paused:boolean;muted:boolean;error:string;
 stats:null|{minimum:number;step:number;brokerIssue?:string;equity:number;balance:number;free:number;margin:number;profit:number;leverage:number;currency:string;
 positions:null|Array<{side:string;volume:number;entry:number;sl:number;tp:number;profit:number;own:boolean}>};
 orders:{broker?:{net:number;swap:number;fill:number;exit?:number;commission:number;slippage:number;protection?:string};id:string;at:number;status:string;ticket?:string;price?:number}[];
 events:{title:string;body:string;at:number;status:string;tries:number;key:string}[]};
async function update(body:object){
 const r=await fetch('/api/paper/desk',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 if(!r.ok)throw Error();
}
export function Demo({d,offline,alerts}:{d:Report;offline:boolean;alerts:boolean}){
 const [error,set]=useState('');
 const desk=d.desk,s=offline?null:desk?.stats;
 useEffect(()=>{
   if(!desk?.active||!alerts)return;
   function pulse(){if(document.visibilityState==='visible')void update({tab:true}).catch(()=>{})}
   pulse();const timer=setInterval(pulse,2500);return()=>clearInterval(timer);
 },[desk?.active,alerts]);
 if(!desk?.active)return null;
 async function change(body:object){try{await update(body);set('')}catch{set('Update failed. Check the server before continuing.')}}
 const label=offline?'Offline':desk.error|| (desk.paused?'Demo paused':!d.enabled?'Entries paused':!s?'Account unverified':s.positions?.length?'Position open':!desk.ready?'MT5 checks pending':'Armed / gated');
 return <section className="gx-panel" aria-label="GOLDX demo terminal">
 <div className="gx-line"><strong>GOLDX / MT5 DEMO</strong><b className="text-teal-200">{label}</b>
 <button disabled={offline} onClick={()=>change({paused:!desk.paused})}>{desk.paused?'Arm demo':'Pause demo'}</button>
 <button onClick={()=>change({muted:!desk.muted})}>{desk.muted?'Enable Windows alerts':'Mute Windows alerts'}</button></div>
 <div className="gx-cards">{['Equity','Balance','Floating P&L','Free margin','Used margin','Leverage'].map((name,i)=>
 <div className="rounded-lg bg-slate-950/60 p-2" key={name}><small>{name}</small><div className={'font-bold text-base '+(i===0?'text-amber-300':'text-white')}>{s?(i===5?'1:'+s.leverage:[s.equity,s.balance,s.profit,s.free,s.margin][i].toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})+' '+s.currency):'--'}</div></div>)}</div>
 {s&&<p>Minimum {s.minimum} / step {s.step} lot / full TP1 / entry protection +1R / trailing +1.25R {s.brokerIssue}</p>}
 {s?.positions?.map((p,i)=><p key={i}>{p.own?'GOLDX':'External'} {p.side} {p.volume} @ {p.entry} / SL {p.sl} / TP {p.tp} / P&amp;L {p.profit}</p>)}
 <div className="gx-line"><b>{offline?'Check service':d.reason}</b><span>Demo cap 0.01 lot / broker SL + TP1 / pause stops new entries</span></div>
 {error&&<p role="alert">{error}</p>}
 <details><summary className="cursor-pointer py-2">Daily reports / WAT / {desk.storage} {desk.reportIssue}</summary>
 {desk.daily?.map(r=><div key={r.date} className="py-2"><b>{r.date}</b> / {r.notifications} alerts / {r.brokerExits} broker exits / net {r.booked} {s?.currency}
 <p>Research TP1 {r.wins}/{r.n} / {r.net}R / {r.gaps} incomplete</p>
 {r.engines.map(e=><p key={e.engine}>{e.engine} / {e.approvals} approvals / {e.closed} closed observations / {e.score}R</p>)}</div>)}</details>
 <details><summary className="cursor-pointer py-2">Activity / {desk.orders[0]?.status||'No demo orders'} / {desk.events[0]?.title||'No alerts'}</summary>
 {desk.orders.map(o=><p key={o.id}>{new Date(o.at).toLocaleString()} / {o.status} {o.ticket} {o.price} / {o.id} {o.broker&&<span> / Fill {o.broker.fill} / slip {o.broker.slippage} / fees {o.broker.commission} / swap {o.broker.swap} / exit {o.broker.exit??'open'} / booked net {o.broker.net} {o.broker.protection}</span>}</p>)}
 {desk.events.map(e=><p key={e.key}>{new Date(e.at).toLocaleString()} / {e.title} / {e.body} / {e.status} ({e.tries})</p>)}</details>
 </section>
}
