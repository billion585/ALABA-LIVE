// Stateless public market data only. No forwarding of client URLs or credentials.
const symbol = 'SWISSQUOTE:XAUUSD';
let pending;
let reference;
async function history() {
  const r=await fetch('https://query1.finance.yahoo.com/v8/finance/chart/GC%3DF?interval=5m&range=5d',{
    signal:AbortSignal.timeout(6500),headers:{'User-Agent':'Mozilla/5.0'},redirect:'error'});
  if(!r.ok)throw Error();
  const x=(await r.json()).chart.result[0], q=x.indicators.quote[0];
  const rows=x.timestamp.map((t,i)=>[t*1000,q.open[i],q.high[i],q.low[i],q.close[i]])
    .filter(([t,o,h,l,c])=>[t,o,h,l,c].every(Number.isFinite)&&t+300000<=Date.now()&&l>0&&l<=Math.min(o,c)&&h>=Math.max(o,c));
  if(!rows.length)throw Error();
  return {rows,at:Date.now()};
}
async function spot() {
  const r = await fetch('https://forex-data-feed.swissquote.com/public-quotes/bboquotes/instrument/XAU/USD', {
    signal: AbortSignal.timeout(2500), redirect: 'error'
  });
  if (!r.ok) return null;
  const servers = await r.json();
  const now = Date.now();
  let best = null;
  for (const server of servers) {
    const ts = server?.ts;
    if (!Number.isSafeInteger(ts) || ts > now || now - ts > 5000) continue;
    for (const p of server.spreadProfilePrices || []) {
      const bid = Number(p.bid), ask = Number(p.ask);
      if (!(bid > 500 && ask > bid && ask - bid <= 2.5)) continue;
      if (best && best.spread <= ask - bid) continue;
      const price = (bid + ask) / 2;
      best = { symbol, bid, ask, price, spread: ask - bid, timestamp: ts,
        provider: 'Swissquote Institutional Spot (XAU/USD)', source: 'Swissquote Physical Spot BBO',
        high24h: price, low24h: price, technicalRating: 0 };
    }
  }
  return best;
}

const calendar = require('../alaba-market/calendar.cjs');
let cache, loading;
module.exports = async function market(req, res) {
  res.setHeader('Cache-Control','no-store');
  const {route, symbol: requested} = req.query;
  if(req.method==='GET'&&route==='reference'){
    if(!reference||Date.now()-reference.at>300000)reference=await history().catch(()=>reference);
    return reference?res.json(reference):res.status(503).json({rows:[]});
  }
  if (req.method === 'GET' && route === 'economic-calendar') {
    const now = Date.now();
    if (!cache || now-cache.fetchedAt >= 180000) {
      loading ??= calendar(now).finally(()=>{loading=null});
      cache = await loading ?? cache;
    }
    if (!cache || now-cache.fetchedAt >= 900000) return res.status(503).json({events:[]});
    return res.json(cache);
  }
  if (req.method !== 'GET' || !['health','tradingview/quote','tradingview/multi-quotes'].includes(route)) {
    return res.status(404).json({error:'Local terminal feature'});
  }
  if (route === 'tradingview/quote' && requested !== symbol) {
    return res.status(503).json({error:'Select Swissquote in the web dashboard'});
  }
  pending ??= spot().catch(() => null).finally(() => { pending = null; });
  const quote = await pending;
  if (route === 'health') return res.json({ok:true, env:'vercel', marketReady:false,
    freshSpotFeeds:quote ? 1 : 0, swissStatus:quote ? 'Fresh' : 'No fresh book',
    scannerStatus:'Local only', terminal:{state:'Local only'}, timestamp:Date.now()});
  if (route === 'tradingview/multi-quotes') return res.json(quote ? {[symbol]:quote} : {});
  if (!quote) return res.status(503).json({error:'No fresh gold quote'});
  return res.json(quote);
};
