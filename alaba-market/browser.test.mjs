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

  for(const method of ['GET','POST']){
    assert.equal((await fetch(base+'/api/paper',{method})).status,410);
    assert.equal((await fetch(base+'/api/paper/desk',{method})).status,410);
  }
  assert.equal((await fetch(base+'/api/demo/desk',{method:'POST',headers:{Origin:'https://invalid.example','Content-Type':'application/json'},body:'{"paused":false}'})).status,403);
  const report=await fetch(base+'/api/demo').then(r=>r.json());
  assert.equal(report.desk.active,false);
  assert.equal(report.positions,undefined);
  assert.equal(report.balance,undefined);
  assert.equal(report.arena.scores[0].name,'MT5 demo');
  assert.equal((await fetch(base+'/api/eye').then(r=>r.json())).checks,'Passed');
  console.log('Demo-only service and watchdog checks passed');
  browser=await chromium.launch({channel:'msedge',headless:true,args:['--disable-gpu','--renderer-process-limit=2']});
  const page=await browser.newPage({viewport:{width:1550,height:950}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(90000);
  const rows=Array.from({length:80},(_,i)=>[Date.now()-(81-i)*300000,3200+i,3202+i,3199+i,3201+i]);
  await page.route('**/*',route=>{
    const url=route.request().url();
    if(!url.startsWith(base+'/'))return route.abort();
    if(url.includes('gold-klines'))return route.fulfill({json:rows});
    if(url.includes('economic-calendar'))return route.fulfill({json:{events:[{id:'us',title:'QA release',impact:'High',timestampMs:Date.now()+3600000}],source:'QA',fetchedAt:Date.now()}});
    return route.continue();
  });
  await page.goto(base,{waitUntil:'domcontentloaded'});
  await page.locator('.plot canvas').first().waitFor();
  await page.getByText('QA release').waitFor();
  await page.getByRole('button',{name:'15m'}).click();
  await page.locator('summary').filter({hasText:'Strategy lab'}).click();
  await page.getByText('Liquidity reversal',{exact:true}).waitFor();
  await page.getByTestId('approval-live').or(page.getByTestId('approval-history')).first().waitFor();
  assert.doesNotMatch(await page.locator('body').innerText(),/paper trading|paper account|paper baseline/i);
  await page.setViewportSize({width:390,height:844});
  await page.waitForTimeout(1200);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
  assert.deepEqual(errors,[]);
  console.log('AUREL charts, calendar, research and mobile checks passed');
}finally{await browser?.close();child.kill()}
