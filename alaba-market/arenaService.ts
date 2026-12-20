import {existsSync,readFileSync} from 'node:fs';
import {writeFile,rename} from 'node:fs/promises';
import {block,context,diagnose,names,summary,type Result,type Context} from './src/engine/arena';
import {markets,labels} from './intermarket';
import type {Candle,Position,MarketQuote} from './src/types/trading';
import {entryWindow} from './src/engine/session';
type Trial={k:number,start:number,source:string,last:number,side:number,entry:number,unit:number,cost:number,regime:string,flags:string[],moves:number[],trend:number};
type Pair={n:number,base:number,augmented:number};
type State={rows:Result[],open:Trial[],minute:number,gaps:number,checks:number,good:number,last:number,tests:Record<string,Pair>,
  reviews:ReturnType<typeof diagnose>[],tracking:Record<string,{regime:string,news:boolean,changed:boolean}>};
export function arena(file:string,network=true){
  const path=file+'.arena-v1',read=markets(!!file && network);
  let data:State={rows:[],open:[],minute:0,gaps:0,checks:0,good:0,last:0,tests:{},reviews:[],tracking:{}};
  let error='',writing=false,dirty=false,invalid=false;
  if(file&&existsSync(path))try{
    const saved=JSON.parse(readFileSync(path,'utf8'));
    if(!Array.isArray(saved.rows)||!Array.isArray(saved.open)||!saved.tests||!saved.tracking||!Array.isArray(saved.reviews))throw Error();
    data=saved;
  }catch{invalid=true;error='Invalid research archive. Recording halted.'}
  async function save(){
    if(!file||invalid)return;
    dirty=true;if(writing)return;
    writing=true;
    try{
      while(dirty){
        dirty=false;
        await writeFile(path+'.tmp',JSON.stringify(data));
        await rename(path+'.tmp',path);error='';
      }
    }catch{error='Research archive write failed'}finally{writing=false}
  }
  let current:Context|undefined,pause='Waiting for observations',key='',cachedAt=0;
  let scores=names.map(name=>({name,...summary([])}));
  function tick(now:number,q:MarketQuote|null,bars:Candle[],history:number[][],cal:Parameters<typeof block>[1],max:number,cost:number,positions:Position[],closed:Position[]){
    if(!file||invalid)return;
    const minute=Math.floor(now/60000);
    const valid=!!q&&q.timestamp<=now&&now-q.timestamp<5000&&q.ask>q.bid&&q.bid>500;
    const source=valid?q.provider+'|'+q.symbol:'';
    if(key!==source+':'+minute||!current){
      key=source+':'+minute;
      current=valid?context(bars,history,now):undefined;
    }
    const c=current;
    pause=!valid?'Quote unavailable':block(now,cal,q.ask-q.bid,max)||(!c?'Waiting for 32 closed bars':c.pause||
      (!(cost>=0&&q.ask-q.bid+cost<=.35*c.unit)?'High execution costs':''));
    let changed=false;
    if(!data.last||now-data.last>=10000){
      // Include missed scheduled checks after a restart.
      for(let t=Math.max(data.last+10000,now-7*86400000);data.last&&t<=now-10000;t+=10000)
        if(!entryWindow(t).paused)data.checks++;
      data.last=now;
      if(!entryWindow(now).paused){data.checks++;if(valid)data.good++}
      changed=true;
    }
    const news=!!cal?.events.some(e=>e.impact==='High'&&Math.abs(e.timestampMs-now)<=1200000);
    for(const p of positions){
      const t=data.tracking[p.id]??={regime:c?.regime??'',news:false,changed:false};
      t.news||=news;t.changed||=!!(c&&t.regime&&t.regime!==c.regime);
    }
    for(const p of closed){
      if(!p.closeTime||data.reviews.some(x=>x.id===p.id))continue;
      const t=data.tracking[p.id];
      data.reviews.unshift(diagnose(p,t?.news||!!cal?.events.some(e=>e.impact==='High'&&e.timestampMs>=p.openTime-1200000&&e.timestampMs<=p.closeTime!+1200000),!!t?.changed));
      const risk=Math.abs(p.entryPrice-p.originalStopLoss)*p.initialLots*(p.contractAtEntry??0);
      if(risk>0&&Number.isFinite(p.realizedPnL)&&!data.rows.some(x=>x.id===p.id))
        data.rows.push({k:0,id:p.id,start:p.openTime,end:p.closeTime,r:p.realizedPnL/risk,regime:t?.regime||p.review?.regime||'Unknown',flags:[]});
      delete data.tracking[p.id];changed=true;
    }
    data.open=data.open.filter(x=>{
      if(now-x.last>5000){data.gaps++;changed=true;return false}
      if(!valid||source!==x.source||q.timestamp<=x.last)return true;
      x.last=q.timestamp;
      const r=(x.side*((x.side>0?q.bid:q.ask)-x.entry)-x.cost)/x.unit;
      const end=x.last-x.start>=300000;
      if(x.k===-1){
        if(!end)return true;
        const direction=Math.sign(q.mid-x.entry);
        if(direction&&x.trend)x.moves.forEach((m,i)=>{
          if(!m)return;
          const a=data.tests[x.regime+' / '+labels[i]]??={n:0,base:0,augmented:0};
          // Fixed sign hypotheses, compared with trend on the identical future window.
          const prediction=[-1,-1,1,1,1,-1,-1][i]*m;
          a.n++;a.base+=Number(x.trend===direction);a.augmented+=Number(prediction===direction);
        });
      }else{
        if(!end&&r> -1&&r<1.5)return true;
        data.rows.push({k:x.k,start:x.start,end:x.last,r:Math.min(1.5,r),regime:x.regime,flags:x.flags});
      }
      changed=true;return false;
    });
    if(valid&&c&&q.timestamp>=minute*60000&&data.minute<minute){
      data.minute=minute;changed=true;
      const moves=read(now).map(x=>x.usable?Math.sign(x.change??0):0);
      for(const k of [-1,1,2,3,4,5,6]){
        if(data.open.some(x=>x.k===k))continue;
        const side=k===-1?1:c.signals[k];
        if(!side||(k!==-1&&pause))continue;
        data.open.push({k,source,side,start:q.timestamp,last:q.timestamp,entry:k===-1?q.mid:side>0?q.ask:q.bid,
          unit:c.unit,cost,regime:c.regime,flags:c.flags,moves,trend:c.trend});
      }
    }
    if(changed){cachedAt=0;void save()}
  }
  function report(){
    const now=Date.now();
    if(now-cachedAt>60000){
      scores=names.map((name,k)=>({name,...summary(data.rows.filter(x=>x.k===k))}));
      cachedAt=now;
    }
    const tags=[...new Set(data.rows.filter(x=>x.k===6).flatMap(x=>x.flags))].map(flag=>({flag,...summary(data.rows.filter(x=>x.k===6&&x.flags.includes(flag)))}));
    return {scores,tags,current,pause,error,gaps:data.gaps,checks:data.checks,good:data.good,tests:data.tests,
      markets:read(now),reviews:data.reviews.slice(0,20),open:data.open.filter(x=>x.k>=0).length};
  }
  return {tick,report};
}
export type ArenaReport=ReturnType<ReturnType<typeof arena>['report']>;
