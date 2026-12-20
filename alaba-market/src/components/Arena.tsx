import type {ArenaReport} from '../../arenaService';
const num=(n:number|null|undefined)=>n==null?'n/a':n.toFixed(2);
export function Arena({a,offline}:{a:ArenaReport & {broker?:ReturnType<ReturnType<typeof import('../../demoDesk').demoDesk>['audit']>};offline:boolean}){
  const c=a.current;
  return <details className="mt-3 rounded-xl border border-cyan-900 bg-slate-950 p-4 text-slate-300">
    <summary className="cursor-pointer font-semibold text-cyan-200">Strategy lab / {offline?'Offline':c?.regime??'Collecting bars'} / {a.open} simulated positions / {a.error||a.pause||'Observing'}</summary>
    <p className="my-3">Research only. No automatic promotion. Quote coverage (99.9% target) {a.checks?num(100*a.good/a.checks)+'%':'pending'} over {a.checks} scheduled samples / {a.gaps} interrupted paths discarded.</p>
    {c&&<p className="mb-3">Prior UTC session low / high {c.yesterday?.map(num).join(' / ')??'incomplete'} / Asia 00-08 UTC {c.asia?.map(num).join(' / ')??'incomplete'} / {c.flags.join(' / ')||'No structure flag'}</p>}
    <div className="overflow-auto"><table className="w-full text-left whitespace-nowrap tabular-nums">
      <thead><tr>{['Strategy','Wins / N','Days','Net R','Mean R','PF','DD %','Validation'].map(x=><th key={x} className="pr-4 pb-2">{x}</th>)}</tr></thead>
      <tbody>{a.scores.map(s=><tr key={s.name} className="border-t border-slate-800">
        <td className="py-2 pr-4">{s.name}</td><td>{s.wins} / {s.n}</td><td>{s.days}</td><td>{num(s.net)}</td>
        <td>{num(s.avg)}</td><td>{num(s.pf)}</td><td>{num(s.dd)}</td><td>{s.review?'Independent review needed':'Collecting / below target'}</td>
      </tr>)}</tbody></table></div>
    <p className="mt-2 text-slate-400">Targets at least 200 non-overlapping trades, at least 60 UTC days, PF &gt;1.5, mean &gt;0, DD &lt;10% at 0.5% risk per trade. Demo baseline uses recorded fills. Simulations use bid/ask, fees, two slippage allowances and a five-minute limit. Samples can differ.</p>
    <h4 className="mt-4 mb-2 text-cyan-200">Intermarket observations</h4>
    <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">{a.markets.map(m=><div key={m.label} className="rounded bg-slate-900 p-2">
      <b>{m.label}</b> / {num(m.value)}<br/>{m.at?new Date(m.at).toISOString().slice(0,16)+' UTC':'Unavailable'}<br/>
      {m.mode} {m.daily?'daily':'5m'} / {m.usable&&!offline?'Included':'Excluded'}
    </div>)}</div>
    <p className="my-2">Five-minute direction tests by regime. Factor and trend hits use the same future windows. Daily and delayed factors are context only. Repeated observations can be correlated.</p>
    {Object.entries(a.tests).map(([k,v])=><p key={k}>{k} / factor {v.augmented}/{v.n} / trend {v.base}/{v.n}</p>)}
    {!Object.keys(a.tests).length&&<p>Waiting for complete paired observations.</p>}
    <h4 className="mt-4 text-cyan-200">Adaptive results by entry condition</h4>
    {a.tags.filter(t=>t.n).map(t=><p key={t.flag}>{t.flag} / {t.n} trades / {num(t.avg)}R mean</p>)}
    {!a.tags.some(t=>t.n)&&<p>Waiting for tagged results.</p>}
    <h4 className="mt-4 text-cyan-200">Demo trade review / possible contributors, not proven causes</h4>
    {a.reviews.map(x=><p key={x.id}>{new Date(x.at!).toLocaleString()} / {num(x.pnl)} USD / {x.causes.join(' / ')}</p>)}
    {!a.reviews.length&&<p>No paper closures recorded.</p>}
    {a.broker&&<>
      <h4 className="mt-4 text-cyan-200">Demo receipts / submission checks</h4>
      <p>{a.broker.receipts} receipts / {a.broker.unknown} missing checks / {a.broker.stale} stale / {a.broker.news} news blocks / {a.broker.repeated} repeated IDs or tickets. Verify against MT5.</p>
      {a.broker.exits.map(x=><p key={x.id}>{new Date(x.at).toLocaleString()} / broker net {num(x.net)} / slippage {num(x.slip)} / quote age {x.delay??'unknown'} ms / {x.net<0&&x.slip>0?'Adverse fill observed':x.net<0?'Cause unresolved':'Non-loss'}</p>)}
    </>}
  </details>
}
