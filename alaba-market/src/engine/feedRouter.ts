import type {TradingViewQuote} from '../types/trading';
export const venues=['OANDA:XAUUSD','FOREXCOM:XAUUSD','TVC:GOLD','SWISSQUOTE:XAUUSD','MT5:XAUUSD'];
export function available(q:TradingViewQuote|undefined,now:number){
  return !!q && venues.includes(q.symbol)&&!!q.provider&&!/simulat|synthetic|qa mode|replay|mock/i.test(q.provider)&&q.bid>500&&q.ask>q.bid&&Number.isFinite(q.ask)&&
    q.bid<=q.price&&q.price<=q.ask&&q.spread>0&&Math.abs(q.ask-q.bid-q.spread)<.021&&
    Number.isSafeInteger(q.timestamp)&&q.timestamp<=now&&now-q.timestamp<=5000;
}
export function pickVenue(current:string,quotes:Record<string,TradingViewQuote>,now:number,locked:boolean){
  if(locked)return current;
  const fresh=venues.filter(v=>quotes[v]?.symbol===v&&available(quotes[v],now));
  if(fresh.includes(current))return current;
  return fresh.find(v=>v!=='MT5:XAUUSD')??fresh[0]??current;
}
export function sourceTime(ts:number,received:number){
  if(!Number.isSafeInteger(ts)||ts<=0||ts>received+2000||received-ts>5000)return null;
  return Math.min(received,ts);
}

// A scanner close may lag the executable book. Require independent confirmation.
export function coherentBook(symbol:string,close:number,bid:number,ask:number,now:number,anchors:({price:number;timestamp:number;bid:number;ask:number;symbol:string}|null|undefined)[]){
  const mid=(ask+bid)/2;
  if(!Number.isFinite(close)||close<500||!(bid>500&&ask>bid&&ask-bid<=2.5))return false;
  if(Math.abs(close-mid)<=.5)return true;
  if(symbol!=='OANDA:XAUUSD')return false;
  const fresh=anchors.filter(a=>a&&['MT5:XAUUSD','SWISSQUOTE:XAUUSD'].includes(a.symbol)&&a.timestamp<=now&&now-a.timestamp<=2000&&a.ask>a.bid&&a.bid>500&&a.price>=a.bid&&a.price<=a.ask);
  return fresh.length>0&&fresh.every(a=>Math.abs(a!.price-mid)<=.5);
}
