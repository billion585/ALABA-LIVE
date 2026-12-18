import type {Candle,MarketQuote} from '../types/trading';
import {usable} from './evidence';

type Tick=[number,number,number];
export type Probe={
  source:string; symbol:string; side:1|-1; pattern:string; reason:string; start:number;
  structure?:number;unit:number; cost:number; path:Tick[]; end?:number; result?:number; gap?:boolean;
};

// One observation at a time. These are standardised hypothetical brackets, never orders.
export function propose(bars:Candle[],q:MarketQuote,now:number,reason:string,cost:number):Probe|null{
  const b=bars.slice(-25),last=b[24],prev=b[23];
  if(!usable(q,now)||!last||!reason||!Number.isFinite(cost)||cost<0||
    q.timestamp<last.timestamp+60000||q.timestamp>=last.timestamp+120000||
    b.some((v,i)=>!v.isClosed||v.volume<2||![v.timestamp,v.volume,v.open,v.close,v.high,v.low].every(Number.isFinite)||
      v.low<=500||v.high<Math.max(v.open,v.close)||v.low>Math.min(v.open,v.close)||
      (i>0&&v.timestamp-b[i-1].timestamp!==60000)))return null;
  const unit=b.map(x=>x.high-x.low).sort((a,b)=>a-b)[12];
  if(unit<=q.ask-q.bid+cost||last.open===last.close)return null;
  const side=last.close>last.open?1:-1;
  const edge=(x:Candle)=>side===1?x.high:-x.low;
  const floor=(x:Candle)=>side===1?x.low:-x.high;
  const pivot=Math.max(...b.slice(20,24).map(edge));
  const thrust=side*(last.close-prev.close);
  const trend=side*(b[22].close-b[18].close)>unit;
  const holds=side*(side===1?q.bid:q.ask)>=side*last.close-unit*.25;
  const swept=floor(last)<Math.min(...b.slice(20,24).map(floor))&&side*last.close>edge(prev);
  const pattern=!holds?'Retraced':edge(last)>pivot&&side*last.close<=pivot?'Failed breakout':
    last.high-last.low>2.5*unit?'Extended':
    swept?'Sweep reclaim':trend&&side*(prev.close-prev.open)<0&&side*last.close>edge(prev)?'Pullback recovery':
    thrust>unit*.5&&thrust>side*(prev.close-b[22].close)&&side*last.close>pivot?'Acceleration':'Baseline';
  return {source:q.provider,symbol:q.symbol,side,pattern,reason:reason.slice(0,180),start:q.timestamp,
    structure:side*last.close-Math.min(...b.slice(-5).map(floor)),cost,unit,path:[[q.timestamp,q.bid,q.ask]]};
}

export function advance(p:Probe,q:MarketQuote|null,now:number){
  if(p.end)return;
  const last=p.path.at(-1)![0];
  const valid=q&&usable(q,now)&&q.provider===p.source&&q.symbol===p.symbol&&q.timestamp>last;
  if((valid?q.timestamp:now)-last>5000||p.path.length>=600){
    p.gap=true;p.end=now;return;
  }
  if(!valid)return;
  p.path.push([q.timestamp,q.bid,q.ask]);
  const entry=p.side===1?p.path[0][2]:p.path[0][1];
  const move=p.side*((p.side===1?q.bid:q.ask)-entry)/p.unit;
  if(move<=-1||move>=1.5||q.timestamp-p.start>=180000){
    p.result=Math.min(1.5,move)-p.cost/p.unit;
    p.end=q.timestamp;
  }
}

// Compare a delayed entry over exactly the baseline's available observation window.
export function delayed(p:Probe){
  if(!p.end||p.gap)return null;
  const d=p.side;
  let entry:number|undefined;
  for(let i=2;i<p.path.length;i++){
    const [t,b,a]=p.path[i];
    if(entry===undefined){
      if(t-p.start>15000||i===p.path.length-1)return null;
      if(![1,2].every(k=>d*(p.path[i][k]-p.path[i-1][k])>0&&d*(p.path[i-1][k]-p.path[i-2][k])>0))continue;
      entry=d===1?a:b;
    }
    const move=d*((d===1?b:a)-entry)/p.unit;
    if(move<=-1||move>=1.5||i===p.path.length-1)return Math.min(1.5,move)-p.cost/p.unit;
  }
  return null;
}

const mean=(a:number[])=>a.reduce((x,y)=>x+y,0)/a.length;
export function compareLab(rows:Probe[]){
  const groups=new Map<string,Probe[]>();
  for(const p of rows){
    if(!p.end||p.gap||!Number.isFinite(p.result)||p.end<=p.start)continue;
    const key=[p.symbol,p.source,p.side===1?'BUY':'SELL',p.pattern].join(' / ');
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key)!.push(p);
  }
  return [...groups].map(([key,list])=>{
    let until=0;
    const ordered=list.sort((a,b)=>a.start-b.start).filter(p=>{
      if(p.start<until)return false;
      until=p.end!;return true;
    });
    const net=ordered.map(p=>p.result!),n=net.length,split=Math.floor(n*2/3);
    const train=net.slice(0,split),test=net.slice(split);
    let total=0,peak=0,drawdown=0;
    for(const r of net){total+=r;peak=Math.max(peak,total);drawdown=Math.max(drawdown,peak-total)}
    const lower=(a:number[])=>mean(a)-2*Math.sqrt(mean(a.map(r=>(r-mean(a))**2))/(a.length-1));
    const days=new Set(ordered.map(p=>Math.floor(p.start/86400000))).size;
    const status=n>=20&&mean(net.slice(-20))<=0?'Suspended':
      n<60||days<5?'Collecting':lower(train)>0&&lower(test)>0?'Research shortlist':'Hold';
    const paired=ordered.slice(split).map(delayed);
    const entryCost=mean(ordered.map(p=>(p.path[0][2]-p.path[0][1]+p.cost)/p.unit));
    const quickLosses=ordered.filter(p=>p.result!<0&&p.end!-p.start<=30000).length;
    const delayedDelta=n>=3?mean(paired.map((v,i)=>(v??0)-test[i])):null;
    return {key,n,days,entryCost,quickLosses,delayedDelta,delayed:n>=3?mean(paired.map(x=>x??0)):null,triggered:paired.filter(x=>x!==null).length,tests:test.length,wins:net.filter(r=>r>0).length,drawdown,train:train.length?mean(train):null,
      holdout:n>=3?mean(test):null,status};
  }).sort((a,b)=>b.n-a.n);
}
