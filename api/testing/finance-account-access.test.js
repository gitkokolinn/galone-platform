import './guard.js';
import test from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';import jwt from 'jsonwebtoken';import {getPool} from '../src/lib/db.js';
const db=getPool(),base='http://127.0.0.1:4000/api',users=[];let finance,owner;
async function call(path,{body,auth=finance,cookies,status=200,csrf=true}={}){const r=await fetch(base+path,{method:body?'POST':'GET',headers:{...(body?{'Content-Type':'application/json'}:{}),...(auth?.cookie?{Cookie:auth.cookie,...(csrf?{'X-Finance-CSRF':auth.csrf}:{})}:{}),...(auth?.token?{Authorization:'Bearer '+auth.token}:{}),...(cookies?{Cookie:cookies}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)});const data=await r.json();assert.equal(r.status,status,path+': '+JSON.stringify(data));return{data,cookies:r.headers.getSetCookie().map(v=>v.split(';')[0]).join('; ')}}
async function player(){const phone='09'+String(parseInt(randomUUID().slice(0,8),16));const r=await call('/auth/register',{auth:null,body:{username:'fb'+randomUUID().replaceAll('-','').slice(0,8),phone,password:'FinanceBan#LOCAL2026',language:'ch'}});const u={id:Number(r.data.user_id),auth:{token:r.data.token},cookies:r.cookies};users.push(u.id);return u}
const url=u=>'/finance-staff/users/'+u.id+'/access';
async function change(u,active,extra={}){const d=(await call(url(u))).data;return call(url(u),{body:{client_request_id:randomUUID(),expected_version:d.access_ban.version,active,reason_code:'device_bonus',note:'LOCAL ONLY private finance investigation',device_ids:[],ips:[],...extra}})}
test.before(async()=>{const r=await fetch(base+'/finance-staff/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:process.env.TEST_FINANCE_STAFF_USERNAME,password:process.env.TEST_FINANCE_STAFF_PASSWORD})});assert.equal(r.status,200);finance={...await r.json(),cookie:r.headers.get('set-cookie').split(';')[0]};const[[a]]=await db.query("SELECT id,session_version FROM admin_users WHERE role='super_admin' AND is_active=1 LIMIT 1");owner={token:jwt.sign({admin_id:a.id,version:Number(a.session_version)},process.env.ADMIN_JWT_SECRET)}});
test.after(async()=>{try{for(const id of users){await db.query('UPDATE users SET access_ban=NULL WHERE user_id=?',[id]);await db.query('DELETE FROM registration_review_rules WHERE source_user_id=?',[id])}}finally{await db.end()}});
test('finance ban keeps login and history, protects funds, allows support and replays one audited decision',async()=>{
 const u=await player();await db.query('UPDATE users SET balance=15000,account_restricted=1 WHERE user_id=?',[u.id]);const[[before]]=await db.query('SELECT auth_version FROM users WHERE user_id=?',[u.id]);
 const d=(await call(url(u))).data;assert(d.devices.length);const body={client_request_id:randomUUID(),expected_version:d.access_ban.version,active:true,reason_code:'device_bonus',note:'LOCAL ONLY private finance investigation',device_ids:[Number(d.devices[0].id)],ips:[]};
 await call(url(u),{body,csrf:false,status:403});await call(url(u),{body});assert((await call(url(u),{body})).data.duplicate);
 assert((await call(url(u))).data.can_release);assert.equal((await call('/auth/me',{auth:u.auth})).data.user_id,String(u.id));
 const detail=(await call('/init/'+u.id,{auth:u.auth})).data;assert(detail.user.access_ban.active);assert(!JSON.stringify(detail.user.access_ban).includes('private finance'));assert(!JSON.stringify(detail.user.access_ban).includes('actor_id'));
 await call('/bet/one',{auth:u.auth,body:{user_id:String(u.id),play_id:1,animal:'ကျား',amount:500,client_request_id:randomUUID()},status:403});await call('/support/chat/messages',{auth:u.auth,body:{text:'LOCAL ONLY finance ban appeal',client_id:randomUUID()}});
 const[[after]]=await db.query('SELECT balance,auth_version,account_restricted FROM users WHERE user_id=?',[u.id]);assert.equal(Number(after.balance),15000);assert.equal(after.auth_version,before.auth_version);assert.equal(Number(after.account_restricted),1);
 const[[audit]]=await db.query("SELECT COUNT(*) n FROM finance_audit WHERE action='access_banned' AND target_id=?",[u.id]);assert.equal(Number(audit.n),1);
 const[[rule]]=await db.query('SELECT created_actor_kind FROM registration_review_rules WHERE source_user_id=?',[u.id]);assert.equal(rule.created_actor_kind,'finance');
 await change(u,false);assert.equal((await call(url(u))).data.access_ban.active,false);const[[rules]]=await db.query('SELECT COUNT(*) n FROM registration_review_rules WHERE source_user_id=? AND active=1',[u.id]);assert.equal(Number(rules.n),1);
 const[[review]]=await db.query('SELECT account_restricted FROM users WHERE user_id=?',[u.id]);assert.equal(Number(review.account_restricted),1);
});
test('finance cannot release or replace a main-admin ban and does not obtain signup approval permissions',async()=>{
 const u=await player();let d=(await call('/admin/users/'+u.id+'/access',{auth:owner})).data;
 await call('/admin/users/'+u.id+'/access',{auth:owner,body:{client_request_id:randomUUID(),expected_version:d.access_ban.version,active:true,reason_code:'identity_review',note:'LOCAL owner decision',device_ids:[],ips:[]}});
 d=(await call(url(u))).data;assert.equal(d.can_release,false);await call(url(u),{body:{client_request_id:randomUUID(),expected_version:d.access_ban.version,active:false,note:'LOCAL cannot override'},status:403});await call(url(u),{body:{client_request_id:randomUUID(),expected_version:d.access_ban.version,active:true,reason_code:'bonus_policy',note:'LOCAL cannot replace'},status:409});
 await call('/admin/registration-reviews',{auth:finance,status:401});await call('/admin/registration-rules/1/release',{auth:finance,body:{client_request_id:randomUUID(),expected_version:1,note:'LOCAL no owner grant'},status:401});
});
test('finance custom reasons require both languages and foreign device/IP evidence is rejected',async()=>{
 const u=await player(),other=await player(),d=(await call(url(u))).data,foreign=(await call(url(other))).data;
 const b={client_request_id:randomUUID(),expected_version:d.access_ban.version,active:true,reason_code:'custom',note:'LOCAL only',reason_my:'စစ်ဆေးရန်',device_ids:[],ips:[]};
 await call(url(u),{body:b,status:400});await call(url(u),{body:{...b,client_request_id:randomUUID(),reason_ch:'需要核查',device_ids:[Number(foreign.devices[0].id)]},status:400});
 await call(url(u),{body:{...b,client_request_id:randomUUID(),reason_ch:'需要核查',ips:['198.51.100.123']},status:400});
 await call(url(u),{body:{...b,client_request_id:randomUUID(),reason_ch:'需要核查'}});assert((await call(url(u))).data.access_ban.active);
});
