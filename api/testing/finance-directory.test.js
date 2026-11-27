import './guard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {getPool} from '../src/lib/db.js';
const db=getPool(),base='http://127.0.0.1:4000/api/finance-staff',stamp=randomUUID().replaceAll('-','').slice(0,6),prefix='df'+stamp,users=[],risks=[];
let cookie,staff,before;
async function read(path,status=200,authorized=true){const r=await fetch(base+path,{headers:authorized?{Cookie:cookie}:{},signal:AbortSignal.timeout(10000)}),d=await r.json();assert.equal(r.status,status,path+': '+JSON.stringify(d));return d}
const query=(path,params)=>path+'?'+new URLSearchParams(params);
const ids=r=>r.data.map(v=>Number(v.user_id));
test.before(async()=>{
 const response=await fetch(base+'/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:process.env.TEST_FINANCE_STAFF_USERNAME,password:process.env.TEST_FINANCE_STAFF_PASSWORD})});assert.equal(response.status,200);staff=(await response.json()).staff;cookie=response.headers.get('set-cookie').split(';')[0];
 for(let i=0;i<12;i++){
  const created=i===10?'2026-10-31 17:29:59':i===11?'2026-11-01 17:30:00':i===9?'2026-11-01 17:29:59':'2026-10-31 17:30:00';
  const[r]=await db.query("INSERT INTO users(username,phone,password,balance,is_frozen,account_restricted,role,created_at) VALUES(?,?,'not-a-login-hash',?,?,?,?,?)",[prefix+String(i).padStart(2,'0'),'09'+prefix+i,i*5000,[2,4].includes(i)?'true':'false',[1,4].includes(i)?1:0,i===8?'staff':'user',created]);users.push(r.insertId);
 }
 for(const i of [0,2,5])await db.query("INSERT INTO recharge_requests(user_id,amount,original_amount,method,acc_name,acc_number,transaction_number,status) VALUES(?,5000,5000,'kpay','LOCAL','09000000000',?,'pending')",[users[i],prefix+i]);
 for(const i of [1,5])await db.query("INSERT INTO withdraw_requests(user_id,amount,method,acc_name,acc_number,status) VALUES(?,5000,'kpay','LOCAL','09000000000','pending')",[users[i]]);
 for(const [i,status]of [[3,'pending'],[6,'completed']])await db.query("INSERT INTO commission_withdraw_requests(user_id,amount,method,acc_name,acc_number,status) VALUES(?,5000,'kpay','LOCAL','09000000000',?)",[users[i],status]);
 for(const[i,type,status,reviewer,at]of [[0,'duplicate_transaction_id','open',null,'2026-11-26 01:00:00'],[1,'duplicate_transaction_id','open',null,'2026-10-01 01:00:00'],[2,'shared_ip','open',null,'2026-10-02 01:00:00'],[4,'shared_payment_account','reviewed','finance#'+staff.id,'2026-11-02 01:00:00'],[5,'irregular_request','dismissed','finance#999999','2026-11-03 01:00:00'],[7,null,'open',null,'2026-11-01 01:00:00']]){
  const[r]=await db.query("INSERT INTO fraud_alerts(user_id,event_type,flag,event_key,risk_type,reason,related_refs,review_status,reviewed_by,reviewed_at,created_at) VALUES(?,'other',?,?,?,?,?,?,?,?,?)",[users[i],prefix,randomUUID(),type,prefix+' local fixture','withdraw#987'+stamp+'-'+i,status,reviewer,reviewer?at:null,at]);risks.push(r.insertId);
 }
 await db.query("INSERT INTO player_devices(user_id,device_hash,browser,os,kind,user_agent,first_seen_at,last_seen_at) VALUES(?,?,'Chrome','Android','phone','LOCAL ONLY','2026-11-01 00:00:00','2026-11-26 12:00:00')",[users[1],randomUUID().replaceAll('-','').repeat(2)]);
 before=(await db.query('SELECT user_id,balance,is_frozen,account_restricted FROM users WHERE user_id IN (?) ORDER BY user_id',[users]))[0];
});
test.after(async()=>{try{for(const id of users){for(const table of ['player_devices','fraud_alerts','recharge_requests','withdraw_requests','commission_withdraw_requests'])await db.query('DELETE FROM '+table+' WHERE user_id=?',[id]);await db.query('DELETE FROM users WHERE user_id=?',[id])}}finally{await db.end()}});

test('player combinations, exact totals and pagination filter before slicing',async()=>{
 const params={q:prefix,limit:3,sort:'balance_high'},one=await read(query('/users',params)),two=await read(query('/users',{...params,page:2}));assert.equal(one.total,11);assert.equal(one.total_pages,4);assert.equal(ids(one)[0],users[11]);assert(!ids(one).some(id=>ids(two).includes(id)));
 for(const[extra,expected]of [[{account_state:'restricted'},[users[4],users[1]]],[{account_state:'frozen'},[users[4],users[2]]],[{pending_type:'deposit'},[users[5],users[2],users[0]]],[{pending_type:'none'},[users[11],users[10],users[9],users[7],users[6],users[4]]],[{pending_type:'withdraw',alert_state:'open'},[users[1]]],[{alert_state:'none',balance_min:15000,balance_max:30000},[users[6],users[5],users[4],users[3]]]]){const d=await read(query('/users',{q:prefix,sort:'balance_high',...extra}));assert.deepEqual(ids(d),expected);assert.equal(d.total,expected.length)}
 const normal=await read(query('/users',{q:prefix,account_state:'normal'}));assert(!ids(normal).some(id=>[users[1],users[2],users[4],users[8]].includes(id)));
 for(const row of one.data)for(const key of ['password','auth_version','user_agent','ip_address'])assert(!(key in row));
});
test('inclusive Myanmar registration dates, zero balance and last-use sorting',async()=>{
 const d=await read(query('/users',{q:prefix,from:'2026-11-01',to:'2026-11-01'}));assert(ids(d).includes(users[0]));assert(ids(d).includes(users[9]));assert(!ids(d).includes(users[10]));assert(!ids(d).includes(users[11]));
 const active=await read(query('/users',{q:prefix,sort:'last_active'}));assert.equal(ids(active)[0],users[1]);assert.equal(active.data[0].pending_withdrawals,1);
 const zero=await read(query('/users',{q:prefix,balance_min:0,balance_max:0}));assert.deepEqual(ids(zero),[users[0]]);
});
test('open alerts include old records by default with stable filtered pages and reference search',async()=>{
 const first=await read(query('/alerts',{q:stamp,limit:2})),second=await read(query('/alerts',{q:stamp,limit:2,page:2}));assert.equal(first.total,4);assert.deepEqual(first.data.map(r=>r.id),[risks[1],risks[2]]);assert.equal(new Set([...first.data,...second.data].map(r=>r.id)).size,4);
 const dup=await read(query('/alerts',{q:stamp,risk_type:'duplicate_transaction_id',sort:'newest'}));assert.deepEqual(dup.data.map(r=>r.id),[risks[0],risks[1]]);
 assert.deepEqual((await read(query('/alerts',{q:stamp,risk_type:'other'}))).data.map(r=>r.id),[risks[5]]);
 assert.deepEqual((await read(query('/alerts',{q:'987'+stamp+'-0'}))).data.map(r=>r.id),[risks[0]]);
});
test('reviewer and discovered dates use the authenticated actor and safe reviewer options',async()=>{
 const mine=await read(query('/alerts',{q:stamp,status:'reviewed',reviewer:'mine'}));assert.deepEqual(mine.data.map(r=>r.id),[risks[3]]);
 const other=await read(query('/alerts',{q:stamp,status:'all',reviewer:'actor:finance#999999'}));assert.deepEqual(other.data.map(r=>r.id),[risks[4]]);
 const dated=await read(query('/alerts',{q:stamp,from:'2026-11-26',to:'2026-11-26'}));assert.deepEqual(dated.data.map(r=>r.id),[risks[0]]);
 const options=await read('/directory-options');assert(options.reviewers.some(r=>r.value==='actor:finance#'+staff.id));for(const r of options.reviewers)assert.deepEqual(Object.keys(r).sort(),['label','value']);
});

test('quick pending and open-warning categories return exact players without counting reviewed or duplicate alerts',async()=>{
 for(const[extra,expected]of [[{pending_type:'any'},[users[5],users[3],users[2],users[1],users[0]]],[{pending_type:'commission'},[users[3]]],[{alert_state:'open'},[users[7],users[2],users[1],users[0]]],[{risk_type:'duplicate_transaction_id'},[users[1],users[0]]],[{risk_type:'shared_payment_account'},[]],[{risk_type:'other'},[users[7]]],[{risk_type:'duplicate_transaction_id',account_state:'restricted'},[users[1]]],[{risk_type:'shared_ip',pending_type:'any'},[users[2]]]]){
  const d=await read(query('/users',{q:prefix,sort:'balance_high',...extra}));assert.deepEqual(ids(d),expected);assert.equal(d.total,expected.length);
 }
 const[r]=await db.query("INSERT INTO fraud_alerts(user_id,event_type,flag,event_key,risk_type,reason,review_status) VALUES(?,'other',?,?,'duplicate_transaction_id','second open alert','open')",[users[0],prefix,randomUUID()]);
 try{const params={q:prefix,risk_type:'duplicate_transaction_id',limit:1,sort:'balance_high'},first=await read(query('/users',params)),next=await read(query('/users',{...params,page:2}));assert.equal(first.total,2);assert.equal(first.total_pages,2);assert.deepEqual(ids(first),[users[1]]);assert.deepEqual(ids(next),[users[0]])}finally{await db.query('DELETE FROM fraud_alerts WHERE id=?',[r.insertId])}
 for(const extra of [{risk_type:'unknown'},{risk_type:'shared_ip',alert_state:'none'}])await read(query('/users',extra),400);
});

test('invalid filters are rejected, search cannot widen SQL, reads preserve financial and review state',async()=>{
 for(const[path,params]of [['/users',{sort:'balance DESC'}],['/users',{balance_min:'1.2'}],['/users',{balance_max:'1e9'}],['/users',{from:'2026-11-27',to:'2026-11-26'}],['/alerts',{from:'2026-02-30'}],['/alerts',{risk_type:'unknown'}],['/alerts',{reviewer:'finance#1'}]])await read(query(path,params),400);
 for(const path of ['/users','/alerts'])assert.equal((await read(query(path,{q:prefix+"%' OR 1=1 --"}))).total,0);
 assert.deepEqual((await db.query('SELECT user_id,balance,is_frozen,account_restricted FROM users WHERE user_id IN (?) ORDER BY user_id',[users]))[0],before);
 const[r]=await db.query('SELECT review_status FROM fraud_alerts WHERE id IN (?) ORDER BY id',[risks]);assert.deepEqual(r.map(v=>v.review_status),['open','open','open','reviewed','dismissed','open']);await read('/directory-options',401,false);
});
