// Standalone process. No trading, account, order or server modules.
import {createReadStream,writeFileSync,renameSync} from 'node:fs';
import {createInterface} from 'node:readline';
import {validateSetup} from './src/engine/validator.ts';
import {panel} from './src/engine/paperConsensus.ts';
import {DEFAULT_RISK_CONFIG as risk,DEFAULT_GOLD_SPECS as spec} from './src/engine/riskEngine.ts';
import {markTrial,summarize} from './src/engine/scoreStudy.ts';
const file='.paper-3000.json',cost=spec.defaultSlippage+spec.commissionPerLot/spec.contractSize;
const data={},rows=[],pending=[],reasons={},engines=['DECISION_ENGINE','AURA_CORE_V5','M1_10_STAGE','GEMINI_NEON_V2','DAEMON_PIPELINE'];
let now=0,header,minute=0,count=0,evaluations=0,errors=0;
const RealDate=Date,clock=RealDate.now;
class ReplayClock extends RealDate{
 constructor(...args){if(args.length)super(...args);else super(now)}
 static now(){return now}
}
function bars(key,ms){
 const source=data[key],end=Math.floor(now/ms)*ms;
 while(source.index<source.array.length&&source.array[source.index].timestamp+ms<=end)source.index++;
 let start=source.index;
 while(start>0&&source.index-start<300&&source.array[start-1].timestamp===end-ms*(source.index-start+1)&&source.array[start-1].volume>=2)start--;
 return source.array.slice(start,source.index);
}
function add(engine,direction,entry,stop,tp,score,reason){
 const side=direction==='BUY'?1:-1;
 if(!(side*(entry-stop)>0&&side*(tp-entry)>0))return;
 const row={at:now,end:now,engine,side,entry,stop,tp,score,reason,outcome:'',net:0};
 rows.push(row);pending.push(row);
}
let q;
const limits=[],limitStats={proposed:0,filled:0,expired:0,gaps:0};
const evaluate=panel(p=>{
 if(p.engine==='DECISION_ENGINE')return;
 if(p.limit){limits.push({...p,last:now});limitStats.proposed++;return}
 const entry=p.direction==='BUY'?q.ask:q.bid;
 if(Math.abs(entry-p.entry)<=q.spread)add(p.engine,p.direction,entry,p.stop,p.tp1,-1,'market proposal');
});
for await(const line of createInterface({input:createReadStream(file+'.ticks')})){
 if(!header){
   header=JSON.parse(line);
   for(const key of ['m1','m5','m15','h1'])data[key]={index:0,array:header[key].map(([timestamp,open,high,low,close,volume])=>({timestamp,open,high,low,close,volume,isClosed:true}))};
   continue;
 }
 const [t,bid,ask]=line.split(',').map(Number);
 if(t<=now||!(ask>bid&&bid>500))continue;
 now=t;count++;
 for(let i=pending.length-1;i>=0;i--){
   markTrial(pending[i],t,bid,ask,cost);
   if(pending[i].outcome)pending.splice(i,1);
 }
 for(let i=limits.length-1;i>=0;i--){
   const p=limits[i],buy=p.direction==='BUY',entry=buy?ask:bid,mark=buy?bid:ask;
   if(t-p.last>5000)limitStats.gaps++;
   else if(t-p.at>60000||(buy?mark<=p.stop||mark>=p.tp1:mark>=p.stop||mark<=p.tp1))limitStats.expired++;
   else if((buy?entry<=p.entry:entry>=p.entry)&&Math.abs(entry-p.entry)<=ask-bid&&ask-bid<=risk.maxAllowedSpreadUSD){
     add(p.engine,p.direction,entry,p.stop,p.tp1,-1,'observed limit retest');limitStats.filled++;
   }else{p.last=t;continue}
   limits.splice(i,1);
 }
 if(Math.floor(t/60000)===minute||ask-bid>risk.maxAllowedSpreadUSD)continue;
 minute=Math.floor(t/60000);
 if(t%60000>5000)continue;
 const m1=bars('m1',60000),m5=bars('m5',300000),m15=bars('m15',900000),h1=bars('h1',3600000);
 if(m1.length<25)continue;
 const bias=m15.length<3?'NEUTRAL':m15.at(-1).close>m15.at(-3).close?'BULLISH':m15.at(-1).close<m15.at(-3).close?'BEARISH':'NEUTRAL';
 const provider='MT5 Terminal ('+header.symbol+')';
 q={symbol:'MT5:XAUUSD',bid,ask,mid:(bid+ask)/2,price:(bid+ask)/2,timestamp:t,spread:ask-bid,provider,ageMs:0,receivedAt:t,isStale:false,tickCount:1,sourceType:'REST_POLL',dataState:'LIVE_VERIFIED',validationStatus:'LIVE_VERIFIED'};
 let trial;
 globalThis.Date=ReplayClock;
 try{
   const c=validateSetup({quote:q,candles:m1,m1Candles:m1,m5Candles:m5,m15Candles:m15,h1Candles:h1,htfBias:bias,activePositionsCount:0,currentDailyDrawdownPercent:0,macroBlackoutActive:false,riskConfig:risk,specs:spec,websocketConnected:true,enforceTargetFloor:true,study:(levels,score)=>{trial={levels,score}}});
   const reason=(c.primaryRejectionReason||c.status).split(' (')[0].slice(0,100);
   reasons[reason]=(reasons[reason]||0)+1;
   if(trial){
     const {levels:l,score}=trial;
     add(engines[0],l.direction,l.direction==='BUY'?ask:bid,l.stopLossPrice,l.tp1Price,score,reason);
   }
   evaluate(c,m1,m5,m15,h1,[q],risk,{status:'LIVE',lastFetchedAt:t,isBlackoutActive:false,upcomingEvents:[],activeBlackoutEvent:null},0);
   evaluations++;
 }catch(e){if(!errors++)console.error(e.message)}
 finally{globalThis.Date=RealDate}
}
const report={at:clock(),limitStats,count,evaluations,errors,reasons:Object.entries(reasons).sort((a,b)=>b[1]-a[1]).slice(0,6),
 profiles:engines.map(engine=>({engine,...summarize(rows.filter(r=>r.engine===engine))}))};
console.log(JSON.stringify(report));
if(!evaluations||errors)process.exitCode=1;
else for(const [name,item] of [['.replay-rows',rows],['.replay',report]]){
 writeFileSync(file+name+'.tmp',JSON.stringify(item));renameSync(file+name+'.tmp',file+name);
}
