import type { Candle, MarketQuote } from '../types/trading';

// Compare only completed minutes. The caller supplies the observation clock for replay.
export function momentumGate(bars:Candle[],side:'BUY'|'SELL',now:number,q?:MarketQuote):string|null {
  const rows=bars.filter(b=>b.isClosed).slice(-25);
  const last=rows[24];
  if(!last||!Number.isFinite(now)||now-last.timestamp<60000||now-last.timestamp>=120000||
    rows.some((b,i)=>![b.open,b.high,b.low,b.close,b.volume,b.timestamp].every(Number.isFinite)||
      b.low<=500||b.volume<=0||b.low>Math.min(b.open,b.close)||b.high<Math.max(b.open,b.close)||
      (i>0&&b.timestamp-rows[i-1].timestamp!==60000)))
    return 'Waiting for 25 continuous closed spot minutes';
  const d=side==='BUY'?1:-1;
  const median=rows.map(b=>b.high-b.low).sort((a,b)=>a-b)[12];
  const range=last.high-last.low;
  const close=d*last.close;
  const advance=close-d*rows[21].close;
  if(!(median>0&&range>0&&range<=2.5*median&&close-d*last.open>=.55*range&&advance>median))
    return 'Spike, wick, noise or insufficient momentum';
  if(q){
    const exit=d===1?q.bid:-q.ask;
    if(!(q.timestamp>=last.timestamp+60000&&q.timestamp<=now&&now-q.timestamp<=5000&&
      q.ask>q.bid&&q.mid>=q.bid&&q.mid<=q.ask&&range>2*(q.ask-q.bid)))
      return 'Waiting for a current post-close book with sufficient range';
    if(close-exit>.35*median)return 'Executable price retraced from the confirmed close';
    if(Math.abs(q.mid-last.close)>.6*median)return 'Entry too far from the confirmed close';
  }
  return null;
}

// Research only. Strong closes can also mark exhaustion.
export function impulse(bars:Candle[],side:'BUY'|'SELL',now:number){
  const blocked=momentumGate(bars,side,now);
  if(blocked)return blocked;
  const rows=bars.filter(b=>b.isClosed).slice(-25),last=rows[24],d=side==='BUY'?1:-1;
  const edge=(b:Candle)=>d===1?b.high:-b.low;
  const range=last.high-last.low,close=d*last.close,advance=close-d*rows[21].close;
  if(edge(last)-close>.2*range)return 'Rejection wick at the impulse extreme';
  const travel=rows.slice(22).reduce((sum,b,i)=>sum+Math.abs(b.close-rows[21+i].close),0);
  if(advance<.65*travel)return 'Two-way movement dominates the breakout';
  const pivot=Math.max(...rows.slice(21,24).map(edge));
  return close<=pivot?'Inside the prior three-minute range':null;
}

// Conservative paper policy. The spread is already embedded in executable
// prices and is used here only for screening, never charged twice to P&L.
export function entryQuality(bars:Candle[],side:"BUY"|"SELL",now:number,q:MarketQuote,stop:number,cost:number){
  const blocked=momentumGate(bars,side,now,q)||impulse(bars,side,now);
  if(blocked)return blocked;
  const risk=side==="BUY"?q.ask-stop:stop-q.bid;
  if(!Number.isFinite(risk)||!(risk>0)||!Number.isFinite(cost)||cost<0||q.ask-q.bid+cost>risk*.25+1e-8)
    return "Spread and modeled costs exceed 25% of initial risk";
  return null;
}
