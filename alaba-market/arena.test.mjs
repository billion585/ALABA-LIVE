import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {setTimeout as sleep} from 'node:timers/promises';
import {context,block,summary,diagnose} from './src/engine/arena.ts';
import {arena} from './arenaService.ts';
const now=Date.parse('2026-12-21T13:00Z');
const bars=Array.from({length:32},(_,i)=>{
 const open=2400+i;
 return {timestamp:now-(32-i)*60000,open,high:open+1,low:open,close:open+.8,isClosed:true};
});
const cal={events:[{impact:'High',timestampMs:now+3600000}],fetchedAt:now};
test('closed bars only, absent previous day stays missing, NY opening adjusts for DST',()=>{
 const c=context(bars,[],now);
 assert.equal(c.regime,'Trend');assert.equal(c.yesterday,null);
 assert.ok(c.flags.includes('New York 08:00'));
 assert.equal(context([...bars.slice(0,-1),{...bars.at(-1),isClosed:false}],[],now),undefined);
 assert.equal(context(bars,[],now+60000),undefined);
 assert.equal(c.signals[1],1);
 const summer=Date.parse('2026-06-15T12:00Z');
 assert.ok(context(bars.map(b=>({...b,timestamp:b.timestamp+summer-now})),[],summer).flags.includes('New York 08:00'));
});
test('news, calendar expiry, market closures and spreads block research entries',()=>{
 assert.equal(block(now,cal,.2,.3),'');
 assert.match(block(now,null,.2,.3),/Calendar/);
 assert.match(block(now,{...cal,fetchedAt:now-900000},.2,.3),/Calendar/);
 assert.match(block(now,cal,.4,.3),/spread/);
 assert.match(block(now,{...cal,events:[{impact:'High',timestampMs:now-1199000}]},.2,.3),/News/);
 assert.match(block(now-86400000,cal,.2,.3),/Weekend/);
});
test('overlapping evidence counts once, drawdown and independent review thresholds',()=>{
 const rows=Array.from({length:200},(_,i)=>({start:now+i*86400000,end:now+i*86400000+5000,r:i%3?1:-1}));
 const s=summary([...rows,...rows]);
 assert.equal(s.n,200);assert.equal(s.review,true);assert.ok(s.dd>.49&&s.dd<.51);
 assert.equal(summary(rows.slice(1)).review,false);
 assert.equal(summary(rows.map(x=>({...x,r:-1}))).review,false);
});
test('investigation preserves multiple observed warning signs and unknowns',()=>{
 const p={realizedPnL:-5,entryPrice:2400,originalStopLoss:2398,direction:'BUY'};
 assert.deepEqual(diagnose(p).causes,['Unresolved']);
 const r=diagnose({...p,entrySpread:.1,review:{delay:2500,marks:[[now,2399,2399.5]]}},true,true);
 assert.deepEqual(r.causes,['News overlap','Spread expansion','Signal delay','Regime change']);
});
test('forward executable fills include cost, persist across restart and reject gaps',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'gx-arena-')),file=join(dir,'trial');
 const tick=(a,t,bid)=>a.tick(t,{timestamp:t,bid,ask:bid+.1,mid:bid+.05,symbol:'XAUUSD',provider:'fixture'},bars,[],cal,.3,.1,[],[]);
 async function saved(n){
   for(let i=0;i<100;i++){
     try{const d=JSON.parse(await readFile(file+'.arena-v1','utf8'));if(d.rows.length===n)return d}catch{}
     await sleep(20);
   }
   assert.fail('missing archive');
 }
 try{
   const a=arena(file,false);tick(a,now,2432);
   assert.equal(a.report().open,1);
   await saved(0);
   const b=arena(file,false);tick(b,now+1000,2431);
   const d=await saved(1);
   assert.ok(Math.abs(d.rows[0].r+1.2)<1e-6);
   assert.equal(b.report().open,0);
   tick(b,now+8000,2435);assert.equal(b.report().gaps,1);
   await sleep(100);
 }finally{await rm(dir,{recursive:true,force:true})}
});
