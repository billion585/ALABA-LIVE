"""Read-only export of MT5 ticks and closed bars for isolated research."""
from datetime import datetime,timezone,timedelta
import json,os,pathlib,time
import MetaTrader5 as mt
from goldx_demo import identity,PIN
if not mt.initialize(os.environ.get('MT5_TERMINAL',r'C:\Program Files\MetaTrader 5\terminal64.exe'),timeout=15000):
    raise RuntimeError('MT5 unavailable')
try:
    a=mt.account_info()
    if not a or a.trade_mode!=mt.ACCOUNT_TRADE_MODE_DEMO or identity(a)!=PIN.read_text():
        raise RuntimeError('Demo pin mismatch')
    symbol=os.environ.get('MT5_GOLD_SYMBOL','XAUUSDm')
    info=mt.symbol_info(symbol)
    print('Symbol, minimum, step, stop level, freeze',symbol,info.volume_min,info.volume_step,info.trade_stops_level,info.trade_freeze_level)
    end=datetime.now(timezone.utc).replace(second=0,microsecond=0)
    out={'symbol':symbol}
    for key,tf,n in [('m1',mt.TIMEFRAME_M1,3200),('m5',mt.TIMEFRAME_M5,1000),('m15',mt.TIMEFRAME_M15,600),('h1',mt.TIMEFRAME_H1,350)]:
        rates=mt.copy_rates_from_pos(symbol,tf,1,n)
        if rates is None or not len(rates):raise RuntimeError(key)
        out[key]=[[int(x['time'])*1000,*[float(x[k]) for k in ('open','high','low','close','tick_volume')]] for x in rates]
    path=pathlib.Path('.paper-3000.json.ticks')
    count=0
    with open(str(path)+'.tmp','w') as f:
        f.write(json.dumps(out)+'\n')
        last=0
        for h in range(48,0,-1):
            start=end-timedelta(hours=h)
            ticks=mt.copy_ticks_range(symbol,start,start+timedelta(hours=1),mt.COPY_TICKS_ALL)
            if ticks is None:continue
            for x in ticks:
                t=int(x['time_msc'])
                b=float(x['bid'])
                a=float(x['ask'])
                if t<=last or not 500<b<a:continue
                f.write(f'{t},{b},{a}\n')
                last=t
                count+=1
    if not count:raise RuntimeError('No broker ticks')
    os.replace(str(path)+'.tmp',path)
    print(count,'ticks')
finally:mt.shutdown()
