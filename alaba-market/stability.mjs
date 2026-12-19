// Read-only service checks for one day. The same log can be resumed after a restart.
import {appendFileSync,existsSync,readFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
const root=join(process.env.LOCALAPPDATA,'GOLDX','runtime');
mkdirSync(root,{recursive:true});
const file=join(root,'stability.jsonl'),rows=[];
if(existsSync(file))for(const line of readFileSync(file,'utf8').split('\n'))if(line)try{rows.push(JSON.parse(line))}catch{}
const start=rows[0]?.at??Date.now();
function report(){
 const n=rows.length,good=rows.filter(r=>r.ok).length;
 console.log({start:new Date(start),elapsedHours:(Date.now()-start)/3600000,n,good,unavailable:n-good,
  journalFaults:rows.filter(r=>r.storage===false).length,late:rows.filter(r=>r.age>5000).length,
  recordingLag:rows.filter(r=>r.ageTicks>15000&&r.receiving).length,
  missedWindows:rows.filter((r,i)=>i>0&&r.at-rows[i-1].at>90000).length});
}
if(process.argv.includes('--report'))report();
else{
 do{
   const row={at:Date.now(),ok:false};
   try{
     const [paper,health]=await Promise.all(['paper','health'].map(async name=>{
       const r=await fetch('http://127.0.0.1:3000/api/'+name,{signal:AbortSignal.timeout(8000)});
       if(!r.ok)throw Error();return r.json()
     }));
     row.age=Date.now()-paper.beat;row.storage=paper.desk.storage==='SQLite'&&!paper.desk.error&&!paper.calibration.issue;
     row.receiving=health.terminal.state==='Receiving';row.ageTicks=Date.now()-paper.calibration.ticks.lastTick;
     row.ready=paper.desk.ready;row.feeds=health.freshSpotFeeds;row.restarts=health.terminal.restarts;
     row.ok=true;
   }catch{row.ok=false}
   appendFileSync(file,JSON.stringify(row)+'\n');rows.push(row);
   await sleep(60000);
 }while(Date.now()-start<86400000);
 report();
}
