import {execFile} from 'node:child_process';
import {existsSync,readFileSync,writeFileSync,renameSync} from 'node:fs';
import {ledgerAlerts} from './src/services/ledgerAlerts';
import type {Position,AccountRiskConfig,SetupOutcomeRecord} from './src/types/trading';
import type {Watch} from './src/engine/approvalWatch';

type Notice={key:string;title:string;body:string;at:number;tries:number;status:string;next:number};
type Receipt={stop?:number;side?:string;expected?:number;broker?:any;id:string;at:number;status:string;ticket?:string;price?:number};
type Store={events:Notice[];orders:Receipt[];muted:boolean;paused:boolean};
export function demoDesk(file:string,reader:()=>any){
 const path=file+'.desk',active=!!file&&process.env.LOCAL_QA!=='1'&&process.env.HOST==='127.0.0.1'&&process.env.GOLDX_DEMO==='1';
 let data:Store={events:[],orders:[],muted:false,paused:false},error='',busy=false,first=true,lastTab=0;
 if(active&&existsSync(path))try{
   const loaded=JSON.parse(readFileSync(path,'utf8'));
   if(!Array.isArray(loaded.events)||!Array.isArray(loaded.orders))throw Error();
   data=loaded;
 }catch{error='GOLDX desk archive unavailable'}
 function save(){
   if(!active||error)return false;
   try{writeFileSync(path+'.tmp',JSON.stringify(data));renameSync(path+'.tmp',path);return true}
   catch{error='GOLDX desk checkpoint failed';return false}
 }
 function ready(){
   const r=reader(),now=Date.now();
   return active&&!error&&!data.paused&&r?.demo&&r.permissions&&r.stats&&!r.stats.brokerIssue&&!data.orders.some(o=>o.status==="Submitted for checks"||o.status==="Filled"&&!o.broker?.closed)&&r.state==='Receiving'&&now-r.updated<4000&&now-r.observedAt<=3000&&r.stats.positions?.length===0;
 }
 function add(key:string,title:string,body:string,at:number){
   if(data.events.some(e=>e.key===key))return false;
   const now=Date.now();
   data.events.unshift({key,title,body,at,tries:0,next:now+5000,status:data.muted?'Muted':first&&at<now-60000?'History':'Queued'});
   return true;
 }
 function send(p:Position,risk:AccountRiskConfig,at:number){
   if(!active||error||data.orders.some(o=>o.id===p.id))return;
   const ok=ready()&&p.symbol==='MT5:XAUUSD'&&p.confirmedBy?.includes('DECISION_ENGINE')&&p.confirmedBy.length>=2&&p.review?.links?.length;
   const order:Receipt={id:p.id,at,stop:p.originalStopLoss,expected:p.entryPrice,side:p.direction,status:ok?'Submitted for checks':'Skipped / demo unavailable or unverified'};
   data.orders.unshift(order);
   if(!save()||!ok)return;
   const child=execFile('py',['-3.12','-B','goldx_demo.py','--approved'],{windowsHide:true,timeout:20000},(err,out)=>{
     try{
       if(err)throw err;
       const result=JSON.parse(out);
       order.status=result.status;order.ticket=result.ticket;order.price=result.price;
     }catch{order.status='Unknown response / inspect MT5'}
     if(/unknown|inspect|unavailable/i.test(order.status))data.paused=true;
     add('demo/'+p.id,'MT5 demo / '+p.direction,order.status,Date.now());save();
   });
   child.stdin?.on('error',()=>{});
   child.stdin?.end(JSON.stringify({at,direction:p.direction,entry:p.entryPrice,stop:p.originalStopLoss,tp:p.tp1,
     spread:risk.maxAllowedSpreadUSD,risk:risk.maxRiskPerTradePercent,lots:p.initialLots}));
 }
 function tick(watches:Watch[],signals:SetupOutcomeRecord[],positions:Position[]){
   if(!active||error)return;
   let dirty=false;
   const snapshot=reader()?.stats;
   for(const item of snapshot?.broker??[]){
     const receipt=data.orders.find(o=>o.ticket===item.ticket);
     if(!receipt||receipt.broker?.closed)continue;
     const next={...item,protection:item.protection??receipt.broker?.protection,
       slippage:receipt.expected===undefined?null:+((receipt.side==='BUY'?1:-1)*(item.fill-receipt.expected)).toFixed(4)};
     if(JSON.stringify(receipt.broker)===JSON.stringify(next))continue;
     receipt.broker=next;dirty=true;
     if(item.closed){
       receipt.status='Broker closed';
       add('broker/'+item.ticket+'/exit','MT5 demo closed',item.ticket+' / net '+item.net+' '+snapshot.currency,item.exitAt);
     }else if(item.protection)add('protect/'+item.ticket+'/'+item.protection,'MT5 protection',item.protection,Date.now());
   }
   for(const w of watches)if(add('approval/'+w.id,'Approved / '+w.engine,w.direction+' '+w.symbol+' / '+w.entry,w.at))dirty=true;
   for(const e of ledgerAlerts(watches.flatMap(w=>w.result?[w.result]:[]),signals,positions)){
     if(add(e.dedupeKey,e.title,e.body,e.at))dirty=true;
   }
   first=false;
   if(dirty&&!save()||busy)return;
   const now=Date.now(),n=data.events.find(e=>e.status==='Queued'&&e.next<=now);
   if(!n)return;
   if(data.muted||now-lastTab<4500&&!n.key.startsWith("demo/")&&!n.key.startsWith("approval/")||now-n.next>300000){n.status=data.muted?'Muted':now-lastTab<4500?'Browser active':'Expired';save();return}
   n.tries++;n.next=now+10000*n.tries;
   if(!save())return;
   busy=true;
   execFile('py',['-3.12','-B','goldx_notify.py'],{windowsHide:true,timeout:18000,
     env:{...process.env,GOLDX_TITLE:n.title,GOLDX_BODY:n.body,GOLDX_EVENT:n.key}},err=>{
       n.status=err?n.tries>=3?'Failed':'Queued':'Windows accepted';busy=false;save();
   });
 }
 return {send,tick,tab:()=>{lastTab=Date.now()},change:(paused:boolean,muted:boolean)=>{
   if(typeof paused==='boolean')data.paused=paused;
   if(typeof muted==='boolean')data.muted=muted;
   return save();
 },report:()=>{
   const r=reader();
   return {active,ready:!!ready(),error,paused:data.paused,muted:data.muted,stats:r?.demo&&Date.now()-r.updated<4000?r.stats:null,events:data.events.slice(0,30),orders:data.orders.slice(0,10)}
 }};
}
