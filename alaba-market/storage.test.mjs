import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {connectJournal} from './journal.ts';
import {advanceRecorded,repair,replayPath,review} from './recovery.ts';
test('migration merges unsent temporary data, resists a stale writer, retries lock and survives 1000 commits',()=>{
 const root=mkdtempSync(join(tmpdir(),'goldx-test-')),file=join(root,'legacy');
 const data={events:[{key:'one',at:1,status:'Queued',tries:0}],orders:[],paused:false,muted:false};
 writeFileSync(file,JSON.stringify(data));
 data.events[0].status='Windows accepted';
 data.events.push({key:'two',at:2,status:'Queued',tries:0});
 writeFileSync(file+'.tmp',JSON.stringify(data));
 const j=connectJournal(file,root),other=connectJournal(file,root);
 assert.equal(j.data.events.length,2);
 assert.equal(j.data.events[1].status,'Windows accepted');
 other.db.exec('BEGIN IMMEDIATE');
 assert.throws(()=>j.commit(j.data));
 other.db.exec('ROLLBACK');
 for(let i=0;i<1000;i++){j.data.counter=i;j.commit(j.data)}
 assert.throws(()=>other.commit(other.data));
 j.db.close();other.db.close();
 const back=connectJournal(file,root);
 assert.equal(back.data.counter,999);
 assert.equal(back.db.prepare('pragma integrity_check').get().integrity_check,'ok');
 back.db.close();
});
test('recovery requires executable quotes from the matching symbol without gaps',()=>{
 const db=new DatabaseSync(':memory:');
 db.exec('CREATE TABLE ticks(symbol,ms,seq,b,a);INSERT INTO ticks VALUES("X",101000,0,3005,3006),("XAUUSDm",101000,0,3001,3001.1),("XAUUSDm",102000,0,2998,2998.2)'.replaceAll('"',"'"));
 const p={at:100000,end:100001,entry:3000,tp:3002,stop:2999,side:1,cost:.2,symbol:'MT5:XAUUSD',provider:'MT5 Terminal (XAUUSDm)',outcome:'Gap',score:.53};
 assert.equal(replayPath(p,[{ms:106000,b:3002,a:3003}]).outcome,'Gap');
 assert.equal(repair(db,[p],200000),1);
 assert.equal(p.outcome,'SL');assert.equal(p.net,-2.2);assert.equal(review([p]).recovered,1);
 assert.equal(repair(db,[p],240000),0);
 db.close();
});

test('recorder waits for delayed broker history and includes an intervening stop',()=>{
 const db=new DatabaseSync(':memory:');
 db.exec("CREATE TABLE ticks(symbol,ms,seq,b,a);INSERT INTO ticks VALUES('XAUUSDm',108000,0,3003,3003.2)");
 const p={at:100000,end:100000,entry:3000,tp:3002,stop:2999,side:1,cost:.2,symbol:'MT5:XAUUSD',provider:'MT5 Terminal (XAUUSDm)',outcome:''};
 assert.equal(advanceRecorded(db,[p],120000,'XAUUSDm'),0);
 assert.equal(p.outcome,'');
 db.exec("INSERT INTO ticks VALUES('XAUUSDm',104000,0,2998,2998.2)");
 assert.equal(advanceRecorded(db,[p],130000,'XAUUSDm'),1);
 assert.equal(p.outcome,'SL');
 const stale={...p,end:70000,outcome:''};
 advanceRecorded(db,[stale],300000,'XAUUSDm');
 assert.equal(stale.outcome,'Gap');
 db.close();
});
