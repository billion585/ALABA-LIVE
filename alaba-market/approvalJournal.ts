import {existsSync,readFileSync,renameSync,writeFileSync} from 'node:fs';
import {advanceWatch,makeWatch,type Plan,type Watch} from './src/engine/approvalWatch';
import type {MarketQuote} from './src/types/trading';

// Separate observation ledger. Browser proposals cannot enter the broker, account or model training sets.
export function approvalJournal(file:string){
 const path=file+'.approvals.json';
 let rows:Watch[]=[],error='',dirty=false,checkpoint=0;
 if(file&&existsSync(path)){
   try{
     const stored=JSON.parse(readFileSync(path,'utf8'));
     if(!Array.isArray(stored)||stored.some(w=>!makeWatch(w,Date.now())||!w.id))throw Error();
     rows=stored;
   }catch{error='Cannot read approval journal. Original preserved.'}
 }
 const active=(w:Watch)=>w.stage==='Pending'||w.stage==='Tracking';
 function save(){
   if(!file||!dirty||error)return;
   try{
     writeFileSync(path+'.tmp',JSON.stringify(rows));
     renameSync(path+'.tmp',path);
     checkpoint=Date.now();dirty=false;
   }catch{error='Approval checkpoint failed. Check local storage.'}
 }
 function record(plan:Plan){
   const now=Date.now();
   const w=makeWatch(plan,now);
   if(!w||error)return null;
   const duplicate=rows.find(r=>r.engine===w.engine&&r.symbol===w.symbol&&r.direction===w.direction&&r.provider===w.provider&&
     (r.id===w.id||r.fingerprint===w.fingerprint&&Math.abs(r.at-w.at)<900000||
       Math.abs(r.at-w.at)<60000&&r.entry===w.entry&&r.stop===w.stop&&r.tp1===w.tp1&&r.tp2===w.tp2));
   if(duplicate)return duplicate.id;
   rows.unshift(w);dirty=true;save();
   return error?null:w.id;
 }
 function mark(books:MarketQuote[],now:number){
   let transition=false;
   for(const w of rows){
     if(!active(w))continue;
     const q=books.find(b=>b.symbol===w.symbol&&b.provider===w.provider);
     const stage=w.stage,stop=w.result?.activeStopLossPrice;
     if(advanceWatch(w,q,now)){
       dirty=true;
       if(stage!==w.stage||stop!==w.result?.activeStopLossPrice)transition=true;
     }
   }
   if(transition||now-checkpoint>=10000)save();
 }
 return {record,mark,all:()=>rows,report:()=>({error,count:rows.length,
   rows:rows.filter((r,i)=>active(r)||i<12).map(w=>({...w,result:w.result?{...w.result,path:undefined,auditTrail:[]}:undefined}))})};
}
