import {existsSync,readFileSync,statSync,openSync,closeSync,appendFileSync} from 'node:fs';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {setTimeout as wait} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
import net from 'node:net';
process.chdir(fileURLToPath(new URL('.',import.meta.url)));
const host='127.0.0.1',port=3000;
const available=net.createServer();
available.listen(port,host);
await once(available,'listening');
await new Promise(resolve=>available.close(resolve));
// Start only the local CPU runtime installed for GOLDX. Do not replace a running service.
async function startLocalAI(){
  const home=process.env.LOCALAPPDATA;
  if(!home||process.platform!=='win32'||process.env.LOCAL_QA==='1')return;
  const exe=join(home,'GOLDX','ollama-0.40.23','ollama.exe');
  if(!existsSync(exe))return;
  try{await fetch('http://127.0.0.1:11434/api/version',{signal:AbortSignal.timeout(5000)});return}catch{}
  const service=spawn(exe,['serve'],{windowsHide:true,stdio:'ignore',env:{
    SystemRoot:process.env.SystemRoot,PATH:process.env.PATH,TEMP:process.env.TEMP,TMP:process.env.TMP,USERPROFILE:process.env.USERPROFILE,LOCALAPPDATA:home,
    OLLAMA_HOST:'127.0.0.1:11434',OLLAMA_NO_CLOUD:'1',OLLAMA_MODELS:join(home,'GOLDX','models'),
    OLLAMA_NUM_PARALLEL:'1',OLLAMA_MAX_LOADED_MODELS:'1',OLLAMA_CONTEXT_LENGTH:'1024',OLLAMA_KEEP_ALIVE:'20s'}});
  service.on('error',()=>console.warn('Ollama could not start'));service.unref();
}
void startLocalAI();
let child,stopping=false;
function stop(){stopping=true;child?.kill()}
process.once('SIGTERM',stop);process.once('SIGINT',stop);
function compiled(){
 try{
   const built=statSync('.goldx-worker.mjs').mtimeMs;
   return JSON.parse(readFileSync('.goldx-inputs.json','utf8')).every(p=>statSync(p).mtimeMs<=built);
 }catch{return false}
}
let backoff=3000;
while(!stopping){
  const args=compiled()?['.goldx-worker.mjs']:['--import','tsx','server.ts'];
  const log=openSync('goldx-runtime.log','a');
  appendFileSync(log,new Date().toISOString()+' Launching '+args.join(' ')+'\n');
  child=spawn(process.execPath,[...args,'--port',String(port)],{windowsHide:true,stdio:['ignore',log,log],
    env:{...process.env,PORT:String(port),NODE_ENV:'production',HOST:host,GOLDX_DEMO:'1',MT5_READ_ONLY:'1',SPOT_RECORD_ALWAYS:'1'}});
  closeSync(log);
  const current=child;
  let ended=false,failures=0,ready=false;
  const startupDeadline=Date.now()+180000;
  current.once('exit',()=>{ended=true});
  current.once('error',()=>{ended=true});
  console.log(new Date().toISOString(),'Supervising local paper server',current.pid);
  while(!ended&&!stopping){
    await wait(10000);
    if(ended||stopping)break;
    try{
      const r=await fetch('http://127.0.0.1:3000/api/paper/pulse',{signal:AbortSignal.timeout(9000)});
      const report=await r.json();
      if(!r.ok||!report.beat||Math.abs(Date.now()-report.beat)>15000)throw Error('Pulse '+r.status+' age '+(Date.now()-report.beat));
      ready=true;failures=0;backoff=3000;
    }catch(error){
      try{appendFileSync('goldx-runtime.log',new Date().toISOString()+' Pulse '+error.message+'\n')}catch{}
      if(!ready&&Date.now()<startupDeadline)continue;
      console.warn(new Date().toISOString(),'Missing worker heartbeat',++failures,error?.message);
      if(failures>=6&&!ended&&!stopping)current.kill();
    }
  }
  if(stopping)break;
  console.warn(new Date().toISOString(),'Server exited. Retry in ms',backoff);
  await wait(backoff);backoff=Math.min(120000,backoff*2);
}
