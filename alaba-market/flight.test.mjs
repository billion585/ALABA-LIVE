import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewAt,breaker,challenger,walk,rankings} from './src/engine/flight.ts';
const t=Date.parse('2026-12-17T23:13:00Z');
test('WAT rollover and minute continuity bound entry review',()=>{
 assert.equal(reviewAt(t,13,0),Date.parse('2026-12-18T01:00:00Z'));
 assert.equal(reviewAt(t+7200000,22,0),t+7380000);
 assert.equal(reviewAt(t+7200000,25,5),Date.parse('2026-12-19T01:00:00Z'));
});
test('rolling loss and daily drawdown gates reset independently',()=>{
 const a=[1,2,3].map(n=>({closeTime:t-n*1000,realizedPnL:-2,confirmedBy:['X','X','Y']}));
 assert.equal(breaker(a,994,-6,4,t).until,t+3597000);
 assert.equal(breaker(a,994,-6,4,t+3600000).until,0);
 assert.equal(breaker([],960,-40,4,t).until,t+86400000-780000);
 assert.equal(rankings(a)[0].net,-6);
});
const probe={side:1,unit:1,structure:.5,pattern:'Baseline',start:t,end:t+4000,cost:.1,result:.5,path:[1000,999.7,999.9,1000,1002].map((b,i)=>[t+1000*i,b,b+.1])};
test('retest requires recovery and uses executable prices',()=>{
 assert.equal(challenger(probe,.25),1.5);
 assert.equal(challenger({...probe,gap:true},.25),null);
 assert.equal(challenger({...probe,pattern:'Failed breakout'},.25),0);
 assert.equal(challenger({...probe,side:-1,path:probe.path.map(([ts,b,a])=>[ts,2000-a,2000-b])},.25),1.5);
});
test('future results cannot select earlier stop buffer',()=>{
 const rows=Array.from({length:40},(_,i)=>({...probe,start:t+i*10000,end:t+i*10000+4000,path:probe.path.map(([ts,b,a])=>[ts+i*10000,b,a])}));
 assert.equal(walk(rows.slice(0,39)).folds.length,0);
 const first=walk(rows).folds[0];
 assert.equal(first.trial,15);
 rows[30].result=-10;
 assert.equal(walk(rows.reverse()).folds[0].buffer,first.buffer);
 rows.find(p=>p.start===t).end=t+320000;
 assert.equal(walk(rows).folds.length,0);
});
test('desktop retries are bounded and duplicate keys stay suppressed',async()=>{
 const memory=new Map();
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)}});
 globalThis.window={};
 let count=0;
 window.Notification=globalThis.Notification=class{static permission='granted';constructor(){count++;if(count<3)throw Error()}};
 const {dispatch,receipts}=await import('./src/services/delivery.ts');
 const original=globalThis.setTimeout;
 try{
   globalThis.setTimeout=fn=>setImmediate(fn);
   dispatch('Paper/test/entry','Test','body',true,5000);
   for(let i=0;i<20&&count<3;i++)await new Promise(r=>setImmediate(r));
   dispatch('Paper/test/entry','Test','body',true,5000);
   assert.equal(count,3);
   assert.equal(receipts().length,1);
   assert.equal(receipts()[0].state,'Submitted');
 }finally{globalThis.setTimeout=original;delete globalThis.window;delete globalThis.Notification;delete globalThis.localStorage}
});
import {markTrial,summarize} from './src/engine/scoreStudy.ts';
test('research uses executable prices, excludes gaps and never double counts overlaps',()=>{
 const a={at:10,end:10,side:1,entry:3000,tp:3002,stop:2999,score:.53};
 markTrial(a,20,3001.95,3002.15,.1);
 assert.ok(!a.outcome);
 markTrial(a,30,3002,3002.2,.1);
 assert.equal(a.net,1.9);
 const b={...a,at:32,end:32,outcome:'',side:-1,tp:2998,stop:3001};
 markTrial(b,33,3000.9,3001.1,.1);
 assert.equal(b.outcome,'SL');
 const gap={...a,end:30,outcome:''};
 markTrial(gap,6000,3003,3004,.1);
 assert.equal(gap.outcome,'Gap');
 assert.equal(summarize([a,{...a},gap,b]).n,2);
});
test('later outcomes cannot leak into earlier calibration',()=>{
 const rows=Array.from({length:60},(_,i)=>({at:i*100+1,end:i*100+2,score:.52,outcome:i%2?'TP':'SL',net:0}));
 const before=summarize(rows).buckets[1];
 for(const p of rows.slice(40))p.outcome='SL';
 assert.equal(before.rate,summarize(rows).buckets[1].rate);
 assert.equal(before.later.n,20);
});
