import type {Position} from '../types/trading';
import type {Probe} from './shadowLab';

// Earliest possible review after known time gates. Never an authorization.
export function reviewAt(now:number,minutes:number,entries:number,until=0){
 const day=Math.floor((now+3600000)/86400000);
 let t=Math.max(now,until,Math.floor(now/60000)*60000+Math.max(0,25-minutes)*60000,
   entries>=5?(day+1)*86400000-3600000:0);
 const h=new Date(t).getUTCHours();
 if(h>=21||h<1)t=(Math.floor(t/86400000)+(h>=21?1:0))*86400000+3600000;
 return t;
}
export function breaker(trades:Position[],balance:number,daily:number,limit:number,now:number){
 const start=balance-daily;
 if(start>0&&limit>0&&-daily*100>=limit*start)
   return {until:(Math.floor((now+3600000)/86400000)+1)*86400000-3600000,reason:'Daily drawdown limit'};
 const recent=trades.slice(0,3);
 if(recent.length===3&&recent.every(t=>t.realizedPnL<0&&t.closeTime&&t.closeTime<=now&&now-t.closeTime<3600000))
   return {until:recent[2].closeTime!+3600000,reason:'Three losses in a rolling hour'};
 return {until:0,reason:''};
}
// Replay a retest with two consecutive executable improvements. Do not extend beyond recorded ticks.
export function challenger(p:Probe,buffer:number,strict=false){
 if(!p.structure||p.structure<=0||!p.end||p.gap||!Number.isFinite(p.result)||!(p.unit>0)||p.cost<0)return null;
 if(['Failed breakout','Extended','Retraced'].includes(p.pattern))return 0;
 const d=p.side,mark=(i:number)=>p.path[i][d===1?1:2];
 let dip=false,entry=0,risk=0;
 for(let i=1;i<p.path.length;i++){
   const [ts,b,a]=p.path[i];
   if(!entry){
     if(ts-p.start>30000||i===p.path.length-1)return 0;
     if(d*(mark(i)-mark(0))<=-.15*p.unit)dip=true;
     if(!dip||i<2||d*(mark(i)-mark(i-1))<=0||d*(mark(i-1)-mark(i-2))<=0||d*(mark(i)-mark(0))<0)continue;
     // Research only. Require progress beyond the original quote after costs.
     if(strict && (a-b+p.cost>.25*p.unit || d*(mark(i)-mark(0))<a-b+p.cost))continue;
     entry=d===1?a:b;
     risk=Math.max(p.unit,p.structure+d*(entry-mark(0))+buffer*p.unit+a-b+p.cost);
     if(risk>3*p.unit)return 0;
   }else{
     const net=(d*(mark(i)-entry)-p.cost)/risk;
     if(net<=-1||net>=1.5||i===p.path.length-1)return Math.min(net,1.5);
   }
 }
 return 0;
}
export function walk(rows:Probe[]){
 const sorted=rows.filter(p=>p.structure&&p.end&&!p.gap&&Number.isFinite(p.result)&&p.path.length>1)
   .sort((a,b)=>a.start-b.start);
 const scores=sorted.map(p=>[challenger(p,.25)??0,challenger(p,.5)??0]);
 const folds=[];
 for(let i=30;i+10<=sorted.length;i+=10){
   const train=sorted.slice(0,i).filter(p=>p.end!<sorted[i].start);
   if(train.length<30)continue;
   const totals=[0,0];
   for(let j=0;j<i;j++)if(sorted[j].end!<sorted[i].start){totals[0]+=scores[j][0];totals[1]+=scores[j][1]}
   const choice=totals[0]>=totals[1]?0:1,buffer=choice===0?.25:.5;
   const test=sorted.slice(i,i+10),values=scores.slice(i,i+10).map(pair=>pair[choice]);
   folds.push({buffer,base:test.reduce((s,p)=>s+p.result!,0),trial:values.reduce((s,v)=>s+v,0),nonzero:values.filter(Boolean).length});
 }
 return {samples:sorted.length,folds};
}
export function rankings(trades:Position[]){
 const map=new Map<string,{name:string;n:number;wins:number;net:number;last:number}>();
 for(const p of trades)for(const name of new Set(p.confirmedBy?.length?p.confirmedBy:[p.review?.engine||'Unassigned'])){
   const r=map.get(name)??{name,n:0,wins:0,net:0,last:0};
   if(r.n<10)r.last+=p.realizedPnL;
   r.n++;r.wins+=Number(p.realizedPnL>0);r.net+=p.realizedPnL;map.set(name,r);
 }
 return [...map.values()].sort((a,b)=>b.net-a.net);
}
