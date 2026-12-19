"""Tighten stops only for reconciled GOLDX demo tickets, never increase exposure."""
import json, math, time
from pathlib import Path
from goldx_demo import MAGIC, PIN, verify

from goldx_storage import DESK, snapshot

def tighter(p,q,info,original):
    sign=1 if p.type==0 else -1
    risk=sign*(p.price_open-original)
    mark=q.bid if sign==1 else q.ask
    gain=sign*(mark-p.price_open)
    if risk<=0 or p.sl<=0 or p.tp<=0 or gain<risk or sign*(p.tp-mark)<=0:return None
    step=info.trade_tick_size
    if step<=0 or q.ask<=q.bid:return None
    buffer=max(info.trade_stops_level,info.trade_freeze_level)*info.point+step
    # At +1R protect entry. From +1.25R trail one original risk unit behind.
    target=p.price_open+sign*(gain-risk if gain>=1.25*risk else 0)
    target=round(round(target/step)*step,info.digits)
    if sign*(mark-target)<buffer or sign*(target-p.sl)<step*.99:return None
    if sign*(p.sl-p.price_open)>=0 and sign*(target-p.sl)<max(step,risk*.1):return None
    return target

def summary(deals,ticket):
    opened=[d for d in deals if d.entry==0]
    if not opened or any(d.magic!=MAGIC or d.order!=ticket for d in opened):return None
    exits=[d for d in deals if d.entry in (1,3)]
    if any(d.entry==2 for d in deals):return None
    volume=sum(d.volume for d in opened)
    if volume<=0:return None
    costs=sum(d.commission+d.fee for d in deals)
    swap=sum(d.swap for d in deals)
    closed=math.isclose(sum(d.volume for d in exits),volume,abs_tol=1e-7)
    return dict(ticket=str(ticket),volume=volume,fill=sum(d.price*d.volume for d in opened)/volume,
        commission=round(costs,4),swap=round(swap,4),net=round(sum(d.profit for d in deals)+swap+costs,4),
        closed=closed,exit=sum(d.price*d.volume for d in exits)/volume if closed else None,
        exitAt=max(d.time_msc for d in exits) if closed else None)

def reconcile(mt,symbol,positions):
    if positions is None or not DESK.exists():return []
    pin=PIN.read_text()
    verify(mt,mt.account_info(),pin)
    data=snapshot()
    updates=[]
    for row in data['orders']:
        if row.get('broker',{}).get('closed'):continue
        ticket=int(row.get('ticket') or 0)
        if not ticket and row.get('tag') and (row['status']=='Submitted for checks' or 'inspect' in row['status'].lower()):
            from datetime import datetime,timezone
            history=mt.history_deals_get(datetime.fromtimestamp(row['at']/1000-60,timezone.utc),datetime.now(timezone.utc))
            if history is None:raise RuntimeError('Deal history unavailable')
            matches={d.position_id for d in history if d.symbol==symbol and d.magic==MAGIC and d.entry==0 and d.comment==row['tag']}
            if len(matches)==1:ticket=matches.pop()
        if ticket<=0:continue
        deals=mt.history_deals_get(position=ticket)
        if not deals or any(d.symbol!=symbol for d in deals):raise RuntimeError('Missing deal history')
        item=summary(deals,ticket)
        if not item:raise RuntimeError('Deal mismatch')
        item['tag']=row.get('tag')
        updates.append(item)
        if item['closed'] or not row.get('stop'):continue
        p=next((x for x in positions if x.identifier==ticket and x.magic==MAGIC and x.symbol==symbol),None)
        if not p or abs(p.volume-item['volume'])>1e-7 or p.volume>.01:continue
        if row.get('side')!=('BUY' if p.type==0 else 'SELL'):continue
        q=mt.symbol_info_tick(symbol)
        info=mt.symbol_info(symbol)
        if not q or not info or not 0<=time.time()*1000-q.time_msc<=3000:continue
        target=tighter(p,q,info,row['stop'])
        if target is None:continue
        current=mt.positions_get(ticket=p.ticket)
        if not current or len(current)!=1 or any(getattr(current[0],k)!=getattr(p,k) for k in ('identifier','magic','sl','tp','volume','type','symbol')):continue
        verify(mt,mt.account_info(),pin)
        if PIN.read_text()!=pin:continue
        result=mt.order_send(dict(action=mt.TRADE_ACTION_SLTP,position=p.ticket,symbol=symbol,magic=MAGIC,sl=target,tp=p.tp))
        item['protection']='Stop updated to '+str(target) if result and result.retcode==mt.TRADE_RETCODE_DONE else 'Check stop / '+str(result.retcode if result else 'unknown')
    return updates
