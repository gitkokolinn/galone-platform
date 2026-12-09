import './guard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import jwt from 'jsonwebtoken';
import {getPool} from '../src/lib/db.js';
import {financeAdjustBalance} from '../src/services/financeBalanceAdjustment.js';
const db=getPool(),base='http://127.0.0.1:4000/api',users=[];let staff,owner;
const reason='ငွေသွင်းပမာဏ မှားထည့်မှု ပြင်ဆင်ရန်';
async function call(path,{body,auth=staff,csrf=true,status=200}={}){const r=await fetch(base+path,{method:body?'POST':'GET',headers:{...(body?{'Content-Type':'application/json'}:{}),...(auth?.cookie?{Cookie:auth.cookie,...(csrf?{'X-Finance-CSRF':auth.csrf}:{})}:{}),...(auth?.token?{Authorization:'Bearer '+auth.token}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)});const data=await r.json();assert.equal(r.status,status,path+': '+JSON.stringify(data));return data;}
async function player(balance=10000){const id=randomUUID().replaceAll('-','');const[r]=await db.query("INSERT INTO users(username,phone,password,balance,withdraw_hold,commisionBalance,account_restricted) VALUES(?,?,'not-a-login-hash',?,500,3000,1)",['adj'+id.slice(0,8),'09'+BigInt('0x'+id.slice(0,12)).toString(),balance]);users.push(r.insertId);return r.insertId;}
const adjustment=(amount=5000,balance=10000)=>({amount,expected_balance:balance,reason,operation_id:randomUUID()});
const endpoint=id=>'/finance-staff/users/'+id+'/adjust-balance';
const balance=async id=>Number((await db.query('SELECT balance FROM users WHERE user_id=?',[id]))[0][0].balance);
test.before(async()=>{const r=await fetch(base+'/finance-staff/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:process.env.TEST_FINANCE_STAFF_USERNAME,password:process.env.TEST_FINANCE_STAFF_PASSWORD})});assert.equal(r.status,200);staff={...await r.json(),cookie:r.headers.get('set-cookie').split(';')[0]};const[[a]]=await db.query("SELECT id,session_version FROM admin_users WHERE role='super_admin' AND is_active=1 LIMIT 1");owner={token:jwt.sign({admin_id:a.id,version:Number(a.session_version)},process.env.ADMIN_JWT_SECRET)};});
test.after(async()=>{try{for(const id of users){for(const table of ['finance_audit','finance_operations','owner_finance_operations'])await db.query(`DELETE FROM ${table} WHERE target_type='user' AND target_id=?`,[id]);await db.query("DELETE FROM admin_audit_log WHERE target_type='user' AND target_id=?",[String(id)]);for(const table of ['transactions','notifications'])await db.query(`DELETE FROM ${table} WHERE user_id=?`,[id]);await db.query('DELETE FROM users WHERE user_id=?',[id]);}}finally{await db.end()}});
test('finance adjusts whole kyat with actor history, bilingual notice, held funds and account restriction preserved',async()=>{
 const id=await player();assert.equal((await call('/finance-staff/config')).permissions.adjust_balance,true);
 const before=(await db.query('SELECT auth_version FROM users WHERE user_id=?',[id]))[0][0];
 await call(endpoint(id),{auth:null,body:adjustment(),status:401});await call(endpoint(id),{csrf:false,body:adjustment(),status:403});
 const added=await call(endpoint(id),{body:adjustment()});assert.equal(added.old_balance,10000);assert.equal(added.new_balance,15000);
 const deducted=await call(endpoint(id),{body:adjustment(-3000,15000)});assert.equal(deducted.new_balance,12000);
 const[[u]]=await db.query('SELECT * FROM users WHERE user_id=?',[id]);assert.equal(Number(u.withdraw_hold),500);assert.equal(Number(u.commisionBalance),3000);assert.equal(Number(u.account_restricted),1);assert.equal(u.auth_version,before.auth_version);
 const[tx]=await db.query("SELECT amount,turnover FROM transactions WHERE user_id=? AND type='admin_adjustment' ORDER BY id",[id]);assert.deepEqual(tx.map(x=>Number(x.amount)),[5000,-3000]);assert(tx.every(x=>Number(x.turnover)===0));
 const[audits]=await db.query("SELECT detail FROM finance_audit WHERE target_type='user' AND target_id=? AND action='adjust_balance' ORDER BY id",[id]);assert.equal(audits.length,2);const d=typeof audits[1].detail==='string'?JSON.parse(audits[1].detail):audits[1].detail;assert.equal(d.old_balance,15000);assert.equal(d.new_balance,12000);
 const[notices]=await db.query("SELECT notification,myanmar_notification FROM notifications WHERE user_id=? AND type='admin_adjustment'",[id]);assert.equal(notices.length,2);assert(notices[0].notification.includes('充值'));assert(notices[0].myanmar_notification.includes(reason));
 const history=await call('/finance-staff/users/'+id+'/history?category=staff');assert(history.data.some(r=>r.action==='staff_adjust_balance'&&r.amount===-3000));assert.equal(history.summary.adjusted,2000);
});
test('concurrent retries and lost receipts produce one adjustment; two phones with a stale baseline cannot both write',async()=>{
 const id=await player(),body=adjustment();const replies=await Promise.all(Array.from({length:8},()=>call(endpoint(id),{body})));assert(replies.every(r=>r.new_balance===15000));assert.equal(await balance(id),15000);
 assert.equal(Number((await db.query("SELECT COUNT(*) n FROM transactions WHERE user_id=? AND type='admin_adjustment'",[id]))[0][0].n),1);
 const receipt=await call('/finance-staff/operations/'+body.operation_id);assert.equal(receipt.result.new_balance,15000);
 const attempts=await Promise.all([adjustment(1000,15000),adjustment(1000,15000)].map(async b=>{const r=await fetch(base+endpoint(id),{method:'POST',headers:{'Content-Type':'application/json',Cookie:staff.cookie,'X-Finance-CSRF':staff.csrf},body:JSON.stringify(b)});return{status:r.status,data:await r.json()}}));assert.deepEqual(attempts.map(r=>r.status).sort(),[200,409]);assert.equal(await balance(id),16000);
 await call(endpoint(id),{body:{...body,amount:6000},status:409});assert.equal(await balance(id),16000);
 const lostBody=adjustment(500,16000),lost=await fetch(base+endpoint(id),{method:'POST',headers:{'Content-Type':'application/json',Cookie:staff.cookie,'X-Finance-CSRF':staff.csrf},body:JSON.stringify(lostBody)});assert.equal(lost.status,200);await lost.body.cancel();
 assert.equal((await call(endpoint(id),{body:lostBody})).new_balance,16500);assert.equal(await balance(id),16500);assert.equal(Number((await db.query("SELECT COUNT(*) n FROM transactions WHERE user_id=? AND type='admin_adjustment'",[id]))[0][0].n),3);
});
test('rejected adjustments stay rejected after the balance changes; owner uses its independent audited namespace',async()=>{
 const id=await player(),insufficient=adjustment(-11000);await call(endpoint(id),{body:insufficient,status:400});await db.query('UPDATE users SET balance=30000 WHERE user_id=?',[id]);const rejected=await call(endpoint(id),{body:insufficient,status:400});assert.equal(rejected.action_rejected,true);assert.equal(rejected.duplicate,true);assert.equal(await balance(id),30000);
 const stale=adjustment(5000,10000);await call(endpoint(id),{body:stale,status:409});await db.query('UPDATE users SET balance=10000 WHERE user_id=?',[id]);await call(endpoint(id),{body:stale,status:409});assert.equal(await balance(id),10000);
 for(const amount of [0,1.25,'1e3'])await call(endpoint(id),{body:adjustment(amount),status:400});
 const own=await call('/admin/finance/users/'+id+'/adjust-balance',{auth:owner,body:adjustment(2500)});assert.equal(own.new_balance,12500);assert.equal(Number((await db.query("SELECT COUNT(*) n FROM admin_audit_log WHERE target_id=? AND action='adjust_balance'",[String(id)]))[0][0].n),1);
});
test('a ledger write failure rolls back wallet, receipt, audit and notifications before any event is delivered',async()=>{
 const id=await player(),body=adjustment(),events=[];
 const app={mysql:{async getConnection(){const c=await db.getConnection();return{beginTransaction:()=>c.beginTransaction(),commit:()=>c.commit(),rollback:()=>c.rollback(),release:()=>c.release(),query:(sql,...args)=>{if(sql.startsWith('INSERT INTO notifications'))throw Error('fixture notification failure');return c.query(sql,...args)}}}},broadcastToUser:(...x)=>events.push(x)};
 await assert.rejects(()=>financeAdjustBalance(app,{id:staff.staff.id,kind:'finance'},id,body),/fixture notification failure/);assert.equal(await balance(id),10000);assert.equal(events.length,0);
 for(const table of ['transactions','notifications'])assert.equal(Number((await db.query(`SELECT COUNT(*) n FROM ${table} WHERE user_id=?`,[id]))[0][0].n),0);
 assert.equal((await call('/finance-staff/operations/'+body.operation_id)).found,false);assert.equal((await call(endpoint(id),{body})).new_balance,15000);
});
