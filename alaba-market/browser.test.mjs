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
  const endpoint=base+'/api/paper/approvals';
  const approval={engine:'DAEMON_PIPELINE',at:Date.now(),fingerprint:'qa-explicit-approval',symbol:'MT5:XAUUSD',provider:'test-only',direction:'BUY',entry:2400,stop:2398,tp1:2402,tp2:2404,limit:true};
  for(const origin of ['https://invalid.example',base]){
    const response=await fetch(endpoint,{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(approval)});
    assert.equal(response.status,origin===base?200:403);
  }
  assert.equal((await fetch(endpoint).then(r=>r.json()))[0].fingerprint,approval.fingerprint);
  assert.equal((await fetch(base+'/api/broker/execute',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status,403);
  assert.equal((await fetch(base+'/assets/nonexistent-deployment.js')).status,404);
  assert.match((await fetch(base)).headers.get('cache-control'),/no-store/);
  assert.equal((await fetch(base+'/api/eye').then(r=>r.json())).checks,'Passed');
  console.log('HTTP and watchdog checks passed');
  browser=await chromium.launch({channel:'msedge',headless:true,args:['--disable-gpu','--renderer-process-limit=2']});
  const page=await browser.newPage({viewport:{width:1550,height:950}});
  page.setDefaultTimeout(150000);
  page.setDefaultNavigationTimeout(120000);
  let feed=false,position=null,loss=false,recover=false; const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
  await page.route('**/*',async route=>{
    const url=route.request().url();
    if(!url.startsWith(base+'/'))return route.abort();
    if(recover&&url===base+'/api/paper'&&route.request().method()==='GET'){
      const report=recover;
      const q={symbol:'MT5:XAUUSD',provider:'MT5 Terminal (XAUUSDm)',timestamp:Date.now(),bid:2399.10,ask:2399.30,price:2399.20,spread:.2};
      return route.fulfill({json:{...report,beat:Date.now(),books:{[q.symbol]:q}}});
    }
    if(feed && (url.includes('multi-quotes')||url.includes('/quote?symbol=SWISSQUOTE'))){
      const q={symbol:'SWISSQUOTE:XAUUSD',provider:'Swissquote fixture',timestamp:Date.now(),bid:2400.1,ask:2400.6,price:2400.35,spread:.5};
      return route.fulfill({json:url.includes('multi-quotes')?{[q.symbol]:q}:q});
    }
    if(position&&url===base+'/api/paper'&&route.request().method()==='GET'){
      const report={...position,beat:Date.now()};
      const symbol='SWISSQUOTE:XAUUSD';
      report.positions=[{confirmedBy:['DECISION_ENGINE','M1_10_STAGE'],id:'demo',setupId:'demo-paper',openTime:Date.now()-3000,status:'OPEN',symbol,direction:'BUY',entryPrice:2398,currentPrice:2400,stopLoss:2399,originalStopLoss:2396,
        tp1:2400,tp2:2402,tp3:2405,tp1Hit:true,initialLots:.1,remainingLots:.05,unrealizedPnL:10.5,realizedPnL:9.65}];
      if(loss){
        const closed={...report.positions[0],id:'loss-2',setupId:'paper-loss',tp1Hit:false,stopLoss:2396,currentPrice:2395.95,closeTime:Date.now(),status:'CLOSED_SL',realizedPnL:-21,unrealizedPnL:0,remainingLots:0};
        report.closedTrades=[closed];report.latest=[closed];report.total=1;
      }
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
  await page.locator('.gx-cards button').nth(2).click();
  const chart=page.locator('main .gx-frame').first();
  await chart.getByText('Full screen',{exact:true}).click();
  await chart.getByText('Exit full screen').click();
  await chart.getByText('Minimize').click();
  await chart.getByText('Restore').click();
  await page.locator('.gx-cards button').last().click();
  console.log('GOLDX chart controls passed');
  await page.getByTestId('approval-live').getByText(/qa-explicit-approval/).waitFor();
  const desk=page.getByTestId('paper-server');
  await desk.getByText(/^Shadow lab/).click();
  await desk.getByText(/Download sampled quote paths/).waitFor();
  const archive=await fetch(base+'/api/paper/research');
  assert.equal(archive.status,200);
  assert.deepEqual(await archive.json(),[]);
  await desk.getByText(/^Shadow lab/).click();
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
  await page.getByTestId('feed-diagnostics').waitFor();
  recover=await fetch(base+'/api/paper').then(r=>r.json());
  await page.getByTestId('spot-price').filter({hasText:'2,399.20'}).waitFor({timeout:35000}).catch(async e=>{console.log('Feed recovery',(await page.locator('body').innerText({timeout:5000})).slice(0,700),errors);throw e});
  assert.equal(await page.getByTestId('feed-diagnostics').count(),0);
  console.log('Recovered direct MT5 quote without scanner, socket or reload');
  recover=false;feed=true;
  await page.reload({waitUntil:'domcontentloaded'});
  await page.getByTestId('spot-price').filter({hasText:'2,400.35'}).waitFor({timeout:60000});
  assert.match(await page.locator('body').innerText(),/exceeds/i);
  // Isolate the progress fixture from repeated background polling.
  const snapshot=await fetch(base+'/api/paper',{signal:AbortSignal.timeout(30000)});
  assert.equal(snapshot.status,200);
  position=await snapshot.json();
  assert.equal(position.positions.length,0);
  await desk.getByText(/BE reached/).waitFor();
  for(const id of ['DECISION_ENGINE','M1_10_STAGE'])await page.locator('[data-engine='+id+']').getByText('Paper BUY').waitFor();
  console.log('Engine grid shows both confirming engines during a fill');
  assert.match(await desk.innerText(),/Exit quote .2400.10/);
  assert.match(await desk.innerText(),/To next target .1.90/);
  console.log('Open paper trade progress and executable exit quote passed');
  await page.getByText(/^Outcomes \(/).first().click();
  const outcomes=page.getByTestId('paper-outcomes');
  await outcomes.locator(':scope > article').filter({hasText:/demo-paper/}).first().waitFor();
  await outcomes.getByText(/Alert history/).click();
  await outcomes.getByLabel('Search alerts').fill('demo-paper');
  await outcomes.getByText(/Paper entry .*BUY/).first().waitFor();
  assert.ok(await page.evaluate(()=>JSON.parse(localStorage.getItem('goldx.alerts.v1')||'[]').some(x=>x.body.includes('demo-paper'))));
  console.log('Paper alert journal and search passed');
  assert.equal(await page.getByText('Close Now',{exact:true}).count(),0);
  await page.getByText(/^Setup research/).click();
  await page.getByText(/Hypothetical setups/).waitFor();
  console.log('Paper execution and research separation passed');
  loss=true;
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('goldx.alerts.v1')||'[]').some(x=>x.eventType==='SL_HIT'&&x.body.includes('paper-loss')));
  await page.reload({waitUntil:'domcontentloaded'});
  await page.getByTestId('paper-server').getByText(/BE reached/).waitFor().catch(async e=>{console.log('Reload state',errors,(await page.locator('body').innerText()).slice(0,700));throw e});
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('goldx.alerts.v1')).filter(x=>x.eventType==='SL_HIT'&&x.body.includes('paper-loss')).length),1);
  console.log('Stop-loss alert survived reload without duplication');
  await page.unrouteAll({behavior:'wait'});
  assert.deepEqual(errors,[]);
  console.log('Edge offline, report, file import, capital and archive reload passed');
}finally{await browser?.close();child.kill()}
