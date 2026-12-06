import './guard.js';import test from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';import jwt from 'jsonwebtoken';import WebSocket from 'ws';import {getPool} from '../src/lib/db.js';
const db=getPool(),base='http://127.0.0.1:4000/api',users=[],applications=[],sockets=[];let ownerToken,otherAdminId;
const nonce=()=>randomUUID(),cookie=r=>r.headers.getSetCookie().map(v=>v.split(';')[0]).join('; ');
async function call(path,{method='GET',body,token,cookies,status=200}={}){const r=await fetch(base+path,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{}),...(cookies?{Cookie:cookies}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(12000)});const data=await r.json();assert.equal(r.status,status,path+': '+JSON.stringify(data));return{data,cookies:cookie(r)}}
const identity=()=>{const n=String(parseInt(randomUUID().slice(0,8),16));return{username:'ar'+randomUUID().replaceAll('-','').slice(0,8),phone:'09'+n,password:'AccountReview#2026',language:'my'}};
async function browser(){return(await call('/auth/registration-device')).cookies}
async function register(body=identity(),cookies){const result=await call('/auth/register',{method:'POST',body,cookies});const user={...result.data,body,cookies:result.cookies||cookies};users.push(Number(user.user_id));return user}
async function access(user){return(await call('/admin/users/'+user.user_id+'/access',{token:ownerToken})).data}
async function ban(user,{ip=false,device=true}={}){const current=await access(user),d=current.devices[0];assert(d);return(await call('/admin/users/'+user.user_id+'/access',{method:'POST',token:ownerToken,body:{active:true,expected_version:current.access_ban.version,client_request_id:nonce(),reason_code:ip?'network_review':'device_bonus',note:'LOCAL ONLY private reviewer note',device_ids:device?[Number(d.id)]:[],ips:ip?[d.last_ip]:[]}})).data}
async function restore(user){const current=await access(user);return call('/admin/users/'+user.user_id+'/access',{method:'POST',token:ownerToken,body:{active:false,expected_version:current.access_ban.version,client_request_id:nonce(),note:'LOCAL ONLY reviewed',device_ids:[],ips:[]}})}
test.before(async()=>{const[[owner]]=await db.query("SELECT id,session_version FROM admin_users WHERE role='super_admin' AND is_active=1 LIMIT 1");ownerToken=jwt.sign({admin_id:owner.id,version:Number(owner.session_version)},process.env.ADMIN_JWT_SECRET);const[a]=await db.query("INSERT INTO admin_users(name,email,password,role) VALUES('Local access fixture',?,'not-a-password','support_admin')",[nonce()+'@example.test']);otherAdminId=a.insertId});
test.after(async()=>{try{for(const ws of sockets)ws.close();for(const uid of users){await db.query('UPDATE users SET access_ban=NULL,account_restricted=0 WHERE user_id=?',[uid]);await db.query('DELETE FROM registration_review_rules WHERE source_user_id=?',[uid])}for(const id of applications)await db.query('DELETE FROM registration_approval_requests WHERE id=?',[id]);if(otherAdminId)await db.query('DELETE FROM admin_users WHERE id=?',[otherAdminId])}finally{await db.end()}});

test('ban keeps the same session and socket, blocks financial actions, preserves balance and allows support',{timeout:60000},async()=>{
 const u=await register(),uid=String(u.user_id);await db.query('UPDATE users SET balance=10000,account_restricted=1 WHERE user_id=?',[uid]);const[[before]]=await db.query('SELECT auth_version FROM users WHERE user_id=?',[uid]);
 const ws=new WebSocket('ws://127.0.0.1:4000/ws/'+uid+'?token='+u.token),messages=[];sockets.push(ws);ws.on('message',raw=>{try{messages.push(JSON.parse(raw))}catch{}});await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('socket timeout')),12000);ws.once('open',()=>{clearTimeout(t);resolve()});ws.once('error',reject)});
 const state=await ban(u);assert(state.access_ban.active);
 assert.equal((await call('/auth/me',{token:u.token})).data.user_id,uid);
 const init=(await call('/init/'+uid,{token:u.token})).data;assert(init.user.access_ban.active);assert(init.user.access_ban.my.includes('ကန့်သတ်'));assert(!JSON.stringify(init.user.access_ban).includes('private reviewer note'));
 const bonus=init.bonuses?.find(b=>b.bonus_type==='register')||(await call('/bonuses/'+uid,{token:u.token})).data.bonuses.find(b=>b.bonus_type==='register');assert(bonus);
 for(const[path,body]of [['/bet/one',{user_id:uid,play_id:1,animal:'ကျား',amount:500,client_request_id:nonce()}],['/recharge',{user_id:uid,amount:5000,method:'kpay',acc_name:'LOCAL ONLY',acc_number:'09123456789',transaction_number:'12345'}],['/withdraw',{user_id:uid,amount:5000,method:'kpay',acc_name:'LOCAL ONLY',acc_number:'09123456789'}],['/bonus/claim/'+bonus.id,{}]]){const r=await call(path,{method:'POST',token:u.token,body,status:403});assert.equal(r.data.code,'ACCOUNT_ACCESS_BANNED');assert.notEqual(r.data.detail,'account_access_banned')}
 await call('/support/chat/messages',{method:'POST',token:u.token,body:{text:'LOCAL ban appeal',client_id:nonce()}});
 const login=(await call('/auth/login',{method:'POST',body:{phone:u.body.phone,password:u.body.password,language:'my'}})).data;assert((await call('/init/'+uid,{token:login.token})).data.user.access_ban.active);
 const[[after]]=await db.query('SELECT auth_version,balance,account_restricted FROM users WHERE user_id=?',[uid]);assert.equal(after.auth_version,before.auth_version);assert.equal(Number(after.balance),10000);assert.equal(after.account_restricted,1);
 await restore(u);assert.equal((await call('/user/'+uid,{token:u.token})).data.access_ban.active,false);const[[review]]=await db.query('SELECT account_restricted FROM users WHERE user_id=?',[uid]);assert.equal(review.account_restricted,1);
 const current=await access(u);assert(current.rules.some(r=>Number(r.active)===1));assert.equal(ws.readyState,WebSocket.OPEN);assert(!messages.some(e=>e.type==='force_logout'));
});

test('device/IP signup review is private, one-use, does not allocate a pending account or bonus and stays separate from ban release',{timeout:60000},async()=>{
 const source=await register();await ban(source,{ip:true});const c=await browser(),body=identity();
 assert.equal((await call('/auth/registration-device',{cookies:c})).data.code,'REGISTRATION_APPROVAL_REQUIRED');
 await call('/auth/register',{method:'POST',cookies:c,body,status:403});assert.equal(Number((await db.query('SELECT COUNT(*) n FROM users WHERE phone=?',[body.phone]))[0][0].n),0);
 const requests=await Promise.all([0,1,2].map(()=>call('/auth/registration-review',{method:'POST',cookies:c,body:{username:body.username,phone:body.phone,language:'my'}})));assert.equal(new Set(requests.map(r=>r.data.approval.reference)).size,1);
 const[[application]]=await db.query('SELECT * FROM registration_approval_requests WHERE reference=?',[requests[0].data.approval.reference]);applications.push(application.id);assert.equal(application.status,'pending');const queue=(await call('/admin/registration-reviews?q='+application.reference,{token:ownerToken})).data;assert(queue.data[0].related_accounts.some(u=>Number(u.user_id)===Number(source.user_id)));assert.equal(application.allow_bonus,0);assert(!Object.hasOwn(application,'password'));
 const foreign=await browser();assert.equal((await call('/auth/registration-review?phone='+body.phone,{cookies:foreign})).data.approval,null);
 const support=(await call('/support/guest/session',{method:'POST',cookies:c,body:{language:'my'}}));const[[linked]]=await db.query('SELECT guest_id FROM registration_approval_requests WHERE id=?',[application.id]);assert.equal(Number(linked.guest_id),support.data.guest.id);
 const restricted=jwt.sign({admin_id:otherAdminId,version:1},process.env.ADMIN_JWT_SECRET);await call('/admin/registration-reviews',{token:restricted,status:403});
 const decision={action:'approve',expected_version:1,client_request_id:nonce(),note:'LOCAL verified, existing reward is not eligible',allow_bonus:false};await call('/admin/registration-reviews/'+application.id+'/decision',{method:'POST',token:ownerToken,body:decision});await call('/admin/registration-reviews/'+application.id+'/decision',{method:'POST',token:ownerToken,body:decision});
 assert.equal((await call('/auth/registration-review?phone='+body.phone,{cookies:c})).data.approval.status,'approved');assert.equal((await call('/auth/registration-device?phone='+body.phone,{cookies:c})).data.can_register,true);
 const before=Number((await db.query('SELECT COUNT(*) n FROM bonuses'))[0][0].n),u=await register(body,c);assert.equal(u.register_bonus,0);assert.equal(Number((await db.query('SELECT COUNT(*) n FROM bonuses'))[0][0].n),before);
 assert.equal((await call('/auth/registration-review?phone='+body.phone,{cookies:c})).data.approval.status,'consumed');await call('/auth/register',{method:'POST',cookies:c,body:{...identity()},status:403});
 await restore(source);assert.equal((await call('/auth/registration-device',{cookies:foreign})).data.review_required,true);
 const rules=(await access(source)).rules;for(const r of rules)await call('/admin/registration-rules/'+r.id+'/release',{method:'POST',token:ownerToken,body:{expected_version:Number(r.version),client_request_id:nonce(),note:'LOCAL network review complete'}});
 assert.equal((await call('/auth/registration-device',{cookies:foreign})).data.can_register,true);
});

test('unconfirmed cancellation repeats and stale decisions never duplicate a ban or release another restriction',async()=>{
 const u=await register(),current=await access(u),body={active:true,expected_version:0,client_request_id:nonce(),reason_code:'identity_review',note:'LOCAL duplicate-safe',device_ids:[],ips:[]};
 const first=await call('/admin/users/'+u.user_id+'/access',{method:'POST',token:ownerToken,body}),again=await call('/admin/users/'+u.user_id+'/access',{method:'POST',token:ownerToken,body});assert.equal(first.data.access_ban.version,1);assert.equal(again.data.access_ban.version,1);assert.equal(again.data.duplicate,true);
 await call('/admin/users/'+u.user_id+'/access',{method:'POST',token:ownerToken,body:{...body,client_request_id:nonce()},status:409});await call('/admin/users/'+u.user_id+'/access',{method:'POST',token:ownerToken,body:{...body,note:'changed'},status:409});
 const[[audit]]=await db.query("SELECT COUNT(*) n FROM admin_audit_log WHERE action='access_banned' AND target_id=?",[String(u.user_id)]);assert.equal(Number(audit.n),1);assert.equal(current.access_ban.version,0);
});

test('one approval can override only the named signup on an occupied browser and races allocate exactly one welcome reward',{timeout:60000},async()=>{
 const source=await register();await ban(source);const body=identity(),cookies=source.cookies;
 const submitted=await call('/auth/registration-review',{method:'POST',cookies,body:{username:body.username,phone:body.phone,language:'ch'}});const[[row]]=await db.query('SELECT * FROM registration_approval_requests WHERE reference=?',[submitted.data.approval.reference]);applications.push(row.id);
 await call('/admin/registration-reviews/'+row.id+'/decision',{method:'POST',token:ownerToken,body:{action:'approve',expected_version:1,client_request_id:nonce(),note:'LOCAL verified new eligible person',allow_bonus:true}});
 const attempts=await Promise.all([0,1].map(async()=>{const r=await fetch(base+'/auth/register',{method:'POST',headers:{'Content-Type':'application/json',Cookie:cookies},body:JSON.stringify(body),signal:AbortSignal.timeout(12000)});return{status:r.status,data:await r.json()}}));
 assert.deepEqual(attempts.map(r=>r.status).sort(),[200,403]);const created=attempts.find(r=>r.status===200).data;users.push(Number(created.user_id));assert.equal(created.register_bonus,2000);
 const[[bonus]]=await db.query("SELECT COUNT(*) n,SUM(amount) amount FROM bonuses WHERE user_id=? AND bonus_type='register'",[created.user_id]);assert.equal(Number(bonus.n),1);assert.equal(Number(bonus.amount),2000);
 const[[device]]=await db.query('SELECT user_id FROM registration_devices WHERE device_hash=?',[row.device_hash]);assert.equal(Number(device.user_id),Number(source.user_id));
 await call('/auth/register',{method:'POST',cookies,body:identity(),status:403});
});
