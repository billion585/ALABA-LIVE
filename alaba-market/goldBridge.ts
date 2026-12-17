import {createServer} from 'node:https';
import {readFileSync,existsSync} from 'node:fs';
import {timingSafeEqual} from 'node:crypto';
import {parse} from 'dotenv';

export function serveDemo(reader:{demo:boolean;last:number;state:string},snapshot:()=>any){
 if(process.env.LOCAL_QA==='1'||process.env.HOST!=='127.0.0.1'||!existsSync('.env.goldx'))return;
 try{
   const secret=Buffer.from(parse(readFileSync('.env.goldx')).MT5_BRIDGE_TOKEN||'');
   if(secret.length<32)throw Error('Missing local token');
   const server=createServer({key:readFileSync('.env.goldx.key'),cert:readFileSync('.env.goldx.crt'),minVersion:'TLSv1.2'},(req,res)=>{
     const send=(code:number,obj:object)=>{res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(obj))};
     const key=Buffer.from(String(req.headers['x-bridge-token']||''));
     if(key.length!==secret.length||!timingSafeEqual(key,secret))return send(401,{error:'Unauthorized'});
     if(req.method!=='GET'||!['/health','/market/snapshot'].includes(req.url||''))return send(404,{});
     const tick=snapshot(),age=Date.now()-reader.last;
     const ready=reader.demo&&reader.state==='Receiving'&&tick?.service==='Local MT5 terminal'&&
       Date.parse(tick.tick_timestamp_utc)===reader.last&&age>=0&&age<=5000;
     if(!ready)return send(503,{status:'Waiting for fresh demo tick',reader:reader.state});
     send(200,req.url==='/health'?{service:'GOLDX',mode:'READ_ONLY',demo:true,status:'connected'}:{...tick,demo:true,tick_age_seconds:age/1000});
   });
   server.on('error',()=>console.error('GOLDX HTTPS bridge unavailable on port 3443'));
   server.listen(3443,'127.0.0.1');
 }catch{console.error('Check GOLDX local certificate and token')}
}
