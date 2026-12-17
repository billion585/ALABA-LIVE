import React,{useState,useEffect} from 'react';
import './eye.css';
import config from '../../firebase-applet-config.json';
type Eye={now:number;feeds:number;archive:string;checks:string;lastQA:number;permitted:boolean|null;
  reader:{depth?:number[][];demo?:boolean;state:string;last:number;symbol:string;history:number;restarts:number};events:{at:number;text:string}[]};
export function GodsEye({cloud,onDomain}:{cloud:string;onDomain:(value:boolean|null)=>void}){
  const [value,set]=useState<Eye|null>(null);
  useEffect(()=>{
    let active=true,busy=false;
    async function poll(){
      if(busy)return;busy=true;
      try{
        const r=await fetch('/api/eye',{cache:'no-store',signal:AbortSignal.timeout(3500)});
        const d=await r.json();
        if(!r.ok||!d.reader||Math.abs(Date.now()-d.now)>5000)throw Error();
        if(active){set(d);onDomain(d.permitted)}
      }catch{if(active){set(null);onDomain(null)}}finally{busy=false}
    }
    void poll();const timer=setInterval(poll,2500);
    return ()=>{active=false;clearInterval(timer)}
  },[onDomain]);
  const d=value;
  const ready=d&&d.checks==='Passed'&&d.feeds>=2&&!['invalid','write failed'].includes(d.archive);
  return <details className="god-eye">
    <summary><span className="eye-brand"><i/>GOD’S EYE</span>
      <b>{!d?'Checking service':ready?'Monitoring':'Review needed'}</b>
      <span>{d?.feeds??'—'} fresh feeds</span><span>MT5 {d?.reader.demo?"DEMO":""} · {d?.reader.state??'Unknown'}</span>
      <span>QA · {d?.checks??'Unknown'}</span><span>Cloud · {d?.permitted===false?'Domain blocked':cloud}</span><em>Inspect ＋</em></summary>
    {d&&<div className="eye-info">
      <div><strong>Read-only terminal</strong><p>{d.reader.symbol||'No symbol'} · {d.reader.history} imported bars · {d.reader.restarts} restarts</p>
        <p>{d.reader.state==="Receiving"&&d.reader.depth?.length?d.reader.depth.length+" broker depth levels":"No live broker depth"}</p>{d.reader.state==="Receiving"&&d.reader.depth?.slice(0,12).map(([type,price,volume],i)=><p key={i}>{type===2?"Bid":"Ask"} {price.toFixed(2)} / {volume} broker units</p>)}<p>Local demo snapshots / https://127.0.0.1:3443</p><p>Last accepted tick {d.reader.last?new Date(d.reader.last).toLocaleTimeString():'unavailable'} · Archive {d.archive}</p></div>
      <div><strong>Cloud journal</strong><p>{d.permitted===false?'Add localhost and 127.0.0.1 under Authentication ? Settings ? Authorized domains. Rechecks every minute.':d.permitted?'Domain authorized · '+cloud:'Domain check unavailable'}</p>
        <a target="_blank" rel="noreferrer" href={'https://console.firebase.google.com/project/'+config.projectId+'/authentication/settings'}>Open Firebase settings ↗</a></div>
      <div><strong>Recent checks</strong><p>Strategy suite last run {new Date(d.lastQA).toLocaleTimeString()}</p>
        {d.events.slice(0,5).map((e,i)=><p key={i}>{new Date(e.at).toLocaleTimeString()} · {e.text}</p>)}</div>
    </div>}
  </details>
}
