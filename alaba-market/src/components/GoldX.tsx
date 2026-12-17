import {gridState,type Previews} from '../engine/grid';
import type {SetupOutcomeRecord} from '../types/trading';
import React,{useEffect,useRef,useState} from 'react';
import {Maximize,Minimize2,ChevronDown,ChevronUp} from 'lucide-react';
import type {Report} from './PaperDesk';
import './goldx.css';

export function Frame({children}:{children:React.ReactNode}){
 const ref=useRef<HTMLDivElement>(null);
 const [full,expand]=useState(false),[mini,fold]=useState(false);
 useEffect(()=>{
   function sync(){expand(document.fullscreenElement===ref.current)}
   function key(e:KeyboardEvent){if(e.key==='Escape')expand(false)}
   document.addEventListener('fullscreenchange',sync);window.addEventListener('keydown',key);
   return ()=>{document.removeEventListener('fullscreenchange',sync);window.removeEventListener('keydown',key)}
 },[]);
 async function toggle(){
   if(full){if(document.fullscreenElement===ref.current)await document.exitFullscreen();expand(false);return}
   fold(false);expand(true);
   try{await ref.current?.requestFullscreen()}catch{/* CSS viewport fallback */}
 }
 return <div ref={ref} className={'gx-frame '+(full?'gx-full':'')+(mini?' gx-mini':'')}>
 <div><button onClick={toggle}>{full?<Minimize2/>:<Maximize/>}{full?'Exit full screen':'Full screen'}</button>
 <button onClick={()=>{if(full)void toggle();fold(!mini)}}>{mini?<ChevronUp/>:<ChevronDown/>}{mini?'Restore':'Minimize'}</button></div>
 <div hidden={mini}>{children}</div></div>
}

const engines=[['DECISION_ENGINE','Decision','validation'],['M1_10_STAGE','M1 scalp','aura'],['AURA_CORE_V5','Aura','aura'],['GEMINI_NEON_V2','Neon','neon'],['DAEMON_PIPELINE','Daemon','command']] as const;
export function Command({data:d,offline,go,outcomes,armed,enable,local,previews,symbol}:{local:SetupOutcomeRecord[];previews:Previews;symbol:string;armed:boolean;enable:()=>void;outcomes:()=>void;data:Report|null;offline:boolean;go:(t:'analytics'|typeof engines[number][2])=>void}){
 return <section className="gx-panel">
 <div className="gx-line"><strong>ENGINE GRID</strong><span>{offline?'Offline':d?.quote?.symbol||'Waiting for data'} · PAPER</span>
 <button onClick={enable} aria-pressed={armed}>{armed?'Mute alerts':'Enable alerts'}</button></div>
 <div className="gx-cards">{engines.map(([id,label,tab],i)=>{
 const card=gridState(id,{local,previews,symbol,offline,signals:[...(d?.signals??[]),...(d?.approvals?.rows??[]).flatMap(w=>w.result?[w.result]:[])],positions:d?.positions,closedTrades:d?.closedTrades,
   votes:d?.votes,evaluated:!!d?.evaluated,serverSymbol:d?.quote?.symbol});
 return <button key={id} data-engine={id} data-active={card.active} onClick={()=>{go(tab);requestAnimationFrame(()=>document.querySelector('main')?.scrollIntoView())}}>
 <small>0{i+1} / {label}</small><b>{card.status}</b><span>{card.detail}</span><span>{card.server}</span></button>})}</div>
 <div className="gx-line"><span>{offline?'Waiting for heartbeat':d?.reason}</span><button onClick={outcomes}>Outcomes ↗</button></div>
 </section>
}
