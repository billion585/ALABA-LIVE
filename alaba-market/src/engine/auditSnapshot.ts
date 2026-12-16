import type {ValidatedCandidate} from '../types/trading';
import {usable} from './evidence';

export function snapshot(c:ValidatedCandidate){
  const q=c.quoteSnapshot, fresh=usable(q);
  const failed=c.gateResults.filter(g=>!g.passed).map(g=>g.name);
  return {
    macroContext:fresh?q.symbol+' bid '+q.bid.toFixed(2)+' / ask '+q.ask.toFixed(2)+' at '+new Date(q.timestamp).toISOString()+'. No external macro data supplied.':'No current verified book. Analysis suspended.',
    regimeAnalysis:fresh?c.regime+' / higher timeframe '+c.htfBias:'Regime unavailable',
    gateAuditSummary:fresh?[c.status,c.primaryRejectionReason,...failed].filter(Boolean).join(' / '):'Data blocked',
    riskAdvisory:fresh&&c.levels?'Planned size '+c.levels.positionSizeLots+' lots / net '+c.levels.netRR+'R. Snapshot only.':'No verified execution levels.',
    timestamp:Date.now(),isAiOverridingGates:false as const
  };
}
