import {existsSync,readFileSync} from 'node:fs';
import {writeFile,rename} from 'node:fs/promises';
import {advance,compareLab,propose,type Probe} from './src/engine/shadowLab';
import type {Candle,MarketQuote} from './src/types/trading';

export function shadowService(file:string){
  const path=file+'.shadow.json';
  let rows:Probe[]=[],issue='',writing=false,dirty=false;
  if(file&&existsSync(path)){
    try{
      const data=JSON.parse(readFileSync(path,'utf8'));
      if(!Array.isArray(data)||data.length>1500||data.some(p=>!p||!Array.isArray(p.path)||!p.path.length||
        p.path.length>600||p.path.some((t:any)=>!Array.isArray(t)||t.length!==3||!t.every(Number.isFinite)||t[1]<=500||t[2]<=t[1])||
        ![1,-1].includes(p.side)||!(p.unit>0)||!Number.isFinite(p.start)||typeof p.pattern!=='string'))throw Error();
      rows=data;
    }catch{issue='Research archive invalid. Collection paused.'}
  }
  let groups=compareLab(rows);
  async function flush(){
    if(!file||writing||!dirty||issue)return;
    writing=true;dirty=false;
    try{await writeFile(path+'.tmp',JSON.stringify(rows));await rename(path+'.tmp',path)}
    catch{issue='Research archive write failed. Collection paused.'}
    finally{writing=false;if(dirty)void flush()}
  }
  return {
    report(){
      const p=rows.at(-1);
      return {issue,groups,gaps:rows.filter(x=>x.gap).length,
        latest:p?{pattern:p.pattern,reason:p.reason,start:p.start,side:p.side,points:p.path.length,result:p.result,gap:p.gap}:null};
    },
    export:()=>rows,
    observe(q:MarketQuote|null,bars:Candle[],reason:string,cost:number,now:number,books:MarketQuote[]=[]){
      if(issue)return;
      const last=rows.at(-1);
      if(last&&!last.end){
        const n=last.path.length;
        // Follow the original venue even if another feed now has the tightest spread.
        const match=books.find(b=>b.provider===last.source&&b.symbol===last.symbol);
        advance(last,match??q,now);
        if(last.end)groups=compareLab(rows);
        if(last.end||last.path.length!==n&&last.path.length%15===0)dirty=true;
      }else if(q&&reason&&(!last||q.timestamp>last.end!&&Math.floor(q.timestamp/60000)>Math.floor(last.start/60000))){
        const p=propose(bars,q,now,reason,cost);
        if(p){rows.push(p);if(rows.length>1500){rows.shift();groups=compareLab(rows)}dirty=true}
      }
      void flush();
    }
  };
}
