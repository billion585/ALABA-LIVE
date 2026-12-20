import {useState,useEffect,useRef} from 'react';
import {createChart,CandlestickSeries,ColorType,type UTCTimestamp} from 'lightweight-charts';
import {Activity,ArrowUpRight,FlaskConical,Radio,Clock3,Layers,CalendarDays,BookOpen,ShieldCheck} from 'lucide-react';
import {Demo} from './components/Demo';
import {Arena} from './components/Arena';
import {LiveApprovals} from './components/LiveApprovals';
import {entryWindow} from './engine/session';
import type {Report} from './components/PaperDesk';
import type {EconomicCalendarEvent,MarketQuote} from './types/trading';
const cloud=import.meta.env.MODE==='vercel';
const fmt=(x?:number)=>Number.isFinite(x)?x!.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}):'—';
const time=(t:number)=>new Date(t).toLocaleString('en-GB',{timeZone:'Africa/Lagos',weekday:'short',hour:'2-digit',minute:'2-digit'});
type Snapshot=Pick<Report,'desk'|'arena'|'approvals'|'beat'|'votes'|'reason'|'quote'|'minutes'|'learning'> & {
  candidate?:{side:string;entry:number;stop:number;target:number;rr:number;at:number;matched:number|null;qualified:boolean};
};
function useFeed<T>(url:string,ms:number){
 const [state,set]=useState<{url:string;value:T;ok:boolean}>();
 useEffect(()=>{
   if(!url)return;
   let active=true,timer:number; const control=new AbortController();
   async function poll(){
     try{
       const r=await fetch(url,{cache:'no-store',signal:AbortSignal.any([control.signal,AbortSignal.timeout(10000)])});
       if(!r.ok)throw Error();
       const value=await r.json();
       if(active)set({url,value,ok:true});
     }catch{if(active)set(old=>old?{...old,ok:false}:undefined)}
     if(active)timer=window.setTimeout(poll,ms);
   }
   void poll();return()=>{active=false;control.abort();clearTimeout(timer)};
 },[url,ms]);
 return state?.url===url?state:undefined;
}
function Plot({rows}:{rows:number[][]}){
 const el=useRef<HTMLDivElement>(null);
 useEffect(()=>{
   if(!el.current||!rows.length)return;
   const chart=createChart(el.current,{autoSize:true,layout:{background:{type:ColorType.Solid,color:'#10181b'},textColor:'#91a4a9',fontSize:11},
     grid:{vertLines:{color:'#182327'},horzLines:{color:'#1b282d'}},rightPriceScale:{borderVisible:false},
     timeScale:{timeVisible:true,secondsVisible:false,borderVisible:false,barSpacing:8}});
   const series=chart.addSeries(CandlestickSeries,{upColor:'#65d7b0',downColor:'#ea8871',borderVisible:false,wickUpColor:'#65d7b0',wickDownColor:'#ea8871'});
   series.setData(rows.map(([t,open,high,low,close])=>({time:t/1000 as UTCTimestamp,open,high,low,close})));
   return()=>chart.remove();
 },[rows]);
 return <div className="plot" ref={el}>{!rows.length&&<span>Waiting for verified price history</span>}</div>
}
export default function App(){
 const [now,tick]=useState(Date.now),[tf,period]=useState('5m');
 useEffect(()=>{const id=setInterval(()=>tick(Date.now()),1000);return()=>clearInterval(id)},[]);
 const desk=useFeed<Snapshot>(cloud?'':'/api/demo',1500),d=desk?.value;
 const feed=useFeed<Record<string,MarketQuote>>(cloud?'/api/tradingview/multi-quotes':'',3000);
 const news=useFeed<{events:EconomicCalendarEvent[];fetchedAt:number;source:string}>('/api/economic-calendar',60000);
 const offline=!desk?.ok||!d?.beat||now-d.beat>10000;
 const quote=cloud?Object.values(feed?.value??{})[0]:d?.quote;
 const fresh=!!quote&&(cloud?feed?.ok:!offline)&&Date.now()>=quote.timestamp&&Date.now()-quote.timestamp<5000;
 const symbol=quote?.symbol??'MT5:XAUUSD';
 const bars=useFeed<number[][]>(cloud?'':'/api/gold-klines?symbol='+encodeURIComponent(symbol)+'&interval='+tf+'&limit=360',20000);
 const ref=useFeed<{rows:number[][]}>(cloud?'/api/reference':'',300000);
 const rows=(cloud?ref?.value.rows:bars?.value)??[];
 const last=rows.at(-1),range=rows.slice(-24),c=d?.candidate;
 const window=entryWindow(now),cal=news?.value,verified=!!cal&&cal.fetchedAt<=Date.now()&&now-cal.fetchedAt<900000;
 const events=cal?.events.filter(e=>e.timestampMs>now-900000&&e.impact==='High').slice(0,6)??[];
 const blackout=events.some(e=>Math.abs(e.timestampMs-now)<=900000);
 const candidate=!offline&&fresh&&verified&&!blackout&&!window.paused&&c&&now-c.at<5000?c:null;
 const votes=Object.entries(d?.votes??{});
 return <div className="aur">
 <header><div className="shell nav"><a href="#market" className="brand"><span className="mark">Λ</span>AUREL</a>
 <nav><a href="#market">Market</a><a href="#signals">Signals</a><a href="#calendar">Calendar</a>{!cloud&&<a href="#lab">Research</a>}</nav>
 <span className="chip"><Radio size={14}/>{cloud?'Public · Read only':offline?'Local · Offline':'MT5 · Demo'}</span></div></header>
 <main className="shell" id="market">
 <div className="intro"><div><small>METALS &nbsp; / &nbsp; GOLD SPOT</small><h1>XAU<span>/</span>USD</h1></div>
 <div className="clock"><Clock3 size={16}/> {time(now)} WAT<br/>{window.label} · {window.paused?'Review':'Pause'} {time(window.next)}</div></div>
 <div className="matrix"><section className="panel chart">
 <div className="line"><div><small>{fresh?'LIVE SPOT MID':'SPOT QUOTE UNAVAILABLE'}</small><h2>{fresh?fmt((quote!.ask+quote!.bid)/2):'—'}</h2></div>
 <div className="quotes">{['Bid','Ask','Spread'].map((v,i)=><div key={v}><small>{v}</small><b>{fresh?fmt([quote!.bid,quote!.ask,quote!.ask-quote!.bid][i]):'—'}</b></div>)}</div></div>
 <div className="line chartbar"><span>{cloud?'GC futures · Yahoo Finance · delayed reference':symbol+' · '+tf} · UTC</span>{!cloud&&<div>{['1m','5m','15m','1h'].map(v=><button className={tf===v?'on':''} key={v} onClick={()=>period(v)}>{v}</button>)}</div>}</div>
 <Plot rows={rows}/>
 <div className="line sub">{last?<><span>Last bar {new Date(last[0]).toISOString().slice(0,16).replace('T',' ')} UTC · {fmt(last[4])}</span><span>24-bar range {fmt(Math.min(...range.map(r=>r[3])))} – {fmt(Math.max(...range.map(r=>r[2])))}</span></>:<span>No cached prices used for execution</span>}</div>
 </section>
 <section id="signals" className="panel focus"><h3><Activity/> Signal watch</h3>
 <small>DECISION ENGINE</small><h2>{candidate?(candidate.qualified?'Confirmed ':'Watching ')+candidate.side:window.paused?window.label:!verified?'Calendar pending':blackout?'News pause':!fresh?'Awaiting prices':cloud?'Spot monitor':'Scanning'}</h2>
 <p>{cloud?'Signals and account controls run on the private MT5 terminal. The public chart is for context only.':offline?'Reconnect to the local supervisor.':d?.reason}</p>
 {candidate&&<div className="levels">{['Entry','Protective stop','First target','Net R/R'].map((label,i)=><div key={label}>{label}<b>{fmt([candidate.entry,candidate.stop,candidate.target,candidate.rr][i])}</b></div>)}<p>{candidate.matched??'Pending'} matched outcomes · Check receipts for fills.</p></div>}
 <div className="checks">{[['Executable quote',fresh],['USD calendar',verified&&!blackout],['Entry window',!window.paused],...(!cloud?[['Broker checks',!offline&&d?.desk?.ready]]:[])].map(([name,ok])=><div key={String(name)}><span>{name}</span><b className={ok?'yes':''}>{ok?'Clear':'Waiting'}</b></div>)}</div>
 {!cloud&&<p>{votes.length&&!offline?votes.map(([k,v])=>k+' '+v).join(' · '):'No active engine consensus'}</p>}</section></div>
 {d&&<Demo d={d as Report} offline={offline} alerts={false}/>}
 <div className="matrix lower"><section className="panel" id="calendar"><h3><CalendarDays/> USD releases <small>{verified?'SCHEDULED':'UNVERIFIED'}</small></h3>
 {events.map(e=><div className="release" key={e.id}><span>{time(e.timestampMs)} WAT</span><b>{e.title}</b><em>High</em></div>)}
 {!events.length&&<p>{verified?'No high-impact events in the current feed.':'Waiting for the USD calendar.'}</p>}
 <p>{cal?.source} · Scheduled releases only</p></section>
 <section className="panel"><h3><Layers/> Market structure</h3>
 {d?.arena?.current&&!offline?<><h2>{d.arena.current.regime}</h2><p>{d.arena.current.flags.join(' · ')||'No active pattern'}</p><p>{d.arena.pause||'Research active'}</p></>:<p>{cloud?'Reference prices do not authorize orders.':'Awaiting continuous one-minute bars.'}</p>}
 {last&&<div className="levels"><div>Chart open <b>{fmt(last[1])}</b></div><div>Chart high <b>{fmt(last[2])}</b></div><div>Chart low <b>{fmt(last[3])}</b></div></div>}
 </section></div>
 {!cloud&&<div id="lab"><h3><FlaskConical/> Research & evidence</h3>
 {d?.learning&&<p>{d.learning.state} · {d.learning.samples} comparable observations</p>}
 {d?.arena&&<Arena a={d.arena} offline={offline}/>}
 <LiveApprovals data={d?.approvals} offline={offline} history/>
 <a className="export" href="/api/demo/research" download><BookOpen size={15}/> Export recorded observations <ArrowUpRight size={14}/></a></div>}
 <footer><ShieldCheck size={16}/> AUREL &nbsp; / &nbsp; {cloud?'Market data only · No account access':'Demo account only · Confirm orders in MT5'}</footer>
 </main></div>
}
