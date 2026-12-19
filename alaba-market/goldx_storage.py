import json,os,sqlite3,time
from pathlib import Path
from contextlib import closing
ROOT=Path(os.environ.get('LOCALAPPDATA','.'))/'GOLDX'/'runtime'
DESK=ROOT/'desk.sqlite'

def snapshot():
    with closing(sqlite3.connect(DESK.as_uri()+'?mode=ro',uri=True,timeout=.5)) as db:
        return json.loads(db.execute('select body from journal where id=1').fetchone()[0])

def claim(plan):
    with closing(sqlite3.connect(DESK.as_uri()+'?mode=rw',uri=True,timeout=.5)) as db:
        with db:
            db.execute('BEGIN IMMEDIATE')
            desk=json.loads(db.execute('select body from journal where id=1').fetchone()[0])
            order=desk['orders'][0]
            if desk['paused'] or order['status']!='Submitted for checks' or order['tag']!=plan['tag'] or order['at']!=plan['at'] or not 0<=time.time()*1000-plan['at']<=5000:
                raise ValueError('Cancelled authorization')
            db.execute('INSERT INTO claims VALUES(?,?)',(plan['tag'],plan['at']))
            return desk
