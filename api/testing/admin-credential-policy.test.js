import './guard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import {randomBytes} from 'node:crypto';
import {getPool} from '../src/lib/db.js';

const base='http://127.0.0.1:4000/api';
const prefix='galone-admin-bcrypt-sha256-v1:';
const first='က'.repeat(24)+'中文အဆုံး';
const other='က'.repeat(24)+'中文အခြား';
const token=id=>jwt.sign({admin_id:id,version:1},process.env.ADMIN_JWT_SECRET,{expiresIn:'10m'});
async function request(path,{body,auth,method=body?'POST':'GET',cookie,status=200}={}){
  const response=await fetch(base+path,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(auth?{Authorization:'Bearer '+auth}:{}),...(cookie?{Cookie:cookie}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(10000)});
  const data=await response.json();assert.equal(response.status,status,path+' status');
  return{response,data,cookie:response.headers.get('set-cookie')?.split(';')[0]};
}

test('admin and every staff role store full Unicode passwords and reject truncated legacy matches',{timeout:60000},async()=>{
  const db=getPool(),stamp=Date.now()+randomBytes(3).toString('hex'),adminEmails=[],staffNames=[],staffIds=[];let ownerId;
  const email=label=>{const value=label+'-'+stamp+'@example.test';adminEmails.push(value);return value};
  const username=label=>{const value='cred_'+label+'_'+stamp;staffNames.push(value);return value};
  try{
    const ownerEmail=email('owner');
    const[r]=await db.query("INSERT INTO admin_users(name,email,password,role) VALUES(?,?,?,'super_admin')",['Credential fixture',ownerEmail,await bcrypt.hash('LegacyOwnerShort#2026',4)]);
    ownerId=r.insertId;const auth=token(ownerId);
    await request('/admin/auth/login',{body:{email:ownerEmail,password:'LegacyOwnerShort#2026'}});

    const modernEmail=email('modern');
    const created=await request('/admin/admins',{auth,body:{name:'Credential fixture',email:modernEmail,password:first,role:'support_admin'}});
    const adminId=created.data.id;
    let[[saved]]=await db.query('SELECT password,session_version FROM admin_users WHERE id=?',[adminId]);
    assert(saved.password.startsWith(prefix));
    const original=await request('/admin/auth/login',{body:{email:modernEmail,password:first}});
    await request('/admin/auth/login',{body:{email:modernEmail,password:other},status:401});
    await request('/admin/admins/'+adminId,{auth,method:'PATCH',body:{password:other}});
    await request('/admin/auth/me',{auth:original.data.token,status:401});
    await request('/admin/auth/login',{body:{email:modernEmail,password:other}});
    await request('/admin/auth/login',{body:{email:modernEmail,password:first},status:401});
    const oldHash=await bcrypt.hash(first,4),legacyEmail=email('legacy');
    await db.query("INSERT INTO admin_users(name,email,password,role) VALUES(?,?,?,'support_admin')",['Legacy credential fixture',legacyEmail,oldHash]);
    for(const password of[first,other,'က'.repeat(24)])await request('/admin/auth/login',{body:{email:legacyEmail,password},status:401});

    for(const role of['live','finance','support']){
      const name=username(role);
      const created=await request('/admin/control/staff',{auth,body:{name:'Credential '+role,username:name,role:role+'_staff',password:first}});
      const id=created.data.id;staffIds.push(id);
      const[[stored]]=await db.query('SELECT password_hash FROM staff_accounts WHERE id=?',[id]);assert(stored.password_hash.startsWith(prefix));
      const login='/'+role+'-staff/login';
      const before=await request(login,{body:{username:name,password:first}});
      await request(login,{body:{username:name,password:other},status:401});
      await request('/admin/control/accounts/staff/'+id,{auth,method:'PATCH',body:{password:other}});
      await request('/'+role+'-staff/session',{cookie:before.cookie,status:401});
      await request(login,{body:{username:name,password:other}});
      await request(login,{body:{username:name,password:first},status:401});
    }
    const legacyName=username('legacy_finance');
    await db.query("INSERT INTO staff_accounts(name,username,password_hash,role) VALUES(?,?,?,'finance_staff')",['Legacy credential fixture',legacyName,oldHash]);
    for(const password of[first,other,'က'.repeat(24)])await request('/finance-staff/login',{body:{username:legacyName,password},status:401});
    const invalid=await request('/finance-staff/login',{body:{username:legacyName,password:first},status:401});
    const unknown=await request('/finance-staff/login',{body:{username:'missing_'+stamp,password:first},status:401});
    assert.deepEqual(invalid.data,unknown.data,'invalid long response cannot reveal a legacy account');
    await request('/admin/control/staff',{auth,body:{name:'Invalid fixture',username:'invalid_'+stamp,role:'finance_staff',password:'x'.repeat(129)},status:400});
  }finally{
    // Guarded disposable database only; do not alter bootstrapped staff/owner.
    if(ownerId)await db.query('DELETE FROM admin_audit_log WHERE admin_id=?',[ownerId]);
    for(const name of staffNames)await db.query('DELETE FROM staff_accounts WHERE username=?',[name]);
    for(const address of adminEmails)await db.query('DELETE FROM admin_users WHERE email=?',[address]);
    await db.end();
  }
});
