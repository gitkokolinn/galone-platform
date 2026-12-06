import './guard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {getPool} from '../src/lib/db.js';
import {applyDeleteSteps} from '../src/services/prelaunchReset.js';

test('prelaunch SQL is atomic with real InnoDB FKs; settings survive and deleted IDs never get reused',async()=>{
 const db=getPool(),conn=await db.getConnection(),prefix='reset_fixture_'+randomBytes(5).toString('hex'),parent=prefix+'_users',child=prefix+'_bets',settings=prefix+'_settings';
 try{
  await conn.query(`CREATE TABLE ${parent}(id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,name VARCHAR(30)) ENGINE=InnoDB`);
  await conn.query(`CREATE TABLE ${child}(id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,user_id BIGINT UNSIGNED NOT NULL,FOREIGN KEY(user_id) REFERENCES ${parent}(id)) ENGINE=InnoDB`);
  await conn.query(`CREATE TABLE ${settings}(id INT PRIMARY KEY,value VARCHAR(30)) ENGINE=InnoDB`);
  await conn.query(`INSERT INTO ${parent}(name) VALUES('old account'),('another old account')`);await conn.query(`INSERT INTO ${child}(user_id) VALUES(1),(2)`);await conn.query(`INSERT INTO ${settings} VALUES(1,'preserved receiver')`);
  await conn.beginTransaction();await assert.rejects(applyDeleteSteps(conn,[{table:parent,where:'1=1',rows:2}]),{code:'ER_ROW_IS_REFERENCED_2'});await conn.rollback();
  await conn.beginTransaction();await assert.rejects(applyDeleteSteps(conn,[{table:child,where:'1=1',rows:2},{table:parent,where:'1=1',rows:3}]),{code:'reset_changed'});await conn.rollback();
  assert.equal(Number((await conn.query(`SELECT COUNT(*) n FROM ${child}`))[0][0].n),2);assert.equal(Number((await conn.query(`SELECT COUNT(*) n FROM ${parent}`))[0][0].n),2);
  await conn.beginTransaction();await applyDeleteSteps(conn,[{table:child,where:'1=1',rows:2},{table:parent,where:'1=1',rows:2}]);await conn.commit();
  assert.equal(Number((await conn.query(`SELECT COUNT(*) n FROM ${child}`))[0][0].n),0);assert.equal((await conn.query(`SELECT value FROM ${settings}`))[0][0].value,'preserved receiver');
  const[result]=await conn.query(`INSERT INTO ${parent}(name) VALUES('new account')`);assert(Number(result.insertId)>2,'old account IDs must not authenticate as new accounts');
 }finally{await conn.rollback().catch(()=>{});await conn.query(`DROP TABLE IF EXISTS ${child}`);await conn.query(`DROP TABLE IF EXISTS ${parent}`);await conn.query(`DROP TABLE IF EXISTS ${settings}`);conn.release();await db.end()}
});
