import {Frame} from './GoldX';
import React,{useEffect,useState} from 'react';
import {Activity,Pause,Play,Radio,SlidersHorizontal,Orbit} from 'lucide-react';
import type {MarketQuote,Candle,TradingViewQuote} from '../types/trading';
import {available,venues,goldPause} from '../engine/feedRouter';
import {usable} from '../engine/evidence';

type Props={quote:MarketQuote;bars:Candle[];books:Record<string,TradingViewQuote>;symbol:string;
  automatic:boolean;onAuto:()=>void;onSource:(s:string)=>void;note:string;enabled:boolean;onToggle:()=>void;
  paper:boolean;reason:string;archive:string;checks:string;limit:number;active:number;sync:boolean;
  onSettings:()=>void;transport:string;live:boolean};
export function MarketDeck(p:Props){
  const [now,setNow]=useState(Date.now);
  const [scanner,setScanner]=useState('Checking');
  const [health,update]=useState<{swissStatus?:string;terminal?:{exness:boolean;observedAt:number;state:string}}>();
  const [details,setDetails]=useState(false);
  const [span,setSpan]=useState(30);
  const [hover,setHover]=useState<number|null>(null);
  useEffect(()=>{
    const controller=new AbortController();
    const poll=async()=>{
      try{
        const r=await fetch('/api/health',{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(4000)])});
        if(!r.ok)throw Error();
        const health=await r.json();
        update(health);setScanner(health.scannerStatus||'Pending');
      }catch{if(!controller.signal.aborted){update(undefined);setScanner('Server unreachable')}}
    };
    void poll();
    const status=setInterval(poll,12000),clock=setInterval(()=>setNow(Date.now()),1000);
    return ()=>{clearInterval(clock);clearInterval(status);controller.abort()};
  },[]);
  const q=p.quote;
  const time=Math.max(now,Date.now());
  const ok=p.live&&q.symbol===p.symbol&&usable(q,time);
  const closed=p.bars.filter(c=>c.isClosed);
  let count=0;
  for(let i=closed.length-1;i>=0;i--){
    if(i===closed.length-1?time-closed[i].timestamp>125000:closed[i+1].timestamp-closed[i].timestamp!==60000)break;
    count++;
  }
  const fresh=venues.filter(v=>available(p.books[v],time));
  const bars=p.bars.slice(-span);
  const hi=Math.max(...bars.map(c=>c.close)),lo=Math.min(...bars.map(c=>c.close));
  const points=bars.map((b,i)=>[i*300/Math.max(1,bars.length-1),lo===hi?35:62-54*(b.close-lo)/(hi-lo)]);
  const path=points.map(([x,y],i)=>(i?'L':'M')+x+' '+y).join(' ');
  const idx=hover===null?-1:Math.round(hover*(bars.length-1));
  const when=(t:number)=>new Date(t).toLocaleTimeString('en-GB',{timeZone:'Africa/Lagos',hour12:false});
  const money=(x:number)=>'$'+x.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
  const terminal=health?.terminal;
  const pause=terminal?.exness&&terminal.state==='Stale tick'?goldPause(time):'';
  const missing=!p.automatic?p.symbol+' unavailable / enable Auto source to switch':fresh.length?'Reconnecting to a fresh source':pause||'No fresh spot quotes / retrying automatically';
  const reason=!p.live?'Simulation mode':!p.paper?'Paper mode required':!p.enabled?'Paper trading paused':
    !p.sync?'Auto-sync paused':p.active?'Managing existing exposure':p.checks!=='HEALTHY'?'Waiting for QA checks':
    p.archive!=='Ready'?p.archive:!ok?missing:q.spread>p.limit?
    'Spread '+money(q.spread)+' exceeds '+money(p.limit)+' limit':count<25?'Building a continuous 25-minute window':p.reason;
  return <section className="deck" aria-label="Market control">
    <div className="deck-row">
      <div className="deck-price">
        <div className="deck-kicker"><Orbit size={16}/> GOLD / USD <span className={ok?'mint':'peach'}>{ok?'● FRESH':p.live?'○ WAITING':'TEST'}</span></div>
        <strong data-testid="spot-price">{ok?money(q.mid):'—'}</strong>
        <div className="deck-sub">{p.symbol} · {ok?Math.max(0,time-q.timestamp)+' ms old':'No current quote'}</div>
        <div className="deck-book">BID <b>{ok?money(q.bid):'—'}</b> ASK <b>{ok?money(q.ask):'—'}</b></div>
      </div>
      <Frame><div className="tape">
        <div className="deck-kicker"><Activity size={14}/>{bars[idx]?when(bars[idx].timestamp)+' · '+money(bars[idx].close):'M1 CLOSE · WAT'}
          <div>{[15,30,60].map(n=><button key={n} aria-pressed={n===span} onClick={()=>setSpan(n)}>{n}m</button>)}</div>
        </div>
        {bars.length>1?<svg viewBox="0 0 300 74" preserveAspectRatio="none" role="img" aria-label="Observed minute closing prices"
          onPointerLeave={()=>setHover(null)} onPointerMove={e=>{const r=e.currentTarget.getBoundingClientRect();setHover(Math.min(1,Math.max(0,(e.clientX-r.left)/r.width)))}}>
          <defs><linearGradient id="tape-fill" x2="0" y2="1"><stop stopColor="#62efd5" stopOpacity=".35"/><stop offset="1" stopColor="#62efd5" stopOpacity="0"/></linearGradient></defs>
          <path d={path+' L300 74 L0 74 Z'} fill="url(#tape-fill)"/>
          <path d={path} stroke="#62efd5" strokeWidth="2" vectorEffect="non-scaling-stroke" fill="none"/>
          {points[idx]&&<line x1={points[idx][0]} x2={points[idx][0]} y1="0" y2="74" stroke="#fbd89b" strokeDasharray="3 3"/>}
        </svg>:<div className="empty-tape">Waiting for two observed bars</div>}
        <div className="deck-sub">{count} continuous closed M1 bars · {fresh.length} recent sources</div>
        <progress value={Math.min(25,count)} max="25" aria-label="25 minute warm-up"/>
      </div>
      </Frame>
      <div className="deck-run" role="status">
        <div className="deck-kicker"><Radio size={15}/> Paper selection
          <button className="paper-switch" disabled={!p.paper} onClick={p.onToggle}>{p.enabled?<Pause size={13}/>:<Play size={13}/>}{p.enabled?'Pause':'Start'}</button>
        </div>
        <strong>{reason}</strong>
        {ok&&q.spread>p.limit&&!reason.includes("exceeds")&&<p className="peach">Spread {money(q.spread)} exceeds {money(p.limit)} limit</p>}
        <div className="deck-sub">Checks {p.checks} · Archive {p.archive}</div>
        <div className="deck-sub">{when(time)} WAT · {p.enabled&&p.paper?'Paper auto on':'Paper auto off'}</div>
      </div>
    </div>
    <div className="deck-actions">
      <button aria-pressed={p.automatic} onClick={p.onAuto}>{p.automatic?'Auto source':'Pinned source'}</button>
      <span>{p.automatic?p.note:'Manual feed selection'} · {p.transport==='CONNECTED'?'Relay connected':'Relay reconnecting'}</span>
      <button onClick={()=>setDetails(v=>!v)} aria-expanded={details}>Sources {fresh.length}/{venues.length} {details?'−':'+'}</button>
      <button onClick={p.onSettings}><SlidersHorizontal size={14}/>Settings</button>
    </div>
    {p.live&&!ok&&<div className="deck-sub" data-testid="feed-diagnostics">
      MT5 {terminal?.state??"Checking"} {terminal?.observedAt?" / last tick "+when(terminal.observedAt)+" WAT":""} / Swissquote {health?.swissStatus??"Checking"} / TradingView {scanner}
      <div>Entries require fresh quotes. Automatic checks continue.</div>
    </div>}
    {details&&<div className="venue-list">
      {venues.map(v=><button key={v} onClick={()=>p.onSource(v)} aria-pressed={p.symbol===v}>
        {v}<small>{available(p.books[v],time)?money(p.books[v].price):v==='MT5:XAUUSD'?terminal?.state||'Checking':v.startsWith('SWISS')?health?.swissStatus||'Checking':scanner}</small>
      </button>)}
    </div>}
  </section>;
}
