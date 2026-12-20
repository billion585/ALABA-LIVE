import {Arena} from './Arena';
import {LiveApprovals,type ApprovalReport} from './LiveApprovals';
import type {Ops} from './Flight';
import React,{useEffect,useState} from 'react';
import type {MarketQuote,Position,AccountRiskConfig} from '../types/trading';
import {usable} from '../engine/evidence';

type Lab={issue:string;gaps:number;groups:ReturnType<typeof import('../engine/shadowLab').compareLab>;
  latest:null|{pattern:string;reason:string;start:number;side:number;points:number;gap?:boolean;result?:number}};
export type Report={arena?:React.ComponentProps<typeof Arena>["a"];calibration?:ReturnType<ReturnType<typeof import('../../liveStudy').liveStudy>['report']>;desk?:import("./Demo").Desk;ops?:Ops;books?:Record<string,import("../types/trading").TradingViewQuote>;approvals?:ApprovalReport;evaluated?:boolean;learning?:ReturnType<typeof import("../engine/localAudit").localAudit>;signals?:import("../types/trading").SetupOutcomeRecord[];lab?:Lab;audit?:{provider:string;model:string;configured:boolean};observation?:string;contract:import('../types/trading').InstrumentSpecs;closedTrades:Position[];dailyRealizedPnL:number;executionLogs:string[];votes:Record<string,string>;forward?:{n:number;lower:number|null;days:number;expectancy:number|null;profitFactor:number|null;drawdown:number;drift:boolean};enabled:boolean;positions:Position[];latest:Position[];beat:number;quote:MarketQuote|null;reason:string;
  minutes:number;risk:AccountRiskConfig;entries:number;samples:number;tracking:number;balance:number;equity:number;
  total:number;wins:number;net:number;revision:number};
const usd=(v:number)=>'$'+v.toFixed(2);
export function TradeTrack({position:p,quote:q}:{position:Position;quote:MarketQuote|null}){
  const sign=p.direction==='BUY'?1:-1;
  const fresh=q&&q.symbol===p.symbol&&(!p.provider||p.provider===q.provider)&&usable(q);
  const mark=fresh?(sign===1?q.bid:q.ask):p.currentPrice;
  const next=p.tp2Hit?p.tp3:p.tp1Hit?p.tp2:p.tp1;
  const locked=p.isBreakevenMoved||p.earlyBreakevenLocked||sign*(p.stopLoss-p.entryPrice)>=0;
  return <article className="mt-3 rounded-xl bg-slate-950 p-4 text-xs text-slate-200">
    <div className="flex justify-between gap-2 flex-wrap"><b>{p.direction} · {p.symbol} · {p.remainingLots} / {p.initialLots} lots</b>
    <span>{fresh?'Exit quote '+usd(mark)+' · '+(Date.now()-q.timestamp)+' ms':'Quote stale · last mark '+usd(mark)}</span></div>
    <p className="my-2">{p.confirmedBy?.join(" + ")} / {p.setupId} / {p.activeShieldNote}</p>
    <progress className="w-full my-3 accent-teal-400" max={1} value={Math.max(0,Math.min(1,(mark-p.entryPrice)/(p.tp3-p.entryPrice)))}/>
    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
    {['Entry','Stop',locked?'BE reached (entry)':'Entry BE pending','TP1','TP2','TP3'].map((label,i)=>
      <div key={label} className={[true,false,locked,p.tp1Hit,p.tp2Hit,p.tp3Hit][i]?'text-teal-300':'text-slate-400'}>
        {label}<br/>{usd([p.entryPrice,p.stopLoss,p.entryPrice,p.tp1,p.tp2,p.tp3][i])}</div>)}</div>
    <p className="mt-3">{fresh?'To next target '+usd(Math.max(0,sign*(next-mark))):'Last update'} · Open {usd(p.unrealizedPnL)} · Realized {usd(p.realizedPnL)} · Original stop {usd(p.originalStopLoss)}</p>
  </article>
}
const fields={balance:'Balance USD',equity:'Equity USD',lotCap:'Lot cap (0.01 step)',maxRiskPerTradePercent:'Risk % (max 4)',maxAllowedSpreadUSD:'Max spread USD',minNetRewardRisk:'Minimum net R'};
export function usePaper(){
  const [data,set]=useState<Report|null>(null),[error,message]=useState(''),[offline,fail]=useState(false);
  useEffect(()=>{
    let active=true,busy=false;
    async function tick(){
      if(busy)return;busy=true;
      try{
        const r=await fetch('/api/paper',{cache:'no-store',signal:AbortSignal.timeout(3500)});
        if(!r.ok)throw Error();
        const d=await r.json();
        if(active){set(prev=>prev&&prev.revision>d.revision?prev:prev&&prev.revision===d.revision?{...d,risk:prev.risk,contract:prev.contract}:d);fail(Date.now()-d.beat>5000)}
      }catch{if(active)fail(true)}finally{busy=false}
    }
    void tick();const timer=setInterval(tick,1000);
    return ()=>{active=false;clearInterval(timer)}
  },[]);
  async function change(update:object){
    try{
      const r=await fetch('/api/paper',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...update,revision:data?.revision})});
      message(r.ok?'Saved':r.status===409?'State changed or archive blocked. Check status.':'Check risk limits and lot step.');
      return r.ok;
    }catch{message('Server unavailable');return false}
  }
  return {data,change,error,offline};
}
export function PaperDesk({paper}:{paper:ReturnType<typeof usePaper>}){
  const {data,change,error,offline}=paper;
  const [draft,edit]=useState<{revision:number;values:Record<string,string>}>({revision:-1,values:{}});
  if(!data)return <div className="p-2 text-xs text-slate-400">{offline?'Background paper account unavailable':'Checking paper service'}</div>;
  const d=data;
  return <section className="rounded-xl border border-slate-700 bg-slate-900 my-3 p-4 text-xs text-slate-300" data-testid="paper-server">
    <div className="flex gap-3 flex-wrap items-center">
    <b className="text-teal-300">SERVER PAPER · {offline?'OFFLINE':d.enabled?'AUTO':'PAUSED'}</b>
    <span>Balance {usd(d.balance)} · Equity {usd(d.equity)} · {d.risk.lotCap} lot cap</span>
    <span>{d.entries}/5 today · {d.total} closed · {d.total?(100*d.wins/d.total).toFixed(1)+'% wins':'No win rate yet'} · {usd(d.net)} closed P&amp;L</span>
    <button disabled={offline} onClick={()=>change({enabled:!d.enabled})} className="ml-auto text-teal-200 border border-teal-800 rounded-lg px-3 py-2">{d.enabled?'Pause server entries':'Resume server entries'}</button></div>
    <p className="mt-2">{offline?'Updates interrupted':d.reason} · {d.quote&&usable(d.quote)?d.quote.symbol+' '+usd(d.quote.mid):'No fresh book'} · {d.minutes} closed M1 · {d.tracking} shadow setups · {d.samples} complete samples</p>
    {!offline&&d.quote&&usable(d.quote)&&d.observation&&<p className="text-xs text-slate-400">M1 research only / {d.observation} / No execution authority</p>}

    {d.arena&&<Arena a={d.arena} offline={offline}/>}
    <LiveApprovals data={d.approvals} offline={offline}/>
    {d.learning&&<p className="mt-2 text-cyan-200">Local pattern audit ? {d.learning.state} ? {d.learning.samples} comparable observations {"meanR" in d.learning&&(" / "+d.learning.count+" nearest, mean "+d.learning.meanR.toFixed(2)+"R, losses "+d.learning.losses)} ? research only</p>}
    {d.forward&&<details className="mt-2"><summary className="text-teal-300 cursor-pointer">Forward evidence / {d.forward.n} closed paper trades across {d.forward.days} UTC days</summary>
    <p className="mt-2">Mean per trade {d.forward.expectancy===null?'--':usd(d.forward.expectancy)} / Profit factor {d.forward.profitFactor?.toFixed(2)??'--'} / Closed-trade drawdown {usd(d.forward.drawdown)} / Wilson 95% lower win-rate bound {d.forward.lower===null?'--':(100*d.forward.lower).toFixed(1)+'%'}</p>
    <p>Paper fills only. Correlated trades can overstate confidence. {d.forward.drift?'Last 20 trades are nonpositive. New entries cool down for 24 hours.':''}</p></details>}
    {d.lab&&<details className="mt-3 rounded-xl border border-cyan-900 bg-slate-950/70 p-3 text-xs">
      <summary className="cursor-pointer text-cyan-200">Shadow lab / {d.lab.groups.reduce((n,g)=>n+g.n,0)} measured / {d.lab.gaps} interrupted / {offline?'Offline':d.lab.issue?'Paused':d.lab.latest&&!d.lab.latest.gap&&d.lab.latest.result==null?'Tracking':'Waiting'}</summary>
      <p className="my-2 text-amber-300">{d.lab.issue||'Research only. One hypothetical entry at a time. No orders or automatic promotion to execution.'}</p>
      {d.lab.latest&&<p>{new Date(d.lab.latest.start).toLocaleString()} / {d.lab.latest.side===1?'BUY':'SELL'} / {d.lab.latest.pattern} / {d.lab.latest.points} sampled quotes / {d.lab.latest.gap?'Interrupted':d.lab.latest.result==null?'Pending':d.lab.latest.result.toFixed(2)+'R'}<br/>Original decision / {d.lab.latest.reason}</p>}
      <p className="my-2 text-slate-400">1R = median range of 25 closed minutes. Target +1.5R, stop -1R, time limit 3 minutes. Includes spread and estimated costs. Gaps over 5 seconds excluded. Newest third used for rolling evaluation.</p>
      {d.lab.groups.map(g=><div key={g.key} className="border-t border-slate-800 py-2">
        <b>{g.key}</b> / {g.status} / {g.wins} positive of {g.n} over {g.days} UTC days<br/>
        Train {g.train?.toFixed(2)??'--'}R / Holdout {g.holdout?.toFixed(2)??'--'}R / Wait for two moves {g.delayed?.toFixed(2)??'--'}R ({g.triggered}/{g.tests} entered, skipped = 0R) / Drawdown {g.drawdown.toFixed(2)}R<br/>Opening spread + estimated costs {g.entryCost?.toFixed(2)}R / Losses within 30s {g.quickLosses} / Delayed vs immediate on holdout {g.delayedDelta?.toFixed(2)??"--"}R
      </div>)}
      <a className="text-cyan-300 underline" href="/api/paper/research" download>Download sampled quote paths</a>
      <p className="mt-2">Market audit / {d.audit?.configured?d.audit.provider+' '+d.audit.model+' configured, availability checked on request':'Local checks active. Optional AI unconfigured.'}</p>
    </details>}
    {d.positions.map(position=><TradeTrack key={position.id} position={position} quote={offline?null:d.quote}/>)}
    <details className="mt-2"><summary className="cursor-pointer text-violet-300">Edit server capital &amp; lot cap · Recent trades</summary>
    <p className="my-2">One paper account across all five engines. Pause server entries and wait until flat to edit. Risk sizing can reduce lots. Existing stops remain active when paused.</p>
    <form key={d.revision} onSubmit={e=>{e.preventDefault();void change({settings:Object.fromEntries([...new FormData(e.currentTarget)].map(([k,v])=>[k,Number(v)]))})}}>
    <fieldset disabled={offline||d.enabled||!!d.positions.length} className="grid grid-cols-2 sm:grid-cols-3 gap-2">
    {(Object.keys(fields) as (keyof typeof fields)[]).map(k=><label key={k}>{fields[k]}
      <input className="block w-full p-2 bg-slate-800 rounded" name={k} type="number" required min="0.01" step="0.01" value={(draft.revision===d.revision?draft.values[k]:undefined)??(k==='balance'||k==='equity'?d[k]:d.risk[k])}
        onChange={e=>{const value=e.currentTarget.value;edit(prev=>({revision:d.revision,values:{...(prev.revision===d.revision?prev.values:{}),[k]:value}}))}}/></label>)}
    <button className="text-teal-200 disabled:opacity-40">Save server settings</button></fieldset></form>
    {d.latest.map(p=><p key={p.id}>{new Date(p.closeTime!).toLocaleString()} · {p.direction} {p.symbol} · {p.closeReason} · {usd(p.realizedPnL)}</p>)}
    </details><span role="status">{error}</span></section>
}
