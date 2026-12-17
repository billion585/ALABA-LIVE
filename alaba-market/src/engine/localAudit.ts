import type {Probe} from './shadowLab';
import type {Position} from '../types/trading';

// Only information available on the first quote enters the neighbour search.
export function localAudit(rows:Probe[]){
 const query=rows.at(-1);
 if(!query)return {state:'Collecting observations',samples:0};
 const valid=(p:Probe)=>!!p.path[0]&&p.unit>0&&Number.isFinite(p.unit)&&Number.isFinite(p.cost)&&p.path[0][2]>p.path[0][1];
 if(!valid(query))return {state:'Missing opening book',samples:0};
 const features=(p:Probe)=>[(p.path[0][2]-p.path[0][1])/p.unit,p.cost/p.unit,Math.log(p.unit)];
 const x=features(query);
 const distance=(p:Probe)=>Math.hypot(...features(p).map((v,i)=>v-x[i]));
 let end=0;
 const sample=rows.slice(0,-1).filter(p=>valid(p)&&p.symbol===query.symbol&&p.source===query.source&&
   p.side===query.side&&p.pattern===query.pattern&&!p.gap&&Number.isFinite(p.result)&&p.end&&p.end>p.start&&p.end<query.start)
   .sort((a,b)=>a.start-b.start).filter(p=>{if(p.start<end)return false;end=p.end!;return true});
 const info={samples:sample.length,pattern:query.pattern,asOf:query.start,symbol:query.symbol};
 if(sample.length<30)return {...info,state:'Collecting comparable samples'};
 const nearest=sample.sort((a,b)=>distance(a)-distance(b)).slice(0,15);
 return {...info,state:'Historical neighbours',count:nearest.length,
   meanR:nearest.reduce((sum,p)=>sum+p.result!,0)/nearest.length,losses:nearest.filter(p=>p.result!<0).length};
}

// Stop an immediate retry in the same direction on the same feed after a loss.
export function stopCooldown(trades:Position[],symbol:string,side:string,now:number){
 const closed=trades.filter(p=>p.symbol===symbol&&p.direction===side&&p.closeTime!==undefined&&p.closeTime<=now)
   .sort((a,b)=>b.closeTime!-a.closeTime!);
 if(closed.some(p=>p.status==="CLOSED_SL"&&p.realizedPnL<0&&now-p.closeTime!<15*60000))return true;
 const recent=closed.slice(0,3).filter(p=>now-p.closeTime!<60*60000);
 return recent.filter(p=>p.realizedPnL<0).length>=2&&recent.reduce((sum,p)=>sum+p.realizedPnL,0)<0;
}
