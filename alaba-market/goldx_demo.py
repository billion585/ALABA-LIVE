"""Local demo-only gateway. No HTTP listener or credentials."""
import hashlib, json, math, os, sys, time
from pathlib import Path

PIN=Path('.paper-3000.json.demo-pin')
MAGIC=784921

def identity(a):
    return hashlib.sha256(f'{a.login}/{a.server}/{a.company}'.encode()).hexdigest()

def require(ok,reason):
    if not ok:
        raise ValueError(reason)

def verify(mt, account, pin):
    require(account and account.trade_mode==mt.ACCOUNT_TRADE_MODE_DEMO,'Demo required')
    require(identity(account)==pin,'Demo account changed')
    t=mt.terminal_info()
    require(t and t.connected and t.trade_allowed and not t.tradeapi_disabled and account.trade_allowed and account.trade_expert,'Trading disabled')
    require(account.equity>0 and account.margin_free>0,'Insufficient equity')

def prepare(mt,pin,symbol,plan,check=False):
    account=mt.account_info()
    verify(mt,account,pin)
    s=mt.symbol_info(symbol)
    require(s and s.visible and s.currency_base=='XAU' and s.currency_profit=='USD' and s.trade_mode==mt.SYMBOL_TRADE_MODE_FULL,'Gold not tradable')
    require(mt.positions_get(symbol=symbol)==() and mt.orders_get(symbol=symbol)==(),'Existing exposure or unavailable order book')
    q=mt.symbol_info_tick(symbol)
    now=time.time()*1000
    require(q and 0<=now-q.time_msc<=3000 and q.ask>q.bid>500,'Stale terminal quote')
    require(0<s.volume_min<=.01,'Minimum exceeds demo cap')
    if check:
        plan=dict(direction='BUY',entry=q.ask,stop=q.ask-3,tp=q.ask+6,spread=.35,risk=1,lots=.01)
    else:
        require(1<=time.gmtime().tm_hour<21 and 0<=now-plan['at']<=5000,'Expired or rollover')
    require(plan['direction'] in ('BUY','SELL'),'Unknown side')
    buy=plan['direction']=='BUY'
    price=q.ask if buy else q.bid
    side=mt.ORDER_TYPE_BUY if buy else mt.ORDER_TYPE_SELL
    stop=round(plan['stop'],s.digits)
    target=round(plan['tp'],s.digits)
    require(s.volume_min<=plan['lots'] and q.ask-q.bid<=plan['spread']+1e-8 and abs(price-plan['entry'])<=min(.15,plan['spread']),'Size, spread or entry drift')
    require((stop<q.bid<q.ask<target if buy else target<q.bid<q.ask<stop),'Invalid protection')
    loss=mt.order_calc_profit(side,symbol,s.volume_min,price,stop)
    require(loss is not None and math.isfinite(loss) and 0<-loss<=account.equity*min(.01,plan['risk']/100),'Stop risk exceeds limit')
    req=dict(action=mt.TRADE_ACTION_DEAL,symbol=symbol,volume=s.volume_min,type=side,price=price,sl=stop,tp=target,
        deviation=max(1,int(.10/s.point)),magic=MAGIC,comment='GOLDX demo',type_time=mt.ORDER_TIME_GTC,
        type_filling=mt.ORDER_FILLING_FOK if s.filling_mode&1 else mt.ORDER_FILLING_IOC)
    result=mt.order_check(req)
    require(result and result.retcode==0,'Broker check '+str(result.retcode if result else 'unavailable'))
    return req

def main(mt):
    symbol=os.environ.get('MT5_GOLD_SYMBOL','XAUUSDm')
    require(mt.initialize(os.environ.get('MT5_TERMINAL',r'C:\Program Files\MetaTrader 5\terminal64.exe'),timeout=10000),'Terminal offline')
    if sys.argv[1:]==['--bind-demo']:
        a=mt.account_info()
        require(a and a.trade_mode==mt.ACCOUNT_TRADE_MODE_DEMO,'Demo required')
        pin=identity(a)
        if PIN.exists():
            require(PIN.read_text()==pin,'Different demo pinned')
        for attempt in range(30):
            try:
                prepare(mt,pin,symbol,{},True)
                break
            except ValueError as e:
                if str(e)!='Stale terminal quote' or attempt==29:raise
                time.sleep(.4)
        if not PIN.exists():
            with PIN.open('x') as f:f.write(pin)
        return {'status':'Broker check passed, demo pinned, no order sent'}
    require(sys.argv[1:]==['--approved'] and PIN.exists(),'Demo not armed')
    plan=json.load(sys.stdin)
    pin=PIN.read_text()
    req=prepare(mt,pin,symbol,plan)
    verify(mt,mt.account_info(),pin)
    require(PIN.read_text()==pin and 0<=time.time()*1000-plan['at']<=5000 and 1<=time.gmtime().tm_hour<21,'Expired authorization')
    from goldx_storage import claim
    desk=claim(plan)
    req['comment']=plan['tag']
    require(not desk['paused'] and desk['orders'][0]['status']=='Submitted for checks' and desk['orders'][0]['at']==plan['at'],'Entry cancelled')
    require(mt.positions_get(symbol=symbol)==() and mt.orders_get(symbol=symbol)==(),'Exposure changed')
    verify(mt,mt.account_info(),pin)
    require(0<=time.time()*1000-plan["at"]<=5000 and 1<=time.gmtime().tm_hour<21,"Expired authorization")
    r=mt.order_send(req)
    if not r:return {'status':'Unknown broker response, inspect MT5'}
    return {'status':'Filled' if r.retcode==mt.TRADE_RETCODE_DONE else 'Inspect broker code '+str(r.retcode),'ticket':str(r.order),'price':r.price,'volume':r.volume}

if __name__=='__main__':
    import MetaTrader5 as mt
    try:print(json.dumps(main(mt)))
    except ValueError as e:print(json.dumps({'status':str(e)}))
    except Exception:print(json.dumps({'status':'Gateway unavailable, inspect MT5'}))
    finally:mt.shutdown()
