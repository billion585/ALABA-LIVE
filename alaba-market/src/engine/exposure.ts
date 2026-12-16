export interface Contract {
  contractSize:number; lotStep:number; minLotSize:number; maxLotSize:number;
  commissionPerLot:number; defaultSlippage:number;
}
export function exposure(c:Contract,lots:number,entry:number,stop:number,spread:number){
  if(!c||![c.contractSize,c.lotStep,c.minLotSize,c.maxLotSize,lots,entry,stop,spread].every(n=>Number.isFinite(n)&&n>0)||
     ![c.commissionPerLot,c.defaultSlippage].every(n=>Number.isFinite(n)&&n>=0)||
     lots<c.minLotSize||lots>c.maxLotSize||Math.abs(lots/c.lotStep-Math.round(lots/c.lotStep))>1e-7||
     Math.abs(100*lots-Math.round(100*lots))>1e-7||entry===stop)return Infinity;
  return Math.ceil(lots*((Math.abs(entry-stop)+spread+c.defaultSlippage)*c.contractSize+c.commissionPerLot)*100-1e-8)/100;
}
export function brokerCheck(profile:any, order:any, book:any, now=Date.now()){
  if(!profile||!order||profile.symbol!=='XAUUSD'||profile.currency!=='USD'||profile.feed!==order.symbol||
    !['OANDA:XAUUSD','FOREXCOM:XAUUSD','SWISSQUOTE:XAUUSD','MT5:XAUUSD','TVC:GOLD'].includes(order.symbol)||
    ![profile.balance,profile.equity,profile.riskPercent,profile.maxSpread,profile.leverage].every(x=>Number.isFinite(x)&&x>0)||
    profile.riskPercent>100)return 'Missing or incompatible server contract profile';
  if(!book||book.symbol!==profile.feed||!Number.isSafeInteger(book.timestamp)||now<book.timestamp||now-book.timestamp>5000||
    !(book.ask>book.bid&&book.bid>500&&book.ask-book.bid<=profile.maxSpread))return 'Fresh broker book required';
  const buy=order.direction==='BUY';
  const fill=buy?book.ask:book.bid;
  const sign=buy?1:-1;
  const {entryPrice,stopLoss,tp1,tp2,lots,riskUsd}=order;
  if(!['BUY','SELL'].includes(order.direction)||![entryPrice,stopLoss,tp1,tp2,lots,riskUsd].every(n=>Number.isFinite(n)&&n>0)||
    sign*(fill-stopLoss)<=0||sign*(tp1-fill)<=0||sign*(tp2-tp1)<=0||
    Math.abs(fill-entryPrice)>profile.defaultSlippage)return 'Invalid levels or excessive entry drift';
  const cost=exposure(profile,lots,fill,stopLoss,book.ask-book.bid);
  const capital=Math.min(profile.balance,profile.equity);
  if(!Number.isFinite(cost)||riskUsd<cost||riskUsd>capital*profile.riskPercent/100||
     lots*profile.contractSize*fill/profile.leverage>capital)return 'Risk, margin or lot constraints failed';
  return null;
}
