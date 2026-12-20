import type {Candle, Position} from '../types/trading';
import {entryWindow} from './session';

export const names=['MT5 demo','Momentum','Liquidity reversal','Trend continuation','Breakout retest','Mean reversion','Adaptive'];
const day=86400000;
const clocks=['Europe/London','America/New_York'].map(timeZone=>new Intl.DateTimeFormat('en-GB',{timeZone,hour:'2-digit',minute:'2-digit'}));
export function context(b:Candle[],history:number[][],now:number){
  const bars=b.slice(-32);
  if(bars.length<32||bars.some((x,i)=>!x.isClosed||x.timestamp!==Math.floor(now/60000)*60000-(32-i)*60000||
    ![x.high,x.low,x.open,x.close].every(Number.isFinite)||x.high<x.low))return;
  const a=bars[31],p=bars[30],past=bars.slice(0,-1);
  const unit=past.map(x=>x.high-x.low).sort((a,b)=>a-b)[15];
  if(!(unit>0))return;
  const start=Math.floor(now/day)*day;
  const closed=history.filter(x=>x[6]<=now&&x[5]>=2&&x[6]-x[0]===300000);
  function range(from:number,to:number){
    const r=closed.filter(x=>x[0]>=from&&x[6]<=to);
    return r.length>=(to-from)/300000*.90?[Math.min(...r.map(x=>x[3])),Math.max(...r.map(x=>x[2]))]:null;
  }
  const prior=new Date(start).getUTCDay()===1?start-3*day:start-day;
  const yesterday=range(prior,prior+day),asia=range(start,start+8*3600000);
  const high=Math.max(...past.map(x=>x.high)),low=Math.min(...past.map(x=>x.low));
  const levels=[[low,high],yesterday,asia].filter((x):x is number[]=>!!x);
  const upper=levels.some(x=>a.high>x[1]&&a.close<x[1]&&p.close<=x[1]);
  const lower=levels.some(x=>a.low<x[0]&&a.close>x[0]&&p.close>=x[0]);
  const sweep=Number(lower)-Number(upper);
  const delta=a.close-bars[16].close, trend=Math.sign(delta);
  const efficiency=Math.abs(delta)/Math.max(.001,bars.slice(17).reduce((v,x,i)=>v+Math.abs(x.close-bars[16+i].close),0));
  const body=(a.close-a.open)/unit,dir=Math.sign(body),mean=past.reduce((v,x)=>v+x.close,0)/31;
  const momentum=Math.abs(body)>=.55&&dir*delta>0?dir:0;
  const strong=efficiency>.42&&Math.abs(delta)>2*unit;
  const pull=strong&&dir===trend&&(p.close-p.open)*trend<0&&trend*(a.close-p.open)>0?trend:0;
  const ceiling=Math.max(...past.slice(0,-1).map(x=>x.high)),floor=Math.min(...past.slice(0,-1).map(x=>x.low));
  const retest=p.close>ceiling&&a.low<=ceiling&&a.close>ceiling?1:p.close<floor&&a.high>=floor&&a.close<floor?-1:0;
  const reversal=dir===sweep?sweep:0;
  const fade=!strong&&dir*(mean-a.close)>unit&&dir*(a.close-p.close)>0?dir:0;
  const gap=a.low>bars[29].high?1:a.high<bars[29].low?-1:0;
  const structure=a.close>high?1:a.close<low?-1:0;
  const failed=(p.close-p.open)*dir< -unit&&dir*(a.close-p.open)>0;
  const exhausted=Math.abs(delta)>3*unit&&Math.abs(body)<.2;
  const regime=a.high-a.low>3*unit?'Extreme':upper||lower?'False breakout':strong?'Trend':'Range';
  const signals=[0,momentum,reversal,pull,retest,fade];
  const conflict=(upper&&lower)||(signals.includes(1)&&signals.includes(-1))||gap*trend<0&&strong;
  const pause=regime==='Extreme'?'Extreme volatility':conflict?'Conflicting signals':
    exhausted||Math.abs(body)<.2?'Weak momentum':'';
  signals.push(regime==='Trend'?pull:regime==='Range'?fade:reversal);
  const flags=[upper&&'High sweep',lower&&'Low sweep',gap&&(gap>0?'Bullish gap':'Bearish gap'),
    structure&&(structure>0?'Upside break':'Downside break'),failed&&'Failed momentum',exhausted&&'Exhaustion',
    clocks[0].format(now).startsWith('08:')&&'London open',clocks[1].format(now).startsWith('08:')&&'New York 08:00'].filter(Boolean) as string[];
  return {unit,regime,flags,yesterday,asia,signals,pause,trend};
}
export type Context=NonNullable<ReturnType<typeof context>>;
export function block(now:number,cal:{events:any[],fetchedAt:number}|null,spread:number,max:number){
  if(entryWindow(now).paused)return entryWindow(now).label;
  if(!cal?.events.length||!(now>=cal.fetchedAt&&now-cal.fetchedAt<900000))return 'Calendar unavailable';
  if(cal.events.some(e=>e.impact==='High'&&Math.abs(e.timestampMs-now)<=1200000))return 'News stabilization';
  if(!(spread>0&&spread<=max))return 'Abnormal spread';
  return '';
}
export type Result={k:number,start:number,end:number,r:number,regime:string,flags:string[],id?:string};
export function summary(rows:Result[]){
  let equity=1,peak=1,dd=0,net=0,gain=0,loss=0,until=0;
  const days=new Set<number>();
  let n=0,wins=0;
  for(const x of [...rows].sort((a,b)=>a.start-b.start)){
    if(x.start<until||!Number.isFinite(x.r)||x.end<=x.start)continue;
    until=x.end;n++;days.add(Math.floor(x.start/day));net+=x.r;
    if(x.r>0){wins++;gain+=x.r}else loss-=x.r;
    equity*=Math.max(0,1+.005*x.r);peak=Math.max(peak,equity);dd=Math.max(dd,100*(1-equity/peak));
  }
  const pf=loss?gain/loss:null,avg=n?net/n:null;
  return {n,wins,days:days.size,pf,avg,dd,net,review:n>=200&&days.size>=60&&pf!==null&&pf>1.5&&net>0&&dd<10};
}
export function diagnose(p:Position,news=false,changed=false){
  const marks=p.review?.marks??[],d=p.direction==='BUY'?1:-1;
  const risk=Math.abs(p.entryPrice-p.originalStopLoss);
  const path=marks.map(m=>d*(m[d===1?1:2]-p.entryPrice)/risk);
  const spread=p.entrySpread??(marks.length?marks[0][2]-marks[0][1]:0);
  const causes:string[]=[];
  if(p.realizedPnL<0){
    if(news)causes.push('News overlap');
    if(spread>0&&marks.some(m=>m[2]-m[1]>2*spread))causes.push('Spread expansion');
    if((p.review?.delay??0)>2000)causes.push('Signal delay');
    if(changed)causes.push('Regime change');
    if(p.confirmedBy&&p.confirmedBy.length<2)causes.push('Insufficient confirmation');
    if(p.review?.pattern==='Extended')causes.push('Late entry');
    if(p.status==='CLOSED_SL'&&p.review?.range&&risk<p.review.range)causes.push('Tight stop');
    if(path.length>2&&Math.min(...path.slice(0,3))<-.35&&Math.max(...path.slice(3))>.25)causes.push('Premature entry');
    if(path.length>=5&&Math.max(...path)<=.1&&Math.min(...path)<-.5)causes.push('Adverse direction');
  }
  return {id:p.id,at:p.closeTime,pnl:p.realizedPnL,causes:causes.length?causes:[p.realizedPnL<0?'Unresolved':'Non-loss']};
}
