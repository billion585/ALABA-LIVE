import type {Plan} from '../engine/approvalWatch';
import type {registerGeneratedSetup} from '../engine/setupOutcomeTracker';
import {usable} from '../engine/evidence';

const key='goldx.approvalQueue.1';
let pending:Plan[]=[];
try{const list=JSON.parse(localStorage.getItem(key)||'[]');if(Array.isArray(list))pending=list}catch{}
const emitted=new Map<string,number>();
let busy=false;
function persist(){
 try{localStorage.setItem(key,JSON.stringify(pending))}catch{console.warn('Approval queue storage unavailable')}
}
export async function flushApprovals(){
 if(busy)return;
 busy=true;
 try{
   while(pending.length){
     const r=await fetch('/api/paper/approvals',{method:'POST',headers:{'Content-Type':'application/json'},
       body:JSON.stringify(pending[0]),signal:AbortSignal.timeout(8000)});
     if(!r.ok&&r.status!==400)break;
     if(r.status===400)console.warn('Invalid approval data refused by server');
     pending.shift();persist();
   }
 }catch{/* retry from the saved queue */}finally{busy=false}
}
export function queueApproval(input:Parameters<typeof registerGeneratedSetup>[1]){
 const q=input.quote;
 if(!q||!usable(q)||q.symbol!==input.symbol||!q.provider)return;
 const id=[q.provider,q.symbol,input.engineSource,input.setupFingerprint,input.direction].join('/');
 const previous=emitted.get(id);
 if(previous&&q.timestamp-previous<900000)return;
 for(const [k,t] of emitted)if(q.timestamp-t>=900000)emitted.delete(k);
 emitted.set(id,q.timestamp);
 pending.push({symbol:q.symbol,provider:q.provider,at:q.timestamp,engine:input.engineSource,
   fingerprint:input.setupFingerprint,direction:input.direction,entry:input.entryPrice,stop:input.stopLossPrice,
   tp1:input.tp1Price,tp2:input.tp2Price,tp3:input.tp3Price,limit:input.zoneLabel?.includes('LIMIT')||false});
 persist();void flushApprovals();
}
export function pendingCount(){return pending.length}
