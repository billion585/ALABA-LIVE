import type {SetupOutcomeRecord as Signal} from '../types/trading';
export const spot=(s:string)=>/^(?:(?:MT5|OANDA|FOREXCOM|SWISSQUOTE):XAUUSD|TVC:GOLD|XAUUSD|GOLD)$/.test(s);
function open(){
  return new Promise<IDBDatabase>((resolve,reject)=>{
    const request=indexedDB.open('alaba-spot-history',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('signals',{keyPath:'id'});
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>resolve(request.result);
  });
}
let previous=new Map<string,Signal>();
let queue=Promise.resolve();
export async function restore(){
  const db=await open();
  try{
    return await new Promise<Signal[]>((resolve,reject)=>{
      const req=db.transaction('signals').objectStore('signals').getAll();
      req.onerror=()=>reject(req.error);
      req.onsuccess=()=>resolve((req.result as Signal[]).filter(r=>spot(r.symbol)&&(!r.feedSymbol||spot(r.feedSymbol))));
    });
  }finally{db.close()}
}
export function persist(rows:Signal[]){
  queue=queue.catch(()=>{}).then(async()=>{
    const db=await open();
    try{
      await new Promise<void>((resolve,reject)=>{
        const tx=db.transaction('signals','readwrite');
        tx.oncomplete=()=>resolve();
        tx.onabort=()=>reject(tx.error);
        const store=tx.objectStore('signals');
        const current=new Set(rows.map(r=>r.id));
        for(const id of previous.keys()) if(!current.has(id)) store.delete(id);
        for(const row of rows) if(previous.get(row.id)!==row) store.put(row);
      });
      previous=new Map(rows.map(r=>[r.id,r]));
    }finally{db.close()}
  });
  return queue;
}
export function attachTicks(rows:Signal[],data:any){
  if(!Array.isArray(data)||!data.length)throw Error('Expected an array of tick histories');
  const result=[...rows], seen=new Set();
  for(const {id,symbol,provider,path} of data){
    const i=result.findIndex(r=>r.id===id),r=result[i];
    if(!r?.resolvedAt||seen.has(id)||!spot(symbol)||symbol!==(r.feedSymbol||r.symbol)||
       typeof provider!=='string'||!provider.trim()||(r.provider&&r.provider!==provider)||
       !Array.isArray(path)||path.length<2)throw Error('Missing or conflicting source, ID or closed signal');
    seen.add(id);
    let last=r.generatedAt-1;
    for(const point of path){
      if(!Array.isArray(point)||point.length!==3)throw Error('Invalid tick shape');
      const [ts,bid,ask]=point;
      if(!Number.isSafeInteger(ts)||ts<=last||ts>r.resolvedAt||!Number.isFinite(bid)||!Number.isFinite(ask)||bid<=500||ask<=bid)
        throw Error('Invalid or out-of-order tick');
      last=ts;
    }
    if(path[0][0]-r.generatedAt>5000||r.resolvedAt-last>5000)throw Error('History does not cover the signal window');
    result[i]={...r,importedPath:path,importedProvider:provider};
  }
  return result;
}
export function statement(data:unknown){
  if(!Array.isArray(data)||!data.length)throw Error('Expected closed fills');
  const tickets=new Set<string>();
  let net=0,peak=0,drawdown=0,wins=0;
  for(const f of [...data].sort((a,b)=>a.closedAt-b.closedAt)){
    if(typeof f.ticket!=='string'||!f.ticket.trim()||tickets.has(f.ticket)||!spot(f.symbol)||f.currency!=='USD'||
       !Number.isSafeInteger(f.closedAt)||f.closedAt<=0||f.closedAt>Date.now()||
       ![f.grossUsd,f.commissionUsd,f.swapUsd,f.feesUsd].every(Number.isFinite)||f.commissionUsd<0||f.feesUsd<0)
      throw Error('Invalid, duplicate or non-USD fill');
    tickets.add(f.ticket);
    const pnl=f.grossUsd-f.commissionUsd+f.swapUsd-f.feesUsd;
    wins+=Number(pnl>0);net+=pnl;peak=Math.max(peak,net);drawdown=Math.max(drawdown,peak-net);
  }
  return {count:data.length,wins,net,drawdown};
}
