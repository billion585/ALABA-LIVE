import assert from 'node:assert/strict';
import test from 'node:test';
import {SpotHistory} from './src/engine/spotHistory.ts';
import {brokerCheck,exposure} from './src/engine/exposure.ts';
import {attachTicks,statement} from './src/engine/archive.ts';
import {select,fit} from './src/engine/selection.ts';
import {updateSetupOutcomesWithLiveTick as tick,registerGeneratedSetup as register} from './src/engine/setupOutcomeTracker.ts';
import {DEFAULT_RISK_CONFIG as risk} from './src/engine/riskEngine.ts';
import {createInitialDaemonPipelineState,collectFeedPair,validateFeedPair} from './src/engine/scalpDaemonPipeline.ts';
import {runAllAcceptanceTests} from './src/engine/qaRunner.ts';
const now=Date.now()-10;
const q={bid:2000,ask:2000.2,mid:2000.1,spread:.2,symbol:'OANDA:XAUUSD',provider:'one',timestamp:now,
  ageMs:0,isStale:false,sourceType:'REST_POLL',dataState:'LIVE_VERIFIED',validationStatus:'LIVE_VERIFIED'};
const signal={symbol:q.symbol,provider:q.provider,feedSymbol:q.symbol,engineSource:'M1_10_STAGE',direction:'BUY',
  generatedAt:now,regimeAtSignal:'TRENDING_BULLISH',entryPrice:q.ask,stopLossPrice:1998.2,tp1Price:2005,tp2Price:2007,tp3Price:2010,
  confidenceScore:94,observedFill:true,status:'TRACKING_LIVE',spreadAtSignal:.2,plannedNetRR:2};
const rows=Array.from({length:36},(_,i)=>({...signal,id:String(i),costR:.1,path:[[1,2,3]],
  generatedAt:now-(36-i)*86400000,resolvedAt:now-(36-i)*86400000+10000,realizedR:i%2?1:1.3,status:'HIT_TP2'}));
test('spot-only closed bars cannot be rewritten by a late quote',()=>{
  const h=new SpotHistory(),time=Math.floor(now/60000)*60000;
  for(const ts of [time-1000,time-500,time])assert.ok(h.observe({...q,timestamp:ts},time));
  assert.ok(!h.observe({...q,timestamp:time-200},time));
  assert.ok(!h.observe({...q,symbol:'EURUSD'},now));
  assert.deepEqual(h.read(q.symbol,'1m',10).map(b=>b[5]),[2,1]);
  assert.equal(h.read('TVC:GOLD','1m',1).length,0);
});
test('signals retain more than 600 observations',()=>{
  let active=register([],{...signal,quote:{...q,timestamp:now-1000},generatedAt:now-1000}).records;
  for(let i=1;i<=650;i++)active=tick(active,{...q,timestamp:now-1000+i}).records;
  assert.equal(active[0].path.length,651);assert.ok(!active[0].truncated);
});
test('imported ticks isolated and unordered ticks rejected',()=>{
  const r=rows[0],path=[[r.generatedAt,2000,2000.2],[r.resolvedAt,2001,2001.2]];
  assert.deepEqual(attachTicks([r],[{...r,path}])[0].path,r.path);
  assert.throws(()=>attachTicks([r],[{...r,path:path.reverse()}]));
});
test('statement includes commissions, swaps and fees and rejects duplicates',()=>{
  const f={ticket:'t',symbol:'XAUUSD',closedAt:now,currency:'USD',grossUsd:10,swapUsd:-2,feesUsd:1,commissionUsd:8};
  assert.deepEqual(statement([f]),{count:1,wins:0,net:-1,drawdown:1});
  assert.throws(()=>statement([f,f]));
});
test('server recalculates risk and rejects understated exposure, bad steps and stale books',()=>{
  const p={symbol:'XAUUSD',currency:'USD',feed:q.symbol,balance:10000,equity:9000,riskPercent:1,maxSpread:.35,
    contractSize:100,lotStep:.05,minLotSize:.05,maxLotSize:2,leverage:100,defaultSlippage:.1,commissionPerLot:7};
  const order={symbol:q.symbol,direction:'BUY',entryPrice:q.ask,stopLoss:1998.2,tp1:2005,tp2:2008,lots:.1,riskUsd:23.7};
  assert.equal(brokerCheck(p,order,q,now),null);
  assert.ok(brokerCheck(p,{...order,riskUsd:10},q,now));
  assert.ok(brokerCheck(p,order,q,now+5001));
  assert.equal(exposure(p,.11,2000,1998,.2),Infinity);
  assert.ok(brokerCheck(null,order,q,now));
});
test('chronological fit rejects future leakage, duplicates and deterioration',()=>{
  assert.ok(fit(rows,signal).allowed);
  assert.ok(!fit(rows.slice(0,20),signal).allowed);
  assert.ok(!fit(Array(40).fill(rows[0]),signal).allowed);
  assert.ok(!fit(rows.map(r=>({...r,resolvedAt:now+1})),signal).allowed);
  assert.ok(!fit(rows.map((r,i)=>i>30?{...r,realizedR:-2}:r),signal).allowed);
});
test('paper routing selects qualified leaders and abstains on noise, gaps or news',()=>{
  const bars=Array.from({length:25},(_,i)=>({isClosed:true,timestamp:now-(25-i)*60000,
    low:1999.1+(i-24)*.5,high:2000.2+(i-24)*.5,open:1999.2+(i-24)*.5,close:q.mid+(i-24)*.5,volume:14}));
  const peer={...q,price:q.mid,symbol:'TVC:GOLD',provider:'two'};
  const check=(b=bars,p=[peer],news={},r=[signal,...rows])=>select(r,signal.regimeAtSignal,q,b,p,{status:'LIVE',lastFetchedAt:now,...news},risk,now).pick;
  assert.equal(check()?.signal.engineSource,'M1_10_STAGE');
  assert.equal(check(bars,[peer],{},[signal,...rows].map(r=>({...r,engineSource:'AURA_CORE_V5'})))?.signal.engineSource,'AURA_CORE_V5');
  assert.equal(check(bars,[{...peer,timestamp:now-2400}]),null);
  assert.equal(check(bars,[{...peer,provider:'one (alias)'}]),null);
  assert.equal(check(bars,[{...peer,provider:'synthetic'}]),null);
  assert.equal(check(bars.slice(1)),null);assert.equal(check(bars,[]),null);
  assert.equal(check(bars,[peer],{isBlackoutActive:true}),null);
  assert.equal(check([...bars.slice(0,-1),{...bars.at(-1),high:2010}]),null);
});
test('missing peer cannot confirm a single data source',async()=>{
  const pair=await collectFeedPair(q,{},0);
  assert.equal(validateFeedPair(pair.feedA,pair.feedB,false).valid,false);
});
test('application acceptance suite',()=>{
  const checks=runAllAcceptanceTests();
  assert.ok(checks.length>=30);assert.deepEqual(checks.filter(x=>!x.passed).map(x=>x.testId),[]);
});

test('history restore validates all OHLC before replacing bars',()=>{
  const h=new SpotHistory();h.observe(q,now);
  const restored=new SpotHistory(), data=h.snapshot();
  restored.restore(JSON.parse(JSON.stringify(data)),now);
  assert.deepEqual(restored.read(q.symbol,'1m',1),h.read(q.symbol,'1m',1));
  data[0].bars[0][1][0][3]=1;
  assert.throws(()=>restored.restore(data,now));
  assert.equal(restored.read(q.symbol,'1m',1)[0][3],q.mid);
});
test('daemon starts without claiming tests passed or repairs applied',()=>{
  const report=createInitialDaemonPipelineState().selfHeal;
  assert.equal(report.testsPassed,0);assert.equal(report.allPassed,false);assert.equal(report.patchApplied,false);
});

import {pickVenue,sourceTime} from './src/engine/feedRouter.ts';
test('fresh fallback respects provider, pin, expiry and time skew',()=>{
 const a='OANDA:XAUUSD', b='SWISSQUOTE:XAUUSD', now=10000;
 const q={symbol:b,bid:2400,ask:2400.5,price:2400.25,spread:.5,provider:'fixture',timestamp:now};
 assert.equal(pickVenue(a,{[b]:q},now,false),b);
 assert.equal(pickVenue(a,{[b]:q},now,true),a);
 assert.equal(pickVenue(a,{[b]:q},now+5001,false),a);
 assert.equal(pickVenue(b,{[a]:{...q,symbol:a},[b]:q},now,false),b);
 assert.equal(pickVenue(a,{[b]:{...q,symbol:a}},now,false),a);
 assert.equal(sourceTime(12001,now),null);
 assert.equal(sourceTime(4999,now),null);
 assert.equal(sourceTime(11000,now),now);
});

import {continuous,settingsValid} from './paperService.ts';
import {createInitialBotState,processCandidateForExecution,updatePositionsWithQuote} from './src/engine/botEngine.ts';
import {calculatePreciseSetupLevels} from './src/engine/riskEngine.ts';
import {commentary} from './openaiAudit.ts';
import {snapshot} from './src/engine/auditSnapshot.ts';
test('paper account preserves equity offset, caps size and books partial exits',()=>{
 const r={...risk,equity:9200,lotCap:.05};
 const book={...q,timestamp:Date.now()};
 assert.ok(settingsValid(r));assert.ok(!settingsValid({...r,lotCap:.015}));
 const levels=calculatePreciseSetupLevels('BUY',book.ask,1998.2,.2,r);
 assert.equal(levels.positionSizeLots,.05);
 let bot=updatePositionsWithQuote(createInitialBotState(10000,9200),book);
 assert.equal(bot.equity,9200);
 bot=processCandidateForExecution(bot,{id:'demo',status:'BUY QUALIFIED',quoteSnapshot:book,levels},r);
 assert.equal(bot.positions[0].initialLots,.05);
 const advance=bid=>updatePositionsWithQuote(bot,{...book,bid,ask:bid+.2,mid:bid+.1,timestamp:Date.now()});
 bot=advance(levels.tp1Price);
 assert.ok(bot.positions[0].tp1Hit&&bot.positions[0].stopLoss>=book.ask);
 bot=advance(levels.tp3Price);
 assert.equal(bot.closedTrades[0].status,'CLOSED_TP3');
 assert.equal(bot.equity,bot.balance-800);
 assert.equal(+(bot.balance-10000).toFixed(2),bot.closedTrades[0].realizedPnL);
});
test('server history rejects gaps, singleton and unclosed minutes',()=>{
 const h=new SpotHistory(),t=Math.floor(Date.now()/60000)*60000;
 for(const delta of [-180000,-179000,-120000,-60000,-59000,0])h.observe({...q,timestamp:t+delta},t+delta);
 assert.equal(continuous(h,q.symbol,'1m',60000,t).length,1);
});
test('offline audit suppresses stale levels and optional commentary excludes account values',async()=>{
 const c={quoteSnapshot:{...q,isStale:true},gateResults:[],balance:1234567,levels:{positionSizeLots:1}};
 assert.equal(snapshot(c).gateAuditSummary,'Data blocked');
 assert.equal(await commentary(c,'fixture','demo',async(url,opts)=>{
 assert.ok(!opts.body.includes('1234567'));assert.equal(JSON.parse(opts.body).store,false);
 return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:'Snapshot'}]}]});
 }),'Snapshot');
});

test('five-engine parity in daylight and rollover protection at night',()=>{
 const real=Date.now;
 try{
   for(const h of [0,8,14,19,22]){
     Date.now=()=>Date.UTC(2026,11,15,h,24,30);
     const check=runAllAcceptanceTests().find(x=>x.testId==='TC-29');
     assert.equal(check.passed,true,h+' '+check.diagnosticDetails);
     assert.equal(check.expectedStatus,h<1||h>=21?'NO QUALIFIED SETUP':'BUY QUALIFIED');
   }
 }finally{Date.now=real}
});

import {installPaper} from './paperService.ts';
import {writeFileSync,readFileSync,unlinkSync} from 'node:fs';
test('background worker restores a paused account, manages TP1 and closes the runner after restart',t=>{
  t.mock.timers.enable({apis:['setInterval','setTimeout']});
  const file='node_modules/.paper-fixture-'+process.pid+'.json';
  const book={...q,timestamp:Date.now()};
  const levels=calculatePreciseSetupLevels('BUY',book.ask,1998.2,.2,risk);
  const bot=processCandidateForExecution(createInitialBotState(),{id:'test',status:'BUY QUALIFIED',quoteSnapshot:book,levels},risk);
  bot.enabled=false;
  writeFileSync(file,JSON.stringify({version:1,bot,risk:{...risk,equity:10000,lotCap:1},source:q.provider,entries:1,revision:0,rows:[]}));
  t.after(()=>unlinkSync(file));
  let price=levels.tp1Price,ts=Date.now()-200;
  const launch=()=>installPaper({get(){},post(){}},new SpotHistory(),()=>({[q.symbol]:{...book,price,bid:price,ask:price+.2,timestamp:ts}}),()=>null,34180,file);
  launch();t.mock.timers.tick(1000);
  const restored=()=>JSON.parse(readFileSync(file,'utf8')).bot;
  assert.equal(restored().positions[0].tp1Hit,true);
  assert.ok(restored().positions[0].stopLoss>=book.ask);
  t.mock.timers.reset();t.mock.timers.enable({apis:['setInterval','setTimeout']});
  price=levels.tp3Price;ts=Date.now();
  launch();t.mock.timers.tick(1000);
  assert.equal(restored().closedTrades[0].status,'CLOSED_TP3');
  assert.equal(restored().positions.length,0);
  assert.equal(restored().enabled,false);
});

import {forward} from './src/engine/forward.ts';
test('MT5 repairs a missing minute inside a full archive without repainting existing observations',()=>{
  const h=new SpotHistory(),t=Math.floor(Date.now()/60000)*60000;
  const symbol='MT5:XAUUSD';
  for(let i=1500;i>=0;i--){
    if(i===2)continue;
    for(const ms of [0,100]){
      const timestamp=t-i*60000+ms;
      h.observe({...q,symbol,timestamp},timestamp);
    }
  }
  const rows=[3,2,1,0].map(i=>[t-i*60000,2000,2003,1999,2002,12]);
  assert.equal(continuous(h,symbol,'1m',60000,t).length,1);
  assert.equal(h.seedMT5('1m',rows,t,'one'),1);
  assert.equal(h.seedMT5('1m',rows,t,'one'),0);
  assert.equal(h.read(symbol,'1m',1500).length,1500);
  assert.deepEqual(h.read(symbol,'1m',4).map(b=>b[4]),[2000.1,2002,2000.1,2000.1]);
  assert.equal(continuous(h,symbol,'1m',60000,t).length,299);
});
test('forward metrics include losses and distinguish an empty history',()=>{
 assert.equal(forward([]).lower,null);
 const sample=forward([3,-5,4].map((realizedPnL,i)=>({realizedPnL,closeTime:i+1})));
 assert.equal(sample.wins,2);assert.equal(sample.drawdown,5);assert.equal(sample.profitFactor,1.4);
 assert.ok(sample.lower>0&&sample.lower<2/3);
 assert.equal(forward(Array.from({length:20},(_,i)=>({closeTime:i+1,realizedPnL:-1}))).drift,true);
});
test('MT5 seed accepts older complete bars only and preserves observed prices',()=>{
 const h=new SpotHistory(),t=Math.floor(Date.now()/60000)*60000;
 const symbol='MT5:XAUUSD';
 h.observe({...q,symbol,timestamp:t},t);
 const bar=[t-60000,2000,2002,1999,2001,20];
 assert.equal(h.seedMT5('1m',[bar],t,'other'),0);
 assert.equal(h.seedMT5('1m',[bar,[t,...bar.slice(1)]],t,'one'),1);
 assert.equal(h.seedMT5('1m',[bar],t,'one'),0);
 assert.equal(h.read(symbol,'1m',5)[1][4],2000.1);
});

import {confirmation} from './src/engine/paperConsensus.ts';
test('paper route rejects duplicate engines, conflicting signals, stale paths and weak follow through',()=>{
 const one={DECISION_ENGINE:'BUY'},two={...one,M1_10_STAGE:'BUY'};
 const s={...signal,path:[[now-2000,1999.7,1999.9],[now-1000,1999.8,2000],[now,2000,2000.2]]};
 assert.equal(confirmation(two,s,q),null);
 assert.ok(confirmation(two,s,{...q,bid:1999.99}));
 assert.ok(confirmation(two,{...s,path:[s.path[0],[now-1000,1999.8,2000.21],s.path[2]]},q));
 assert.ok(confirmation(two,{...s,path:s.path.map(([t,b,a],i)=>[now-2+i,b,a])},q));
 assert.ok(confirmation(one,s,q));
 assert.ok(confirmation({...two,AURA_CORE_V5:'SELL'},s,q));
 assert.ok(confirmation(two,{...s,truncated:true},q));
 assert.ok(confirmation(two,{...s,path:s.path.map(([t])=>[t,2000,2000.2])},q));
 assert.ok(confirmation(two,{...s,path:[s.path[0],s.path[2],s.path[2]]},q));
});
test('limit retest must be reachable and a protected gap is never a manual close',()=>{
 const book={...q,timestamp:Date.now()-200};
 const setup={...signal,quote:book,zoneLabel:'LIMIT_ON_RETEST',setupFingerprint:'audit'};
 assert.equal(register([],{...setup,entryPrice:2000.1}).created,null);
 const records=register([],setup).records;
 const move=(r,bid,ms)=>tick(r,{...book,bid,ask:bid+.2,mid:bid+.1,timestamp:book.timestamp+ms}).records;
 const armed=move(records,2000.32,10);
 assert.equal(move(armed,2000.1,20)[0].status,'BE_SLIPPAGE');
 assert.equal(move(armed,2000.1,20)[0].realizedR,-.05);
 const locked=move(records,2001.6,10);
 assert.equal(move(locked,2001.36,20)[0].status,'PROFIT_LOCK');
});

import {momentumGate,impulse} from './src/engine/impulse.ts';
for(const side of ['BUY','SELL'])test(side+' momentum rejects retracement and incomplete evidence',()=>{
 const d=side==='BUY'?1:-1;
 const bars=Array.from({length:25},(_,i)=>{
   const close=q.mid+d*(i-24)*.5,open=close-d*.9;
   return {isClosed:true,timestamp:now-(25-i)*60000,open,close,high:Math.max(close,open)+.1,low:Math.min(close,open)-.1,volume:14};
 });
 assert.equal(momentumGate(bars,side,now,q),null);
 assert.equal(impulse(bars,side,now),null);
 assert.ok(momentumGate(bars,side,now,{...q,timestamp:now-1}));
 assert.ok(momentumGate(bars,side,now,{...q,mid:q.mid-d*.4,bid:q.bid-d*.4,ask:q.ask-d*.4}));
 assert.ok(momentumGate(bars,side,now+60000,q));
 assert.ok(momentumGate(bars.slice(1),side,now,q));
 assert.equal(momentumGate([...bars,{isClosed:false,high:9999}],side,now,q),null);
 bars[7].high=Infinity;
 assert.ok(momentumGate(bars,side,now,q));
});

import {available} from './src/engine/feedRouter.ts';
test('MT5 recovers a closed singleton once and retains the original quote across restarts',()=>{
 const h=new SpotHistory(),symbol='MT5:XAUUSD',t=Math.floor(now/60000)*60000;
 for(const timestamp of [t-60000,t])h.observe({...q,symbol,timestamp},timestamp);
 const row=[t-60000,2000,2002,1999,2001,50];
 assert.equal(h.matches(symbol,'other'),false);
 assert.equal(h.matches(symbol,'one'),true);
 assert.equal(h.seedMT5('1m',[row],t,'other'),0);
 assert.equal(h.seedMT5('1m',[row,null],t,'one'),0);
 assert.equal(h.seedMT5('1m',[[...row.slice(0,5),1]],t,'one'),0);
 assert.equal(continuous(h,symbol,'1m',60000,t).length,0);
 assert.equal(h.seedMT5('1m',[row],t,'one'),1);
 const saved=h.snapshot(),reloaded=new SpotHistory();
 reloaded.restore(JSON.parse(JSON.stringify(saved)),t);
 assert.equal(reloaded.snapshot()[0].singletons[0][1][0][4],q.mid);
 assert.equal(reloaded.seedMT5('1m',[[...row.slice(0,4),2002,70]],t,'one'),0);
 assert.equal(continuous(reloaded,symbol,'1m',60000,t)[0].close,2001);
});
test('router excludes simulated sources and zero spreads before ranking',()=>{
 const book={...q,price:q.mid};
 assert.equal(available(book,now),true);
 assert.equal(available({...book,provider:'mock terminal'},now),false);
 assert.equal(available({...book,ask:q.bid+.01,price:q.bid,spread:0},now),false);
});

import {propose,advance,compareLab} from './src/engine/shadowLab.ts';
import {auditConfig,explain} from './openaiAudit.ts';
const sampleBars=Array.from({length:25},(_,i)=>({timestamp:now-(25-i)*60000,open:1999.4,high:2000.2,low:1999.2,close:2000,volume:20,isClosed:true}));
const probe=()=>propose(sampleBars,q,now,'Rejected',.1);
test('shadow paths use executable quotes, costs and adverse gaps without trading',()=>{
 const p=probe();
 assert.equal(p.unit,1);
 const next={...q,bid:2002,ask:2002.2,mid:2002.1,timestamp:now+1000};
 advance(p,next,now+1000);
 assert.equal(p.result,1.4);
 const sell={...probe(),side:-1};
 advance(sell,next,now+1000);
 assert.ok(Math.abs(sell.result+2.3)<1e-8);
 const broken=probe();
 advance(broken,{...next,provider:'other'},now+1000);
 assert.equal(broken.path.length,1);
 advance(broken,null,now+5001);
 assert.equal(broken.gap,true);
 assert.equal(compareLab([broken,p]).length,1);
 assert.equal(propose(sampleBars,{...q,isStale:true},now,'x',0),null);
 assert.equal(propose(sampleBars.slice(1),q,now,'x',0),null);
});
test('shadow shortlist requires chronological evidence, drift suspends and overlap is excluded',()=>{
 const p=probe();
 const history=Array.from({length:60},(_,i)=>({...p,start:now+i*86400000,end:now+i*86400000+3000,result:1}));
 const good=compareLab([...history,...history])[0];
 assert.equal(good.n,60);assert.equal(good.status,'Research shortlist');
 history.slice(-20).forEach(p=>p.result=-1);
 const drift=compareLab(history.reverse())[0];
 assert.equal(drift.train,1);assert.equal(drift.holdout,-1);assert.equal(drift.status,'Suspended');
});
test('AI adapters keep keys off the local request and reject incomplete provider outputs',async()=>{
 assert.equal(auditConfig({}).configured,false);
 assert.equal(auditConfig({AUDIT_PROVIDER:'groq',GROQ_MODEL:'test'}).configured,false);
 assert.equal(await explain('{}','ollama','demo','secret',async(url,o)=>{
   assert.match(url,/127.0.0.1:11434/);assert.ok(!JSON.stringify(o).includes('secret'));
   return Response.json({done:true,message:{content:'Local'}})
 }),'Local');
 assert.equal(await explain('{}','groq','demo','fixture',async(url,o)=>{
   assert.match(url,/api.groq.com/);assert.equal(o.headers.Authorization,'Bearer fixture');
   return Response.json({choices:[{finish_reason:'stop',message:{content:'Cloud'}}]})
 }),'Cloud');
 assert.equal(await explain('{}','openai','demo','fixture',async()=>Response.json({status:'incomplete'})),null);
 assert.equal(await explain('{}','groq','demo','fixture',async()=>new Response(null,{status:429})),null);
});

import {delayed} from './src/engine/shadowLab.ts';
test('delayed entry requires two-sided confirmation and respects the original observation window',()=>{
 const p=probe();
 for(const [i,delta] of [.1,.2,2].entries()){
   const timestamp=now+1000*(i+1);
   advance(p,{...q,bid:q.bid+delta,ask:q.ask+delta,mid:q.mid+delta,timestamp},timestamp);
 }
 assert.equal(delayed(p),1.4);
 assert.equal(delayed({...p,gap:true}),null);
 assert.equal(delayed({...p,path:p.path.slice(0,3)}),null);
 p.path[1][2]=q.ask;
 assert.equal(delayed(p),null);
});

import {configuredCommentary} from './openaiAudit.ts';
test('AI audit switches providers on rate limit, preserving attribution',async()=>{
 const hosts=[];
 const result=await configuredCommentary({gateResults:[]},{OPENAI_API_KEY:'dummy',GROQ_API_KEY:'test'},async url=>{
 hosts.push(new URL(url).hostname);
 return hosts.length===1?new Response('',{status:429}):Response.json({choices:[{finish_reason:'stop',message:{content:'Audit complete'}}]});
 });
 assert.deepEqual(hosts,['api.openai.com','api.groq.com']);assert.equal(result.provider,'groq');
});

import {coherentBook} from './src/engine/feedRouter.ts';
test('lagging OANDA close requires fresh, independent, agreeing books',()=>{
 const a={symbol:'MT5:XAUUSD',timestamp:9900,bid:2399.9,ask:2400.1,price:2400};
 const ok=(...anchors)=>coherentBook('OANDA:XAUUSD',2398,2400,2400.2,10000,anchors);
 assert.ok(ok(a));assert.ok(!ok());assert.ok(!ok({...a,timestamp:7000}));assert.ok(!ok({...a,symbol:'OANDA:XAUUSD'}));
 assert.ok(!ok(a,{...a,symbol:'SWISSQUOTE:XAUUSD',bid:2402,ask:2403,price:2402.5}));
});

import {ledgerAlerts} from './src/services/ledgerAlerts.ts';
import {stopCooldown,localAudit} from './src/engine/localAudit.ts';
test('ledger covers each engine and separates alerts, paper fills and losing exits',()=>{
 const rows=['DECISION_ENGINE','GEMINI_NEON_V2','M1_10_STAGE','DAEMON_PIPELINE','AURA_CORE_V5'].map((engineSource,i)=>({id:'row'+i,engineSource,entryPrice:2300,stopLossPrice:2299,tp1Price:2302,generatedAt:1}));
 const p={id:'p1',setupId:'row1',symbol:'MT5:XAUUSD',direction:'BUY',openTime:2,entryPrice:2300,currentPrice:2299,status:'CLOSED_SL',closeTime:4,realizedPnL:-1};
 const alerts=ledgerAlerts(rows,[],[p]);assert.equal(alerts.length,7);assert.equal(alerts.at(-1).eventType,'SL_HIT');
 assert.equal(new Set(alerts.map(a=>a.dedupeKey)).size,7);assert.ok(alerts.at(-1).body.includes('row1'));
 assert.ok(stopCooldown([p],p.symbol,'BUY',5));assert.ok(!stopCooldown([p],p.symbol,'SELL',5));assert.ok(!stopCooldown([p],p.symbol,'BUY',900004));
});
test('local model rejects gaps, mismatches and future labels',()=>{
 const rows=Array.from({length:31},(_,i)=>({start:i*20,end:i*20+10,source:'MT5',symbol:'XAU',pattern:'Baseline',side:1,cost:.1,unit:1,result:-1,path:[[i*20,2400,2400.1]]}));
 rows.at(-1).result=100;assert.equal(localAudit(rows).meanR,-1);rows[0].gap=true;rows[1].source='other';rows[2].end=700;
 assert.equal(localAudit(rows).samples,27);assert.equal(localAudit(rows).meanR,undefined);
});

import {gridState} from './src/engine/grid.ts';
import {entryQuality} from './src/engine/impulse.ts';
import {shadowService} from './shadowService.ts';
test('grid keeps generated setups visible independently of server votes and distinguishes stale data',()=>{
 const grid={symbol:q.symbol,local:[],offline:false,evaluated:false,previews:{}};
 for(const id of ['DECISION_ENGINE','GEMINI_NEON_V2','M1_10_STAGE','DAEMON_PIPELINE','AURA_CORE_V5']){
   const setup={...signal,engineSource:id};
   assert.equal(gridState(id,grid).status,'Checks pending');
   assert.equal(gridState(id,{...grid,previews:{[id]:'SELL'}}).status,'Setup SELL');
   assert.equal(gridState(id,{...grid,local:[setup],votes:{[id]:'SELL'}}).status,'Tracking BUY');
   assert.equal(gridState(id,{...grid,signals:[setup],votes:{}}).status,'Tracking BUY');
   assert.equal(gridState(id,{...grid,offline:true,votes:{[id]:'BUY'}}).status,'Offline');
   assert.equal(gridState(id,{...grid,positions:[{...setup,confirmedBy:[id]}]}).status,'Paper BUY');
 }
});
test('paper entry screen rejects excessive cost and failed breakouts without widening stops',()=>{
 const b=Array.from({length:25},(_,i)=>({isClosed:true,timestamp:now-(25-i)*60000,low:1999.1+(i-24)*.5,high:2000.2+(i-24)*.5,open:1999.2+(i-24)*.5,close:q.mid+(i-24)*.5,volume:14}));
 assert.equal(entryQuality(b,'BUY',now,q,1998.2,.22),null);
 assert.match(entryQuality(b,'BUY',now,q,1999.2,.22),/costs/);
 b[23].high=2000.4;assert.match(entryQuality(b,'BUY',now,q,1998.2,.22),/range/);
});
test('shadow tracking keeps the original feed when the best quote switches',()=>{
 const lab=shadowService('');
 const p={symbol:q.symbol,source:q.provider,side:1,pattern:'Baseline',unit:3,cost:.1,start:now-3000,path:[[now-3000,2000,2000.2]]};
 lab.export().push(p);
 lab.observe({...q,provider:'different'},[],'',.1,now,[q]);assert.equal(p.path.length,2);
 lab.observe(null,[],'',.1,now+6000,[]);assert.equal(p.gap,true);
});

import {approvalJournal} from './approvalJournal.ts';
import {primaryAudit} from './openaiAudit.ts';
import {makeWatch,advanceWatch} from './src/engine/approvalWatch.ts';
const plan={at:now,entry:2000.2,stop:1998,tp1:2002,tp2:2004,tp3:2006,engine:'DECISION_ENGINE',fingerprint:'test',symbol:q.symbol,provider:q.provider,direction:'BUY',limit:false};
test('approved plans stay separate from trades, survive quote switches and follow bid to exit',()=>{
 const t=Date.now()-1000,j=approvalJournal(''),p={...plan,at:t};
 assert.ok(j.record(p));assert.equal(j.record(p),j.record(p));assert.equal(j.all().length,1);
 j.mark([{...q,provider:'wrong',timestamp:t}],t);assert.equal(j.all()[0].stage,'Pending');
 j.mark([{...q,timestamp:t}],t);assert.equal(j.all()[0].stage,'Tracking');
 j.mark([{...q,timestamp:t+100,bid:2002,ask:2002.2,mid:2002.1}],t+100);assert.ok(j.all()[0].result.tp1Hit);
 j.mark([{...q,timestamp:t+200,bid:2006,ask:2006.2,mid:2006.1}],t+200);
 assert.equal(j.all()[0].stage,'Closed');assert.equal(j.all()[0].result.status,'HIT_TP3');
 assert.equal(j.report().rows[0].result.path,undefined);
});
test('sell exits on ask, a missed limit expires without a fabricated fill',()=>{
 const t=Date.now()-1000;
 const s=makeWatch({...plan,at:t,entry:2000,stop:2002,direction:'SELL',tp1:1998,tp2:1996,tp3:1994},t);
 advanceWatch(s,{...q,timestamp:t},t);advanceWatch(s,{...q,timestamp:t+1,bid:2001.9,ask:2002.1,mid:2002},t+1);
 assert.equal(s.stage,'Closed');assert.equal(s.result.exitPrice,2002.1);assert.ok(s.result.realizedR<0);
 const w=makeWatch({...plan,at:t,limit:true,entry:2000.1},t);advanceWatch(w,{...q,timestamp:t},t);
 assert.equal(w.stage,'Pending');advanceWatch(w,null,t+60001);assert.equal(w.stage,'Expired');assert.equal(w.result,undefined);
});
test('thin historical edges and repeated losses are blocked',()=>{
 assert.ok(!fit(rows.map(r=>({...r,realizedR:.15})),signal).allowed);
 const p={symbol:q.symbol,direction:'BUY',status:'CLOSED_SL',realizedPnL:-4};
 const losses=[20,30].map(m=>({...p,closeTime:now-m*60000}));
 assert.ok(stopCooldown(losses,q.symbol,'BUY',now));assert.ok(!stopCooldown(losses,q.symbol,'SELL',now));
 assert.ok(!stopCooldown(losses,q.symbol,'BUY',now+3600000));
});
test('missing preferred cloud key falls through to configured Ollama and focus is restricted to known gates',async()=>{
 assert.equal(primaryAudit({AUDIT_PROVIDER:'openai',OLLAMA_MODEL:'small'}).provider,'ollama');
 const call=focus=>explain(JSON.stringify({failed:['spread']}),'ollama','small','',async()=>Response.json({done:true,message:{content:JSON.stringify({focus})}}));
 assert.equal(await call('spread'),'Review focus / spread');assert.equal(await call('invented'),null);
});

import {currentBooks,goldPause} from './src/engine/feedRouter.ts';
test('direct MT5 recovery survives a stalled scanner but never revives expired ticks',()=>{
 const mt={...q,symbol:'MT5:XAUUSD',price:q.mid,provider:'MT5 Terminal'};
 assert.equal(currentBooks({},mt,now)[mt.symbol].timestamp,now);
 assert.deepEqual(currentBooks({[mt.symbol]:mt},null,now),{});
 assert.deepEqual(currentBooks({},mt,now+5001),{});
 assert.deepEqual(currentBooks({},{...mt,ask:mt.bid},now),{});
 const peer={...mt,symbol:'FOREXCOM:XAUUSD'},other={...mt,symbol:'SWISSQUOTE:XAUUSD'};
 assert.equal(currentBooks({[peer.symbol]:peer,[other.symbol]:other},{...mt,bid:2050,ask:2050.2,price:2050.1},now)[mt.symbol],undefined);
});
test('Exness regular gold break hint follows New York DST with Lagos display',()=>{
 assert.match(goldPause(Date.parse('2026-12-17T22:20:00Z')),/00:02 WAT/);
 assert.equal(goldPause(Date.parse('2026-12-17T23:02:00Z')),'');
 assert.match(goldPause(Date.parse('2026-07-16T21:10:00Z')),/23:02 WAT/);
 assert.match(goldPause(Date.parse('2026-12-19T12:00:00Z')),/weekend/);
});
