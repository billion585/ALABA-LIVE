import {readFileSync} from 'node:fs';
import {impulse} from './src/engine/impulse.ts';
const data=JSON.parse(readFileSync('.spot-bars.json','utf8')).find(x=>x.symbol==='MT5:XAUUSD');
const bars=data.bars.find(([k])=>k==='1m')[1].map(([timestamp,open,high,low,close,volume])=>
  ({timestamp,open,high,low,close,volume,isClosed:true})).filter(b=>b.timestamp+60000<=Date.now());
const split=Math.floor(2*bars.length/3);
console.log('MT5 candle movement only. No fills, costs or profit estimates.',bars.length,new Date(bars.at(-1).timestamp));
for(const [start,end] of [[24,split],[split,bars.length]]){
  const groups={baseline:[0,0],retained:[0,0],excluded:[0,0]};
  for(let i=start;i+3<end;i++){
    const window=bars.slice(i-24,i+4);
    if(window.some((b,j)=>!(b.volume>0&&b.low>500&&b.low<=Math.min(b.open,b.close)&&b.high>=Math.max(b.open,b.close))||
      (j&&b.timestamp-window[j-1].timestamp!==60000)))continue;
    const past=window.slice(0,25),b=bars[i],d=Math.sign(b.close-b.open);
    const m=past.map(r=>r.high-r.low).sort((a,b)=>a-b)[12],range=b.high-b.low;
    if(!(m>0&&range<=2.5*m&&Math.abs(b.close-b.open)>=.55*range&&d*(b.close-bars[i-3].close)>m))continue;
    const group=impulse(past,d===1?'BUY':'SELL',b.timestamp+60000)?'excluded':'retained';
    // One median range forward before 0.4 against within three minutes. Ambiguity fails.
    let hit=false;
    for(const next of window.slice(25)){
      if(d*((d===1?next.low:next.high)-b.close)<=-.4*m)break;
      if(d*((d===1?next.high:next.low)-b.close)>=m){hit=true;break}
    }
    for(const key of ['baseline',group]){groups[key][0]+=Number(hit);groups[key][1]++}
    i+=2;
  }
  console.log(start===24?'Earlier':'Latest third','[clean moves, candidates]',groups);
}
