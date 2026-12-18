import {existsSync,readFileSync} from 'node:fs';
import {writeFile,rename} from 'node:fs/promises';
import {markTrial,summarize,type Trial} from './src/engine/scoreStudy';
import type {MarketQuote,SetupLevels} from './src/types/trading';
type Live=Trial&{provider:string;symbol:string;cost:number};
export function liveStudy(file:string){
 const path=file+'.forward-study';
 let rows:Live[]=[],issue='',history:any,updated=0,dirty=false,writing=false;
 if(file&&existsSync(path))try{
   const saved=JSON.parse(readFileSync(path,'utf8'));
   if(!Array.isArray(saved)||saved.some(r=>!r||!Number.isFinite(r.at)||!Number.isFinite(r.end)))throw Error();
   rows=saved;
 }catch{issue='Study archive unreadable'}
 let active=rows.filter(p=>!p.outcome);
 let summary=summarize(rows);
 async function flush(){
   if(!file||!dirty||writing||issue)return;
   writing=true;dirty=false;
   try{await writeFile(path+'.tmp',JSON.stringify(rows));await rename(path+'.tmp',path)}
   catch{issue='Study archive unavailable'}
   finally{writing=false;if(dirty)void flush()}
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
   if(!file||issue)return;
   for(const p of active){
     const q=books.find(q=>q.provider===p.provider&&q.symbol===p.symbol);
     if(q)markTrial(p,q.timestamp,q.bid,q.ask,p.cost);
     if(!p.outcome&&now-p.end>5000)p.outcome='Gap';
     if(p.outcome)dirty=true;
   }
   active=active.filter(p=>!p.outcome);
   if(dirty){summary=summarize(rows);void flush()}
   if(now-updated>60000){
     updated=now;
     try{if(existsSync(file+'.replay'))history=JSON.parse(readFileSync(file+'.replay','utf8'))}catch{history=undefined}
   }
 }
 return {record,tick,report:()=>({history,issue,summary,pending:active.length,latest:rows.slice(-6).reverse()})};
}
