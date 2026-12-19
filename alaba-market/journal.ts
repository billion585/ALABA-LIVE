import type {Store} from './demoDesk';
import {DatabaseSync} from 'node:sqlite';
import {existsSync,mkdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';

export function connectJournal(path:string,root=join(process.env.LOCALAPPDATA||'.','GOLDX','runtime')){
 mkdirSync(root,{recursive:true});
 const db=new DatabaseSync(join(root,'desk.sqlite'));
 try{
 db.exec(`PRAGMA busy_timeout=250; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;
 CREATE TABLE IF NOT EXISTS journal(id INTEGER PRIMARY KEY CHECK(id=1), version INTEGER NOT NULL, body TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS claims(id TEXT PRIMARY KEY, stamp INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS reports(day TEXT PRIMARY KEY, body TEXT NOT NULL);`);
 if(db.prepare('PRAGMA quick_check').get()?.quick_check!=='ok')throw Error('Journal integrity');
 const row=db.prepare('SELECT version,body FROM journal WHERE id=1').get();
 let version=Number(row?.version??0);
 function commit(data:unknown){
   const json=JSON.stringify(data);
   if(!version)db.prepare('INSERT INTO journal VALUES(1,1,?)').run(json);
   else if(!db.prepare('UPDATE journal SET body=?,version=version+1 WHERE id=1 AND version=?').run(json,version).changes)throw Error('Stale writer');
   version++;
 }
 const validate=(s:string)=>{
   const d=JSON.parse(s);
   if(!Array.isArray(d.events)||!Array.isArray(d.orders)||typeof d.paused!=='boolean'||typeof d.muted!=='boolean'||
    d.events.some((e:any)=>!e.key||!Number.isFinite(e.at))||d.orders.some((o:any)=>!o.id||!Number.isFinite(o.at)))throw Error('Invalid journal');
   return d as Store;
 };
 let data:Store;
 if(row)data=validate(String(row.body));
 else{
   const copies=[path,path+'.tmp'].filter(existsSync).map(p=>validate(readFileSync(p,'utf8')));
   data={events:[],orders:[],paused:copies.some(d=>d.paused),muted:copies.some(d=>d.muted)};
   for(const d of copies){
     for(const e of d.events){
       const prior=data.events.find((r:any)=>r.key===e.key);
       if(!prior)data.events.push(e);
       else if(prior.status==='Queued'&&(e.status!=='Queued'||e.tries>prior.tries))Object.assign(prior,e);
     }
     for(const o of d.orders){
       const prior=data.orders.find((r:any)=>r.id===o.id);
       if(!prior)data.orders.push(o);
       else if(prior.ticket&&o.ticket&&prior.ticket!==o.ticket)throw Error('Conflicting tickets');
       else if(!prior.ticket&&o.ticket)Object.assign(prior,o);
     }
   }
   data.orders.sort((a:any,b:any)=>b.at-a.at);
   data.events.sort((a:any,b:any)=>b.at-a.at);
   commit(data);
 }
 return {db,commit,data};
 }catch(e){db.close();throw e}
}
