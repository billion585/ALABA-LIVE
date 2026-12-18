import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {sourceTime} from './src/engine/feedRouter';
import type {SpotHistory} from './src/engine/spotHistory';

export function localReader(history:SpotHistory,receive:(data:any)=>unknown,inUse:()=>boolean){
  const status={lastFault:"",stats:null as any,updated:0,permissions:false,exness:false,observedAt:0,depth:[] as number[][],demo:false,state:'Off',sourceTime:0,last:0,symbol:'',restarts:0,history:0};
  if(process.env.MT5_READ_ONLY!=='1'||process.env.LOCAL_QA==='1'||process.env.HOST!=='127.0.0.1')return status;
  let previous=0,delay=5000;
  function start(){
    if(inUse()){status.state='External bridge selected';setTimeout(start,10000);return}
    status.state='Connecting';
    const child=spawn('py',['-3.12','-u','mt5_reader.py'],{windowsHide:true,stdio:['pipe','pipe','ignore']});
    let heartbeat=Date.now();
    let previousCheck=heartbeat,misses=0;
    const timer=setInterval(()=>{
      const now=Date.now(),lag=now-previousCheck;
      previousCheck=now;
      if(inUse()){status.lastFault='External bridge selected';child.kill();return}
      if(lag>15000||now-heartbeat<=30000){misses=0;return}
      if(++misses>=3){status.lastFault='Reader silent '+Math.floor((now-heartbeat)/1000)+'s';child.kill()}
    },5000);
    child.on('error',()=>{status.state='Python unavailable'});
    child.once('close',(code,signal)=>{
      status.stats=null;status.demo=false;status.permissions=false;status.depth=[];
      console.warn(new Date().toISOString(),'MT5 reader exit',code,signal,status.lastFault||status.state);
      clearInterval(timer);status.restarts++;
      if(status.state==='Receiving')status.state='Reconnecting';
      setTimeout(start,delay);delay=Math.min(60000,delay*2);
    });
    createInterface({input:child.stdout}).on('line',line=>{
      if(inUse())return;
      try{
        const r=JSON.parse(line),now=Date.now();
        heartbeat=now;
        if(r.error){status.lastFault=r.error;status.stats=null;status.permissions=false;status.depth=[];status.demo=false;status.state=r.error;return}
        if(r.bars){
          if(r.symbol===status.symbol)status.history+=history.seedMT5(r.tf,r.bars,now,'MT5 Terminal ('+r.symbol+')');
          return;
        }
        status.stats=r.demo?r.stats:null;status.updated=now;status.permissions=r.permissions===true;status.demo=r.demo===true;status.exness=r.exness===true;
        if(Number.isSafeInteger(r.ts)&&r.ts>0){status.observedAt=r.ts;status.symbol=r.symbol}
        const stamp=sourceTime(r.ts,now);
        if(!stamp||r.ts<previous){status.depth=[];status.state=r.ts>now+2000?'Clock skew':r.ts<previous?'Out-of-order tick':'Stale tick';return}
        if(previous===r.ts){if(status.state!=='Receiving')status.state='Waiting for new tick';return;}
        const ok=receive({...r,status:'connected',service:'Local MT5 terminal',mode:'READ_ONLY',account_connected:true,
          tick_timestamp_utc:new Date(stamp).toISOString(),tick_age_seconds:(now-stamp)/1000});
        if(!ok){status.state='Book rejected';return}
        status.depth=Array.isArray(r.depth)?r.depth.filter((v:any)=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite)&&[1,2].includes(v[0])&&v[1]>500&&v[2]>0):[];
        previous=r.ts;status.sourceTime=r.ts;delay=5000;status.symbol=r.symbol;status.last=stamp;status.state='Receiving';
      }catch{status.state='Invalid feed message'}
    });
  }
  start();return status;
}
