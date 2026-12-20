import {summarize,type Trial} from './src/engine/scoreStudy';
import {execFile} from 'node:child_process';
import {connectJournal} from './journal';
import {createHash} from 'node:crypto';
import {ledgerAlerts} from './src/services/ledgerAlerts';
import type {Position,AccountRiskConfig,SetupOutcomeRecord} from './src/types/trading';
import type {Watch} from './src/engine/approvalWatch';

type Notice={key:string;title:string;body:string;at:number;tries:number;status:string;next:number};
type Receipt={quoteAge?:number;newsBlocked?:boolean;tag?:string;stop?:number;side?:string;expected?:number;broker?:any;id:string;at:number;status:string;ticket?:string;price?:number};
export type Store={events:Notice[];orders:Receipt[];muted:boolean;paused:boolean};
export function demoDesk(file:string,reader:()=>any){
 const path=file+'.desk',active=!!file&&process.env.LOCAL_QA!=='1'&&process.env.HOST==='127.0.0.1'&&process.env.GOLDX_DEMO==='1';
 let data:Store={events:[],orders:[],muted:false,paused:false},error='',busy=false,first=true,lastTab=0;
 let reportAt=0,daily:any=[],reportIssue='';
 function reports(rows:Trial[],watches:Watch[]){
   if(!journal||Date.now()<reportAt)return;
   const now=Date.now(),day=(t:number)=>Math.floor((t+3600000)/86400000);
   const today=day(now);
   try{
     for(const key of [today-1,today]){
       const inDay=(at:number)=>day(at)===key;
       const date=new Date(key*86400000).toISOString().slice(0,10);
       const orders=data.orders.filter(o=>o.broker?.closed&&inDay(o.broker.exitAt));
       const sample=rows.filter(r=>inDay(r.at));
       const {n,wins,gaps,net}=summarize(sample);
       const engines=['DECISION_ENGINE','AURA_CORE_V5','M1_10_STAGE','GEMINI_NEON_V2','DAEMON_PIPELINE'].map(engine=>{
         const all=watches.filter(w=>w.engine===engine&&inDay(w.at));
         const done=all.filter(w=>w.stage==='Closed'&&w.result&&!w.result.truncated&&Number.isFinite(w.result.realizedR));
         const score=done.reduce((s,w)=>s+w.result!.realizedR-(w.result!.costR??0),0);
         return {engine,approvals:all.length,closed:done.length,score:+score.toFixed(2)};
       });
       const entry={date,generated:now,notifications:data.events.filter(e=>inDay(e.at)).length,brokerExits:orders.length,
         booked:+orders.reduce((s,o)=>s+o.broker.net,0).toFixed(2),engines,n,wins,gaps,net};
       journal.db.prepare('INSERT OR REPLACE INTO reports VALUES(?,?)').run(date,JSON.stringify(entry));
     }
     daily=journal.db.prepare('SELECT body FROM reports ORDER BY day DESC LIMIT 7').all().map(r=>JSON.parse(String(r.body)));
     reportAt=now+60000;reportIssue='';
   }catch{reportIssue='Daily report pending';reportAt=now+5000}
 }
 let journal:ReturnType<typeof connectJournal>|undefined,retryAt=0,failures=0;
 function fail(e:unknown){
   error='Desk storage paused / '+((e as any)?.code||'verify archive');
   retryAt=Date.now()+Math.min(30000,500*2**Math.min(6,failures++));
   console.warn(new Date().toISOString(),error);
 }
 function open(){
   try{journal=connectJournal(path);data=journal.data;error='';failures=0}
   catch(e){fail(e)}
 }
 if(active)open();
 function save(){
   if(!active||!journal)return false;
   try{journal.commit(data);error='';failures=0;return true}
   catch(e){fail(e);return false}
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
 function send(p:Pick<Position,"id"|"symbol"|"direction"|"entryPrice"|"originalStopLoss"|"tp1"|"initialLots"|"confirmedBy"> & {links:string[]},risk:AccountRiskConfig,at:number,newsBlocked?:boolean){
   if(!active||error||data.orders.some(o=>o.id===p.id))return;
   const ok=ready()&&p.symbol==='MT5:XAUUSD'&&p.confirmedBy?.includes('DECISION_ENGINE')&&p.confirmedBy.length>=2&&p.links.length && !newsBlocked && Date.now()>=at && Date.now()-at<5000;
   const tag="GX"+createHash("sha256").update(p.id).digest("hex").slice(0,20);
   const order:Receipt={quoteAge:Date.now()-at,newsBlocked,tag,id:p.id,at,stop:p.originalStopLoss,expected:p.entryPrice,side:p.direction,status:ok?'Submitted for checks':'Skipped / demo unavailable or unverified'};
   data.orders.unshift(order);
   if(!save()){order.status='Cancelled / journal unavailable';return}
   if(!ok)return;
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
   child.stdin?.end(JSON.stringify({tag,at,direction:p.direction,entry:p.entryPrice,stop:p.originalStopLoss,tp:p.tp1,
     spread:risk.maxAllowedSpreadUSD,risk:risk.maxRiskPerTradePercent,lots:p.initialLots}));
 }
 function tick(watches:Watch[],signals:SetupOutcomeRecord[],positions:Position[],rows:Trial[]=[]){
   if(!active)return;
   if(error){if(Date.now()<retryAt)return;if(!journal)open();else save();if(error)return}
   let dirty=false;
   const snapshot=reader()?.stats;
   for(const item of snapshot?.broker??[]){
     const receipt=data.orders.find(o=>o.ticket===item.ticket||item.tag&&o.tag===item.tag);
     if(!receipt||receipt.broker?.closed)continue;
     const next={...item,protection:item.protection??receipt.broker?.protection,
       slippage:receipt.expected===undefined?null:+((receipt.side==='BUY'?1:-1)*(item.fill-receipt.expected)).toFixed(4)};
     if(JSON.stringify(receipt.broker)===JSON.stringify(next))continue;
     receipt.ticket=item.ticket;
     if(!item.closed)receipt.status='Filled';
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
   reports(rows,watches);first=false;
   if(dirty&&!save()||busy)return;
   const now=Date.now(),n=data.events.find(e=>e.status==='Queued'&&e.next<=now);
   if(!n)return;
   if(data.muted||now-lastTab<4500&&!n.key.startsWith("demo/")&&!n.key.startsWith("approval/")||now-n.next>300000){n.status=data.muted?'Muted':now-lastTab<4500?'Browser active':'Expired';save();return}
   if(n.tries>=3){n.status='Failed';save();return}
   n.tries++;n.next=now+10000*n.tries;
   if(!save())return;
   busy=true;
   execFile('py',['-3.12','-B','goldx_notify.py'],{windowsHide:true,timeout:18000,
     env:{...process.env,GOLDX_TITLE:n.title,GOLDX_BODY:n.body,GOLDX_EVENT:n.key}},err=>{
       n.status=err?n.tries>=3?'Failed':'Queued':'Windows accepted';busy=false;save();
   });
 }
 return {send,tick,history:()=>data.orders.filter(o=>o.broker?.closed).map(o=>({
   id:o.id,symbol:'MT5:XAUUSD',openTime:o.at,closeTime:o.broker.exitAt,direction:o.side,
   realizedPnL:o.broker.net,status:o.broker.net<0?'CLOSED_SL':'CLOSED_TP1',
   entryPrice:o.broker.fill,originalStopLoss:o.stop,initialLots:o.broker.volume,contractAtEntry:100
 } as Position)).sort((a,b)=>b.closeTime!-a.closeTime!),audit:()=>{
   const filled=data.orders.filter(o=>o.ticket||o.broker);
   const tickets=filled.map(o=>o.ticket).filter(Boolean);
   return {receipts:filled.length,unknown:filled.filter(o=>o.quoteAge==null||o.newsBlocked==null).length,
     stale:filled.filter(o=>o.quoteAge!=null&&(o.quoteAge<0||o.quoteAge>=5000)).length,
     news:filled.filter(o=>o.newsBlocked).length,
     repeated:Math.max(tickets.length-new Set(tickets).size,filled.length-new Set(filled.map(o=>o.id)).size),
     exits:filled.filter(o=>o.broker?.closed).slice(0,20).map(o=>({id:o.id,at:o.broker.exitAt,net:o.broker.net,
       slip:o.broker.slippage,delay:o.quoteAge}))};
 },tab:()=>{lastTab=Date.now()},change:(paused:boolean,muted:boolean)=>{
   if(!journal||error)return false;
   if(typeof paused==='boolean')data.paused=paused;
   if(typeof muted==='boolean')data.muted=muted;
   return save();
 },report:()=>{
   const r=reader();
   return {daily,reportIssue,storage:journal?'SQLite':'Offline',failures,active,ready:!!ready(),error,paused:data.paused,muted:data.muted,stats:r?.demo&&Date.now()-r.updated<4000?r.stats:null,events:data.events.slice(0,30),orders:data.orders.slice(0,10)}
 }};
}
