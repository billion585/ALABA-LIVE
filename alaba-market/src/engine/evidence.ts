import type { MarketQuote, SetupOutcomeRecord as Record, SetupOutcomeEngineSource as Engine } from '../types/trading';

export function usable(q: MarketQuote, now = Date.now()) {
  return !!q && ['LIVE_STREAM','REST_POLL'].includes(q.sourceType) &&
    !!q.symbol && !!q.provider && !/simulat|synthetic|QA Mode|replay|mock/i.test(q.provider) &&
    q.validationStatus === 'LIVE_VERIFIED' && q.dataState === 'LIVE_VERIFIED' &&
    !q.isStale && q.ageMs >= 0 && q.ageMs <= 5000 && now >= q.timestamp && now-q.timestamp <= 5000 &&
    q.bid > 500 && q.ask > q.bid && q.spread>0 && q.mid >= q.bid && q.mid <= q.ask &&
    Number.isFinite(q.ask) && Math.abs(q.ask-q.bid-q.spread)<0.021;
}

export function blended(r: Record, price: number) {
  const point = (p:number) => (p-r.entryPrice)*(r.direction==='BUY'?1:-1);
  return +(((r.tp1Hit ? .5*point(r.tp1Price) : 0) + (r.tp2Hit ? .3*point(r.tp2Price) : 0)
    + (r.tp2Hit ? .2 : r.tp1Hit ? .5 : 1)*point(price))/r.riskPoints).toFixed(2);
}

// Compare fixed brackets over the recorded window only. Offsets are in original R.
export function replay(r: Record, offset=0, stop=1, target=r.tp2Price) {
  if(r.importedPath)r={...r,path:r.importedPath,truncated:false};
  if (!r.path?.length || r.truncated) return 'Incomplete history';
  const sign = r.direction==='BUY'?1:-1;
  const limit = r.entryPrice + sign*offset*r.riskPoints;
  let entry: number | undefined;
  for (const [,bid,ask] of r.path) {
    const buy = sign===1;
    const open = buy?ask:bid;
    const close = buy?bid:ask;
    if (entry===undefined) {
      if (sign*(open-limit)>0) continue;
      entry=open;
    }
    const move=sign*(close-entry);
    if (move<=-stop*r.riskPoints || sign*(close-target)>=0)
      return (Math.min(move,sign*(target-entry))/r.riskPoints).toFixed(2)+'R';
  }
  return entry===undefined?'No fill':'Still open';
}

const engines:Engine[]=['M1_10_STAGE','AURA_CORE_V5','DECISION_ENGINE','GEMINI_NEON_V2','DAEMON_PIPELINE'];
export function compare(records:Record[], regime:string, q:MarketQuote) {
  const recent=records.filter(r=>r.provider===q.provider && r.feedSymbol===q.symbol &&
    r.regimeAtSignal===regime && r.resolvedAt && r.resolvedAt<=q.timestamp && Number.isFinite(r.realizedR))
    .sort((a,b)=>b.resolvedAt!-a.resolvedAt!);
  return engines.map(engine=>{
    const sample=recent.filter(r=>r.engineSource===engine).slice(0,30);
    const n=sample.length;
    const mean=sample.reduce((a,r)=>a+r.realizedR,0)/(n||1);
    const tp2=sample.filter(r=>r.tp2Hit).length;
    const session=sample.filter(r=>Math.floor(r.generatedAt/14400000)%6===Math.floor(q.timestamp/14400000)%6);
    const sessionLoss=session.length>=5 && session.reduce((a,r)=>a+r.realizedR,0)<0;
    const blocked=sessionLoss || (n>=10 && (mean<=0 || sample.slice(0,5).every(r=>r.realizedR<0)));
    return {engine,n,mean,tp2,sessionLoss,blocked,score:n>=10&&!blocked?mean*n/(n+10):-Infinity};
  }).sort((a,b)=>b.score-a.score);
}
