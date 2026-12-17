import type {SetupOutcomeEngineSource as Engine, SetupOutcomeRecord, Position} from '../types/trading';

export type Previews=Partial<Record<Engine,string>>;
type State={
  local:SetupOutcomeRecord[];
  signals?:SetupOutcomeRecord[];
  positions?:Position[];
  closedTrades?:Position[];
  votes?:Record<string,string>;
  previews:Previews;
  symbol:string;
  serverSymbol?:string;
  offline:boolean;
  evaluated:boolean;
};
export function gridState(id:Engine,s:State){
  const trade=s.positions?.find(p=>p.confirmedBy?.includes(id));
  const active=[...s.local,...(s.signals??[])].filter(r=>r.engineSource===id)
    .sort((a,b)=>b.generatedAt-a.generatedAt);
  const row=active.find(r=>r.status==='TRACKING_LIVE');
  const vote=s.offline?undefined:s.votes?.[id];
  const preview=s.previews[id];
  const closed=s.closedTrades?.find(p=>p.confirmedBy?.includes(id));
  const last=active.find(r=>r.resolvedAt);
  const time=(t:number)=>new Date(t).toLocaleTimeString('en-GB');
  const recent=closed?.closeTime&&closed.closeTime>(last?.resolvedAt??0)?
    'Last paper '+closed.status+' '+time(closed.closeTime):
    last?.resolvedAt?'Last setup '+last.status+' '+time(last.resolvedAt):'';
  const status=trade?(s.offline?'Last paper ':'Paper ')+trade.direction:
    row?(s.offline?'Last setup ':'Tracking ')+row.direction:preview?'Setup '+preview:vote?'Vote '+vote:
    s.offline?'Offline':!s.evaluated?'Checks pending':'No signal';
  const detail=trade?trade.symbol+' @ '+trade.entryPrice.toFixed(2):
    row?row.symbol+' @ '+row.entryPrice.toFixed(2)+' / '+time(row.generatedAt):
    preview?s.symbol+' / preview only':vote?(s.serverSymbol||'')+' / unfilled':recent;
  const server=s.offline?'Server offline':vote?'Server '+vote+' '+(s.serverSymbol||''):s.evaluated?'No server vote':'Server checks pending';
  return {status,detail,server,active:!!(trade||row||preview||vote)};
}
