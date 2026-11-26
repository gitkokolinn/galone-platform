import './guard.js';
import test from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';import {getPool} from '../src/lib/db.js';
import {riskRows} from '../src/services/financeData.js';
const db=getPool(),base='http://127.0.0.1:4000/api/finance-staff',users=[],requests=[],auditIds=[];let staff;
async function call(path,{method='GET',body,status=200}={}){const r=await fetch(base+path,{method,headers:{Cookie:staff.cookie,'X-Finance-CSRF':staff.csrf,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})}),data=await r.json();assert.equal(r.status,status,path+': '+JSON.stringify(data));return data}
async function person(restricted=0){const tag=randomUUID().slice(0,7),[r]=await db.query("INSERT INTO users(username,phone,password,balance,commisionBalance,account_restricted) VALUES(?,?,'not-a-login-hash',25000,30000,?)",['fr'+tag,'09fr'+tag,restricted]);users.push(r.insertId);return r.insertId}
async function request(type,user){const table={deposit:'recharge_requests',withdraw:'withdraw_requests',commission:'commission_withdraw_requests'}[type],[r]=await db.query(`INSERT INTO ${table}(user_id,amount,method,acc_name,acc_number,status${type==='deposit'?',transaction_number':''}) VALUES(?,5000,'kpay','LOCAL ONLY','09000000000','pending'${type==='deposit'?',?':''})`,[user,...(type==='deposit'?[randomUUID()]:[])]);requests.push({type,id:r.insertId});return r.insertId}
async function act(type,id,action,body={}){const d=await call(`/requests/${type}/${id}`);return call(`/requests/${type}/${id}/${action}`,{method:'POST',body:{operation_id:randomUUID(),review_token:d.review_token,...body}})}
test.before(async()=>{const r=await fetch(base+'/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:process.env.TEST_FINANCE_STAFF_USERNAME,password:process.env.TEST_FINANCE_STAFF_PASSWORD})});assert.equal(r.status,200);staff={...(await r.json()),cookie:r.headers.get('set-cookie').split(';')[0]}});
test.after(async()=>{try{for(const id of auditIds)await db.query('DELETE FROM finance_audit WHERE id=?',[id]);for(const {type,id}of requests){for(const table of ['finance_request_holds','finance_withdraw_checks','finance_transfer_receipts'])await db.query(`DELETE FROM ${table} WHERE request_type=? AND request_id=?`,[type,id]);await db.query('DELETE FROM request_audit WHERE request_type=? AND request_id=?',[type,id]);await db.query('DELETE FROM finance_audit WHERE target_type=? AND target_id=?',[type,id]);await db.query('DELETE FROM finance_operations WHERE target_type=? AND target_id=?',[type,id]);}for(const uid of users){await db.query("DELETE FROM finance_audit WHERE target_type='user' AND target_id=?",[uid]);for(const table of ['fraud_alerts','recharge_requests','withdraw_requests','commission_withdraw_requests'])await db.query(`DELETE FROM ${table} WHERE user_id=?`,[uid]);await db.query('DELETE FROM users WHERE user_id=?',[uid])}}finally{await db.end()}});
test('all open risks remain reviewable behind more than thirty newer resolved alerts',async()=>{
 const user=await person(),id=await request('withdraw',user);
 const[old]=await db.query("INSERT INTO fraud_alerts(user_id,event_type,flag,event_key,risk_type,review_status,created_at) VALUES(?,'other','LOCAL OPEN',?,'shared_ip','open',DATE_SUB(UTC_TIMESTAMP(),INTERVAL 2 DAY))",[user,randomUUID()]);
 for(let i=0;i<35;i++)await db.query("INSERT INTO fraud_alerts(user_id,event_type,flag,event_key,risk_type,review_status) VALUES(?,'other','LOCAL RESOLVED',?,'shared_ip','reviewed')",[user,randomUUID()]);
 const d=await call('/requests/withdraw/'+id),profile=await call('/users/'+user);for(const data of [d,profile]){assert.equal(data.risks.length,31);assert.equal(data.risks[0].id,old.insertId);assert.equal(data.risks.filter(r=>r.review_status==='open').length,1)}
 await act('withdraw',id,'claim');await act('withdraw',id,'verify',{amount:5000,risk_checked:true});assert((await call('/requests/withdraw/'+id)).verification.current);
});

test('a concurrent review cannot return the same risk as both open and resolved',async()=>{
 const user=await person(),[risk]=await db.query("INSERT INTO fraud_alerts(user_id,event_type,flag,event_key,risk_type,review_status) VALUES(?,'other','LOCAL CONCURRENT REVIEW',?,'shared_ip','open')",[user,randomUUID()]);
 let queue=Promise.resolve(),changed=false;
 const concurrent={query:(...args)=>{
  const read=queue.then(async()=>{const result=await db.query(...args);if(!changed){changed=true;await db.query("UPDATE fraud_alerts SET review_status='reviewed' WHERE id=?",[risk.insertId])}return result});
  queue=read.catch(()=>{});return read;
 }};
 const before=await riskRows(concurrent,user);
 assert.equal(before.length,1);assert.equal(before[0].id,risk.insertId);assert.equal(before[0].review_status,'open');
 const after=await riskRows(db,user);
 assert.equal(after.length,1);assert.equal(after[0].id,risk.insertId);assert.equal(after[0].review_status,'reviewed');
});

test('audit text search excludes zero-target noise and finds each typed player by name or phone',async()=>{
 const user=await person(),[[u]]=await db.query('SELECT username,phone FROM users WHERE user_id=?',[user]);
 const entries=[['user',user]];for(const type of ['deposit','withdraw','commission'])entries.push([type,await request(type,user)]);
 const[risk]=await db.query("INSERT INTO fraud_alerts(user_id,event_type,flag,event_key,review_status) VALUES(?,'other','LOCAL',?,'open')",[user,randomUUID()]);entries.push(['risk',risk.insertId]);entries.push(['deposit',0]);
 for(const[type,id]of entries){const[r]=await db.query("INSERT INTO finance_audit(staff_id,action,target_type,target_id,detail) VALUES(?,'export',?,?,?)",[staff.staff.id,type,id,JSON.stringify({reason:'LOCAL '+randomUUID()})]);auditIds.push(r.insertId)}
 assert.equal((await call('/audit?q='+encodeURIComponent('NO_MATCH_'+randomUUID()))).total,0);
 for(const text of [u.username,u.phone]){const d=await call('/audit?limit=100&q='+encodeURIComponent(text));assert.equal(d.total,5);assert(d.data.every(r=>Number(r.target_id)>0));assert.deepEqual(new Set(d.data.map(r=>r.target_type)),new Set(['user','deposit','withdraw','commission','risk']))}
 assert.equal((await call('/audit?q='+encodeURIComponent("%' OR 1=1 --"))).total,0);
});

test('needs-review list and CSV include restricted accounts and pending deposit edits',async()=>{
 const user=await person(1),today=new Date(Date.now()+390*60000).toISOString().slice(0,10);
 for(const type of ['deposit','withdraw','commission']){const id=await request(type,user),d=await call(`/requests/${type}?alerts=true&status=pending&user_id=${user}`);assert.equal(d.total,1);assert.equal(d.data[0].id,id);assert.equal(d.data[0].account_restricted,true)}
 const csv=await fetch(base+`/export/deposit?alerts=true&status=pending&user_id=${user}&from=${today}&to=${today}`,{headers:{Cookie:staff.cookie}});assert.equal(csv.status,200);assert((await csv.text()).includes('LOCAL ONLY'));
 const edited=await person(),id=await request('deposit',edited);await db.query('UPDATE recharge_requests SET pending_edit_amount=6000 WHERE id=?',[id]);assert.equal((await call(`/requests/deposit?alerts=true&user_id=${edited}`)).total,1);
});

test('player pending filters count commissions and no-pending excludes every request category',async()=>{
 const user=await person(),id=await request('commission',user),[[u]]=await db.query('SELECT username FROM users WHERE user_id=?',[user]),query='q='+encodeURIComponent(u.username);
 assert.equal((await call('/users?pending_type=none&'+query)).total,0);const d=await call('/users?pending_type=commission&'+query);assert.equal(d.total,1);assert.equal(d.data[0].pending_commissions,1);assert.equal(d.data[0].pending_deposits,0);assert.equal(d.data[0].pending_withdrawals,0);
 await db.query("UPDATE commission_withdraw_requests SET status='declined' WHERE id=?",[id]);assert.equal((await call('/users?pending_type=commission&'+query)).total,0);const none=await call('/users?pending_type=none&'+query);assert.equal(none.total,1);assert.equal(none.data[0].pending_commissions,0);
});
