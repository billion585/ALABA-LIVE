import type {Express} from 'express';
import {readFileSync} from 'node:fs';
import {runAllAcceptanceTests} from './src/engine/qaRunner';

export function watch(app:Express,probe:()=>{feeds:number,archive:string,reader:{state:string,last:number,symbol:string,history:number,restarts:number}},qaOnly:boolean){
  let checks='Checking',domain:string[]|null=null,checked=0,previous='',lastQA=0;
  const events:{at:number,text:string}[]=[];
  const add=(text:string)=>{events.unshift({at:Date.now(),text});events.length=Math.min(events.length,32)};
  const config=JSON.parse(readFileSync(new URL('./firebase-applet-config.json',import.meta.url),'utf8'));
  const verify=async()=>{
    try{
      const response=await fetch('https://identitytoolkit.googleapis.com/v1/projects?key='+encodeURIComponent(config.apiKey),{signal:AbortSignal.timeout(8000)});
      const data=await response.json();
      domain=response.ok&&Array.isArray(data.authorizedDomains)?data.authorizedDomains.filter((s:string)=>['localhost','127.0.0.1'].includes(s)):null;
    }catch{domain=null}
    checked=Date.now();
  };
  function audit(){
    try{
      const tests=runAllAcceptanceTests(),failed=tests.filter(t=>!t.passed);
      checks=tests.length<30?'Incomplete':failed.length?failed.map(t=>t.testId).join(', '):'Passed';
    }catch{checks='Unavailable'}
    lastQA=Date.now();add('Strategy checks / '+checks);
  }
  audit();
  setInterval(audit,15*60000);
  if(!qaOnly){void verify();setInterval(verify,60000)}
  function sample(){
    const {feeds,archive,reader}=probe();
    const readerState=reader.state==='Receiving'&&Date.now()-reader.last>5000?'Stale':reader.state;
    const state=[feeds>=2?'Multiple feeds':feeds?'Single feed':'No fresh feed','MT5 '+readerState,'Archive '+archive].join(' / ');
    if(state!==previous){add(state);previous=state}
    return {feeds,archive,reader:{...reader,state:readerState},checks,lastQA,events,checked,now:Date.now()};
  }
  setInterval(sample,1000);
  app.get('/api/eye',(req,res)=>{
    const permitted=domain===null||!['localhost','127.0.0.1'].includes(req.hostname)?null:domain.includes(req.hostname);
    res.set('Cache-Control','no-store').json({...sample(),permitted});
  });
  return ()=>checks==='Passed'&&Date.now()-lastQA<20*60000&&!['invalid','write failed'].includes(probe().archive);
}
