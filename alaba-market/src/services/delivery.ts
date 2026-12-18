type Item={key:string;title:string;body:string;silent:boolean;at:number;tries:number;state:string};
const store='goldx.delivery.v1';
let memory:Item[]=[],volatile=false;
export function receipts():Item[]{
 if(!volatile)try{const items=JSON.parse(localStorage.getItem(store)||'[]');if(Array.isArray(items))return items.filter(x=>x&&typeof x.key==='string'&&Number.isFinite(x.at))}catch{}
 return memory;
}
function save(item:Item){
 memory=[item,...receipts().filter(r=>r.key!==item.key)].slice(0,200);
 try{localStorage.setItem(store,JSON.stringify(memory))}catch{volatile=true}
}
const pending=new Set<string>();
async function deliver(item:Item){
 if(pending.has(item.key))return;
 pending.add(item.key);
 try{
 const run=async()=>{
 const old=receipts().find(r=>r.key===item.key);
 if(old&&(old.at>item.at||old.at===item.at&&(old.state!=='Queued'||old.tries>item.tries)))return;
 if(Date.now()-item.at>120000||item.tries>=3){save({...item,state:'Expired'});return}
 if(!('Notification' in window)||Notification.permission!=='granted'){save({...item,state:'Permission blocked'});return}
 item.tries++;save(item);
 const opts={body:item.body,tag:item.key,silent:item.silent};
 try{
   if('serviceWorker' in navigator){
     const reg=await Promise.race([navigator.serviceWorker.register('/goldx-notifications.js').then(()=>navigator.serviceWorker.ready),new Promise<never>((_,reject)=>setTimeout(reject,4000))]);
     await reg.showNotification(item.title,opts);
   }else throw Error('Use desktop notification');
   save({...item,state:'Browser accepted'});
 }catch{
   try{new Notification(item.title,opts);save({...item,state:'Submitted'})}
   catch{if(item.tries>=3)save({...item,state:'Failed'});
     else setTimeout(()=>void deliver(item),3000*item.tries)}
 }
 };
 if(navigator.locks)await navigator.locks.request('goldx/'+item.key,run);else await run();
 }catch{save({...item,state:'Failed'})}finally{pending.delete(item.key)}
}
export function dispatch(key:string,title:string,body:string,silent:boolean,cooldown:number){
 const at=Date.now();
 if(receipts().some(x=>x.key===key&&at-x.at<cooldown))return;
 void deliver({key,title,body,silent,at,tries:0,state:'Queued'});
}
if(typeof window!=='undefined')for(const r of receipts())if(r.state==='Queued')void deliver(r);
