const test = require('node:test');
const assert = require('node:assert/strict');
const market = require('./api/market.js');

async function call(route, method = 'GET', symbol = 'SWISSQUOTE:XAUUSD') {
  const res = {
    code: 200, setHeader() {},
    status(code) { this.code = code; return this; },
    json(data) { this.data = data; }
  };
  await market({method, query:{route,symbol}},res);
  return res;
}
test('cloud API rejects trade and account routes without contacting upstream', async t => {
  const upstream = t.mock.method(global, 'fetch', () => {throw Error('unexpected')});
  for(const route of ['paper','paper/desk','mt5-bridge/status','mt5-bridge/connect']) {
    assert.equal((await call(route)).code,404);
    assert.equal((await call(route,'POST')).code,404);
  }
  assert.equal((await call('tradingview/quote','GET','MT5:XAUUSD')).code,503);
  assert.equal(upstream.mock.callCount(),0);
});
test('preserves broker time, rejects stale, future, crossed and missing quotes',async t=>{
  const ts = Date.now()-500;
  let row = {ts,spreadProfilePrices:[{bid:2400,ask:2400.25}]};
  t.mock.method(global,'fetch',async()=>Response.json([row]));
  assert.equal((await call('tradingview/quote')).data.timestamp,ts);
  assert.equal((await call('health')).data.freshSpotFeeds,1);
  for (const invalid of [{...row,ts:ts-6000},{...row,ts:ts+10000},
    {...row,spreadProfilePrices:[{bid:2401,ask:2400}]},{}]) {
    row=invalid;
    assert.deepEqual((await call('tradingview/multi-quotes')).data,{});
    assert.equal((await call('tradingview/quote')).code,503);
  }
});

test('web calendar falls back to scheduled USD releases',async t=>{
  const date=new Date(Date.now()+3600000).toISOString();
  t.mock.method(global,'fetch',async url=>url.includes('tradingview')?{ok:false}:
    {ok:true,json:async()=>[{date,country:'USD',impact:'High',title:'CPI'},{date,country:'EUR',impact:'High'}]});
  const r=await call('economic-calendar');
  assert.equal(r.code,200);
  assert.deepEqual(r.data.events.map(e=>e.title),['CPI']);
});
