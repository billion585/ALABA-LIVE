import React from 'react';
import { DEFAULT_GOLD_SPECS as specs, DEFAULT_RISK_CONFIG as defaults } from '../engine/riskEngine';
import type { AccountRiskConfig } from '../types/trading';

const key='alaba.capital.1';
const fields={lotCap:specs.maxLotSize,balance:defaults.balance,equity:defaults.balance,maxRiskPerTradePercent:defaults.maxRiskPerTradePercent,
  maxDailyDrawdownPercent:defaults.maxDailyDrawdownPercent,maxOpenPositions:defaults.maxOpenPositions,
  minNetRewardRisk:defaults.minNetRewardRisk,maxAllowedSpreadUSD:defaults.maxAllowedSpreadUSD, leverage:defaults.leverage,
  contractSize:specs.contractSize,minLotSize:specs.minLotSize,maxLotSize:specs.maxLotSize,
  lotStep:specs.lotStep,commissionPerLot:specs.commissionPerLot,defaultSlippage:specs.defaultSlippage};
type Settings=typeof fields;
const keys=Object.keys(fields) as (keyof Settings)[];
function valid(v:Settings){
  return keys.every(k=>Number.isFinite(v[k]) && (['commissionPerLot','defaultSlippage'].includes(k)?v[k]>=0:v[k]>0))
    && v.maxRiskPerTradePercent<=100 && v.maxDailyDrawdownPercent<=100 && Number.isInteger(v.maxOpenPositions)
    && v.minLotSize<=v.maxLotSize && v.lotStep>=.01 && Number.isInteger(v.lotStep*100)
    && v.lotCap>=v.minLotSize && v.lotCap<=v.maxLotSize && [v.lotCap,v.minLotSize,v.maxLotSize].every(x=>Math.abs(x/v.lotStep-Math.round(x/v.lotStep))<1e-7);
}
function configure(v:Settings){
  const {contractSize,minLotSize,maxLotSize,lotStep,commissionPerLot,defaultSlippage,...risk}=v;
  Object.assign(specs,{contractSize,minLotSize,maxLotSize,lotStep,commissionPerLot,defaultSlippage});
  return {...defaults,...risk};
}
export function loadCapital(){
  try {
    const saved=JSON.parse(localStorage.getItem(key)||'null');
    if(saved && saved.lotCap===undefined)saved.lotCap=saved.maxLotSize;
    if(saved && valid(saved)) return configure(Object.fromEntries(keys.map(k=>[k,saved[k]])) as Settings);
  } catch {}
  return defaults;
}
export function Capital({config,apply,disabled}:{config:AccountRiskConfig,apply:(c:Settings)=>Promise<boolean>,disabled:boolean}){
  const [message,set]=React.useState('');
  const [draft,edit]=React.useState<Record<string,string>>({});
  return <details className="p-4 bg-slate-900 text-slate-200 rounded-lg">
    <summary>Paper capital and contract / USD {config.balance} / {config.maxRiskPerTradePercent}% risk</summary>
    <form onSubmit={async e=>{
      e.preventDefault();
      const data=new FormData(e.currentTarget);
      const values=Object.fromEntries(keys.map(k=>[k,Number(data.get(k))])) as Settings;
      if(disabled)return;
      if(!valid(values)) return set('Check percentages, position count and lot step multiples.');
      if(!await apply(values))return set("Server rejected settings. Pause while flat and check limits.");
      try {localStorage.setItem(key,JSON.stringify(values))} catch {return set('Storage unavailable')}
      configure(values); set('Saved to paper server');
    }}>
      <fieldset disabled={disabled} className="grid grid-cols-2 gap-2 text-xs">
        {keys.map(k=><label key={k}>{k.replace(/[A-Z]/g,c=>' '+c)}
          <input className="block w-full bg-slate-800 p-2" name={k} required type="number" step="any"
            value={draft[k]??({...fields,...specs,...config})[k]} onChange={e=>{const v=e.currentTarget.value;edit(prev=>({...prev,[k]:v}))}}/></label>)}
        <button className="text-amber-300">Save settings</button>
      </fieldset>{disabled?'Pause bot and close paper positions to edit.':message}
    </form>
  </details>
}
