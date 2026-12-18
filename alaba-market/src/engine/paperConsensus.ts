import type {Plan} from './approvalWatch';
import type {ValidatedCandidate,TradingViewQuote,AccountRiskConfig,EconomicCalendarState,Candle,SetupOutcomeEngineSource as Engine,MarketQuote,SetupOutcomeRecord} from '../types/trading';
import {analyzeLiveM1DualSetups} from './m1ScalpEngine';
import {createInitialGeminiNeonState,stepGeminiNeonEngine} from './geminiNeonEngine';
import {analyzeScalpZone,generateDaemonTrade} from './scalpDaemonPipeline';
import {buildVerifiedGeminiPayload,executeDeterministicAuraProtocol} from '../services/auraBridge';

type Side='BUY'|'SELL';
export type Votes=Partial<Record<Engine,Side>>;
export function panel(record?:(p:Plan)=>unknown){
  const states=new Map<string,ReturnType<typeof createInitialGeminiNeonState>>();
  return (core:ValidatedCandidate,m1:Candle[],m5:Candle[],m15:Candle[],h1:Candle[],
    peers:TradingViewQuote[],risk:AccountRiskConfig,news:EconomicCalendarState,daily:number)=>{
    const q=core.quoteSnapshot,htfBias=core.htfBias,allQuotes=Object.fromEntries(peers.map(p=>[p.symbol,p]));
    const votes:Votes={};
    const base={symbol:q.symbol,provider:q.provider!,at:q.timestamp,limit:false};
    const levels=core.levels;
    if(levels&&!core.isProvisional&&core.status===levels.direction+" QUALIFIED")record?.({...base,engine:"DECISION_ENGINE",fingerprint:"CORE_"+core.id,direction:levels.direction,entry:levels.entryPrice,stop:levels.stopLossPrice,tp1:levels.tp1Price,tp2:levels.tp2Price,tp3:levels.tp3Price});
    if(core.levels&&!core.isProvisional&&core.status===core.levels.direction+' QUALIFIED')votes.DECISION_ENGINE=core.levels.direction;
    const shared={quote:q,m1Candles:m1,m5Candles:m5,allQuotes,riskConfig:risk,isLiveHydrated:true};
    const setup=analyzeLiveM1DualSetups({...shared,htfBias,m15Candles:m15,macroBlackoutActive:news.isBlackoutActive})?.activeSetup;
    if(setup?.readiness==="TRIGGERED_LIVE"){votes.M1_10_STAGE=setup.direction;record?.({...base,engine:"M1_10_STAGE",fingerprint:"M1_"+setup.setupKey,direction:setup.direction,entry:setup.entryPrice,stop:setup.stopLossPrice,tp1:setup.tp1Price,tp2:setup.tp2Price,tp3:setup.tp3Price})}
    const built=buildVerifiedGeminiPayload(q,m1,m5,0,news.isBlackoutActive,m15,h1,htfBias,risk.maxAllowedSpreadUSD);
    const aura=built.payload?executeDeterministicAuraProtocol(built.payload,q.ageMs):null;
    const card=aura?.trade_card;
    if(aura?.system_telemetry.status==='APPROVED_HIGH_PRECISION'&&card&&(card.action==='BUY'||card.action==='SELL')){
      record?.({...base,engine:"AURA_CORE_V5",fingerprint:"AURA_"+(card.trade_id||card.action+"_"+Math.round(card.verified_entry*2)),direction:card.action,entry:card.verified_entry,stop:card.structural_stop_loss,tp1:card.scalp_take_profit_1,tp2:card.runner_take_profit_2,limit:String(card.order_type).includes("LIMIT")});
      const fill=card.action==='BUY'?q.ask:q.bid;
      const reached=card.action==='BUY'?fill<=card.verified_entry:fill>=card.verified_entry;
      if(Math.abs(fill-card.verified_entry)<=q.spread&&(!String(card.order_type).includes('LIMIT')||reached))votes.AURA_CORE_V5=card.action;
    }
    const key=q.symbol+q.provider;
    const neon=stepGeminiNeonEngine({...shared,prevState:states.get(key)??createInitialGeminiNeonState(),
      accountBalance:risk.balance,dailyRealizedPnL:daily,newsCalendar:news,orderBookDepth:null,autoExecuteEnabled:false});
    states.set(key,neon);
    if(neon.currentVerdict==='READY_FOR_EXECUTION'&&neon.verifiedProposal){const p=neon.verifiedProposal;votes.GEMINI_NEON_V2=p.direction;record?.({...base,engine:"GEMINI_NEON_V2",fingerprint:"NEON_"+p.direction+"_"+Math.round(p.entryPrice/2),direction:p.direction,entry:p.entryPrice,stop:p.stopLossPrice,tp1:p.tpMinPrice,tp2:p.tpMaxPrice,tp3:p.tpMaxPrice+(p.direction==="BUY"?1:-1)*Math.max(.5,Math.abs(p.entryPrice-p.stopLossPrice))})}
    const daemon=analyzeScalpZone(m1,q.symbol,{m5Candles:m5,htfBias,quote:q,macroBlackoutActive:news.isBlackoutActive,allTvQuotes:allQuotes});
    if(daemon.zoneDetected&&daemon.zone){
      const plan=generateDaemonTrade(daemon.zone,m1,risk.equity??risk.balance,m5,q);
      if(plan){
        const side=plan.direction==='long'?'BUY':'SELL';
        votes.DAEMON_PIPELINE=side;
        record?.({...base,engine:'DAEMON_PIPELINE',fingerprint:'DAEMON_'+side+'_'+m1.at(-1)?.timestamp,direction:side,
          entry:plan.entry,stop:plan.stop,tp1:plan.tp,tp2:plan.tp+(plan.tp-plan.entry)*.5});
      }
    }
    return votes;
  }
}

// Require independent confirmation and sustained movement on distinct, recent executable books.
export function confirmation(votes:Votes,signal:SetupOutcomeRecord,q:MarketQuote){
  const side=signal.direction,sign=side==='BUY'?1:-1;
  const directions=Object.values(votes);
  if(directions.some(d=>d!==side))return 'Conflicting engine directions';
  if(votes.DECISION_ENGINE!==side||directions.length<2)return 'Waiting for an independent engine confirmation';
  const path=signal.path?.slice(-3)??[];
  if(signal.truncated||path.length!==3||path[2][1]!==q.bid||path[2][2]!==q.ask||path[2][0]-path[0][0]<500||path[2][0]!==q.timestamp||path[2][0]-path[0][0]>5000||
    path.some(([t,b,a],i)=>a<=b||b<=500||!Number.isFinite(a)||!Number.isFinite(b)||!Number.isSafeInteger(t)||(i>0&&t<=path[i-1][0])))
    return 'Waiting for three recent executable quotes';
  const spread=Math.max(...path.map(([,b,a])=>a-b));
  if([1,2].some(k=>sign*(path[2][k]-path[1][k])<=0||sign*(path[1][k]-path[0][k])<=0||
    sign*(path[2][k]-path[0][k])+1e-9<spread))
    return 'Momentum has not sustained a spread-sized move';
  return null;
}
