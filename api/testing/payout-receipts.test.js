import {readFileSync} from 'node:fs';
import {completeWithdraw} from '../src/services/money.js';
import './guard.js';
import test from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';import jwt from 'jsonwebtoken';
import {getPool} from '../src/lib/db.js';
const db=getPool(),base='http://127.0.0.1:4000/api',users=[],requests=[];let staff,owner;
const png=readFileSync(new URL('../../testing/fixtures/payout-test.png',import.meta.url));
const table=type=>type==='withdraw'?'withdraw_requests':'commission_withdraw_requests';
async function call(path,{body,auth=staff,status=200}={}){const response=await fetch(base+path,{method:body?'POST':'GET',headers:{...(body&&!(body instanceof FormData)?{'Content-Type':'application/json'}:{}),...(auth?.cookie?{Cookie:auth.cookie,'X-Finance-CSRF':auth.csrf}:{}),...(auth?.token?{Authorization:'Bearer '+auth.token}:{})},...(body?{body:body instanceof FormData?body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(12000)});const value=response.headers.get('content-type')?.startsWith('image/')?Buffer.from(await response.arrayBuffer()):await response.json();assert.equal(response.status,status,path+': '+(Buffer.isBuffer(value)?'image':JSON.stringify(value)));return value}
async function fixture(type){const n=randomUUID().slice(0,7),[u]=await db.query("INSERT INTO users(username,phone,password,balance,withdraw_hold,commisionBalance,language) VALUES(?,?,'fixture-only',20000,?,20000,'my')",['pr'+n,'09pr'+n,type==='withdraw'?5000:0]);users.push(u.insertId);const[r]=await db.query(`INSERT INTO ${table(type)}(user_id,amount,method,acc_name,acc_number,status${type==='withdraw'?',hold_state':''}) VALUES(?,5000,'kpay','LOCAL RECEIPT','09123456789','pending'${type==='withdraw'?",'held'":''})`,[u.insertId]);const f={type,id:r.insertId,uid:u.insertId,auth:{token:jwt.sign({user_id:String(u.insertId),auth_version:0},process.env.JWT_SECRET)}};requests.push(f);return f}
async function act(f,action,body={},status=200){const d=await call(`/finance-staff/requests/${f.type}/${f.id}`);return call(`/finance-staff/requests/${f.type}/${f.id}/${action}`,{body:{operation_id:randomUUID(),review_token:d.review_token,risk_checked:true,...body},status})}
async function upload(f,buffer=png,name='receipt.png',status=200){const body=new FormData();body.set('file',new Blob([buffer]),name);return call(`/finance-staff/requests/${f.type}/${f.id}/receipt`,{body,status})}
test.before(async()=>{const response=await fetch(base+'/finance-staff/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:process.env.TEST_FINANCE_STAFF_USERNAME,password:process.env.TEST_FINANCE_STAFF_PASSWORD})});assert.equal(response.status,200);staff={...await response.json(),cookie:response.headers.get('set-cookie').split(';')[0]};const[[a]]=await db.query("SELECT id,session_version FROM admin_users WHERE role='super_admin' AND is_active=1 LIMIT 1");owner={token:jwt.sign({admin_id:a.id,version:Number(a.session_version)},process.env.ADMIN_JWT_SECRET)}});
test.after(async()=>{await db.end()});
for(const type of ['withdraw','commission'])test(`${type}: private image receipt, transfer hold, immutable money and upload retry`,async()=>{
 const f=await fixture(type);await act(f,'claim');await act(f,'verify',{amount:5000});
 await act(f,'complete',{bank_checked:true,transfer_reference:'03127'},400);await upload(f,png,'receipt.png',409);
 await act(f,'report-transfer',{bank_checked:true});await act(f,'cancel',{reason_key:'player_request',bank_checked:true},409);await act(f,'release',{},409);
 await upload(f,Buffer.from('not an image'),'receipt.png',415);await upload(f,png.subarray(0,Math.floor(png.length/2)),'broken.png',415);await upload(f,png,'receipt.exe',415);
 const uploaded=await upload(f),again=await upload(f);assert.equal(uploaded.receipt.id,again.receipt.id);assert(again.duplicate);
 const path=`/withdraw/${type}/${f.id}/receipt`;await call(path,{auth:f.auth,status:404});
 // Transfer confirmation remains valid after the original verification window.
 await db.query('UPDATE finance_withdraw_checks SET verified_at=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 20 MINUTE) WHERE request_type=? AND request_id=?',[type,f.id]);
 await act(f,'complete',{bank_checked:true});const detail=await call(`/finance-staff/requests/${type}/${f.id}`);assert.equal(detail.request.status,'completed');assert(detail.payout_receipt.id);
 const bytes=await call(path,{auth:f.auth});assert(bytes.equals(png));const foreign=await fixture(type);await call(path,{auth:foreign.auth,status:404});await call(path,{auth:{},status:401});
 const history=await call(`/withdraw/${type==='commission'?'commission/':''}history/${f.uid}`,{auth:f.auth});assert(history.history.find(r=>r.id===f.id).has_payout_receipt);
 const[[wallet]]=await db.query('SELECT balance,withdraw_hold,commisionBalance FROM users WHERE user_id=?',[f.uid]);assert.equal(Number(wallet.balance),20000);assert.equal(Number(wallet.withdraw_hold),0);assert.equal(Number(wallet.commisionBalance),type==='commission'?15000:20000);
 const duplicate=await act(f,'complete',{bank_checked:true});assert.equal(duplicate.result,'already_processed');
 const[[count]]=await db.query('SELECT COUNT(*) n FROM notifications WHERE user_id=?',[f.uid]);assert.equal(Number(count.n),1);
 const[[saved]]=await db.query(`SELECT transfer_reference_last5 FROM ${table(type)} WHERE id=?`,[f.id]);assert.equal(saved.transfer_reference_last5,null);
});
test('legacy completion routes cannot bypass receipt requirement',async()=>{const f=await fixture('withdraw');await call('/admin/withdraw/'+f.id+'/approve',{auth:owner,body:{transfer_reference:'03127'},status:400});const[[row]]=await db.query('SELECT status FROM withdraw_requests WHERE id=?',[f.id]);assert.equal(row.status,'pending')});

test('inbox failure rolls back finalization and retains the uploaded receipt for retry',async()=>{
 const f=await fixture('withdraw');await act(f,'claim');await act(f,'verify',{amount:5000});await act(f,'report-transfer',{bank_checked:true});await upload(f);
 const app={mysql:{async getConnection(){const c=await db.getConnection();return new Proxy(c,{get(target,key){if(key==='query')return(sql,...args)=>{if(/^INSERT INTO notifications/i.test(String(sql).trim()))throw Error('Fixture inbox failure');return target.query(sql,...args)};const value=target[key];return typeof value==='function'?value.bind(target):value}})}},log:{error(){}}};
 const[[work]]=await db.query('SELECT holder_hash FROM finance_payout_work WHERE request_type=? AND request_id=?',[f.type,f.id]);
 await assert.rejects(()=>completeWithdraw(app,{id:f.id,actor:'local rollback',workHolder:work.holder_hash,checkClaim:false,requireVerified:false}),/Fixture inbox failure/);
 const[[r]]=await db.query('SELECT status,hold_state FROM withdraw_requests WHERE id=?',[f.id]);assert.equal(r.status,'pending');assert.equal(r.hold_state,'held');const[[u]]=await db.query('SELECT withdraw_hold FROM users WHERE user_id=?',[f.uid]);assert.equal(Number(u.withdraw_hold),5000);assert((await call('/finance-staff/requests/withdraw/'+f.id)).payout_receipt.id);
});

test('only the owner can correct a completed receipt with a current version and audited reason',async()=>{
 const f=await fixture('withdraw');await act(f,'claim');await act(f,'verify',{amount:5000});await act(f,'report-transfer',{bank_checked:true});const first=await upload(f);await act(f,'complete',{bank_checked:true});
 const corrected=Buffer.concat([png,Buffer.from([0])]);await upload(f,corrected,'corrected.png',403);
 const make=version=>{const b=new FormData();b.set('file',new Blob([corrected]),'corrected.png');b.set('note','LOCAL corrected recipient receipt');b.set('expected_version',String(version));return b};
 const path=`/admin/finance/requests/withdraw/${f.id}/receipt`;await call(path,{auth:owner,body:make(0),status:409});const current=await call(path,{auth:owner,body:make(first.receipt.version)});assert.notEqual(current.receipt.id,first.receipt.id);assert.equal(current.receipt.revisions.length,2);
 const latest=await call(`/withdraw/withdraw/${f.id}/receipt`,{auth:f.auth});assert(latest.equals(corrected));const old=await call(path+'?receipt_id='+first.receipt.id,{auth:owner});assert(old.equals(png));
 const[[audit]]=await db.query("SELECT COUNT(*) n FROM admin_audit_log WHERE action='payout_receipt_corrected' AND target_type='withdraw' AND target_id=?",[f.id]);assert.equal(Number(audit.n),1);
});

test('audited owner takeover preserves the original transfer and prevents ordinary reassignment',async()=>{
 const f=await fixture('withdraw');await act(f,'claim');await act(f,'verify',{amount:5000});await act(f,'report-transfer',{bank_checked:true});
 const read=()=>call(`/admin/finance/requests/withdraw/${f.id}`,{auth:owner});let d=await read();const path=`/admin/finance/requests/withdraw/${f.id}/takeover-transfer`;
 await act(f,'takeover-transfer',{reason:'LOCAL takeover',bank_checked:true,expected_version:d.payout_receipt.version},403);
 await call(path,{auth:owner,body:{operation_id:randomUUID(),review_token:d.review_token,reason:'LOCAL missing evidence staff',bank_checked:true,expected_version:0},status:409});
 await call(path,{auth:owner,body:{operation_id:randomUUID(),review_token:d.review_token,reason:'LOCAL missing evidence staff',bank_checked:true,expected_version:d.payout_receipt.version}});d=await read();assert(d.payout_receipt.reported_by.startsWith('finance#'));assert(d.payout_receipt.handled_by.startsWith('admin#'));
 await upload(f,png,'receipt.png',409);const body=new FormData();body.set('file',new Blob([png]),'owner-receipt.png');await call(`/admin/finance/requests/withdraw/${f.id}/receipt`,{auth:owner,body});d=await read();await call(`/admin/finance/requests/withdraw/${f.id}/complete`,{auth:owner,body:{operation_id:randomUUID(),review_token:d.review_token,bank_checked:true,risk_checked:true}});assert.equal((await read()).request.status,'completed');
});
