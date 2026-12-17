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

// Local ticks arrive independently of the HTTP scanner. Preserve source timestamps.
export function currentBooks(cached:Record<string,TradingViewQuote>,terminal:TradingViewQuote|null,now:number){
  const fresh:Record<string,TradingViewQuote>={};
  for(const [symbol,q] of Object.entries(cached))if(symbol===q.symbol&&symbol!=="MT5:XAUUSD"&&available(q,now))fresh[symbol]=q;
  if(terminal?.symbol==="MT5:XAUUSD"&&available(terminal,now))fresh[terminal.symbol]=terminal;
  const prices=Object.values(fresh).map(q=>q.price).sort((a,b)=>a-b);
  if(prices.length>=3){
    const median=prices[Math.floor(prices.length/2)];
    for(const [symbol,q] of Object.entries(fresh))if(Math.abs(q.price-median)>10)delete fresh[symbol];
  }
  return fresh;
}

// Exness XAU regular session, New York time. Display hint only, never authorizes an entry.
const ny=new Intl.DateTimeFormat("en-GB",{timeZone:"America/New_York",weekday:"short",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
export function goldPause(now:number){
  const parts=Object.fromEntries(ny.formatToParts(now).map(p=>[p.type,p.value]));
  const minute=Number(parts.hour)*60+Number(parts.minute);
  if(parts.weekday==="Sat"||parts.weekday==="Fri"&&minute>=1018||parts.weekday==="Sun"&&minute<1085)return "Exness gold / usual weekend break";
  if(["Mon","Tue","Wed","Thu"].includes(parts.weekday)&&minute>=1018&&minute<1082){
    const reopen=now-now%60000+(1082-minute)*60000;
    return "Exness gold / daily break or close-only. Normal trading expected "+new Date(reopen).toLocaleTimeString("en-GB",{timeZone:"Africa/Lagos",hour:"2-digit",minute:"2-digit"})+" WAT";
  }
  return "";
}
