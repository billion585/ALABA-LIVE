import {spawn} from 'node:child_process';
import {readFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {setTimeout as wait} from 'node:timers/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('.',import.meta.url)));
const once=process.argv.includes('--once');
let closing=false,check;
function stop(){
  closing=true; check?.kill();
}
process.once('SIGINT',stop);process.once('SIGTERM',stop);
async function snapshot(){
  const hash=createHash('sha256');
  async function scan(path){
    for(const f of (await readdir(path,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){
      if(f.name.startsWith('.paper-')||f.name.startsWith('.spot-bars')||f.isSymbolicLink()||['node_modules','dist','.git','.env'].includes(f.name))continue;
      const p=join(path,f.name);
      if(f.isDirectory())await scan(p);
      else if(/\.(tsx?|m?js|json|html|css|py|rules|lock)$/.test(p))hash.update(p).update(await readFile(p));
    }
  }
  await scan('.');
  return hash.digest('hex');
}
function run(args){
  return new Promise(resolve=>{
    check=spawn(process.execPath,args,{stdio:'inherit',windowsHide:true,timeout:180000});
    check.once('error',()=>resolve(false));
    check.once('exit',code=>resolve(code===0));
  });
}
async function verify(){
  const start=await snapshot();
  if(!await run(['node_modules/typescript/bin/tsc','--noEmit'])||closing||
     !await run(['--import','tsx','--test','evidence.test.mjs','spot.test.mjs'])||closing||
     !await run(['--input-type=module','-e',"import {build} from 'vite';await build({build:{write:false}})"]))return false;
  return start===await snapshot();
}
if(once){
  process.exitCode=await verify()?0:1;
}else{
  // Run the checker independently of live orders and the HTTP server.
  let previous='',last=0,failed=false;
  while(!closing){
    try{
      const current=await snapshot();
      if(failed||current!==previous||Date.now()-last>=3600000){
        failed=!await verify();
        last=Date.now();previous=current;
        console.log(new Date().toISOString(),failed?'CHECK FAILED - retry in 60 seconds':'Checks passed',current.slice(0,12));
      }
    }catch(error){console.error(error);failed=true}
    for(let i=0;i<60&&!closing;i++)await wait(1000);
  }
}
