import {arena} from './arenaService';
import {entryWindow} from './src/engine/session';
import {liveStudy} from './liveStudy';
import {demoDesk} from './demoDesk';
import {breaker,reviewAt,walk} from './src/engine/flight';
import {propose} from './src/engine/shadowLab';
import {approvalJournal} from './approvalJournal';
import {localAudit,stopCooldown} from './src/engine/localAudit';
import {shadowService} from './shadowService';
import {attempts,explain,auditConfig,primaryAudit} from './localCommentary';
import {impulse} from './src/engine/impulse';
import {panel,confirmation,type Votes} from './src/engine/paperConsensus';
import {forward} from './src/engine/forward';
import {runAllAcceptanceTests} from './src/engine/qaRunner';
import {existsSync,readFileSync,writeFileSync,renameSync} from 'node:fs';
import type {Express} from 'express';
import type {MarketQuote,TradingViewQuote,EconomicCalendarState,SetupOutcomeRecord} from './src/types/trading';
import {SpotHistory} from './src/engine/spotHistory';
import {available} from './src/engine/feedRouter';
import {DEFAULT_RISK_CONFIG,DEFAULT_GOLD_SPECS} from './src/engine/riskEngine';
import {validateSetup} from './src/engine/validator';
import {select,fit,rolloverBlocked} from './src/engine/selection';
import {registerGeneratedSetup,updateSetupOutcomesWithLiveTick} from './src/engine/setupOutcomeTracker';
import {usable} from './src/engine/evidence';

type Calendar={events:any[],fetchedAt:number,source:string};
const day=()=>new Date(Date.now()+3600000).toISOString().slice(0,10);
export function settingsValid(x:any){
  return x && [x.balance,x.equity,x.lotCap,x.maxRiskPerTradePercent,x.minNetRewardRisk,x.maxAllowedSpreadUSD].every(n=>Number.isFinite(n)&&n>0)
    && x.balance<=1e9&&x.equity<=1e9&&x.lotCap<=100&&Math.abs(x.lotCap*100-Math.round(x.lotCap*100))<1e-7
    && x.maxRiskPerTradePercent<=4&&x.minNetRewardRisk<=20&&x.maxAllowedSpreadUSD<=2.5;
}
export function continuous(history:SpotHistory,symbol:string,tf:string,ms:number,now:number){
  const rows=history.read(symbol,tf,300).filter(r=>r[6]<=now);
  let end=Math.floor(now/ms)*ms, start=rows.length;
  while(start && rows[start-1][6]===end && rows[start-1][5]>=2){start--;end-=ms}
  return rows.slice(start).map(([timestamp,open,high,low,close,volume])=>({timestamp,open,high,low,close,volume,isClosed:true}));
}
export function installDemo(app:Express,history:SpotHistory,books:()=>Record<string,TradingViewQuote>,calendar:()=>Calendar|null,port:number,file:string,healthy=()=>true,reader:()=>any=()=>null){
  const research=liveStudy(file);
  const desk=demoDesk(file,reader);
  const checkpoint=file+'.demo-v2';
  let state={contract:{...DEFAULT_GOLD_SPECS},version:2,day:day(),risk:{...DEFAULT_RISK_CONFIG,equity:10000,lotCap:.01},
    rows:[] as SetupOutcomeRecord[],lastEntry:'',lastAt:0,entries:0,legacyPause:false};
  let candidate:any=null;
  const lab=shadowService(file);
  const competition=arena(file);
  let observed:MarketQuote[]=[];
  let researchBars:ReturnType<typeof continuous>=[];
  const approvals=approvalJournal(file);
  const links=new Map<string,string>();
  const evaluate=panel(plan=>{
    const id=approvals.record(plan);
    if(id)links.set(plan.engine,id);
    return id;
  });
  let observation='';
  let evaluated=false;
  let votes:Votes={};
  let issue='',reason='Waiting for spot data',quote:MarketQuote|null=null,minutes=0,beat=0;
  if(file&&(existsSync(checkpoint)||existsSync(file))){
    try{
      const current=existsSync(checkpoint);
      const stored=JSON.parse(readFileSync(current?checkpoint:file,'utf8'));
      if(stored.version!==(current?2:1)||!settingsValid(stored.risk)||!Array.isArray(stored.rows))throw Error();
      if(current)state=stored;
      else state={...state,risk:stored.risk,rows:stored.rows,legacyPause:stored.bot?.enabled!==true,
        lastEntry:stored.lastEntry||'',entries:stored.day===day()?stored.entries||0:0};
    }catch{issue='Invalid local archive. Entries suspended.'}
  }
  let qa='QA unavailable';
  try{
    const tests=runAllAcceptanceTests();
    if(tests.length)qa=tests.filter(t=>!t.passed).map(t=>t.testId).join(', ');
  }catch(e){console.error('Demo QA unavailable',e)}
  if(file)setInterval(()=>{try{qa=runAllAcceptanceTests().filter(t=>!t.passed).map(t=>t.testId).join(', ')}catch{qa='Unavailable'}},900000);
  function save(){
    if(issue||!file)return;
    try{
      writeFileSync(checkpoint+'.tmp',JSON.stringify(state));renameSync(checkpoint+'.tmp',checkpoint);
    }catch{issue='Demo checkpoint failed. Entries suspended.'}
  }
  function local(req:any){
    return ['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)&&
      ['127.0.0.1:'+port,'localhost:'+port].includes(req.headers.host);
  }
  app.get('/api/demo/approvals',(req,res)=>{
    if(!local(req))return res.sendStatus(403);
    res.set('Cache-Control','no-store').attachment('goldx-approvals.json').json(approvals.all());
  });
  app.get('/api/demo/research',(req,res)=>{
    if(!local(req))return res.sendStatus(403);
    res.set('Cache-Control','no-store').attachment('shadow-research.json').json(lab.export());
  });
  let nextCheck=0,until=0,lastStudy=0,study=walk([]),aiCheck:Record<string,string>={},checked=0;
  app.post('/api/demo/desk',(req,res)=>{
    if(!local(req)||req.headers.origin!=='http://'+req.headers.host||!req.is('application/json'))return res.sendStatus(403);
    if(req.body?.tab===true){desk.tab();return res.sendStatus(200)}
    if(!desk.change(req.body?.paused,req.body?.muted))return res.sendStatus(409);
    if(req.body?.paused===false&&state.legacyPause){state.legacyPause=false;save()}
    return res.sendStatus(issue?409:200)
  });
  app.get('/api/demo/pulse',(req,res)=>{
    if(!local(req))return res.sendStatus(403);
    res.set('Cache-Control','no-store').json({beat});
  });
  app.post('/api/demo/ai-check',async(req,res)=>{
    if(!local(req)||req.headers.origin!=='http://'+req.headers.host||!req.is('application/json'))return res.sendStatus(403);
    if(Date.now()<nextCheck)return res.sendStatus(429);
    nextCheck=Date.now()+60000;
    const results=await Promise.all(['ollama'].map(async provider=>{
      const {configured,model}=auditConfig({...process.env,AUDIT_PROVIDER:provider});
      if(!configured)return [provider,provider==='ollama'?'No local model selected':'Missing '+provider.toUpperCase()+'_API_KEY'];
      const key='';
      const note=await explain(JSON.stringify({status:'Connection test',failed:[]}),provider,model,key||'').catch(()=>null);
      return [provider,note?'Verified '+model:'No valid response'];
    }));
    res.set('Cache-Control','no-store').json(aiCheck=Object.fromEntries(results));checked=Date.now();
  });
  app.get('/api/demo', (req,res)=>{
    if(!local(req))return res.sendStatus(403);
    const {entries,rows}=state;
    const deskState=desk.report();
    if(Date.now()-lastStudy>60000){study=walk(lab.export());lastStudy=Date.now()}
    res.set('Cache-Control','no-store').json({beat,arena:{...competition.report(),broker:desk.audit()},calibration:research.report(),desk:{...deskState,paused:deskState.paused||state.legacyPause},candidate,ops:{attempts,study,checked,aiCheck,next:reviewAt(Date.now(),minutes,entries,until),ready:healthy()&&!qa&&!issue},books:books(),approvals:approvals.report(),evaluated,learning:localAudit(lab.export()),signals:rows.filter((r,i)=>i<25||r.status==='TRACKING_LIVE').map(({path,importedPath,...s})=>s),lab:lab.report(),audit:primaryAudit(),observation,reason:issue||reason,quote,minutes,entries,votes});
  });
  function step(){
    until=0;observation='';votes={};evaluated=false;
    const now=Date.now(),all=Object.values(books()).filter(q=>available(q,now));
    candidate=null;
    if(state.day!==day()){state.day=day();state.entries=0;save()}
    const candidates=all.filter(q=>history.matches(q.symbol,q.provider)).map(q=>({q,bars:continuous(history,q.symbol,'1m',60000,now)}))
      .sort((a,b)=>Number(b.q.symbol==='MT5:XAUUSD')-Number(a.q.symbol==='MT5:XAUUSD')||b.bars.length-a.bars.length);
    const best=candidates[0];

    quote=null;minutes=best?.bars.length??0;
    let dirty=false;
    for(const p of all){
      const q:MarketQuote={...p,mid:p.price,ageMs:now-p.timestamp,receivedAt:now,isStale:false,tickCount:1,
        sourceType:'REST_POLL',dataState:'LIVE_VERIFIED',validationStatus:'LIVE_VERIFIED'};
      if(!usable(q))continue;
      observed.push(q);
      if(p===best?.q)quote=q;
      const result=updateSetupOutcomesWithLiveTick(state.rows,q,100,history.matches(q.symbol,q.provider)?continuous(history,q.symbol,'1m',60000,now):[]);
      if(result.changed){state.rows=result.records;dirty=true}
    }
    if(dirty)save();
    approvals.mark(observed,now);
    if(!quote)return 'Waiting for fresh gold quotes';
    const q=quote;
    const candle=best.bars.at(-1);
    if(candle){
      const side=candle.close>candle.open?'BUY':'SELL';
      observation=impulse(best.bars,side,now)||side+' breakout shape';
    }
    const account=desk.report();
    const stats=account.stats;
    const trades=desk.history();
    const daily=trades.filter(t=>new Date(t.closeTime!+3600000).toISOString().slice(0,10)===day()).reduce((v,t)=>v+t.realizedPnL,0);
    if(!stats||!(stats.balance>0&&stats.equity>0&&stats.leverage>0))return 'Waiting for verified MT5 demo equity';
    const circuit=breaker(trades,stats.balance,daily,state.risk.maxDailyDrawdownPercent,now);
    const rollover=rolloverBlocked(now);

    researchBars=best.bars;
    if(minutes<25)return 'Collecting continuous M1 history ('+minutes+'/25)';
    const cal=calendar();
    const staleCalendar=!cal?.events.length||cal.fetchedAt>now||now-cal.fetchedAt>900000;
    const news:EconomicCalendarState={status:'LIVE',lastFetchedAt:cal?.fetchedAt??0,source:cal?.source??'',autoBlackoutEnabled:true,
      activeBlackoutEvent:null,nextHighImpactEvent:null,minutesUntilNext:null,upcomingEvents:cal?.events??[],
      isBlackoutActive:staleCalendar||(cal?.events??[]).some(e=>e.impact==='High'&&Math.abs(e.timestampMs-now)<=900000)};
    if(!staleCalendar&&news.isBlackoutActive){until=Math.max(...cal.events.filter(e=>e.impact==='High'&&Math.abs(e.timestampMs-now)<=900000).map(e=>e.timestampMs+900001))}
    const risk={...state.risk,balance:stats.balance,equity:stats.equity,
      leverage:Math.min(stats.leverage,state.risk.leverage),lotCap:Math.min(.01,state.risk.lotCap),
      maxRiskPerTradePercent:Math.min(1,state.risk.maxRiskPerTradePercent)};
    if(q.spread>risk.maxAllowedSpreadUSD)return 'Spread above demo limit';
    const m15=continuous(history,q.symbol,'15m',900000,now);
    const bias=m15.length<3?'NEUTRAL':m15.at(-1)!.close>m15.at(-3)!.close?'BULLISH':m15.at(-1)!.close<m15.at(-3)!.close?'BEARISH':'NEUTRAL';
    const m5=continuous(history,q.symbol,'5m',300000,now),h1=continuous(history,q.symbol,'1h',3600000,now);
    let probeLevels:import('./src/types/trading').SetupLevels|undefined,rawScore=0;
    const c=validateSetup({study:(levels,score)=>{probeLevels=levels;rawScore=score},quote:q,candles:best.bars,m1Candles:best.bars,m5Candles:m5,
      m15Candles:m15,h1Candles:h1,htfBias:bias,activePositionsCount:0,
      currentDailyDrawdownPercent:100*Math.max(0,-daily)/risk.balance,macroBlackoutActive:news.isBlackoutActive,
      riskConfig:risk,specs:state.contract,websocketConnected:true,enforceTargetFloor:true});
    if(probeLevels)research.record(q,probeLevels,rawScore,c.primaryRejectionReason||c.status,state.contract.defaultSlippage+state.contract.commissionPerLot/state.contract.contractSize);
    links.clear();votes=evaluate(c,best.bars,m5,m15,h1,all,risk,news,daily);
    evaluated=true;
    if(rollover)return entryWindow(now).label+' until '+new Date(entryWindow(now).next).toUTCString();
    if(staleCalendar)return 'Waiting for current USD calendar';
    if(news.isBlackoutActive)return 'USD news blackout';
    const l=c.levels;
    if(!l||c.isProvisional||c.status!==l.direction+' QUALIFIED')return c.primaryRejectionReason||c.status;
    const result=registerGeneratedSetup(state.rows,{contract:state.contract,quote:q,regimeAtSignal:c.regime,engineSource:'DECISION_ENGINE',
      symbol:q.symbol,direction:l.direction,setupFingerprint:q.symbol+l.direction+best.bars.at(-1)!.timestamp,grade:'Core',
      confidenceScore:100*c.confidenceConfluenceCount/c.maxConfluenceFactors,zoneLabel:c.zone?.type||'Core',
      marketRegime:c.regime,spreadAtSignal:q.spread,entryPrice:l.entryPrice,stopLossPrice:l.stopLossPrice,
      tp1Price:l.tp1Price,tp2Price:l.tp2Price,tp3Price:l.tp3Price,plannedNetRR:l.netRR});
    if(result.created){state.rows=result.records;save()}
    candidate={side:l.direction,entry:l.entryPrice,stop:l.stopLossPrice,target:l.tp1Price,rr:l.netRR,at:q.timestamp,
      matched:result.created?fit(state.rows,result.created).count:null,qualified:false};
    const choice=select(state.rows,c.regime,q,best.bars,all,news,risk,now,state.contract);
    if(!choice.pick){
      if(result.created)return choice.reason+' / '+fit(state.rows,result.created).count+' matched samples';
      return choice.reason;
    }
    const {signal,levels}=choice.pick;
    if(issue||signal.id===state.lastEntry||signal.direction!==l.direction)return 'No new aligned signal';
    if(stopCooldown(trades,q.symbol,signal.direction,now))return 'Same-side loss pause / 15 min after a stop or repeated losses in the past hour';
    const pending=confirmation(votes,signal,q);
    if(pending)return pending;
    if(!links.has("DECISION_ENGINE")||approvals.report().error)return "Approval journal not confirmed";
    const model=fit(state.rows,signal);
    candidate={side:signal.direction,entry:levels.entryPrice,stop:levels.stopLossPrice,target:levels.tp1Price,
      rr:levels.netRR,at:q.timestamp,matched:model.count,qualified:true};
    if(!healthy()||qa||issue)return issue||qa||'Watchdog verification pending';
    if(state.legacyPause||account.paused)return 'Demo paused';
    if(!account.ready||q.symbol!=='MT5:XAUUSD'||!stats.positions||stats.positions.length)return 'Waiting for clear MT5 demo account';
    if(state.entries>=5)return 'Daily demo quota reached';
    if(circuit.reason){until=circuit.until;return circuit.reason}
    if(-daily*100>=stats.balance*risk.maxDailyDrawdownPercent)return 'Daily loss limit';
    if(forward(trades).drift&&now-trades[0].closeTime!<86400000)return '24h performance pause';
    if(now-state.lastAt<60000)return 'Entry cooldown';
    const spec=state.contract,lot=stats.minimum;
    const loss=(Math.abs(levels.entryPrice-levels.stopLossPrice)+q.spread+spec.defaultSlippage)*spec.contractSize+spec.commissionPerLot;
    if(!(lot>0&&lot<=risk.lotCap&&lot<=levels.positionSizeLots&&loss*lot<=Math.min(stats.balance,stats.equity)*risk.maxRiskPerTradePercent/100&&
      levels.requiredMarginDollars<=stats.free&&risk.maxOpenPositions>=1))return 'Demo risk or margin limit';
    if(Date.now()-q.timestamp>=3000||Date.now()-news.lastFetchedAt>=900000||
      cal!.events.some(e=>e.impact==='High'&&Math.abs(e.timestampMs-Date.now())<=905000))return 'Quote or calendar recheck required';
    state.lastEntry=signal.id;state.lastAt=now;state.entries++;save();
    if(issue)return issue;
    desk.send({id:signal.id,symbol:q.symbol,direction:signal.direction,entryPrice:levels.entryPrice,
      originalStopLoss:levels.stopLossPrice,tp1:levels.tp1Price,initialLots:lot,confirmedBy:Object.keys(votes),
      links:[...links.values()]},risk,q.timestamp,news.isBlackoutActive);
    return 'Demo checks requested. Verify the broker receipt.';
  }
  setInterval(()=>{
    observed=[];researchBars=[];candidate=null;
    try{reason=step();beat=Date.now()}
    catch(e){reason='Evaluation error';console.error(reason,e)}
    try{research.tick(observed,beat)}catch(e){console.error('Study error',e)}
    try{desk.tick(approvals.all(),state.rows,[],research.rows())}catch(e){console.error('Demo journal unavailable',e)}
    try{
      const spec=state.contract;
      const feed=quote&&history.matches(quote.symbol,quote.provider)?quote.symbol:'';
      competition.tick(beat,quote,feed?continuous(history,feed,'1m',60000,beat):[],
        feed?history.read(feed,'5m',1500):[],calendar(),state.risk.maxAllowedSpreadUSD,
        2*spec.defaultSlippage+spec.commissionPerLot/spec.contractSize,[],desk.history());
      lab.observe(quote,researchBars,issue?'':reason,spec.defaultSlippage+spec.commissionPerLot/spec.contractSize,beat,observed);
    }catch(e){console.error('Research update failed',e)}
  },1000);
  const refresh=()=>fetch('http://127.0.0.1:'+port+'/api/economic-calendar',{signal:AbortSignal.timeout(20000)})
    .then(r=>r.body?.cancel()).catch(()=>{});
  if(!file)return;
  setTimeout(refresh,2000);setInterval(refresh,60000);
}
