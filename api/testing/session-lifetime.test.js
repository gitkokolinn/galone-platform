import './guard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import WebSocket from 'ws';
import {createHmac,randomBytes} from 'node:crypto';
import {getPool} from '../src/lib/db.js';
import {SESSION_MAX_AGE} from '../src/services/sessionPolicy.js';

const base=process.env.SESSION_TEST_API||'http://127.0.0.1:4000/api';
async function call(path,{body,token,cookie,csrfHeader,csrf,status=200}={}){
 const r=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(token?{Authorization:'Bearer '+token}:{}),...(cookie?{Cookie:cookie}:{}),...(csrfHeader?{[csrfHeader]:csrf}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
 assert.equal(r.status,status,path);return{r,data:await r.json()};
}
const permanent=token=>{const d=jwt.decode(token);assert.equal(d.exp,undefined);return d};
const legacy=(token,secret,expired=false)=>{const d=jwt.decode(token),now=Math.floor(Date.now()/1000);return jwt.sign({...d,iat:expired?now-9*3600:d.iat,exp:expired?now-1:d.iat+8*3600},secret,{algorithm:'HS256'})};

test('all five account types retain permanent sessions; legacy player deadlines migrate without bypassing revocation',{timeout:60000},async()=>{
 const db=getPool(),stamp=Date.now()+randomBytes(3).toString('hex'),password='123456',hash=await bcrypt.hash(password,4),staff=[];let uid,admin;
 try{
  const[u]=await db.query('INSERT INTO users(username,phone,password,language) VALUES(?,?,?,?)',['session_'+stamp,'session_'+stamp,hash,'my']);uid=u.insertId;
  let current;
  for(const rememberMe of [false,true]){const d=(await call('/auth/login',{body:{phone:'session_'+stamp,password,language:'my',rememberMe}})).data;permanent(d.token);current=d.token;}
  const old=legacy(current,process.env.JWT_SECRET),up=(await call('/auth/me',{token:old})).r.headers.get('x-session-token');assert.ok(up);permanent(up);assert.equal(jwt.decode(up).iat,jwt.decode(old).iat);
  assert.equal((await call('/auth/me',{token:up})).r.headers.get('x-session-token'),null);
  const expired=legacy(current,process.env.JWT_SECRET,true),restored=await call('/auth/me',{token:expired});assert.ok(restored.r.headers.get('x-session-token'));permanent(restored.r.headers.get('x-session-token'));
  const oldVersion=jwt.decode(expired).auth_version;
  const wsUrl=base.replace(/^http/,'ws').replace(/\/api$/,'/ws/')+uid+'?token='+encodeURIComponent(expired);
  await new Promise((resolve,reject)=>{const socket=new WebSocket(wsUrl);const timer=setTimeout(()=>{socket.terminate();reject(Error('Old player websocket failed'))},5000);socket.on('error',reject);socket.on('message',raw=>{if(JSON.parse(raw.toString()).type==='balance_update'){clearTimeout(timer);socket.close();resolve()}})});
  await db.query("UPDATE users SET role='vip' WHERE user_id=?",[uid]);
  const support=await call('/support/chat',{token:expired});assert.ok(support.r.headers.get('x-session-token'));
  await call('/auth/logout',{token:up,body:{}});await call('/auth/me',{token:up,status:401});assert.equal((await call('/auth/me',{token:old,status:401})).r.headers.get('x-session-token'),null);
  const revoked=await call('/auth/me',{token:expired,status:401});assert.equal(revoked.data.code,'AUTH_SESSION_REVOKED');assert.equal(revoked.r.headers.get('x-session-token'),null);await call('/support/chat',{token:expired,status:401});
  await new Promise((resolve,reject)=>{const socket=new WebSocket(wsUrl);const timer=setTimeout(()=>{socket.terminate();reject(Error('Revoked old player websocket was not rejected'))},5000);socket.on('error',reject);socket.on('close',code=>{clearTimeout(timer);if(code===4401)resolve();else reject(Error('Unexpected revoked socket status '+code))})});
  assert.equal(jwt.decode(expired).auth_version,oldVersion);

  const[a]=await db.query("INSERT INTO admin_users(name,email,password,role) VALUES(?,?,?,'super_admin')",['Session fixture','session_'+stamp+'@example.test',hash]);admin=a.insertId;
  const owner=(await call('/admin/auth/login',{body:{email:'session_'+stamp+'@example.test',password}})).data;permanent(owner.token);
  const ownerOld=legacy(owner.token,process.env.ADMIN_JWT_SECRET),ownerUp=(await call('/admin/auth/me',{token:ownerOld})).r.headers.get('x-session-token');assert.ok(ownerUp);permanent(ownerUp);
  assert.equal((await call('/admin/auth/me',{token:legacy(owner.token,process.env.ADMIN_JWT_SECRET,true),status:401})).r.headers.get('x-session-token'),null);
  const freshUser=(await call('/auth/login',{body:{phone:'session_'+stamp,password,language:'my'}})).data.token;
  await call('/admin/users/'+uid+'/force-logout',{token:ownerUp,body:{}});
  await call('/auth/me',{token:freshUser,status:401});
  await call('/auth/me',{token:legacy(freshUser,process.env.JWT_SECRET,true),status:401});
  await call('/admin/auth/logout',{token:ownerUp,body:{}});await call('/admin/auth/me',{token:ownerUp,status:401});

  for(const kind of ['live','finance','support']){
   const username='session_'+kind+'_'+stamp,[s]=await db.query('INSERT INTO staff_accounts(name,username,password_hash,role) VALUES(?,?,?,?)',['Session fixture',username,hash,kind+'_staff']);staff.push(s.insertId);
   const login=await call('/'+kind+'-staff/login',{body:{username,password}}),set=login.r.headers.get('set-cookie'),cookie=set.split(';')[0],equal=cookie.indexOf('='),value=cookie.slice(equal+1),cookieName=cookie.slice(0,equal);permanent(value);assert.match(set,/Max-Age=31536000/i);assert.match(set,/HttpOnly/i);assert.match(set,/SameSite=Strict/i);
   const secret=createHmac('sha256',process.env.ADMIN_JWT_SECRET).update(kind+'-staff-testing-v1').digest('hex'),old=legacy(value,secret);
   const session=await call('/'+kind+'-staff/session',{cookie:cookieName+'='+old}),renewed=session.r.headers.get('set-cookie');assert.ok(renewed);const renewedToken=renewed.split(';')[0].slice(equal+1);permanent(renewedToken);assert.equal(jwt.decode(renewedToken).csrf,login.data.csrf);assert.equal(jwt.decode(renewedToken).iat,jwt.decode(old).iat);
   const refreshed=(await call('/'+kind+'-staff/session',{cookie:cookieName+'='+renewedToken})).r.headers.get('set-cookie');assert.match(refreshed,/Max-Age=31536000/i);assert.equal(refreshed.split(';')[0],cookieName+'='+renewedToken);
   assert.equal((await call('/'+kind+'-staff/session',{cookie:cookieName+'='+legacy(value,secret,true),status:401})).r.headers.get('set-cookie'),null);
   const csrfHeader=kind==='live'?'X-Live-Staff-CSRF':kind==='finance'?'X-Finance-CSRF':'X-Support-CSRF';
   const logout=await call('/'+kind+'-staff/logout',{cookie,csrfHeader,csrf:login.data.csrf,body:{}});
   assert.match(logout.r.headers.get('set-cookie'),/Max-Age=0/i);
   await call('/'+kind+'-staff/session',{cookie:cookieName+'='+renewedToken,status:401});
   await db.query('UPDATE staff_accounts SET session_version=session_version+1 WHERE id=?',[s.insertId]);
   assert.equal((await call('/'+kind+'-staff/session',{cookie:cookieName+'='+old,status:401})).r.headers.get('set-cookie'),null);
  }
 }finally{
  for(const id of staff)await db.query('DELETE FROM staff_accounts WHERE id=?',[id]);
  if(admin){await db.query('DELETE FROM admin_audit_log WHERE admin_id=?',[admin]);await db.query('DELETE FROM admin_users WHERE id=?',[admin]);}
  if(uid)await db.query('DELETE FROM users WHERE user_id=?',[uid]);
  await db.end();
 }
});
