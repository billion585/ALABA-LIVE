type Book={symbol:string;bid:number;ask:number;timestamp:number;provider:string};
type Bar=[number,number,number,number,number,number,number];
const periods=new Map([['1m',60000],['5m',300000],['15m',900000],['1h',3600000]]);
// UTC buckets. Only confirmed same-provider MT5 history can fill absent buckets.
export class SpotHistory {
  private feeds=new Map<string,{provider:string;last:number;bars:Map<string,Bar[]>}>();
  observe(q:Book, now=Date.now()){
    if(!q.provider || !/(^|:)(XAUUSD|GOLD)$/.test(q.symbol) || !(q.bid>500 && q.ask>q.bid && q.ask-q.bid<10) ||
      !Number.isSafeInteger(q.timestamp) || now<q.timestamp || now-q.timestamp>5000) return false;
    let feed=this.feeds.get(q.symbol);
    if(feed && feed.last>=q.timestamp) return false;
    if(!feed || feed.provider!==q.provider){
      feed={provider:q.provider,last:0,bars:new Map()};
      this.feeds.set(q.symbol,feed);
    }
    feed.last=q.timestamp;
    const p=+(0.5*(q.ask+q.bid)).toFixed(2);
    for(const [tf,ms] of periods){
      const bars:Bar[]=feed.bars.get(tf)??[];
      const start=Math.floor(q.timestamp/ms)*ms;
      const bar=bars.at(-1);
      if(bar && bar[0]===start){
        bar[2]=Math.max(p,bar[2]);bar[3]=Math.min(p,bar[3]);bar[4]=p;bar[5]++;
      }else bars.push([start,p,p,p,p,1,start+ms]);
      if(bars.length>1500) bars.shift();
      feed.bars.set(tf,bars);
    }
    return true;
  }
  seedMT5(tf:string,rows:number[][],now:number,provider:string){
    const feed=this.feeds.get('MT5:XAUUSD'),ms=periods.get(tf);
    if(!feed||feed.provider!==provider||!ms||!Array.isArray(rows)||rows.length>1500)return 0;
    const live=feed.bars.get(tf)??[],prior:Bar[]=[];
    const recorded=new Set(live.map(bar=>bar[0]));
    let prev=0;
    for(const row of rows){
      if(row.length!==6||!row.every(Number.isFinite))return 0;
      const [t,o,h,l,c,n]=row;
      if(t<=prev||t%ms||l<=500||h<Math.max(o,c)||l>Math.min(o,c)||!Number.isInteger(n)||n<1)return 0;
      prev=t;
      if(t+ms<=now&&t+ms<=feed.last&&!recorded.has(t))prior.push([t,o,h,l,c,n,t+ms]);
    }
    if(!prior.length)return 0;
    const merged=[...prior,...live].sort((a,b)=>a[0]-b[0]).slice(-1500);
    feed.bars.set(tf,merged);
    return merged.filter(bar=>!recorded.has(bar[0])).length;
  }
  snapshot(){
    return [...this.feeds].map(([symbol,{provider,last,bars}])=>({symbol,provider,last,bars:[...bars]}));
  }
  restore(data:unknown,now=Date.now()){
    if(!Array.isArray(data))throw Error('Invalid history');
    const recovered=new Map<string,{provider:string;last:number;bars:Map<string,Bar[]>}>();
    for(const f of data){
      if(!['OANDA:XAUUSD','FOREXCOM:XAUUSD','TVC:GOLD','SWISSQUOTE:XAUUSD','MT5:XAUUSD'].includes(f.symbol)||
         typeof f.provider!=='string'||!f.provider||!Number.isSafeInteger(f.last)||f.last>now||!Array.isArray(f.bars))throw Error('Invalid source');
      const bars=new Map<string,Bar[]>();
      for(const [tf,list] of f.bars){
        const ms=periods.get(tf);
        if(!ms||!Array.isArray(list)||list.length>1500)throw Error('Invalid timeframe');
        let prior=0;
        for(const row of list){
          if(!Array.isArray(row)||row.length!==7||!row.every(Number.isFinite))throw Error('Invalid bar');
          const [time,o,h,l,c,count,end]=row;
          if(time<=prior||time%ms!==0||time>f.last||end!==time+ms||l<=500||l>Math.min(o,c)||h<Math.max(o,c)||
             !Number.isInteger(count)||count<1)throw Error('Inconsistent bar');
          prior=time;
        }
        bars.set(tf,list);
      }
      recovered.set(f.symbol,{provider:f.provider,last:f.last,bars});
    }
    this.feeds=recovered;
  }
  read(symbol:string,tf:string,limit:number){
    return this.feeds.get(symbol)?.bars.get(tf)?.slice(-Math.min(1500,Math.max(1,Math.floor(limit))))??[];
  }
}
