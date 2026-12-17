import type {MarketQuote,SetupOutcomeEngineSource,SetupOutcomeRecord} from '../types/trading';
import {registerGeneratedSetup,updateSetupOutcomesWithLiveTick} from './setupOutcomeTracker';
import {usable} from './evidence';
import {venues} from './feedRouter';

export type Plan={
 engine:SetupOutcomeEngineSource; fingerprint:string; provider:string; symbol:string; direction:'BUY'|'SELL';
 entry:number; stop:number; tp1:number; tp2:number; tp3?:number; limit:boolean; at:number;
};
export type Watch=Plan&{id:string; stage:'Pending'|'Tracking'|'Closed'|'Expired'|'Invalidated'|'Invalid';
 note:string; mark?:number; last?:number; result?:SetupOutcomeRecord};
const engines=['M1_10_STAGE','AURA_CORE_V5','DECISION_ENGINE','GEMINI_NEON_V2','DAEMON_PIPELINE'];
export function makeWatch(p:Plan,now:number):Watch|null{
 if(!p||!engines.includes(p.engine)||!venues.includes(p.symbol)||!['BUY','SELL'].includes(p.direction)||
   ![p.fingerprint,p.provider].every(v=>typeof v==='string'&&v.length>0&&v.length<=200)||
   !Number.isSafeInteger(p.at)||p.at>now+2000||typeof p.limit!=='boolean'||
   ![p.entry,p.stop,p.tp1,p.tp2,p.tp3??p.tp2].every(v=>Number.isFinite(v)&&v>500))return null;
 const {engine,fingerprint,provider,symbol,direction,entry,stop,tp1,tp2,tp3,limit,at}=p;
 const sign=direction==='BUY'?1:-1;
 const ordered=[stop,entry,tp1,tp2,...(tp3?[tp3]:[])].every((v,i,a)=>!i||sign*(v-a[i-1])>0);
 return {engine,fingerprint,provider,symbol,direction,entry,stop,tp1,tp2,tp3,limit,at,
   id:[engine,provider,symbol,fingerprint,at].join('/'),stage:ordered?'Pending':'Invalid',
   note:ordered?'Awaiting matching executable quote':'Rejected level ordering'};
}
export function advanceWatch(w:Watch,q:MarketQuote|undefined,now:number){
 if(w.stage!=='Tracking'&&w.stage!=='Pending')return false;
 if(w.stage==='Pending'&&now-w.at>60000){w.stage='Expired';w.note='No observed entry within 60 seconds';return true}
 if(!q||!usable(q,now)||q.provider!==w.provider||q.symbol!==w.symbol||q.timestamp<w.at||q.timestamp<=(w.last??0))return false;
 const buy=w.direction==='BUY',sign=buy?1:-1;
 const mark=buy?q.bid:q.ask,entry=buy?q.ask:q.bid;
 w.mark=mark;w.last=q.timestamp;
 if(!w.result){
   if(sign*(mark-w.stop)<=0||sign*(mark-w.tp1)>=0){
     w.stage='Invalidated';w.note='Stop or first target passed before entry';return true;
   }
   if((w.limit&&sign*(entry-w.entry)>0)||Math.abs(entry-w.entry)>q.spread+.000001){
     w.note='Waiting for entry price';return true;
   }
   const created=registerGeneratedSetup([],{quote:q,engineSource:w.engine,setupFingerprint:w.fingerprint,
     symbol:w.symbol,direction:w.direction,grade:'Observation',confidenceScore:0,marketRegime:'Observation',
     zoneLabel:'Approval watch',spreadAtSignal:q.spread,entryPrice:entry,stopLossPrice:w.stop,tp1Price:w.tp1,
     tp2Price:w.tp2,tp3Price:w.tp3??w.tp2+sign*Math.abs(w.tp2-w.tp1),plannedNetRR:Math.abs(w.tp1-entry)/Math.abs(entry-w.stop)}).created;
   if(!created){w.note='Entry levels rejected';return true}
   created.lastTrackedPrice=mark;w.result=created;w.stage='Tracking';w.note='Observed entry · research only';return true;
 }
 const r=updateSetupOutcomesWithLiveTick([w.result],q,0).records[0];
 w.result={...r,path:r.path?.slice(-1)};
 if(r.resolvedAt){w.stage='Closed';w.note=r.status}
 return true;
}
