import {entryWindow} from './session';
import {momentumGate,entryQuality} from './impulse';
import type {MarketQuote, TradingViewQuote, Candle, EconomicCalendarState, SetupOutcomeRecord as Signal, AccountRiskConfig} from '../types/trading';
import {usable} from './evidence';
import {spot} from './archive';
import {calculatePreciseSetupLevels, DEFAULT_GOLD_SPECS} from './riskEngine';

// Refit on chronological non-overlapping results. Reserve the newest third for a separate check.
export function fit(rows:Signal[],signal:Signal){
  const seen=new Set<string>();
  let cutoff=0;
  const sample=rows.filter(r=>r.provider===signal.provider && r.feedSymbol===signal.feedSymbol &&
    r.engineSource===signal.engineSource && r.direction===signal.direction && r.regimeAtSignal===signal.regimeAtSignal &&
    r.status!=='CLOSED_MANUAL' && r.observedFill && !r.truncated && r.resolvedAt && r.resolvedAt>r.generatedAt && r.resolvedAt<signal.generatedAt &&
    r.generatedAt>=signal.generatedAt-90*86400000 && r.path?.length && Number.isFinite(r.realizedR) &&
    Number.isFinite(r.costR) && r.costR!>=0).sort((a,b)=>a.generatedAt-b.generatedAt)
    .filter(r=>{
      if(r.generatedAt<cutoff||seen.has(r.id))return false;
      seen.add(r.id);cutoff=r.resolvedAt!;return true;
    }).slice(-60);
  const net=sample.map(r=>r.realizedR-r.costR!);
  const split=Math.floor(net.length*2/3);
  const train=net.slice(0,split),holdout=net.slice(split);
  const mean=(x:number[])=>x.reduce((a,b)=>a+b,0)/Math.max(1,x.length);
  const lower=(x:number[])=>{
    const m=mean(x);
    return m-2.58*Math.sqrt(mean(x.map(y=>(y-m)**2))/Math.max(1,x.length-1));
  };
  const session=net.filter((_,i)=>Math.floor(sample[i].generatedAt/14400000)%6===Math.floor(signal.generatedAt/14400000)%6);
  // Re-run the out-of-sample comparison with one extra spread of adverse execution.
  // An observed fill already includes the actual spread, so this stress is never booked.
  const stressed=sample.slice(split).map((r,i)=>{
    const distance=Math.abs(r.entryPrice-r.stopLossPrice);
    return distance>0&&r.spreadAtSignal>=0?holdout[i]-r.spreadAtSignal/distance:NaN;
  });
  const stressLower=lower(stressed);
  const score=Math.min(lower(train),lower(holdout),stressLower);
  // Require stressed holdout profits to survive removing the best UTC day.
  const days=new Map<number,number>();
  stressed.forEach((r,i)=>{
    const day=Math.floor(sample[split+i].generatedAt/86400000);
    days.set(day,(days.get(day)??0)+r);
  });
  const daily=[...days.values()];
  const withoutBestDay=daily.reduce((a,b)=>a+b,0)-Math.max(0,...daily);
  const allowed=days.size>=3 && withoutBestDay>0 && net.length>=30 && score>0 && session.length>=5 && mean(session)>0 &&
    mean(net.slice(-5))>0 && net.slice(-3).some(r=>r>0);
  return {allowed,withoutBestDay,holdoutDays:days.size,score,stressLower,count:net.length,holdout:mean(holdout)};
}

export function rolloverBlocked(now:number){
  return entryWindow(now).paused;
}

export function select(rows:Signal[],regime:string,q:MarketQuote,bars:Candle[],peers:TradingViewQuote[],
  calendar:EconomicCalendarState,risk:AccountRiskConfig,now=Date.now(),spec=DEFAULT_GOLD_SPECS){
  const stop=(reason:string)=>({reason,pick:null});
  if(!usable(q,now)||!spot(q.symbol)||q.spread<=0||q.spread>risk.maxAllowedSpreadUSD)return stop('Quote unavailable or spread outside limits');
  if(!['TRENDING_BULLISH','TRENDING_BEARISH'].includes(regime))return stop('Trend unconfirmed');
  if(calendar.status!=='LIVE'||calendar.activeBlackoutEvent||calendar.isBlackoutActive||
     !(calendar.lastFetchedAt<=now&&now-calendar.lastFetchedAt<=900000))return stop('News window or stale calendar');
  const upstream=(name:string)=>name.toLowerCase().split('(')[0].trim();
  const other=peers.filter(p=>p.symbol!==q.symbol&&spot(p.symbol)&&p.provider&&upstream(p.provider)!==upstream(q.provider)&&
    !/simulat|synthetic|qa mode|replay|mock/i.test(p.provider)&&
    Math.abs(p.timestamp-q.timestamp)<=2000&&p.timestamp<=now&&now-p.timestamp<5000&&p.ask>p.bid&&p.bid>500&&p.ask-p.bid<=risk.maxAllowedSpreadUSD&&
    p.price>=p.bid&&p.price<=p.ask);
  if(!other.length||other.some(p=>Math.abs(p.price-q.mid)>Math.max(.5,3*q.spread)))return stop('Spot feeds missing or disagreeing');
  const sign=regime==='TRENDING_BULLISH'?1:-1;
  const rejection=momentumGate(bars,sign===1?'BUY':'SELL',now,q);
  if(rejection)return stop(rejection);
  const current=rows.filter(r=>r.status==='TRACKING_LIVE'&&r.provider===q.provider&&r.feedSymbol===q.symbol&&
    r.regimeAtSignal===regime&&r.generatedAt<=q.timestamp&&q.timestamp-r.generatedAt<=5000);
  if(new Set(current.map(r=>r.direction)).size>1)return stop('Conflicting engine directions');
  const evaluated=current.filter(r=>r.direction===(sign===1?'BUY':'SELL')&&r.observedFill&&!r.truncated&&!r.tp1Hit&&!r.breakevenLocked&&r.confidenceScore>=85)
    .map(signal=>({signal,model:fit(rows,signal)}));
  if(!evaluated.length)return stop('Waiting for a fresh aligned signal with an observed fill and score >=85');
  const ranked=evaluated.filter(x=>x.model.allowed).sort((a,b)=>b.model.score-a.model.score);
  if(!ranked.length){
    const count=Math.max(...evaluated.map(x=>x.model.count));
    return stop(count<30?'Learning from matching outcomes ('+count+'/30 minimum)':
      'Evidence failed / training, cost stress, day concentration, holdout, session or recent outcomes');
  }
  let qualityReason:string|null=null;
  for(const {signal,model} of ranked){
    qualityReason=entryQuality(bars,signal.direction,now,q,signal.stopLossPrice,spec.defaultSlippage+spec.commissionPerLot/spec.contractSize);
    if(qualityReason)continue;
    const entry=sign===1?q.ask:q.bid;
    const d=sign*(entry-signal.stopLossPrice);
    if(!(d>0&&Math.abs(entry-signal.entryPrice)<=risk.maxAllowedSpreadUSD))continue;
    const plannedRisk=Math.abs(signal.entryPrice-signal.stopLossPrice);
    const targetDistance=Math.abs(signal.tp1Price-signal.entryPrice);
    if(d>plannedRisk*1.15||sign*(entry-signal.entryPrice)>targetDistance*.2){
      qualityReason="Entry has moved too far toward TP1 or increased stop risk";continue;
    }
    const [tp1,tp2,tp3]=[signal.tp1Price,signal.tp2Price,signal.tp3Price].map(p=>sign*(p-entry)/d);
    if(!(tp3>tp2&&tp2>tp1&&tp1>0))continue;
    const levels=calculatePreciseSetupLevels(signal.direction,entry,signal.stopLossPrice,q.spread,risk,spec,{tp1,tp2,tp3});
    if(levels.netRR>=risk.minNetRewardRisk&&levels.positionSizeLots>0&&levels.requiredMarginDollars<=Math.min(risk.balance,risk.equity??risk.balance))
      return {reason:signal.engineSource+' / '+model.count+' samples / holdout '+model.holdout.toFixed(2)+'R',pick:{signal,levels}};
  }
  return stop(qualityReason||'Entry drift, target order, net reward, lot size or margin outside limits');
}
