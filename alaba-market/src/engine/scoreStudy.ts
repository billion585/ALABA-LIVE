export type Trial={at:number;end:number;engine:string;reason:string;score:number;side:number;entry:number;stop:number;tp:number;outcome:string;net:number};
export function markTrial(p:Trial,t:number,bid:number,ask:number,cost:number){
 if(p.outcome||t<=p.end)return;
 if(t-p.end>5000||!(ask>bid&&bid>500)){p.outcome='Gap';return}
 p.end=t;
 const mark=p.side===1?bid:ask;
 if(p.side*(mark-p.stop)<=0)p.outcome='SL';
 else if(p.side*(mark-p.tp)>=0)p.outcome='TP';
 else if(t-p.at>=1800000)p.outcome='Timeout';
 if(p.outcome)p.net=(p.side*((p.outcome==='TP'?p.tp:mark)-p.entry)-cost)/Math.abs(p.entry-p.stop);
}
export function summarize(rows:Trial[]){
 const ordered=[...rows].sort((a,b)=>a.at-b.at);
 let last=0;
 const valid=ordered.filter(p=>{
   if(!['TP','SL','Timeout'].includes(p.outcome)||p.at<=last||!Number.isFinite(p.net))return false;
   last=p.end;return true;
 });
 const cut=Math.floor(valid.length*2/3),train=valid.slice(0,cut),test=valid.slice(cut);
 function metrics(set:Trial[]){
   const wins=set.filter(p=>p.outcome==='TP').length;
   return {n:set.length,wins,net:+set.reduce((s,p)=>s+p.net,0).toFixed(2)};
 }
 const buckets=['<50','50-54','54+'].map((label,i)=>{
   const include=(p:Trial)=>p.score>=0&&(p.score<.5?0:p.score<.54?1:2)===i;
   const fit=metrics(train.filter(include)),later=test.filter(include);
   const rate=(fit.wins+1)/(fit.n+2);
   const loss=(raw:boolean)=>later.length?later.reduce((a,p)=>a+((raw?p.score:rate)-Number(p.outcome==='TP'))**2,0)/later.length:null;
   return {label,fit,later:metrics(later),rate,raw:loss(true),calibrated:fit.n>=30?loss(false):null};
 });
 return {trials:rows.length,gaps:rows.filter(p=>p.outcome==='Gap').length,...metrics(valid),buckets};
}
