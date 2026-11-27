import './guard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomBytes} from 'node:crypto';
import {getPool} from '../src/lib/db.js';
import {ensureRegistrationDevices} from '../src/services/registrationDevices.js';

const base='http://127.0.0.1:4000/api',db=getPool();let sequence=0;
const identity=()=>({username:'dev'+randomBytes(4).toString('hex'),phone:'09'+Date.now().toString().slice(-8)+(sequence++),password:'DeviceFixture20261128',language:'my'});
async function call(path,{body,cookie,token,status=200,language='my'}={}){
 const response=await fetch(base+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json','Accept-Language':language==='ch'?'zh-CN':'my',...(cookie?{Cookie:cookie}:{}),...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(12000)});
 const data=await response.json();assert.equal(response.status,status,JSON.stringify(data));return{data,response};
}
async function browser(){const result=await call('/auth/registration-device');assert.equal(result.data.can_register,true);assert.match(result.response.headers.get('cache-control'),/no-store/);const cookie=result.response.headers.get('set-cookie').split(';')[0];assert.match(cookie,/^galone_player_device=/);return cookie}
test.after(()=>db.end());

test('one browser registers once; other browsers on the same IP and replacement-phone login stay available',async()=>{
 const cookie=await browser(),body=identity(),first=await call('/auth/register',{body,cookie});
 assert.equal(first.response.headers.get('set-cookie').split(';')[0],cookie,'registration and its history hook share the prepared identity');
 assert.equal((await call('/auth/registration-device',{cookie})).data.can_register,false);
 for(const language of ['my','ch']){const rejected=await call('/auth/register',{body:{...identity(),language},cookie,status:409,language});assert.equal(rejected.data.code,'DEVICE_ALREADY_REGISTERED');assert.match(rejected.data.detail,language==='my'?/[\u1000-\u109f]/:/[\u4e00-\u9fff]/);assert(!('user_id'in rejected.data));}
 const otherCookie=await browser();await call('/auth/login',{cookie:otherCookie,body:{phone:body.phone,password:body.password,language:'my'}});
 assert.equal((await call('/auth/registration-device',{cookie:otherCookie})).data.can_register,true,'login does not consume a replacement phone registration');
 await call('/auth/register',{cookie:otherCookie,body:identity()});
 await call('/auth/logout',{cookie,token:first.data.token,body:{}});
 assert.equal((await call('/auth/registration-device',{cookie})).data.can_register,false,'logout does not release a used device');
 const hash=createHash('sha256').update(cookie.split('=')[1].split('.')[0]).digest('hex');
 const[[history]]=await db.query("SELECT COUNT(*) n FROM player_devices d JOIN player_security_events e ON e.device_id=d.id WHERE d.device_hash=? AND e.action='registered'",[hash]);assert.equal(Number(history.n),1);
});

test('concurrent signup serializes one device; failed signup rolls back its allowance and reward',async()=>{
 const cookie=await browser(),a=identity(),b=identity();
 const send=body=>fetch(base+'/auth/register',{method:'POST',headers:{Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify(body)});
 const responses=await Promise.all([send(a),send(b)]);assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);
 const[[count]]=await db.query('SELECT COUNT(*) n FROM users WHERE phone IN (?,?)',[a.phone,b.phone]);assert.equal(Number(count.n),1);
 const[[rewards]]=await db.query("SELECT COUNT(*) n FROM bonuses b JOIN users u ON u.user_id=b.user_id WHERE u.phone IN (?,?) AND b.bonus_type='register'",[a.phone,b.phone]);assert.equal(Number(rewards.n),1);
 const failedCookie=await browser();await call('/auth/register',{cookie:failedCookie,body:{...identity(),inviteCode:'AG999999999'},status:400});
 assert.equal((await call('/auth/registration-device',{cookie:failedCookie})).data.can_register,true);
 await call('/auth/register',{cookie:failedCookie,body:identity()});
});

test('migration recognizes historical registrations',async()=>{
 const cookie=await browser(),first=await call('/auth/register',{cookie,body:identity()}),hash=createHash('sha256').update(cookie.split('=')[1].split('.')[0]).digest('hex');
 await db.query('DELETE FROM registration_devices WHERE device_hash=?',[hash]);
 const migration={query:(sql,args)=>sql.includes('information_schema.TABLES')?Promise.resolve([[{n:0}]]):db.query(sql,args)};
 await ensureRegistrationDevices(migration);
 const[[bound]]=await db.query('SELECT user_id FROM registration_devices WHERE device_hash=?',[hash]);assert.equal(Number(bound.user_id),Number(first.data.user_id));
 assert.equal((await call('/auth/registration-device',{cookie})).data.can_register,false);
});
