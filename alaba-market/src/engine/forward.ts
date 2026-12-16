import type {Position} from '../types/trading';
export function forward(trades:Position[]){
  const rows=[...trades].filter(p=>p.closeTime&&Number.isFinite(p.realizedPnL)).sort((a,b)=>a.closeTime!-b.closeTime!);
  let net=0,peak=0,drawdown=0,gains=0,loss=0,wins=0;
  for(const p of rows){
    net+=p.realizedPnL;peak=Math.max(net,peak);drawdown=Math.max(drawdown,peak-net);
    if(p.realizedPnL>0){wins++;gains+=p.realizedPnL}else loss-=p.realizedPnL;
  }
  const n=rows.length,p=wins/(n||1),z=1.96;
  const lower=n?(p+z*z/(2*n)-z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n)))/(1+z*z/n):null;
  const recent=rows.slice(-20).reduce((a,r)=>a+r.realizedPnL,0);
  return {n,wins,lower,expectancy:n?net/n:null,drawdown,profitFactor:loss?gains/loss:null,recent,
    drift:n>=20&&recent<=0,days:new Set(rows.map(r=>new Date(r.closeTime!).toISOString().slice(0,10))).size};
}
