import React,{useState} from 'react';
export function AuditCheck(){
 const [report,show]=useState(''),[busy,setBusy]=useState(false);
 async function verify(){
   setBusy(true);
   try{
     const r=await fetch('/api/paper/ai-check',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(35000)});
     if(!r.ok){show(r.status===429?'Wait a minute between checks.':'Provider check unavailable');return}
     const states=await r.json();
     show(Object.entries(states).map(([id,state])=>id+' / '+state).join(' · '));
   }catch{show('Provider check timed out')}finally{setBusy(false)}
 }
 return <div className="mt-2"><button className="text-teal-300 border border-teal-900 rounded p-2" disabled={busy} onClick={verify}>{busy?'Checking AI…':'Check AI connections'}</button> <span aria-live="polite">{report||'Runs one test prompt per configured audit provider. API usage may apply.'}</span></div>
}
