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
import {createInitialBotState,processCandidateForExecution,updatePositionsWithQuote} from './src/engine/botEngine';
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
export function installPaper(app:Express,history:SpotHistory,books:()=>Record<string,TradingViewQuote>,calendar:()=>Calendar|null,port:number,file:string,healthy=()=>true,reader:()=>any=()=>null){
  const research=liveStudy(file);
  const desk=demoDesk(file,reader);
  let state={contract:{...DEFAULT_GOLD_SPECS},version:1,day:day(),bot:createInitialBotState(),risk:{...DEFAULT_RISK_CONFIG,equity:10000,lotCap:1},
    rows:[] as SetupOutcomeRecord[],source:'',lastEntry:'',entries:0,revision:0};
  const lab=shadowService(file);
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
  if(existsSync(file)){
    try{
      const stored=JSON.parse(readFileSync(file,'utf8'));
      if(stored.version!==1||!settingsValid(stored.risk)||stored.bot.isLiveMode!==false||!Array.isArray(stored.rows)||
        !Array.isArray(stored.bot.positions)||!Array.isArray(stored.bot.closedTrades)||!Number.isFinite(stored.bot.balance)||
        !Number.isFinite(stored.bot.equity)||typeof stored.bot.enabled!=='boolean')throw Error();
      state={...state,...stored};
    }catch{issue='Invalid paper archive. Restore before resuming.';state.bot.enabled=false}
  }
  let qa='QA unavailable';
  try{
    const tests=runAllAcceptanceTests();
    if(tests.length)qa=tests.filter(t=>!t.passed).map(t=>t.testId).join(', ');
  }catch(e){console.error('Paper QA unavailable',e)}
  if(file)setInterval(()=>{try{qa=runAllAcceptanceTests().filter(t=>!t.passed).map(t=>t.testId).join(', ')}catch{qa='Unavailable'}},900000);
  function save(){
    if(issue||!file)return;
    try{
      writeFileSync(file+'.tmp',JSON.stringify(state));renameSync(file+'.tmp',file);
    }catch{issue='Paper checkpoint failed. Entries suspended.';state.bot.enabled=false}
  }
  function local(req:any){
    return ['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)&&
      ['127.0.0.1:'+port,'localhost:'+port].includes(req.headers.host);
  }
  app.get('/api/paper/approvals',(req,res)=>{
    if(!local(req))return res.sendStatus(403);
    res.set('Cache-Control','no-store').attachment('goldx-approvals.json').json(approvals.all());
  });
  app.post('/api/paper/approvals',(req,res)=>{
    if(!local(req)||req.headers.origin!=='http://'+req.headers.host||!req.is('application/json'))return res.sendStatus(403);
    const id=approvals.record(req.body);
    if(!id)return res.sendStatus(approvals.report().error?503:400);
    res.json({id});
  });
  app.get('/api/paper/research',(req,res)=>{
    if(!local(req))return res.sendStatus(403);
    res.set('Cache-Control','no-store').attachment('shadow-research.json').json(lab.export());
  });
  let nextCheck=0,until=0,lastStudy=0,study=walk([]),aiCheck:Record<string,string>={},checked=0;
  app.post('/api/paper/desk',(req,res)=>{
    if(!local(req)||req.headers.origin!=='http://'+req.headers.host||!req.is('application/json'))return res.sendStatus(403);
    if(req.body?.tab===true){desk.tab();return res.sendStatus(200)}
    return res.sendStatus(desk.change(req.body?.paused,req.body?.muted)?200:409)
  });
  app.get('/api/paper/pulse',(req,res)=>{
    if(!local(req))return res.sendStatus(403);
    res.set('Cache-Control','no-store').json({beat});
  });
  app.get('/api/paper/replay',(req,res)=>{
    if(!local(req))return res.sendStatus(403);
    res.set('Cache-Control','no-store').json([...state.bot.positions,...state.bot.closedTrades]);
  });
  app.post('/api/paper/ai-check',async(req,res)=>{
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
  app.get('/api/paper', (req,res)=>{
    if(!local(req))return res.sendStatus(403);
    const {bot,risk,revision,entries,rows}=state;
    const sample=rows.filter(r=>r.resolvedAt&&r.observedFill&&!r.truncated&&Number.isFinite(r.realizedR)&&Number.isFinite(r.costR));
    const compact=({review,...p}:typeof bot.positions[number])=>({...p,review:review?{...review,marks:[]}:undefined});
    const trades=bot.closedTrades.map(compact);
    if(Date.now()-lastStudy>60000){study=walk(lab.export());lastStudy=Date.now()}
    res.set('Cache-Control','no-store').json({beat,calibration:research.report(),desk:desk.report(),ops:{attempts,study,checked,aiCheck,next:reviewAt(Date.now(),minutes,entries,until),ready:healthy()&&!qa&&!issue},books:books(),approvals:approvals.report(),evaluated,learning:localAudit(lab.export()),signals:rows.filter((r,i)=>i<25||r.status==='TRACKING_LIVE').map(({path,importedPath,...s})=>s),lab:lab.report(),audit:primaryAudit(),observation,reason:issue||reason,quote,minutes,revision,entries,risk,
      contract:state.contract,votes,dailyRealizedPnL:bot.dailyRealizedPnL,closedTrades:trades,executionLogs:bot.executionLogs,enabled:bot.enabled,balance:bot.balance,equity:bot.equity,positions:bot.positions.map(compact),latest:trades.slice(0,5),
      forward:forward(trades),samples:sample.length,tracking:rows.filter(r=>r.status==='TRACKING_LIVE').length,
      wins:trades.filter(p=>p.realizedPnL>0).length,total:trades.length,net:trades.reduce((a,p)=>a+p.realizedPnL,0)});
  });
  app.post('/api/paper',(req,res)=>{
    if(!local(req)||req.headers.origin!=='http://'+req.headers.host||!req.is('application/json'))return res.sendStatus(403);
    const {revision,enabled,settings}=req.body??{};
    if(issue||revision!==state.revision)return res.sendStatus(409);
    if(typeof enabled==='boolean')state.bot.enabled=enabled;
    else{
      if(state.bot.enabled||state.bot.positions.length||!settingsValid(settings))return res.sendStatus(400);
      const {balance,equity,lotCap,maxRiskPerTradePercent,minNetRewardRisk,maxAllowedSpreadUSD}=settings;
      if('contractSize' in settings){
        const {contractSize,minLotSize,maxLotSize,lotStep,commissionPerLot,defaultSlippage,leverage,maxOpenPositions,maxDailyDrawdownPercent}=settings;
        if(![contractSize,minLotSize,maxLotSize,lotStep,leverage,maxOpenPositions,maxDailyDrawdownPercent].every(n=>Number.isFinite(n)&&n>0)||
          ![commissionPerLot,defaultSlippage].every(n=>Number.isFinite(n)&&n>=0)||maxDailyDrawdownPercent>100||
          !Number.isInteger(maxOpenPositions)||lotStep<.01||Math.abs(lotStep*100-Math.round(lotStep*100))>1e-6||
          minLotSize>maxLotSize||![lotCap,minLotSize,maxLotSize].every(n=>Math.abs(n/lotStep-Math.round(n/lotStep))<1e-7)||
          lotCap<minLotSize||lotCap>maxLotSize)return res.sendStatus(400);
        Object.assign(state.contract,{contractSize,minLotSize,maxLotSize,lotStep,commissionPerLot,defaultSlippage});
        Object.assign(state.risk,{leverage,maxOpenPositions,maxDailyDrawdownPercent});
      }else if(lotCap<state.contract.minLotSize||lotCap>state.contract.maxLotSize||
        Math.abs(lotCap/state.contract.lotStep-Math.round(lotCap/state.contract.lotStep))>1e-7)return res.sendStatus(400);
      Object.assign(state.risk,{balance,equity,lotCap,maxRiskPerTradePercent,minNetRewardRisk,maxAllowedSpreadUSD});
      Object.assign(state.bot,{balance,equity,equityOffset:equity-balance});
    }
    state.revision++;save();return res.sendStatus(issue?503:200);
  });
  function step(){
    until=0;observation='';votes={};evaluated=false;
    const now=Date.now(),all=Object.values(books()).filter(q=>available(q,now));
    if(state.day!==day()){state.day=day();state.entries=0;state.bot.dailyRealizedPnL=0;save()}
    const open=state.bot.positions[0];
    const candidates=all.filter(q=>open?q.symbol===open.symbol&&q.provider===state.source:history.matches(q.symbol,q.provider)).map(q=>({q,bars:history.matches(q.symbol,q.provider)?continuous(history,q.symbol,'1m',60000,now):[]}))
      .sort((a,b)=>Number(b.q.spread<=state.risk.maxAllowedSpreadUSD)-Number(a.q.spread<=state.risk.maxAllowedSpreadUSD)
        ||Math.min(25,b.bars.length)-Math.min(25,a.bars.length)||Number(b.q.symbol==="MT5:XAUUSD")-Number(a.q.symbol==="MT5:XAUUSD")||a.q.spread-b.q.spread);
    const best=candidates[0];
    const prior=quote;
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
    if(!quote&&all.some(p=>(!open||p.symbol===open.symbol)&&!history.matches(p.symbol,p.provider)))return 'Waiting for matching quote and candle provider';
    if(!quote)return 'Waiting for a fresh book'+(open?' on '+open.symbol:'');
    const q=quote;
    const candle=best.bars.at(-1);
    if(candle){
      const side=candle.close>candle.open?'BUY':'SELL';
      observation=impulse(best.bars,side,now)||side+' breakout shape';
    }
    if(open){
      if(q.provider!==state.source)return 'Position source mismatch';
      if(!prior||prior.provider!==q.provider||prior.symbol!==q.symbol||prior.timestamp<q.timestamp){
        if(open.review){
          const marks=open.review.marks;
          marks.push([q.timestamp,q.bid,q.ask,open.stopLoss]);
          if(marks.length>1800)marks.splice(1,1);
        }
        state.bot=updatePositionsWithQuote(state.bot,q,state.contract,best.bars);save();
      }
      return state.bot.positions.length?'Monitoring open trade':'Trade closed';
    }
    if(!state.bot.enabled||issue)return 'Entries paused';
    if(!healthy())return 'Watchdog verification pending';
    if(qa)return 'QA blocked '+qa;
    const circuit=breaker(state.bot.closedTrades,state.bot.balance,state.bot.dailyRealizedPnL,state.risk.maxDailyDrawdownPercent,now);
    if(circuit.reason){until=circuit.until;return circuit.reason}
    if(forward(state.bot.closedTrades).drift&&now-(state.bot.closedTrades[0]?.closeTime??now)<86400000){until=(state.bot.closedTrades[0]?.closeTime??now)+86400000;return 'Last 20 trades nonpositive / 24h cooling period'}
    const rollover=rolloverBlocked(now);
    if(state.entries>=5)return 'Daily paper quota reached';
    researchBars=best.bars;
    if(minutes<25)return 'Collecting continuous M1 history ('+minutes+'/25)';
    const cal=calendar();
    const staleCalendar=!cal?.events.length||cal.fetchedAt>now||now-cal.fetchedAt>900000;
    const news:EconomicCalendarState={status:'LIVE',lastFetchedAt:cal?.fetchedAt??0,source:cal?.source??'',autoBlackoutEnabled:true,
      activeBlackoutEvent:null,nextHighImpactEvent:null,minutesUntilNext:null,upcomingEvents:cal?.events??[],
      isBlackoutActive:staleCalendar||(cal?.events??[]).some(e=>e.impact==='High'&&Math.abs(e.timestampMs-now)<=900000)};
    if(!staleCalendar&&news.isBlackoutActive){until=Math.max(...cal.events.filter(e=>e.impact==='High'&&Math.abs(e.timestampMs-now)<=900000).map(e=>e.timestampMs+900001))}
    const risk={...state.risk,balance:state.bot.balance,equity:state.bot.equity};
    if(Math.min(risk.balance,risk.equity)<=0)return 'Insufficient paper capital';
    if(q.spread>risk.maxAllowedSpreadUSD)return 'Spread above paper limit';
    const m15=continuous(history,q.symbol,'15m',900000,now);
    const bias=m15.length<3?'NEUTRAL':m15.at(-1)!.close>m15.at(-3)!.close?'BULLISH':m15.at(-1)!.close<m15.at(-3)!.close?'BEARISH':'NEUTRAL';
    const m5=continuous(history,q.symbol,'5m',300000,now),h1=continuous(history,q.symbol,'1h',3600000,now);
    let probeLevels:import('./src/types/trading').SetupLevels|undefined,rawScore=0;
    const c=validateSetup({study:(levels,score)=>{probeLevels=levels;rawScore=score},quote:q,candles:best.bars,m1Candles:best.bars,m5Candles:m5,
      m15Candles:m15,h1Candles:h1,htfBias:bias,activePositionsCount:0,
      currentDailyDrawdownPercent:100*Math.max(0,-state.bot.dailyRealizedPnL)/risk.balance,macroBlackoutActive:news.isBlackoutActive,
      riskConfig:risk,specs:state.contract,websocketConnected:true,enforceTargetFloor:true});
    if(probeLevels)research.record(q,probeLevels,rawScore,c.primaryRejectionReason||c.status,state.contract.defaultSlippage+state.contract.commissionPerLot/state.contract.contractSize);
    links.clear();votes=evaluate(c,best.bars,m5,m15,h1,all,risk,news,state.bot.dailyRealizedPnL);
    evaluated=true;
    if(rollover)return 'Rollover pause until 01:00 UTC';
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
    const choice=select(state.rows,c.regime,q,best.bars,all,news,risk,now,state.contract);
    if(!choice.pick){
      if(result.created)return choice.reason+' / '+fit(state.rows,result.created).count+' matched samples';
      return choice.reason;
    }
    const {signal,levels}=choice.pick;
    if(issue||signal.id===state.lastEntry||signal.direction!==l.direction)return 'No new aligned signal';
    if(stopCooldown(state.bot.closedTrades,q.symbol,signal.direction,now))return 'Same-side loss pause / 15 min after a stop or repeated losses in the past hour';
    const pending=confirmation(votes,signal,q);
    if(pending)return pending;
    if(!links.has("DECISION_ENGINE")||approvals.report().error)return "Approval journal not confirmed";
    const next=processCandidateForExecution(state.bot,{...c,id:signal.id,levels},risk,0,state.contract);
    if(!next.positions.length)return 'Risk limit or cooldown';
    const probe=propose(best.bars,q,now,'Paper fill',state.contract.defaultSlippage+state.contract.commissionPerLot/state.contract.contractSize);
    next.positions[0].review={links:[...links].filter(([name])=>Object.keys(votes).includes(name)).map(([,id])=>id),engine:signal.engineSource,pattern:probe?.pattern??'Unclassified',range:probe?.unit??0,regime:c.regime,delay:q.timestamp-signal.generatedAt,marks:[[q.timestamp,q.bid,q.ask,next.positions[0].stopLoss]]};
    next.positions[0].confirmedBy=Object.keys(votes);next.positions[0].provider=q.provider;
    state.bot=updatePositionsWithQuote(next,q,state.contract,best.bars);state.source=q.provider;state.lastEntry=signal.id;state.entries++;save();
    if(!issue&&state.bot.positions.length)desk.send(state.bot.positions[0],risk,q.timestamp);
    return 'Opened simulated trade';
  }
  setInterval(()=>{
    observed=[];
    researchBars=[];
    try{reason=step();beat=Date.now()}
    catch(e){reason='Paper evaluation error';console.error(reason,e);return}
    try{
      research.tick(observed,beat);
      desk.tick(approvals.all().slice(0,60),state.rows.slice(0,60),[...state.bot.positions,...state.bot.closedTrades.slice(0,20)]);
    }catch(e){console.error('Delivery journal unavailable',e)}
    try{
      const spec=state.contract;
      lab.observe(quote,researchBars,state.bot.positions.length||issue?'':reason,
        spec.defaultSlippage+spec.commissionPerLot/spec.contractSize,beat,observed);
    }catch(e){console.error('Research update failed',e)}
  },1000);
  const refresh=()=>fetch('http://127.0.0.1:'+port+'/api/economic-calendar',{signal:AbortSignal.timeout(20000)})
    .then(r=>r.body?.cancel()).catch(()=>{});
  if(!file)return;
  setTimeout(refresh,2000);setInterval(refresh,60000);
}
