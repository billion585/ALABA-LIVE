"""Local read-only MT5 market feed. No account identifiers or order functions."""
import json, os, sys, time, threading
import MetaTrader5 as mt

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
    refresh_at=0
    while True:
        terminal=mt.terminal_info()
        tick=mt.symbol_info_tick(symbol)
        if not terminal or not terminal.connected or not tick:
            refresh_at=0
            emit(error='Terminal disconnected')
            time.sleep(3)
            continue
        emit(symbol=symbol,bid=tick.bid,ask=tick.ask,ts=tick.time_msc,digits=info.digits)
        if time.monotonic()>=refresh_at and -2000<=time.time()*1000-tick.time_msc<=5000:
            complete=True
            for tf,period in [('1m',mt.TIMEFRAME_M1),('5m',mt.TIMEFRAME_M5),('15m',mt.TIMEFRAME_M15),('1h',mt.TIMEFRAME_H1)]:
                rates=mt.copy_rates_from_pos(symbol,period,1,1500)
                if rates is not None and len(rates):
                    emit(symbol=symbol,tf=tf,bars=[[int(r['time'])*1000,*[float(r[k]) for k in ('open','high','low','close','tick_volume')]] for r in rates])
                else:
                    complete=False
            refresh_at=time.monotonic()+(300 if complete else 30)
        time.sleep(.5)
finally:
    mt.shutdown()
