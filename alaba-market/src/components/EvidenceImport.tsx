import React from 'react';
import {attachTicks,statement} from '../engine/archive';
import type {SetupOutcomeRecord as Signal} from '../types/trading';
export function EvidenceImport({rows,update}:{rows:Signal[],update:React.Dispatch<React.SetStateAction<Signal[]>>}){
  const [status,set]=React.useState('No broker results loaded');
  async function read(file:File,mode:string){
    try{
      if(file.size>32*1024*1024)throw Error('Maximum import 32 MB');
      const data=JSON.parse(await file.text());
      if(mode==='fills'){
        const r=statement(data);
        set('User-supplied statement / '+r.count+' fills / '+r.wins+' positive / '+(100*r.wins/r.count).toFixed(2)+'% / net USD '+r.net.toFixed(2)+' / max closed drawdown USD '+r.drawdown.toFixed(2));
      }else{
        const imported=attachTicks(rows,data);
        update(current=>current.map(r=>{
          const item=imported.find(x=>x.id===r.id);
          return item?.importedPath?{...r,importedPath:item.importedPath,importedProvider:item.importedProvider}:r;
        }));
        set('Imported replay only. Original outcomes preserved.');
      }
    }catch(e){set(e instanceof Error?e.message:'Invalid file')}
  }
  return <section className="rounded-lg p-4 bg-slate-900 text-slate-200 text-xs space-y-3">
    <h3>Local evidence / USD spot gold</h3>
    <p>JSON arrays only. Statement totals are session-only and cannot train the strategy. See EVIDENCE.md for examples.</p>
    {['fills','ticks'].map(mode=><label className="block" key={mode}>Import {mode} <input type="file" accept=".json" onChange={e=>{
      const file=e.target.files?.[0];if(file)void read(file,mode);e.target.value='';
    }}/></label>)}
    <button className="text-amber-300" onClick={()=>{
      const url=URL.createObjectURL(new Blob([JSON.stringify(rows)],{type:'application/json'}));
      const a=document.createElement('a');a.href=url;a.download='spot-evidence.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    }}>Export observed signals and ticks</button>
    <p role="status">{status}</p>
  </section>;
}
