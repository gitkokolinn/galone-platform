import {rawLocalFetch} from './guard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import {getPool} from '../src/lib/db.js';
import {fixtureHints,fixtureCookie,fixtureProof,fixtureDevice} from './welcome-fixture.js';
import {welcomeIdentity,welcomeLimit,challengeAnswerHash} from '../src/services/welcomeProtection.js';
const db=getPool(),base='http://127.0.0.1:4000/api';let serial=0;
const run=crypto.randomBytes(2).toString('hex');
const network=()=>`2001:db8:${run}::${(++serial).toString(16)}`;
const browser=(ip=network(),hints=fixtureHints,ua='Mozilla/5.0 (Linux; Android 14) Chrome/131 Mobile')=>({ip,hints,ua,cookie:fixtureCookie()});
async function call(path,{context=browser(),body,token,status=200}={}){
 const r=await rawLocalFetch(base+path,{method:body?'POST':'GET',headers:{Cookie:context.cookie,'User-Agent':context.ua,'X-Forwarded-For':context.ip,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(12000)});
 const data=await r.json();assert.equal(r.status,status,path+' '+JSON.stringify(data));return{data,response:r};
}
function account(){return{username:'wg'+crypto.randomBytes(4).toString('hex'),phone:'09'+String(Date.now()).slice(-8)+String(serial++),password:'WelcomeGuard2026#Local',language:'my'}}
async function register(context=browser(),{solve=true}={}){
 const values=account(),proof=solve?(await fixtureProof(db,context.cookie,'register')).proof:undefined;
 const{data}=await call('/auth/register',{context,body:{...values,client_signals:context.hints,guard_proof:proof}});
 const[[bonus]]=await db.query("SELECT id FROM bonuses WHERE user_id=? AND bonus_type='register'",[data.user_id]);return{...data,id:Number(data.user_id),bonus:bonus.id,context,values};
}
async function claim(u,{context=u.context,solve=true,status=200}={}){
 const proof=solve?(await fixtureProof(db,context.cookie,'claim:'+u.id+':'+u.bonus)).proof:undefined;
 return call('/bonus/claim/'+u.bonus,{context,token:u.token,status,body:{client_signals:context.hints,guard_proof:proof}});
}
test.after(()=>db.end());

test('normal signup and welcome claim stay automatic without CAPTCHA or admin',async()=>{
 const c=browser(),check=await call('/auth/welcome-check',{context:c,body:{client_signals:c.hints}});assert.equal(check.data.required,false);
 const u=await register(c,{solve:false});assert.equal((await claim(u,{solve:false})).data.new_balance,2000);
 const[[row]]=await db.query('SELECT status FROM welcome_guard_awards WHERE user_id=?',[u.id]);assert.equal(row.status,'claimed');
 const checked=await call('/bonus/protection/'+u.bonus,{context:c,token:u.token,body:{client_signals:c.hints}});assert.equal(checked.data.required,false);assert.equal(checked.data.already_claimed,true);
});
test('fresh private context and a different browser on the same phone trigger step-up, never a hardware-identity ban',async()=>{
 const ip=network(),first=await register(browser(ip));await claim(first);
 for(const ua of ['Mozilla/5.0 (Linux; Android 14) Chrome/131 Mobile','Mozilla/5.0 (Linux; Android 14) Firefox/133 Mobile']){
  const c=browser(ip,fixtureHints,ua),check=await call('/auth/welcome-check',{context:c,body:{client_signals:c.hints}});
  assert.equal(check.data.required,true);assert.match(check.data.challenge.image,/^data:image\/png;base64,/);assert(!('answer'in check.data.challenge));
  const values=account();await call('/auth/register',{context:c,body:{...values,client_signals:c.hints},status:428});
  const[[count]]=await db.query('SELECT COUNT(*) n FROM users WHERE phone=?',[values.phone]);assert.equal(Number(count.n),0);
  const u=await register(c);await claim(u,{solve:false,status:428});await claim(u);
  const[[user]]=await db.query('SELECT balance,access_ban,is_frozen FROM users WHERE user_id=?',[u.id]);assert.equal(Number(user.balance),2000);assert.equal(user.access_ban,null);assert(['false',0,false].includes(user.is_frozen));
 }
});
test('real people on shared Wi-Fi, including identical phone hints, remain eligible after self-service CAPTCHA',async()=>{
 const ip=network();const people=[];
 for(let i=0;i<5;i++){
  const c=browser(ip,i<3?fixtureHints:{...fixtureHints,width:430,height:932,platform:'iOS'});
  const u=await register(c);await claim(u);people.push(u.id);
 }
 const[rows]=await db.query('SELECT user_id,balance,access_ban FROM users WHERE user_id IN (?)',[people]);assert.equal(rows.length,5);assert(rows.every(r=>Number(r.balance)===2000&&r.access_ban===null));
 const[[approvals]]=await db.query('SELECT COUNT(*) n FROM registration_approval_requests WHERE consumed_user_id IN (?)',[people]);assert.equal(Number(approvals.n),0,'no admin work for shared-network people');
});
test('omitted and malformed hints require CAPTCHA and cannot remove the signup check',async()=>{
 for(const hints of [undefined,{platform:'Android',width:'fake',height:900},{platform:'Android',width:390,height:800,touch:5,zone:{bad:true}}]){
  const c=browser(network(),hints),values=account();
  await call('/auth/register',{context:c,body:{...values,client_signals:hints},status:428});
  const check=await call('/auth/welcome-check',{context:c,body:{client_signals:hints}});assert.equal(check.data.required,true);
 }
});
test('CAPTCHA verifies localized digits, rejects wrong answers, expires and binds its browser',async()=>{
 const c=browser(),challenge=await fixtureProof(db,c.cookie,'register',{solved:false});
 await call('/auth/welcome-challenge',{context:browser(),body:{id:challenge.id,answer:challenge.answer},status:400});
 await call('/auth/welcome-challenge',{context:c,body:{id:challenge.id,answer:'00000'},status:400});
 const digits=challenge.answer.replace(/\d/g,n=>String.fromCodePoint(0x1040+Number(n)));
 const solved=await call('/auth/welcome-challenge',{context:c,body:{id:challenge.id,answer:digits}});assert.match(solved.data.proof,/^[a-f0-9]{48}\.[a-f0-9]{64}$/);
 await call('/auth/welcome-challenge',{context:c,body:{id:challenge.id,answer:challenge.answer},status:400});
 const expired=await fixtureProof(db,c.cookie,'register',{solved:false,expires:Date.now()-1000});await call('/auth/welcome-challenge',{context:c,body:{id:expired.id,answer:expired.answer},status:400});
 const locked=await fixtureProof(db,c.cookie,'register',{solved:false});for(let i=0;i<5;i++)await call('/auth/welcome-challenge',{context:c,body:{id:locked.id,answer:'00000'},status:400});await call('/auth/welcome-challenge',{context:c,body:{id:locked.id,answer:locked.answer},status:400});
});
test('real challenge endpoint returns PNG with a hashed answer, no cached or plaintext solution',async()=>{
 const c=browser(network(),undefined),r=await call('/auth/welcome-check',{context:c,body:{}});assert.equal(r.data.required,true);assert.match(r.response.headers.get('cache-control'),/no-store/);
 const bytes=Buffer.from(r.data.challenge.image.split(',')[1],'base64');assert.equal(bytes.subarray(1,4).toString(),'PNG');
 const[[row]]=await db.query('SELECT answer_hash,proof_hash FROM welcome_guard_challenges WHERE id=?',[r.data.challenge.id]);assert.match(row.answer_hash,/^[a-f0-9]{64}$/);assert.equal(row.proof_hash,null);assert(!JSON.stringify(r.data).includes('answer'));
});
test('challenge proof cannot cross browsers or be used for a different purpose',async()=>{
 const c=browser(network(),undefined),other=browser(c.ip,undefined),proof=await fixtureProof(db,c.cookie,'register'),values=account();
 await call('/auth/register',{context:other,body:{...values,guard_proof:proof.proof},status:428});
 const u=await register(c);await call('/bonus/claim/'+u.bonus,{context:c,token:u.token,body:{guard_proof:proof.proof},status:428});
 await claim(u);
});
test('one proof and a welcome reward cannot be consumed twice under concurrent requests',async()=>{
 const ip=network(),first=await register(browser(ip));const c=browser(ip),values=account(),proof=await fixtureProof(db,c.cookie,'register');
 const send=()=>rawLocalFetch(base+'/auth/register',{method:'POST',headers:{Cookie:c.cookie,'X-Forwarded-For':ip,'Content-Type':'application/json'},body:JSON.stringify({...values,client_signals:c.hints,guard_proof:proof.proof})});
 const results=await Promise.all([send(),send()]);assert.equal(results.filter(r=>r.status===200).length,1);
 const data=await results.find(r=>r.status===200).json(),[[b]]=await db.query("SELECT id FROM bonuses WHERE user_id=? AND bonus_type='register'",[data.user_id]);
 const u={id:Number(data.user_id),token:data.token,bonus:b.id,context:c},cp=await fixtureProof(db,c.cookie,'claim:'+u.id+':'+u.bonus);
 const claimSend=()=>rawLocalFetch(base+'/bonus/claim/'+u.bonus,{method:'POST',headers:{Cookie:c.cookie,'X-Forwarded-For':ip,'Content-Type':'application/json',Authorization:'Bearer '+u.token},body:JSON.stringify({client_signals:c.hints,guard_proof:cp.proof})});
 const claimed=await Promise.all([claimSend(),claimSend()]);assert.equal(claimed.filter(r=>r.status===200).length,1);
 const[[balance]]=await db.query('SELECT balance FROM users WHERE user_id=?',[u.id]);assert.equal(Number(balance.balance),2000);
 assert(first.id!==u.id);
});
test('a rejected signup rolls its proof back for a corrected retry',async()=>{
 const c=browser(network(),undefined),values=account(),proof=await fixtureProof(db,c.cookie,'register');
 await call('/auth/register',{context:c,body:{...values,inviteCode:'AG999999999',guard_proof:proof.proof},status:400});
 const[[row]]=await db.query('SELECT consumed_at FROM welcome_guard_challenges WHERE id=?',[proof.id]);assert.equal(row.consumed_at,null);
 await call('/auth/register',{context:c,body:{...values,guard_proof:proof.proof}});
});
test('a known signed-browser repeat is denied before money or turnover changes, and remains denied after switching browsers',async()=>{
 const first=await register();await claim(first);const second=await register();
 const[[before]]=await db.query('SELECT balance,turnover_required FROM users WHERE user_id=?',[second.id]);
 await claim(second,{context:first.context,status:403});
 await claim(second,{context:browser(),status:403});
 const[[after]]=await db.query('SELECT balance,turnover_required,access_ban,auth_version FROM users WHERE user_id=?',[second.id]);assert.equal(Number(after.balance),Number(before.balance));assert.equal(Number(after.turnover_required),Number(before.turnover_required));assert.equal(after.access_ban,null);
 const list=await call('/bonuses/'+second.id,{context:second.context,token:second.token});assert.equal(list.data.bonuses.find(b=>Number(b.id)===second.bonus).status,'ineligible');assert.equal(list.data.unclaimed_count,0);
 const init=await call('/init/'+second.id,{context:second.context,token:second.token});assert.equal(init.data.unclaimed_bonus_count,0);
 await call('/auth/me',{context:second.context,token:second.token});
});
test('a claimed welcome bonus blocks a second welcome row on the same account',async()=>{
 const u=await register();await claim(u);const[r]=await db.query("INSERT INTO bonuses(user_id,amount,description,status,bonus_type) VALUES(?,2000,'LOCAL duplicate welcome','pending','register')",[u.id]);
 await claim({...u,bonus:r.insertId},{status:403});const[[row]]=await db.query('SELECT balance FROM users WHERE user_id=?',[u.id]);assert.equal(Number(row.balance),2000);
 const list=await call('/bonuses/'+u.id,{context:u.context,token:u.token});assert.equal(list.data.bonuses.find(b=>Number(b.id)===u.bonus).status,'claimed');assert.equal(list.data.bonuses.find(b=>Number(b.id)===Number(r.insertId)).status,'ineligible');
});
test('explicit admin-approved legitimate exception remains eligible on a previously used browser',async()=>{
 const first=await register();await claim(first);const u=await register();
 await db.query(`INSERT INTO registration_approval_requests(reference,device_hash,username,phone,language,status,rule_snapshot,allow_bonus,consumed_user_id,consumed_at) VALUES(?,?,?,?,'my','consumed','[]',1,?,UTC_TIMESTAMP(3))`,[crypto.randomBytes(10).toString('hex'),fixtureDevice(u.context.cookie),u.username,u.values.phone,u.id]);
 await claim(u,{context:first.context});
});
test('coarse fingerprint and IP never produce an automatic denial by themselves',async()=>{
 const ip=network(),a=browser(ip),b=browser(ip,fixtureHints,'Mozilla/5.0 (Linux; Android 14) Firefox/133');
 const fake=req=>welcomeIdentity({body:{client_signals:req.hints},cookies:{galone_player_device:req.cookie.split('=')[1]},headers:{},ip:req.ip,protocol:'http'},{});
 assert.equal(fake(a).signal,fake(b).signal);assert.notEqual(fake(a).device,fake(b).device);
 assert.equal(fake(a).signal,fake({...a,hints:{...fixtureHints,zone:'Asia/Rangoon'}}).signal,'timezone aliases must not change cross-browser checks');
 const u=await register(a);await claim(u);const second=await register(b);await claim(second);
});
test('temporary limits are durable, bounded, localized, and do not ban unrelated players on a network',async()=>{
 const c=browser(),identity=welcomeIdentity({body:{client_signals:c.hints},cookies:{galone_player_device:c.cookie.split('=')[1]},headers:{},ip:c.ip,protocol:'http'},{});
 for(let i=0;i<60;i++)await welcomeLimit(db,'register|ip|'+identity.ip,60,600);
 const values=account(),r=await call('/auth/register',{context:c,body:{...values,client_signals:c.hints},status:429});assert.equal(r.data.code,'WELCOME_RATE_LIMIT');assert(Number(r.data.retry_after)>0);assert.equal(Number(r.response.headers.get('retry-after')),Number(r.data.retry_after));assert.match(r.data.detail,/[\u1000-\u109f]/);
 const[[rules]]=await db.query('SELECT COUNT(*) n FROM registration_review_rules WHERE subject_type=\'ip\' AND subject_value=?',[c.ip]);assert.equal(Number(rules.n),0);
 const user=await register(browser());await claim(user);
});
test('owner audit filters and pagination are protected and do not expose raw signals or CAPTCHA answers',async()=>{
 await call('/admin/welcome-protection',{status:401});
 const[[a]]=await db.query("SELECT id,session_version FROM admin_users WHERE role='super_admin' AND is_active=1 LIMIT 1");const token=jwt.sign({admin_id:a.id,version:Number(a.session_version)},process.env.ADMIN_JWT_SECRET);
 const r=await call('/admin/welcome-protection?outcome=deny',{token});assert(r.data.data.length>0);assert(r.data.data.every(d=>d.outcome==='deny'));assert(r.data.total>=r.data.data.length);assert(!/device_hash|signal_hash|answer_hash|proof_hash/.test(JSON.stringify(r.data)));
 const rewards=await call('/admin/insights/rewards?state=ineligible',{token});assert(rewards.data.data.length>0);assert(rewards.data.data.every(r=>r.state==='ineligible'));assert.equal(Number(rewards.data.summary.pending),0,'ineligible offers must not inflate pending rewards');
 await call('/admin/welcome-protection?page=0',{token,status:400});
});
