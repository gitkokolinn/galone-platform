import './guard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {fingerprint} from '../src/services/financeData.js';
import {createHash,randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import jwt from 'jsonwebtoken';
import {getPool} from '../src/lib/db.js';
const db=getPool(),base='http://127.0.0.1:4000/api',png=readFileSync(new URL('../../testing/fixtures/payout-test.png',import.meta.url));
let login,owner;const phoneA=randomUUID(),phoneB=randomUUID();
async function call(path,{body,phone=phoneA,auth=login,status=200}={}){
 const response=await fetch(base+path,{method:body?'POST':'GET',headers:{...(auth?.cookie?{Cookie:auth.cookie,'X-Finance-CSRF':auth.csrf}:{}),...(auth?.token?{Authorization:'Bearer '+auth.token}:{}),'X-Finance-Work':phone,...(body&&!(body instanceof FormData)?{'Content-Type':'application/json'}:{})},...(body?{body:body instanceof FormData?body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)});
 const data=await response.json();if(status!==null)assert.equal(response.status,status,path+': '+JSON.stringify(data));return{status:response.status,data};
}
const path=f=>`/finance-staff/requests/${f.type}/${f.id}`;
async function fixture(type,amount=5000){const n=randomUUID().slice(0,8),[u]=await db.query("INSERT INTO users(username,phone,password,balance,withdraw_hold,commisionBalance,language) VALUES(?,?,'LOCAL ONLY',20000,?,1000000,'my')",['pw'+n,'09pw'+n,type==='withdraw'?amount:0]);const[r]=await db.query(`INSERT INTO ${type==='withdraw'?'withdraw_requests':'commission_withdraw_requests'}(user_id,amount,method,acc_name,acc_number,status${type==='withdraw'?',hold_state':''}) VALUES(?,?,'kpay','LOCAL ONLY','09123456789','pending'${type==='withdraw'?",'held'":''})`,[u.insertId,amount]);return{type,id:r.insertId,uid:u.insertId,amount}}
async function act(f,kind,phone=phoneA,body={},status=200){const d=(await call(path(f),{phone})).data;return call(path(f)+'/'+kind,{phone,body:{operation_id:randomUUID(),review_token:d.review_token,risk_checked:true,...body},status})}
function image(){const b=new FormData();b.set('file',new Blob([png]),'LOCAL-receipt.png');return b}
test.before(async()=>{const r=await fetch(base+'/finance-staff/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:process.env.TEST_FINANCE_STAFF_USERNAME,password:process.env.TEST_FINANCE_STAFF_PASSWORD})});assert.equal(r.status,200);login={...await r.json(),cookie:r.headers.get('set-cookie').split(';')[0]};const[[a]]=await db.query("SELECT id,session_version FROM admin_users WHERE role='super_admin' AND is_active=1 LIMIT 1");owner={token:jwt.sign({admin_id:a.id,version:Number(a.session_version)},process.env.ADMIN_JWT_SECRET)}});
test.after(()=>db.end());
for(const type of ['withdraw','commission'])test(`${type}: two phones sharing one authenticated account never acquire the same payment`,async()=>{
 const f=await fixture(type),d=(await call(path(f))).data;
 const attempts=await Promise.all([phoneA,phoneB].map(phone=>call(path(f)+'/prepare',{phone,body:{operation_id:randomUUID(),review_token:d.review_token,risk_checked:true},status:null})));
 assert.deepEqual(attempts.map(x=>x.status).sort(),[200,409]);const winner=attempts[0].status===200?phoneA:phoneB,loser=winner===phoneA?phoneB:phoneA;
 assert.equal((await call(path(f),{phone:winner})).data.payout_work.mine,true);assert.equal((await call(path(f),{phone:loser})).data.payout_work.mine,false);
 for(const action of ['prepare','claim','verify','report-transfer','complete','release','hold','cancel'])await act(f,action,loser,{amount:5000,bank_checked:true,reason:'LOCAL cannot steal',reason_key:'player_request'},409);
 await db.query('UPDATE finance_payout_work SET started_at=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 2 DAY) WHERE request_type=? AND request_id=?',[type,f.id]);await act(f,'prepare',loser,{},409);
 await act(f,'report-transfer',winner,{bank_checked:true});await call(path(f)+'/receipt',{phone:loser,body:image(),status:409});await call(path(f)+'/receipt',{phone:winner,body:image()});
 await act(f,'release',winner,{bank_checked:true},409);await act(f,'cancel',winner,{reason_key:'player_request',bank_checked:true},409);
 await db.query('UPDATE finance_withdraw_checks SET verified_at=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 DAY) WHERE request_type=? AND request_id=?',[type,f.id]);
 await act(f,'complete',winner,{bank_checked:true});await act(f,'complete',winner,{bank_checked:true});
 const[[u]]=await db.query('SELECT withdraw_hold,commisionBalance FROM users WHERE user_id=?',[f.uid]);assert.equal(Number(u.withdraw_hold),0);assert.equal(Number(u.commisionBalance),type==='commission'?995000:1000000);
 const[[n]]=await db.query('SELECT COUNT(*) n FROM notifications WHERE user_id=?',[f.uid]);assert.equal(Number(n.n),1);
});
test('claim release requires the original phone and explicit confirmation that no money was sent',async()=>{
 const f=await fixture('withdraw');await act(f,'prepare');await act(f,'release',phoneA,{},400);await act(f,'release',phoneA,{bank_checked:true});await act(f,'prepare',phoneB);assert.equal((await call(path(f),{phone:phoneA})).data.payout_work.mine,false);
});
test('legacy completion and owner recovery cannot silently release a potentially sent payment',async()=>{
 const f=await fixture('withdraw');await act(f,'prepare');await call('/admin/withdraw/'+f.id+'/approve',{auth:owner,body:{},status:409});
 let d=(await call('/admin/finance/requests/withdraw/'+f.id,{auth:owner,phone:phoneB})).data;
 const recover=body=>call('/admin/finance/requests/withdraw/'+f.id+'/recover-work',{auth:owner,phone:phoneB,body:{operation_id:randomUUID(),review_token:d.review_token,bank_checked:true,expected_work_version:d.payout_work.version,reason:'LOCAL bank checked transfer already sent',...body}});
 await recover({decision:'sent'});d=(await call('/admin/finance/requests/withdraw/'+f.id,{auth:owner,phone:phoneB})).data;assert(d.payout_work.mine);assert(d.payout_receipt.reported);assert(d.payout_receipt.reported_by.startsWith('finance#'));
 await act(f,'prepare',phoneA,{},409);await call('/admin/finance/requests/withdraw/'+f.id+'/recover-work',{auth:owner,phone:phoneB,body:{operation_id:randomUUID(),review_token:d.review_token,bank_checked:true,decision:'not_sent',expected_work_version:d.payout_work.version,reason:'LOCAL cannot erase recorded transfer'},status:409});
});
test('large payouts still require the exact typed amount and preparation retries replay once',async()=>{
 const f=await fixture('withdraw',500000);await act(f,'prepare',phoneA,{},400);const d=(await call(path(f))).data,body={operation_id:randomUUID(),review_token:d.review_token,amount:500000,risk_checked:true};await call(path(f)+'/prepare',{body});assert((await call(path(f)+'/prepare',{body})).data.duplicate);
 const[[n]]=await db.query('SELECT COUNT(*) n FROM finance_payout_work WHERE request_type=? AND request_id=?',[f.type,f.id]);assert.equal(Number(n.n),1);
});
test('the paying phone can record an actual transfer after verification ages or a new account restriction arrives',async()=>{
 const f=await fixture('withdraw');await act(f,'prepare');await db.query('UPDATE finance_withdraw_checks SET verified_at=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 DAY) WHERE request_type=? AND request_id=?',[f.type,f.id]);
 await db.query('UPDATE users SET account_restricted=1 WHERE user_id=?',[f.uid]);await act(f,'report-transfer',phoneA,{bank_checked:true});assert((await call(path(f))).data.payout_receipt.reported);
 await act(f,'prepare',phoneB,{},409);await call(path(f)+'/receipt',{body:image()});await act(f,'complete',phoneA,{bank_checked:true},409);
});
test('older loaded dashboards sharing a username remain isolated by their separate login sessions',async()=>{
 const f=await fixture('withdraw');await act(f,'claim','');const response=await fetch(base+'/finance-staff/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:process.env.TEST_FINANCE_STAFF_USERNAME,password:process.env.TEST_FINANCE_STAFF_PASSWORD})});assert.equal(response.status,200);const other={...await response.json(),cookie:response.headers.get('set-cookie').split(';')[0]};
 const d=(await call(path(f),{auth:other,phone:''})).data;assert.equal(d.payout_work.mine,false);
 await call(path(f)+'/claim',{auth:other,phone:'',body:{operation_id:randomUUID(),review_token:d.review_token},status:409});
 await call(path(f)+'/release',{auth:other,phone:'',body:{operation_id:randomUUID(),review_token:d.review_token,bank_checked:true},status:409});
});
test('previously claimed payouts without phone ownership never reopen for payment without an owner bank decision',async()=>{
 for(const decision of ['sent','not_sent']){
  const f=await fixture('withdraw');await db.query('UPDATE withdraw_requests SET claimed_by=? WHERE id=?',[login.staff.actor,f.id]);const d=(await call(path(f))).data;assert(d.payout_work.legacy);assert.equal(d.payout_work.mine,false);assert.equal(d.payout_work.version,0);
  for(const kind of ['prepare','verify','report-transfer','release','hold','cancel'])await act(f,kind,phoneA,{amount:5000,bank_checked:true,reason:'LOCAL old request must be reviewed',reason_key:'player_request'},409);
  const p='/admin/finance/requests/withdraw/'+f.id,read=(await call(p,{auth:owner,phone:phoneB})).data;await call(p+'/recover-work',{auth:owner,phone:phoneB,body:{operation_id:randomUUID(),review_token:read.review_token,expected_work_version:0,decision,bank_checked:true,reason:'LOCAL legacy bank statement verified'}});
  const after=(await call(p,{auth:owner,phone:phoneB})).data;
  if(decision==='sent'){assert(after.payout_work.mine);assert(after.payout_receipt.reported);assert.equal(after.payout_receipt.reported_by,login.staff.actor);await act(f,'prepare',phoneA,{},409)}else{assert.equal(after.payout_work,null);assert.equal(after.request.claimed_by,null);await act(f,'prepare',phoneA)}
 }
});

test('receiver verification strengthens deposits without invalidating existing payout work fingerprints',()=>{
 const row={id:123,user_id:456,amount:'5000.00',method:'kpay',acc_name:'LOCAL TEST',acc_number:'09000000000',transaction_number:null,pending_edit_amount:null};
 for(const type of ['withdraw','commission']){
  const legacy=createHash('sha256').update(JSON.stringify([type,String(row.id),String(row.user_id),String(row.amount),row.method,row.acc_name,row.acc_number,null,null])).digest('hex');
  assert.equal(fingerprint(type,row),legacy,'an existing paying phone or transfer receipt must remain valid after deployment');
 }
 assert.notEqual(fingerprint('deposit',{...row,recipient_phone:'09111111111'}),fingerprint('deposit',{...row,recipient_phone:'09222222222'}));
});
