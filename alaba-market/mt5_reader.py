"""Local read-only MT5 market feed. No account identifiers or order functions."""
import hashlib, pathlib, json, os, sys, time, threading
import MetaTrader5 as mt
from goldx_protection import reconcile
from goldx_ticks import Recorder

def emit(**fields):
    print(json.dumps(fields,allow_nan=False),flush=True)

def lifetime():
    sys.stdin.read()
    os._exit(0)

threading.Thread(target=lifetime,daemon=True).start()
if not mt.initialize(os.environ.get('MT5_TERMINAL',r'C:\Program Files\MetaTrader 5\terminal64.exe'),timeout=15000):
    emit(error='Terminal unavailable')
    sys.exit(1)
try:
    symbol=os.environ.get('MT5_GOLD_SYMBOL','XAUUSDm')
    info=mt.symbol_info(symbol)
    if not info or info.currency_base!='XAU' or info.currency_profit!='USD' or not info.visible:
        emit(error='Choose a visible XAU/USD symbol in MT5')
        sys.exit(1)
    book=bool(info.ticks_bookdepth and mt.market_book_add(symbol))
    pin=pathlib.Path(".paper-3000.json.demo-pin")
    refresh_at=0
    lost=0
    broker=[]
    broker_issue=""
    next_sync=0
    recorder=Recorder()
    seeded=False
    prior=0
    while True:
        terminal=mt.terminal_info()
        tick=mt.symbol_info_tick(symbol)
        account=mt.account_info()
        if not terminal or not terminal.connected or not tick or not account:
            refresh_at=0
            lost+=1
            emit(error='Terminal disconnected' if not terminal or not terminal.connected else 'MT5 account unavailable' if not account else 'Missing terminal tick')
            if lost>=10:sys.exit(1)
            time.sleep(min(3,lost*.5))
            continue
        lost=0
        if prior and tick.time_msc-prior>5000:refresh_at=0
        prior=tick.time_msc
        levels=mt.market_book_get(symbol) if book else ()
        depth=[[v.type,v.price,v.volume_dbl] for v in (levels or ()) if v.type in (mt.BOOK_TYPE_BUY,mt.BOOK_TYPE_SELL)]
        demo=account.trade_mode==mt.ACCOUNT_TRADE_MODE_DEMO
        bound=demo and pin.exists() and pin.read_text()==hashlib.sha256(f'{account.login}/{account.server}/{account.company}'.encode()).hexdigest()
        stats=None
        if bound:
            positions=mt.positions_get(symbol=symbol)
            if os.environ.get('GOLDX_DEMO')=='1' and time.monotonic()>=next_sync:
                try:
                    broker=reconcile(mt,symbol,positions)
                    broker_issue=''
                except Exception as exc:
                    broker=[]
                    broker_issue='Broker reconciliation pending / '+type(exc).__name__
                next_sync=time.monotonic()+(3 if positions else 10)

            stats=dict(recorderIssue=recorder.error,broker=broker,brokerIssue=broker_issue,minimum=info.volume_min,step=info.volume_step,balance=account.balance,equity=account.equity,margin=account.margin,free=account.margin_free,
                profit=account.profit,currency=account.currency,leverage=account.leverage,
                positions=[dict(side='BUY' if p.type==0 else 'SELL',volume=p.volume,entry=p.price_open,sl=p.sl,tp=p.tp,profit=p.profit,own=p.magic==784921) for p in positions] if positions is not None else None)
        emit(stats=stats,permissions=bool(account.trade_allowed and account.trade_expert and terminal.trade_allowed and not terminal.tradeapi_disabled and mt.symbol_info(symbol).trade_mode==mt.SYMBOL_TRADE_MODE_FULL),exness='exness' in (account.company or '').lower(),depth=depth[:100],demo=account.trade_mode==mt.ACCOUNT_TRADE_MODE_DEMO,symbol=symbol,bid=tick.bid,ask=tick.ask,ts=tick.time_msc,digits=info.digits)
        if time.monotonic()>=refresh_at and -2000<=time.time()*1000-tick.time_msc<=5000:
            complete=True
            for tf,period in [('1m',mt.TIMEFRAME_M1),('5m',mt.TIMEFRAME_M5),('15m',mt.TIMEFRAME_M15),('1h',mt.TIMEFRAME_H1)]:
                rates=mt.copy_rates_from_pos(symbol,period,1,1500 if not seeded else 300 if tf=="1m" else 60)
                if rates is not None and len(rates):
                    emit(symbol=symbol,tf=tf,bars=[[int(r['time'])*1000,*[float(r[k]) for k in ('open','high','low','close','tick_volume')]] for r in rates])
                else:
                    complete=False
            seeded=complete
            refresh_at=time.monotonic()+(60 if complete else 15)
        if bound and os.environ.get('GOLDX_DEMO')=='1':recorder.poll(mt,symbol)
        time.sleep(.5)
finally:
    if locals().get('book'): mt.market_book_release(symbol)
    mt.shutdown()
