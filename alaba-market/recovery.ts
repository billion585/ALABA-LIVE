import {DatabaseSync} from 'node:sqlite';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {markTrial,summarize,type Trial} from './src/engine/scoreStudy';
type Path=Trial&{cost:number;symbol:string;provider:string;recovered?:boolean;previousGap?:boolean;checked?:number;mae?:number;mfe?:number};
export function replayPath(p:Path,books:Iterable<any>){
 const r={...p,outcome:'',end:p.at,net:0,mae:0,mfe:0};
 const risk=Math.abs(p.entry-p.stop);
 for(const x of books){
   if(x.ms<=p.at)continue;
   const move=r.side*((r.side===1?x.b:x.a)-r.entry)/risk;
   r.mfe=Math.max(r.mfe,move);r.mae=Math.min(r.mae,move);
   markTrial(r,x.ms,x.b,x.a,r.cost);
   if(r.outcome)break;
 }
 return r;
}
// Evaluate archived broker ticks in order. A slow recorder is not a missing tick.
export function advanceRecorded(db:DatabaseSync,rows:Path[],now:number,symbol:string){
 const pending=rows.filter(p=>p.symbol==='MT5:XAUUSD'&&p.provider==='MT5 Terminal ('+symbol+')'&&!p.outcome);
 if(!pending.length)return 0;
 const start=Math.min(...pending.map(p=>p.end));
 const end=Math.min(now-2500,start+1805000);
 if(end<=start)return 0;
 const q=db.prepare('SELECT ms,b,a FROM ticks WHERE symbol=? AND ms>? AND ms<=? ORDER BY ms,seq');
 let changes=0;
 for(const x of q.iterate(symbol,start,end)){
   const t=Number(x.ms),bid=Number(x.b),ask=Number(x.a);
   for(const p of pending){
     if(p.outcome||p.end>=t)continue;
     if(t-p.end>5000){
       if(now-p.end>120000){p.outcome='Gap';changes++}
       continue;
     }
     const move=p.side*((p.side===1?bid:ask)-p.entry)/Math.abs(p.entry-p.stop);
     p.mfe=Math.max(0,p.mfe??0,move);p.mae=Math.min(0,p.mae??0,move);
     markTrial(p,t,bid,ask,p.cost);
     if(p.outcome)changes++;
   }
 }
 for(const p of pending)if(!p.outcome&&now-p.end>120000){p.outcome='Gap';changes++}
 return changes;
}
export function repair(db:DatabaseSync,rows:Path[],now:number,limit=5){
 const range=db.prepare('SELECT ms,b,a FROM ticks WHERE symbol=? AND ms>? AND ms<=? ORDER BY ms,seq');
 const latest=db.prepare('SELECT max(ms) AS t FROM ticks WHERE symbol=?');
 let changes=0;
 for(const p of rows){
   if(p.symbol!=='MT5:XAUUSD'||p.outcome!=='Gap'||now-(p.checked??0)<60000)continue;
   const symbol=/^MT5 Terminal \(([^)]+)\)$/.exec(p.provider)?.[1];
   if(!symbol)continue;
   const last=Number(latest.get(symbol)?.t);
   if(!last||last<=p.end)continue;
   p.checked=now;
   const r=replayPath(p,range.iterate(symbol,p.at,Math.min(now,p.at+1805000)));
   if(r.outcome&&r.outcome!=='Gap'||!r.outcome&&r.end>p.end&&now-r.end<=5000){
     Object.assign(p,r,{previousGap:true,recovered:true});changes++;
   }
   if(--limit<=0)break;
 }
 return changes;
}
export const runtime=join(process.env.LOCALAPPDATA||'.','GOLDX','runtime');
export function recovery(){
 let db:DatabaseSync|undefined,at=0,warning='',lastTick=0;
 return {get:()=>({warning,lastTick}),run(rows:Path[],now:number){
   if(now-at<2000)return 0;
   at=now;
   try{
     const path=join(runtime,'quotes.sqlite');
     if(!existsSync(path)){warning='Waiting for broker tick archive';return 0;}
     db??=new DatabaseSync(path,{readOnly:true});
     lastTick=Number(db.prepare('SELECT max(ms) AS t FROM ticks WHERE symbol=?').get(process.env.MT5_GOLD_SYMBOL||'XAUUSDm')?.t);
     warning='';
     return advanceRecorded(db,rows,now,process.env.MT5_GOLD_SYMBOL||'XAUUSDm')+repair(db,rows,now);
   }catch{warning='Tick replay pending';db?.close();db=undefined;return 0}
 }};
}
export function review(rows:Path[]){
 const valid=rows.filter(p=>['TP','SL','Timeout'].includes(p.outcome));
 const loss:Record<string,number>={};
 for(const p of valid)if(p.net<0){
   const reason=p.outcome==='Timeout'?'Timed exit':p.end-p.at<=60000?'First minute stop':
     (p.mfe??0)>=.75?'Reversal after +0.75R':'Later stop';
   loss[reason]=(loss[reason]??0)+1;
 }
 const alternate=(min:number)=>summarize(valid.filter(p=>p.score>=min));
 return {loss,recovered:rows.filter(p=>p.recovered&&p.outcome!=='Gap').length,
   comparison:[.5,.52,.54,.56].map(min=>{const {n,net,wins}=alternate(min);return {min,n,net,wins}})};
}
