import unittest
from types import SimpleNamespace as NS
from unittest.mock import patch
import goldx_demo as gateway

class DemoSafety(unittest.TestCase):
    def setUp(self):
        self.a=NS(login=1,server='Demo',company='Test',trade_mode=0,equity=5000,margin_free=4800,trade_allowed=True,trade_expert=True)
        self.pin=gateway.identity(self.a)
        self.q=NS(ask=3000.2,bid=3000,time_msc=100000)
        self.mt=NS(ACCOUNT_TRADE_MODE_DEMO=0,SYMBOL_TRADE_MODE_FULL=4,ORDER_TYPE_BUY=0,ORDER_TYPE_SELL=1,
            TRADE_ACTION_DEAL=1,ORDER_TIME_GTC=0,ORDER_FILLING_FOK=0,ORDER_FILLING_IOC=1,account_info=lambda:self.a,
            terminal_info=lambda:NS(connected=True,trade_allowed=True,tradeapi_disabled=False),
            symbol_info=lambda x:NS(visible=True,currency_base='XAU',currency_profit='USD',trade_mode=4,volume_min=.01,digits=2,point=.01,filling_mode=2),
            symbol_info_tick=lambda x:self.q,positions_get=lambda **kw:(),orders_get=lambda **kw:(),
            order_check=lambda req:NS(retcode=0),order_calc_profit=lambda *a:-3)
        self.plan=dict(direction='BUY',entry=3000.2,stop=2997,tp=3006,at=99000,spread=.35,lots=.1,risk=1)
    def run_check(self):
        with patch('time.time',return_value=100),patch('time.gmtime',return_value=NS(tm_hour=10)):
            return gateway.prepare(self.mt,self.pin,'XAUUSDm',self.plan)
    def test_minimum_lot_and_bracket(self):
        r=self.run_check()
        self.assertEqual((r['volume'],r['sl'],r['tp']),(.01,2997,3006))
    def test_reject_real_and_changed_account(self):
        self.a.trade_mode=2
        self.assertRaises(ValueError,self.run_check)
        self.a.trade_mode=0
        self.a.login=2
        self.assertRaises(ValueError,self.run_check)
    def test_stale_and_drift(self):
        self.q.time_msc=90000
        self.assertRaises(ValueError,self.run_check)
        self.q.time_msc=100000
        self.plan['entry']=2999
        self.assertRaises(ValueError,self.run_check)
    def test_existing_exposure(self):
        self.mt.positions_get=lambda **kw:(1,)
        self.assertRaises(ValueError,self.run_check)
    def test_oversize_and_missing_sl(self):
        self.plan['stop']=3001
        self.assertRaises(ValueError,self.run_check)
        self.plan['stop']=2997
        self.mt.order_calc_profit=lambda *a:-200
        self.assertRaises(ValueError,self.run_check)
class BrokerProtection(unittest.TestCase):
    def test_protection_never_widens(self):
        from goldx_protection import tighter
        info=NS(trade_tick_size=.01,trade_stops_level=0,trade_freeze_level=0,point=.01,digits=2)
        for sign in [1,-1]:
            p=NS(type=0 if sign==1 else 1,price_open=3000,sl=3000-2*sign,tp=3000+4*sign)
            def test(gain):
                mark=3000+sign*gain
                return tighter(p,NS(bid=mark if sign==1 else mark-.2,ask=mark if sign==-1 else mark+.2),info,3000-2*sign)
            self.assertIsNone(test(1.99))
            self.assertEqual(test(2),3000)
            self.assertEqual(test(3),3000+sign)
            p.sl=3000+sign
            self.assertIsNone(test(2.5))
            info.trade_freeze_level=400
            self.assertIsNone(test(3.8))
            info.trade_freeze_level=0
    def test_exit_and_costs(self):
        from goldx_protection import summary
        a=NS(entry=0,order=88,magic=gateway.MAGIC,volume=.01,fee=0,commission=-.03,swap=0,price=3000,profit=0)
        b=NS(entry=1,volume=.01,fee=-.02,commission=-.03,swap=-.3,profit=2,price=3002,time_msc=13)
        self.assertFalse(summary([a],88)['closed'])
        self.assertEqual(summary([a,b],88)['net'],1.62)
        self.assertTrue(summary([a,b],88)['closed'])
        self.assertIsNone(summary([a,b],89))
class JournalClaims(unittest.TestCase):
    def test_duplicate_or_paused_submission_is_denied(self):
        import goldx_storage,sqlite3,tempfile,json
        from pathlib import Path
        with tempfile.TemporaryDirectory() as root:
            path=Path(root)/'desk.sqlite'
            db=sqlite3.connect(path)
            db.executescript('CREATE TABLE journal(id INTEGER,body TEXT);CREATE TABLE claims(id TEXT PRIMARY KEY,stamp INTEGER)')
            plan=dict(tag='test',at=100000)
            state=dict(paused=True,orders=[dict(**plan,status='Submitted for checks')])
            db.execute('INSERT INTO journal VALUES(1,?)',(json.dumps(state),))
            db.commit()
            with patch.object(goldx_storage,'DESK',path),patch('time.time',return_value=101):
                self.assertRaises(ValueError,goldx_storage.claim,plan)
                state['paused']=False
                db.execute('UPDATE journal SET body=?',(json.dumps(state),))
                db.commit()
                self.assertFalse(goldx_storage.claim(plan)['paused'])
                self.assertRaises(sqlite3.IntegrityError,goldx_storage.claim,plan)
            db.close()
class TickRepair(unittest.TestCase):
    def test_late_history_is_read_again(self):
        from goldx_ticks import Recorder
        from unittest.mock import Mock
        import sqlite3
        r=Recorder()
        r.db=sqlite3.connect(':memory:')
        r.db.execute('create table ticks(symbol text,ms integer)')
        r.cursor=99000
        r.cleanup=900000
        r.db.execute("insert into ticks values('X',98500)")
        with patch('goldx_ticks.time.time',return_value=100),patch('goldx_ticks.collect') as capture:
            r.poll(None,'X')
            self.assertEqual(r.cursor,98500)
            self.assertEqual(capture.call_count,2)
            r.next=0
            r.poll(None,'X')
            self.assertLess(capture.call_args.args[3],98500)
        r.db.close()
if __name__=='__main__':unittest.main()
