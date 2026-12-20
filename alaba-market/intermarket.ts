const symbols=['TVC:DXY','TVC:US10Y','TVC:SILVER','TVC:USOIL','TVC:VIX','CBOT:ZQ1!'];
export const labels=['DXY','US 10Y','Silver','WTI','VIX','Fed funds futures implied rate','10Y real yield'];
type Reading={value:number,change:number,at:number,received:number,mode:string,daily:boolean};
export function markets(enabled:boolean){
  const rows=new Map<number,Reading>();
  async function scan(){
    const r=await fetch('https://scanner.tradingview.com/global/scan',{method:'POST',signal:AbortSignal.timeout(8000),
      headers:{'Content-Type':'application/json'},body:JSON.stringify({symbols:{tickers:symbols},
        columns:['time|5','close|5','change|5','update_mode','time','close','change']})});
    if(!r.ok)return;
    for(const {s,d} of (await r.json()).data){
      const i=symbols.indexOf(s),daily=!d.slice(0,3).every(Number.isFinite);
      const [time,price,pct]=daily?d.slice(4):d;
      if(i<0||![time,price,pct].every(Number.isFinite)||time*1000>Date.now()||pct<=-100)continue;
      const move=price-price/(1+pct/100);
      rows.set(i,{value:i===5?100-price:price,change:i===5?-move:move,at:time*1000,received:Date.now(),mode:String(d[3]),daily});
    }
  }
  async function real(){
    const r=await fetch('https://fred.stlouisfed.org/graph/fredgraph.csv?id=DFII10',{signal:AbortSignal.timeout(12000)});
    if(!r.ok)return;
    const a=(await r.text()).trim().split(/\r?\n/).filter(x=>/^\d{4}-\d\d-\d\d,-?\d+(\.\d+)?$/.test(x)).slice(-2);
    if(a.length!==2)return;
    const value=+a[1].split(',')[1];
    rows.set(6,{value,change:value-Number(a[0].split(',')[1]),at:Date.parse(a[1].split(',')[0]),received:Date.now(),mode:'FRED daily',daily:true});
  }
  if(enabled){
    for(const [fn,ms] of [[scan,60000],[real,3600000]] as const){
      const run=()=>void fn().catch(()=>{ /* readings expire independently */ });
      run();setInterval(run,ms).unref();
    }
  }
  return (now:number)=>labels.map((label,i)=>{
    const r=rows.get(i);
    const usable=!!r&&r.received<=now&&r.at<=now&&now-r.received<(i===6?7200000:150000)&&
      now-r.at<(i===6?96*3600000:r.daily?36*3600000:600000);
    return {label,...r,usable};
  });
}
