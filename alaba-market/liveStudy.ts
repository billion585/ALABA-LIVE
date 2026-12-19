import {DatabaseSync} from 'node:sqlite';
import {join} from 'node:path';
import {mkdirSync} from 'node:fs';
import {recovery,review,runtime} from './recovery';
import {existsSync,readFileSync} from 'node:fs';

import {markTrial,summarize,type Trial} from './src/engine/scoreStudy';
import type {MarketQuote,SetupLevels} from './src/types/trading';
type Live=Trial&{mfe?:number;mae?:number;recovered?:boolean;provider:string;symbol:string;cost:number};
export function liveStudy(file:string){
 const path=file+'.forward-study',rec=recovery();
 let store:DatabaseSync|undefined,retryAt=0;
 const durable=!!file&&process.env.GOLDX_DEMO==='1';
 let rows:Live[]=[],issue='',history:any,updated=0,dirty=false,writing=false;
 if(durable||file&&existsSync(path))try{
   if(durable){
     mkdirSync(runtime,{recursive:true});
     store=new DatabaseSync(join(runtime,'study.sqlite'));
     store.exec('PRAGMA busy_timeout=200; PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS studies(id INTEGER PRIMARY KEY,body TEXT NOT NULL)');
   }
   const current=store?.prepare('SELECT body FROM studies WHERE id=1').get();
   const saved=JSON.parse(current?String(current.body):existsSync(path)?readFileSync(path,'utf8'):'[]');
   if(!Array.isArray(saved)||saved.some(r=>!r||!Number.isFinite(r.at)||!Number.isFinite(r.end)))throw Error();
   rows=saved;dirty=!!store&&!current;
 }catch{issue='Study archive unreadable'}
 let active=rows.filter(p=>!p.outcome);
 let summary=summarize(rows);
 function flush(){
   if(!store||!dirty||Date.now()<retryAt)return;
   try{
     store.prepare('INSERT OR REPLACE INTO studies VALUES(1,?)').run(JSON.stringify(rows));
     dirty=false;issue='';
   }catch{retryAt=Date.now()+5000;issue='Study checkpoint retry pending'}
 }
 function record(q:MarketQuote,l:SetupLevels,score:number,reason:string,cost:number){
   if(!file||issue||q.timestamp<((rows.at(-1)?.at??0)-((rows.at(-1)?.at??0)%60000))+60000)return;
   const p:Live={at:q.timestamp,end:q.timestamp,engine:'DECISION_ENGINE',side:l.direction==='BUY'?1:-1,score,reason,
     entry:l.direction==='BUY'?q.ask:q.bid,stop:l.stopLossPrice,tp:l.tp1Price,outcome:'',net:0,provider:q.provider!,symbol:q.symbol,cost};
   if(!(p.side*(p.entry-p.stop)>0&&p.side*(p.tp-p.entry)>0))return;
   rows.push(p);active.push(p);if(rows.length>5000)rows.shift();
   dirty=true;
 }
 function tick(books:MarketQuote[],now:number){
   if(!file||issue&&!store)return;
   for(const p of active){
     if(durable&&p.symbol==="MT5:XAUUSD"&&p.provider==="MT5 Terminal ("+(process.env.MT5_GOLD_SYMBOL||"XAUUSDm")+")")continue;
     const q=books.find(q=>q.provider===p.provider&&q.symbol===p.symbol);
     if(q){
       const move=p.side*((p.side===1?q.bid:q.ask)-p.entry)/Math.abs(p.entry-p.stop);
       p.mfe=Math.max(0,p.mfe??0,move);p.mae=Math.min(0,p.mae??0,move);
     }
     if(q)markTrial(p,q.timestamp,q.bid,q.ask,p.cost);
     if(!p.outcome&&now-p.end>5000)p.outcome='Gap';
     if(p.outcome)dirty=true;
   }
   if(durable&&rec.run(rows,now))dirty=true;
   active=rows.filter(p=>!p.outcome);
   if(dirty){summary=summarize(rows);void flush()}
   if(now-updated>60000){
     updated=now;
     try{if(existsSync(file+'.replay'))history=JSON.parse(readFileSync(file+'.replay','utf8'))}catch{history=undefined}
   }
 }
 return {record,tick,rows:()=>rows,report:()=>({review:review(rows),ticks:rec.get(),history,issue,summary,backlog:active.filter(p=>Date.now()-p.end>10000).length,pending:active.length,latest:rows.slice(-6).reverse()})};
}
