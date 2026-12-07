import './guard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {getPool} from '../src/lib/db.js';

const db=getPool(),base='http://127.0.0.1:4000/api/finance-staff',phone=randomUUID();
let session;
async function call(path,body,status=200){
 const r=await fetch(base+path,{method:body?'POST':'GET',headers:{Cookie:session.cookie,'X-Finance-CSRF':session.csrf,'X-Finance-Work':phone,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(12000)});
 const data=await r.json();assert.equal(r.status,status,path+': '+JSON.stringify(data));return data;
}
test.before(async()=>{
 const r=await fetch(base+'/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:process.env.TEST_FINANCE_STAFF_USERNAME,password:process.env.TEST_FINANCE_STAFF_PASSWORD})});assert.equal(r.status,200);session={...await r.json(),cookie:r.headers.get('set-cookie').split(';')[0]};
});
test.after(()=>db.end());
for(const type of ['deposit','withdraw','commission'])test(type+': restriction after request preparation still permits cancellation once, without releasing review',async()=>{
 const stamp=randomUUID().slice(0,7),table={deposit:'recharge_requests',withdraw:'withdraw_requests',commission:'commission_withdraw_requests'}[type];let uid,id;
 try{
  const[u]=await db.query("INSERT INTO users(username,phone,password,balance,withdraw_hold,commisionBalance,language) VALUES(?,?,'LOCAL FIXTURE ONLY',20000,?,25000,'my')",['rc'+stamp,'09rc'+stamp,type==='withdraw'?5000:0]);uid=u.insertId;
  const[r]=await db.query(`INSERT INTO ${table}(user_id,amount,method,acc_name,acc_number,status${type==='deposit'?',original_amount,transaction_number':type==='withdraw'?',hold_state':''}) VALUES(?,5000,'kpay','LOCAL ONLY','09000000000','pending'${type==='deposit'?',5000,?':type==='withdraw'?",'held'":''})`,type==='deposit'?[uid,stamp]:[uid]);id=r.insertId;
  const path=`/requests/${type}/${id}`;
  if(type!=='deposit'){const d=await call(path);await call(path+'/prepare',{operation_id:randomUUID(),review_token:d.review_token,risk_checked:true})}
  await call(`/users/${uid}/restrict`,{operation_id:randomUUID(),reason:'LOCAL review after pending request'});
  let detail=await call(path);assert.equal(detail.request.account_restricted,true);assert.equal(detail.request.can_release_account_review,true);
  const body={operation_id:randomUUID(),review_token:detail.review_token,reason_key:'player_request',bank_checked:true};
  const results=await Promise.all([call(path+'/cancel',body),call(path+'/cancel',body)]);assert(results.every(r=>['cancelled','already_processed'].includes(r.result)));
  detail=await call(path);assert.equal(detail.request.status,'cancelled');
  const profile=(await call('/users/'+uid)).user;assert.equal(profile.account_restricted,true);assert.equal(profile.balance,type==='withdraw'?25000:20000);assert.equal(profile.withdraw_hold,0);
  const[[wallet]]=await db.query('SELECT commisionBalance FROM users WHERE user_id=?',[uid]);assert.equal(Number(wallet.commisionBalance),25000);
  const[[notices]]=await db.query('SELECT COUNT(*) n FROM notifications WHERE user_id=?',[uid]);assert.equal(Number(notices.n),1);
  const release={operation_id:randomUUID(),expected_version:Number(profile.account_review_version),reason:'LOCAL reconciled after rejection'};
  await call(`/users/${uid}/unrestrict`,release);const replay=await call(`/users/${uid}/unrestrict`,release);assert.equal(replay.duplicate,true);assert.equal((await call('/users/'+uid)).user.account_restricted,false);
 }finally{
  if(id){for(const t of ['finance_request_holds','finance_payout_work','finance_withdraw_checks','request_audit'])await db.query(`DELETE FROM ${t} WHERE request_type=? AND request_id=?`,[type,id]);await db.query(`DELETE FROM ${table} WHERE id=?`,[id]);await db.query('DELETE FROM finance_audit WHERE target_type=? AND target_id=?',[type,id]);await db.query('DELETE FROM finance_operations WHERE target_type=? AND target_id=?',[type,id]);}
  if(uid){await db.query("DELETE FROM finance_audit WHERE target_type='user' AND target_id=?",[uid]);await db.query("DELETE FROM finance_operations WHERE target_type='user' AND target_id=?",[uid]);for(const t of ['finance_user_notes','notifications','withdrawal_wallets','users'])await db.query(`DELETE FROM ${t} WHERE user_id=?`,[uid]);}
 }
});
