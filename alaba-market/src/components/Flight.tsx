import {usable} from '../engine/evidence';
import React,{useEffect,useState} from 'react';
import type {Report} from './PaperDesk';
import type {Position} from '../types/trading';
import {available,goldPause} from '../engine/feedRouter';
import {rankings,walk} from '../engine/flight';
import {receipts} from '../services/delivery';
import {AuditCheck} from './AuditCheck';
export type Ops={ready:boolean;next:number;checked:number;aiCheck:Record<string,string>;attempts:Record<string,{at:number;ok:boolean}>;study:ReturnType<typeof walk>};
type Health={terminal:{demo:boolean;symbol:string;state:string;permissions:boolean;exness:boolean;lastFault?:string;restarts:number};scannerStatus:string;swissStatus:string;scannerRetryAt:number};
const clock=(t:number)=>new Date(t).toLocaleTimeString('en-GB',{timeZone:'Africa/Lagos'})+' WAT';
const tabs=['Telemetry','Performance','Replay','Alerts'];
function Replay(){
 const [rows,set]=useState<Position[]>([]),[error,fail]=useState(false),[id,pick]=useState(''),[i,seek]=useState(0);
 useEffect(()=>{const c=new AbortController();fetch('/api/paper/replay',{signal:c.signal,cache:'no-store'}).then(r=>r.json()).then(a=>{if(!Array.isArray(a))throw Error();set(a)}).catch(()=>fail(true));return()=>c.abort()},[]);
 const p=rows.find(r=>r.id===id)||rows[0];
 if(!p)return <p>{error?'Replay archive unavailable':'No paper trades to replay'}</p>;
 const marks=p.review?.marks||[],m=marks[i];
 return <><select className="bg-slate-900 max-w-full p-2" aria-label="Paper trade" value={p.id} onChange={e=>{pick(e.target.value);seek(0)}}>{rows.map(r=><option key={r.id} value={r.id}>{new Date(r.openTime).toLocaleString()} / {r.direction} / {r.status}</option>)}</select>
 <p>{p.setupId} / approvals {p.review?.links?.join(", ")||"unlinked"} / {p.confirmedBy?.join(' + ')} / {p.closeReason||p.status} / realized USD {p.realizedPnL.toFixed(2)}</p>
 <p>Entry {p.entryPrice} / initial SL {p.originalStopLoss} / targets {p.tp1}, {p.tp2}, {p.tp3}</p>
 {m?<><input className="w-full accent-cyan-300" aria-label="Replay tick" type="range" value={i} min={0} max={marks.length-1} onChange={e=>seek(+e.target.value)}/>
 <div>Desktop events {receipts().filter(r=>r.key.startsWith("Paper/"+p.id+"/")).map(r=>r.key.split("/").at(-1)+" "+r.state).join(", ")||"none recorded"}</div>{clock(m[0])} / bid {m[1]} / ask {m[2]} / prior stop {m[3]} / sample {i+1} of {marks.length}
 {i>0&&m[0]-marks[i-1][0]>5000?' / observation gap':''}<p>Snapshot at tab open. Includes entry and up to 1,799 subsequent marks.</p></>:<p>No recorded tick path for this trade.</p>}</>
}
export function Flight({d,offline}:{d:Report;offline:boolean}){
 const [tab,select]=useState(0),[h,set]=useState<Health>();
 useEffect(()=>{let on=true;async function refresh(){try{const r=await fetch('/api/health',{cache:'no-store',signal:AbortSignal.timeout(4500)});if(!r.ok)throw Error();const data=await r.json();if(on)set(data)}catch{if(on)set(undefined)}}
 void refresh();const timer=setInterval(refresh,6000);return()=>{on=false;clearInterval(timer)}},[]);
 const now=Date.now(),o=d.ops,t=h?.terminal,q=d.quote;
 const fresh=!offline&&!!q&&usable(q,now),spread=fresh&&q.spread<=d.risk.maxAllowedSpreadUSD;
 const books=Object.values(d.books??{}).filter(b=>!offline&&available(b,now));
 const pause=t?.exness?goldPause(now):'';
 const next=o&&o.next>now?clock(o.next):'Check gates';
 const cal=d.calibration,hist=cal?.history;
 const study=o?.study,logs=receipts();
 const cards=[['Market',books.length?'Ticks active':pause?'Break expected':'Unknown',books.length>0],
 ['Verified prices',fresh?books.length+' feeds':'Waiting',fresh],['Spread',fresh?q.spread.toFixed(2)+' / '+d.risk.maxAllowedSpreadUSD:'Unknown',spread],
 ['Analysis',fresh&&d.evaluated?'Evaluated':spread&&d.minutes>=25?'M1 ready':Math.min(25,d.minutes)+'/25 M1',spread&&d.minutes>=25],
 ['Trading permitted',offline?'Offline':d.positions.length?'In position':!d.enabled?'Paused':d.evaluated?'No / filtering':'No / blocked',!offline&&d.positions.length>0],
 ['Earliest review',offline?'Unknown':next,false]];
 return <section className="my-3 rounded-2xl border border-cyan-800 bg-gradient-to-br from-indigo-950 via-slate-950 to-cyan-950 p-4 text-xs text-slate-300 shadow-lg shadow-cyan-950/40">
 <div className="flex justify-between flex-wrap gap-2 mb-3"><b className="text-cyan-200 tracking-[.22em]">GOLDX / MISSION CONTROL</b><span>{offline?'OFFLINE':o?.ready?'SYSTEM READY':'CHECK SYSTEM'} / {d.desk?.active?"MT5 DEMO + PAPER":"PAPER ONLY"}</span></div>
 <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2">{cards.map(([k,v,ok])=><div key={String(k)} className={'rounded-lg border-l-2 bg-black/30 p-3 '+(ok?'border-teal-300':'border-amber-400')}><span>{k}</span><div className="font-mono text-white mt-1">{v}</div></div>)}</div>
 <p className="py-3 text-amber-200" aria-live="polite">{offline?'Paper heartbeat unavailable':d.reason} {pause}</p>
 <div className="flex flex-wrap gap-2">{tabs.map((name,i)=><button key={name} aria-pressed={tab===i} onClick={()=>select(i)} className={'rounded-full px-3 py-2 transition hover:ring-1 hover:ring-cyan-300 '+(tab===i?'bg-cyan-300 text-slate-950':'bg-slate-800')}>{name}</button>)}</div>
 <div className="mt-3 leading-6 break-words">
 {tab===0&&<><p>Ticks indicate activity. Paper entries require continuous candles, agreeing feeds, calendar clearance, risk limits and a qualified signal. Times are conditional.</p>
 <p>TradingView {h?.scannerStatus||'unknown'} {h&&h.scannerRetryAt>now?'retry '+clock(h.scannerRetryAt):''} / Swissquote {h?.swissStatus||'unknown'}</p>
 <p>MT5 {t?.state} {t?.symbol} / {t?.state==='Receiving'&&fresh&&books.some(b=>b.symbol==='MT5:XAUUSD')?t.demo?'Demo / '+(t.permissions?'permissions present':'permissions restricted'):'Demo unverified':'Awaiting verification'} / {d.desk?.active?"demo gateway":"read only"} / reader restarts {t?.restarts??'-'} {t?.lastFault}</p>
 <p>AI preference {d.audit?.provider} / {d.audit?.model}</p>
 {o?.checked?<p>Last test {clock(o.checked)} / {Object.entries(o.aiCheck).map(([k,v])=>k+' '+v).join(' / ')}</p>:null}
 {Object.entries(o?.attempts??{}).map(([k,v])=><div key={k}>{k} audit {clock(v.at)} / {v.ok?'answered':'failed, local rules active'}</div>)}
 <AuditCheck/></>}
 {tab===1&&<><p>Forward observations / {cal?.summary.trials??0} sampled minutes / {(cal?.pending??0)-(cal?.backlog??0)} tracking / {cal?.backlog??0} awaiting tick history / {cal?.summary.n??0} independent results / {cal?.summary.gaps??0} gaps. {cal?.issue}</p>
 <p>Broker tick archive {cal?.ticks.lastTick?clock(cal.ticks.lastTick):'pending'} / {cal?.review.recovered} paths recovered {cal?.ticks.warning}</p>
 <p>{Object.entries(cal?.review.loss??{}).map(([k,n])=>k+' '+n).join(' / ')}</p>
 <details><summary>Paper threshold comparison / no changes to live rules</summary>
 {cal?.review.comparison.map(r=><p key={r.min}>Score at least {Math.round(r.min*100)} / TP1 {r.wins} of {r.n} / {r.net}R</p>)}
 {cal?.summary.buckets.map(b=><p key={b.label}>{b.label} / later hits {b.later.wins} of {b.later.n} / {b.calibrated==null?'learning':Math.round(b.rate*100)+'% estimated'}</p>)}</details>
 {cal?.latest.map(r=><div key={r.at}>{clock(r.at)} / {(r.score*100).toFixed(1)} points / {r.reason} / {r.outcome||'Tracking'} {['TP','SL','Timeout'].includes(r.outcome)?r.net.toFixed(2)+'R':''}</div>)}
 {hist&&<details open><summary className="cursor-pointer text-cyan-200">MT5 replay / {hist.count.toLocaleString()} ticks / {hist.evaluations} scans / {new Date(hist.at).toLocaleString()}</summary>
 <p>Research only. Single broker, first eligible tick per minute, no historical news or second feed. Net R uses estimated costs. Stops, TP1 and 30-minute exits use executable quotes. Overlaps and missing paths are excluded.</p>
 {hist.profiles.map((p:any)=><div key={p.engine} className="border-b border-slate-700">{p.engine} / {p.trials} candidates / {p.wins} TP1 of {p.n} independent trials / {p.net}R</div>)}
 <p>Decision score calibration / first two thirds train, final third test. The raw score is not a win probability.</p>
 {hist.profiles[0].buckets.map((b:any)=><div key={b.label}>{b.label} points / train {b.fit.wins} of {b.fit.n} / later TP1 {b.later.wins} of {b.later.n} / {b.calibrated==null?'insufficient observations':'estimated '+(100*b.rate).toFixed(1)+'% / Brier error '+b.raw.toFixed(3)+' to '+b.calibrated.toFixed(3)}</div>)}
 <p>Decision replay includes rejected candidates. Market proposals must be near the quoted price. Limit retests filled {hist.limitStats?.filled??0} of {hist.limitStats?.proposed??0} within 60 seconds. Replay never authorizes an order.</p>
 {hist.reasons.map(([name,n]:[string,number])=><div key={name}>{n} / {name}</div>)}</details>}
 <p>Paper P&amp;L by confirming engine. Shared trades count once per engine. Totals overlap.</p>
 {rankings(d.closedTrades).map(r=><div key={r.name} className={r.net<0?'text-rose-300':'text-teal-200'}>{r.name} / {r.wins} wins in {r.n} / USD {r.net.toFixed(2)} / latest {Math.min(10,r.n)} USD {r.last.toFixed(2)}</div>)}
 {!d.total&&<p>No closed paper trades yet.</p>}
 <p>Walk-forward lab / {study?.samples??0} usable paths. Train on 30 or more, then test on the next 10. Retest plus momentum vs immediate entry. Skips count as zero. No automatic promotion.</p>
 {study?.folds.slice(-5).map((f,i)=><p key={i}>Buffer {f.buffer} / baseline {f.base.toFixed(2)}R / trial {f.trial.toFixed(2)}R / {f.nonzero} nonzero results</p>)}
 {d.closedTrades.slice(0,25).map(p=><details key={p.id}><summary className="cursor-pointer">{clock(p.openTime)} / {p.status} / USD {p.realizedPnL.toFixed(2)}</summary>
 {p.review?.engine} / {["00-06","06-12","12-18","18-24"][Math.floor(new Date(p.openTime).getUTCHours()/6)]} ({new Date(p.openTime).getUTCHours()} UTC) / {p.review?.regime} / {p.review?.pattern} / median range {p.review?.range.toFixed(2)??'-'} / delay {p.review?.delay??'-'} ms / spread {p.entrySpread??'-'} / {p.closeReason} / {p.tp1Hit?'Reached TP1':'Exited before TP1'}</details>)}</>}
 {tab===2&&<Replay/>}
 {tab===3&&<><p>Desktop requests on this device. Browser acceptance does not confirm viewing. Retry requires an open app.</p>{!logs.length&&'No requests recorded.'}{logs.slice(0,30).map(r=><details key={r.key}><summary>{clock(r.at)} / {r.title} / {r.state} / attempts {r.tries}</summary>{r.body} / {r.key}</details>)}</>}
 </div></section>
}
