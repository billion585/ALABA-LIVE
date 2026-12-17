import type {Position,SetupOutcomeRecord,AlertEventType} from '../types/trading';
export type LedgerAlert={dedupeKey:string;eventType:AlertEventType;title:string;body:string;at:number};
export function ledgerAlerts(local:SetupOutcomeRecord[],server:SetupOutcomeRecord[],positions:Position[]){
 const result:LedgerAlert[]=[];
 for(const [scope,rows] of [['Research',local],['Server setup',server]] as const){
  for(const r of rows){
   const add=(stage:string,eventType:AlertEventType,price:number,at=r.generatedAt)=>result.push({
    dedupeKey:[scope,r.id,stage].join('/'),eventType,title:scope+' · '+r.direction+' '+r.symbol+' · '+stage,
    body:r.engineSource+' / '+r.id+' / '+price.toFixed(2)+' · SL '+r.stopLossPrice.toFixed(2)+' · TP1 '+r.tp1Price.toFixed(2),at});
   add('Setup','TRIGGERED_LIVE',r.entryPrice);
   if(r.breakevenLocked)add('BE','BE_LOCKED',r.entryPrice);
   if(r.tp1Hit)add('TP1','TP_HIT',r.tp1Price);
   if(r.tp2Hit)add('TP2','TP_HIT',r.tp2Price);
   if(r.tp3Hit)add('TP3','TP_HIT',r.tp3Price);
   if(r.resolvedAt)add(r.status,r.realizedR<0?'SL_HIT':'SYSTEM_INFO',r.exitPrice??r.lastTrackedPrice,r.resolvedAt);
  }
 }
 for(const p of positions){
   const add=(stage:string,eventType:AlertEventType,price:number,at=p.openTime)=>result.push({
     dedupeKey:'Paper/'+p.id+'/'+stage,eventType,title:'Paper '+stage+' · '+p.direction+' '+p.symbol,
     body:p.setupId+' / '+price.toFixed(2)+(at===p.closeTime?' · P&L $'+p.realizedPnL.toFixed(2):''),at});
   add('entry','TRIGGERED_LIVE',p.entryPrice);
   if(p.isBreakevenMoved||p.earlyBreakevenLocked)add('BE','BE_LOCKED',p.entryPrice);
   if(p.tp1Hit)add('TP1','TP_HIT',p.tp1);
   if(p.tp2Hit)add('TP2','TP_HIT',p.tp2);
   if(p.tp3Hit)add('TP3','TP_HIT',p.tp3);
   if(p.closeTime)add('exit '+p.status,p.status==='CLOSED_SL'?'SL_HIT':'SYSTEM_INFO',p.currentPrice,p.closeTime);
 }
 return result.sort((a,b)=>a.at-b.at);
}
