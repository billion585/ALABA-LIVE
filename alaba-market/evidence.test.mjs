import assert from 'node:assert/strict';
import test from 'node:test';
import { usable, replay, compare } from './src/engine/evidence.ts';
import { computeCascadingBreakevenStop as protect } from './src/engine/apexRegimeEngine.ts';
import { registerGeneratedSetup as register, updateSetupOutcomesWithLiveTick as tick, computeSetupOutcomeStats as stats } from './src/engine/setupOutcomeTracker.ts';
import { calculatePreciseSetupLevels as size, DEFAULT_RISK_CONFIG } from './src/engine/riskEngine.ts';
const time=Date.now()-1000;
// Fixture quote ages must not depend on machine load between test cases.
test.beforeEach(t=>{t.mock.method(Date,'now',()=>time+1000)});
const q=(bid,i=0)=>({bid,ask:bid+.2,mid:bid+.1,spread:.2,symbol:'XAUUSD',provider:'fixture',timestamp:time+i,ageMs:0,isStale:false,dataState:'LIVE_VERIFIED',validationStatus:'LIVE_VERIFIED',sourceType:'LIVE_STREAM'});
const input={quote:q(1999.8),symbol:'XAUUSD',direction:'BUY',entryPrice:2000,stopLossPrice:1998,tp1Price:2002,tp2Price:2004,tp3Price:2006,spreadAtSignal:.2,plannedNetRR:2,confidenceScore:80,engineSource:'DECISION_ENGINE',regimeAtSignal:'trend',riskUsd:30};
const rows=()=>register([],input).records;
test('stale, crossed, synthetic, future and wrong provider rejected',()=>{
  for(const patch of [{timestamp:time-7000},{ask:1000},{sourceType:'SIMULATED'},{timestamp:time+60000}]) assert.equal(usable({...q(2000),...patch}),false);
  assert.equal(tick(rows(),{...q(2002,1),provider:'other'}).changed,false);
});
for(const sign of [1,-1]) test('monotone quarter stops '+sign,()=>{
  let stop=2000-2*sign;
  for(let i=0;i<12;i++){
    const price=2000+sign*i;
    const args={direction:sign===1?'BUY':'SELL',entryPrice:2000,tp1Price:2000+4*sign,tp2Price:2000+8*sign,tp3Price:2000+12*sign,currentStopLoss:stop};
    stop=protect({...args,currentPrice:price+.01*sign}).nextStopLoss;
    assert.equal(stop,price);
    assert.equal(protect({...args,currentStopLoss:stop,currentPrice:price-.1*sign}).nextStopLoss,stop);
  }
});
test('gap loss is not clamped or discarded',()=>{
  const r=tick(rows(),q(1980,1)).records[0];
  assert.equal(r.realizedR,-10);assert.equal(r.estimatedPnlUsd,-300);
});
test('partial targets and replay',()=>{
  const a=tick(rows(),q(2004,1)).records;
  assert.equal(tick(a,q(2001,1)).changed,false);
  const r=tick(a,q(2006,2)).records[0];
  assert.equal(r.realizedR,1.7);assert.equal(replay(r),'2.00R');assert.equal(replay(r,-.25),'No fill');
  assert.equal(replay({...r,truncated:true}),'Incomplete history');
});
test('weak engine isolated by regime and losses counted by sign',()=>{
  const r=tick(rows(),q(1997,1)).records[0];
  const list=Array(10).fill(r);
  assert.equal(compare(list,'trend',q(2000,2)).find(x=>x.engine===r.engineSource).blocked,true);
  assert.equal(compare(list,'other',q(2000,2)).every(x=>!x.n),true);
  assert.equal(stats([{...r,status:'HIT_TP1_BE'}]).slLosses,1);
});
test('unaffordable minimum lot rejected',()=>{
  assert.equal(size('BUY',2000,1998,.2,{...DEFAULT_RISK_CONFIG,equity:1}).positionSizeLots,0);
});
