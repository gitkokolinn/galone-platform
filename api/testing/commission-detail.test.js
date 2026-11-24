import './guard.js';
import test from 'node:test';import assert from 'node:assert/strict';import jwt from 'jsonwebtoken';import {getPool} from '../src/lib/db.js';
test('owner commission review reads canonical private status and completed history orders by completion',{timeout:30000},async()=>{
 const db=getPool(),stamp=Date.now();let user,admin;
 try{
  const[a]=await db.query("INSERT INTO admin_users(name,email,password,role) VALUES('Commission fixture owner',?,'not-a-login-hash','super_admin')",[`commission${stamp}@example.test`]);admin=a.insertId;
  const[u]=await db.query("INSERT INTO users(username,phone,password,balance) VALUES(?,?,'not-a-login-hash',0)",['comm'+String(stamp).slice(-7),'09detail'+stamp]);user=u.insertId;
  const[old]=await db.query("INSERT INTO commission_withdraw_requests(user_id,amount,method,acc_name,acc_number,status,created_at,updated_at) VALUES(?,2000,'kpay','Fixture','09123456789','completed','2020-01-01',DATE_ADD(UTC_TIMESTAMP(),INTERVAL 1 MINUTE))",[user]);
  const[newer]=await db.query("INSERT INTO commission_withdraw_requests(user_id,amount,method,acc_name,acc_number,status,created_at,updated_at) VALUES(?,3000,'wave','Fixture','09123456789','completed',UTC_TIMESTAMP(),UTC_TIMESTAMP())",[user]);
  const token=jwt.sign({admin_id:admin,version:1},process.env.ADMIN_JWT_SECRET),headers={Authorization:'Bearer '+token},base='http://127.0.0.1:4000/api/admin/withdraw/commission';
  assert.equal((await fetch(base+'/'+old.insertId)).status,401);
  const response=await fetch(base+'/'+old.insertId,{headers});assert.equal(response.status,200);const data=await response.json();assert.equal(data.userId,user);assert.equal(data.status,'completed');assert.equal(data.amount,2000);assert(data.updatedAt);assert(!('password'in data));
  const list=await fetch(base+'?status=completed&limit=100',{headers});assert.equal(list.status,200);const history=await list.json();assert.equal(history.data[0].id,old.insertId,'an older request completed most recently is first');assert(history.data.find(r=>r.id===newer.insertId));
  assert.equal((await fetch(base+'/0',{headers})).status,400);assert.equal((await fetch(base+'/999999999',{headers})).status,404);
 }finally{if(user){await db.query('DELETE FROM commission_withdraw_requests WHERE user_id=?',[user]);await db.query('DELETE FROM users WHERE user_id=?',[user])}if(admin)await db.query('DELETE FROM admin_users WHERE id=?',[admin]);await db.end()}
});
