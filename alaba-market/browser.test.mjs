import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
const base='http://127.0.0.1:34179';
const child=spawn(process.execPath,['--import','tsx','server.ts','--port','34179'],{
  env:{...process.env,NODE_ENV:'production',HOST:'127.0.0.1',SPOT_RECORD_ALWAYS:'0',LOCAL_QA:'1'},windowsHide:true,stdio:'inherit'});
let browser;
try{
  let ready=false;
  for(let i=0;i<400;i++){
    if(child.exitCode!==null)throw Error('Server exited');
    if(await fetch(base+'/api/health').then(r=>r.ok).catch(()=>false)){ready=true;break;}
    await new Promise(r=>setTimeout(r,300));
  }
  assert.ok(ready,'QA server did not become ready');
  assert.equal((await fetch(base+'/api/gold-klines?symbol=UNSUPPORTED')).status,400);
  assert.equal((await fetch(base+'/api/tradingview/quote?symbol=UNSUPPORTED')).status,400);
  assert.equal((await fetch(base+'/api/mt5-bridge/status')).status,200);
  assert.equal((await fetch(base+'/api/broker/execute',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status,403);
  assert.equal((await fetch(base+'/assets/nonexistent-deployment.js')).status,404);
  assert.match((await fetch(base)).headers.get('cache-control'),/no-store/);
  assert.equal((await fetch(base+'/api/eye').then(r=>r.json())).checks,'Passed');
  console.log('HTTP and watchdog checks passed');
  browser=await chromium.launch({channel:'msedge',headless:true});
  const page=await browser.newPage({viewport:{width:1550,height:950}});
  page.setDefaultTimeout(60000);
  page.setDefaultNavigationTimeout(120000);
  let feed=false,position=false; const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
  await page.route('**/*',async route=>{
    const url=route.request().url();
    if(!url.startsWith(base+'/'))return route.abort();
    if(feed && (url.includes('multi-quotes')||url.includes('/quote?symbol=SWISSQUOTE'))){
      const q={symbol:'SWISSQUOTE:XAUUSD',provider:'Swissquote fixture',timestamp:Date.now(),bid:2400.1,ask:2400.6,price:2400.35,spread:.5};
      return route.fulfill({json:url.includes('multi-quotes')?{[q.symbol]:q}:q});
    }
    if(position&&url===base+'/api/paper'){
      const response=await route.fetch();
      const report=await response.json();
      const symbol='SWISSQUOTE:XAUUSD';
      report.positions=[{id:'demo',setupId:'demo-paper',openTime:Date.now()-3000,status:'OPEN',symbol,direction:'BUY',entryPrice:2398,currentPrice:2400,stopLoss:2399,originalStopLoss:2396,
        tp1:2400,tp2:2402,tp3:2405,tp1Hit:true,initialLots:.1,remainingLots:.05,unrealizedPnL:10.5,realizedPnL:9.65}];
      report.quote={symbol,provider:'Swissquote fixture',timestamp:Date.now(),ageMs:0,isStale:false,sourceType:'REST_POLL',
        dataState:'LIVE_VERIFIED',validationStatus:'LIVE_VERIFIED',bid:2400.1,ask:2400.6,mid:2400.35,spread:.5};
      return route.fulfill({json:report});
    }
    if(url===base+'/api/eye')return route.continue();
    if(url===base+'/api/paper')return route.continue();
    if(url.includes('/api/')&&!url.includes('/api/health'))return route.fulfill({status:503,body:'{}'});
    return route.continue();
  });
  await page.goto(base,{waitUntil:'domcontentloaded'});
  await page.getByText(/Paper selection/).first().waitFor();
  const desk=page.getByTestId('paper-server');
  await desk.getByRole('button',{name:'Pause server entries'}).click();
  await desk.getByText('Resume server entries').waitFor();
  await desk.getByText(/Edit server capital/).click();
  await desk.locator('[name=equity]').fill('9200');
  await desk.locator('[name=lotCap]').fill('0.07');
  await page.waitForTimeout(1500);
  assert.equal(await desk.locator('[name=equity]').inputValue(),'9200');
  const [saved]=await Promise.all([page.waitForResponse(r=>r.url()===base+'/api/paper'&&r.request().method()==='POST'),desk.getByText('Save server settings').click()]);
  assert.equal(saved.status(),200,JSON.stringify(saved.request().postDataJSON()));
  const check=await fetch(base+'/api/paper').then(r=>r.json());
  console.log('Saved paper settings',check.equity,check.risk.lotCap);
  assert.equal(check.equity,9200);
  assert.equal(check.risk.lotCap,.07);
  await desk.getByText(/Equity .9200.00 .*0.07 lot cap/).waitFor();
  await desk.getByText('Resume server entries').click();
  await desk.getByRole('button',{name:'Pause server entries'}).waitFor();
  assert.equal((await fetch(base+'/api/paper').then(r=>r.json())).equity,9200);
  console.log('Server paper pause, equity edit, lot cap and resume passed');
  await page.locator('.god-eye summary').click();
  await page.getByText('Read-only terminal').waitFor();
  await page.getByText('Journal & Lab',{exact:true}).first().click();
  await page.getByText('Sign In with Google to Sync Cloud Journal').waitFor();
  await page.setViewportSize({width:390,height:840});
  assert.ok(await page.locator('.god-eye').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  await page.setViewportSize({width:1550,height:950});
  console.log('Journal navigation and mobile watchdog passed');
  await page.getByText('Validation',{exact:true}).first().click();
  await page.getByText('Live Audit Report').first().click();
  await page.getByText(/Local evidence/).waitFor();
  await page.locator('input[type=file]').first().setInputFiles({name:'fixture.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify([{ticket:'demo',symbol:'XAUUSD',currency:'USD',closedAt:1,grossUsd:12,commissionUsd:2,swapUsd:0,feesUsd:1}]))});
  await page.getByText(/net USD 9.00/).waitFor();
  await page.getByText(/Paper capital and contract/).click();
  assert.equal(await page.locator('input[name=balance]').last().inputValue(),'10000');
  await page.reload({waitUntil:'domcontentloaded'});
  await page.getByText(/Archive Ready/).first().waitFor();
  await page.getByText(/Checks HEALTHY/).first().waitFor();
  assert.doesNotMatch(await page.locator('body').innerText(),/999999ms|Bid: \$0\.00/);
  await page.locator('.paper-switch').click();
  await page.locator('.paper-switch').filter({hasText:/Start/i}).waitFor();
  await page.locator('.paper-switch').click();
  await desk.getByRole('button',{name:'Pause server entries'}).waitFor();
  feed=true;
  await page.reload({waitUntil:'domcontentloaded'});
  await page.getByTestId('spot-price').filter({hasText:'2,400.35'}).waitFor({timeout:60000});
  assert.match(await page.locator('body').innerText(),/exceeds/i);
  position=true;
  await desk.getByText(/BE reached/).waitFor();
  assert.match(await desk.innerText(),/Exit quote .2400.10/);
  assert.match(await desk.innerText(),/To next target .1.90/);
  console.log('Open paper trade progress and executable exit quote passed');
  await page.getByText(/^Outcomes \(/).first().click();
  await page.getByTestId('paper-outcomes').getByText(/demo-paper/).waitFor();
  assert.equal(await page.getByText('Close Now',{exact:true}).count(),0);
  await page.getByText(/^Setup research/).click();
  await page.getByText(/Hypothetical setups/).waitFor();
  console.log('Paper execution and research separation passed');
  await page.unrouteAll({behavior:'wait'});
  assert.deepEqual(errors,[]);
  console.log('Edge offline, report, file import, capital and archive reload passed');
}finally{await browser?.close();child.kill()}
