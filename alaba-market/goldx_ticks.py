"""Pinned MT5 tick journal. Historical ticks never enter the live quote path."""
from datetime import datetime,timezone
import time,sqlite3,os
from goldx_storage import ROOT
from goldx_demo import PIN,identity

def connect():
    ROOT.mkdir(exist_ok=True,parents=True)
    db=sqlite3.connect(ROOT/'quotes.sqlite',timeout=.5)
    db.executescript('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS ticks(symbol TEXT,ms INTEGER,seq INTEGER,b REAL,a REAL,PRIMARY KEY(symbol,ms,seq)) WITHOUT ROWID;')
    return db

def collect(mt,db,symbol,start,end):
    stamp=lambda ms:datetime.fromtimestamp(ms/1000,timezone.utc)
    ticks=mt.copy_ticks_range(symbol,stamp(start),stamp(end),mt.COPY_TICKS_ALL)
    if ticks is None:raise RuntimeError('History request failed')
    a=mt.account_info()
    if not a or a.trade_mode!=mt.ACCOUNT_TRADE_MODE_DEMO or identity(a)!=PIN.read_text():raise RuntimeError('Demo not pinned')
    rows=[]
    prior=seq=0
    for r in ticks:
        t,b,ask=int(r['time_msc']),float(r['bid']),float(r['ask'])
        if t<start or t>end or not 500<b<ask:continue
        seq=seq+1 if prior==t else 0
        rows.append((symbol,t,seq,b,ask))
        prior=t
    with db:
        db.executemany('INSERT OR IGNORE INTO ticks VALUES(?,?,?,?,?)',rows)
    return len(rows)

class Recorder:
    def __init__(self):
        self.db=None
        self.next=0
        self.cursor=0
        self.cleanup=0
        self.recheck=0
        self.error=''
    def poll(self,mt,symbol):
        if time.monotonic()<self.next:return
        self.next=time.monotonic()+2
        try:
            if self.db is None:self.db=connect()
            now=int(time.time()*1000)
            if not self.cursor:
                self.cursor=self.db.execute('SELECT max(ms) FROM ticks WHERE symbol=?',(symbol,)).fetchone()[0] or now-7200000
            start=max(self.cursor-2000,now-86400000)
            end=min(now,start+180000)
            collect(mt,self.db,symbol,start,end)
            if end<now-2000:collect(mt,self.db,symbol,now-6000,now)
            latest=self.db.execute('SELECT max(ms) FROM ticks WHERE symbol=? AND ms BETWEEN ? AND ?',(symbol,start,end)).fetchone()[0]
            # Preserve delayed ticks while bounding the work during closed sessions.
            self.cursor=end if end<now-60000 else max(now-60000,latest or start)
            if now>=self.recheck:
                collect(mt,self.db,symbol,now-600000,now)
                self.recheck=now+120000
            if self.cleanup<now:
                with self.db:self.db.execute('DELETE FROM ticks WHERE symbol=? AND ms<?',(symbol,now-7*86400000))
                self.cleanup=now+3600000
            self.error=''
        except Exception as e:
            self.error=type(e).__name__
            if self.db:self.db.close()
            self.db=None
            self.next=time.monotonic()+10

if __name__=='__main__':
    import MetaTrader5 as mt
    if not mt.initialize(os.environ.get('MT5_TERMINAL',r'C:\Program Files\MetaTrader 5\terminal64.exe'),timeout=12000):raise RuntimeError('Terminal unavailable')
    try:
        db=connect()
        end=int(time.time()*1000)
        symbol=os.environ.get('MT5_GOLD_SYMBOL','XAUUSDm')
        for start in range(end-10800000,end,900000):collect(mt,db,symbol,start,start+900000)
        print(db.execute('SELECT count(*),min(ms),max(ms) FROM ticks WHERE symbol=?',(symbol,)).fetchone())
    finally:mt.shutdown()
