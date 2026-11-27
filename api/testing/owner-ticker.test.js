import './guard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import {randomUUID} from 'node:crypto';
import {getPool} from '../src/lib/db.js';
test('ticker writes validate merged schedules, remain atomic and replay exactly once across concurrent retries',async()=>{
 const db=getPool(),stamp=randomUUID(),created=[],admins=[];let token;
 const call=async(path,body,method='POST',auth=token)=>{const r=await fetch('http://127.0.0.1:4000/api/admin/ticker'+path,{method,headers:{Authorization:'Bearer '+auth,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});return{status:r.status,data:await r.json()}};
 try{
  for(let i=0;i<2;i++){const[r]=await db.query("INSERT INTO admin_users(name,email,password,role) VALUES('Ticker fixture',?,'not-a-login','super_admin')",[stamp+i+'@example.test']);admins.push(r.insertId)}token=jwt.sign({admin_id:admins[0],version:1},process.env.ADMIN_JWT_SECRET,{expiresIn:'10m'});
  const key=randomUUID(),payload={client_request_id:key,text_my:stamp+' စာ',text_zh:'测试',start_at:'2035-01-01T05:30:00Z',end_at:'2035-01-01T06:30:00Z',publish_now:false,enabled:true};
  const[first,second]=await Promise.all([call('',payload),call('',payload)]);assert.equal(first.status,200);assert.equal(second.status,200);assert.equal(first.data.id,second.data.id);created.push(first.data.id);const[[n]]=await db.query('SELECT COUNT(*) n FROM ticker_announcements WHERE text_my=?',[payload.text_my]);assert.equal(n.n,1);
  assert.equal((await call('',{...payload,text_my:'changed'})).status,409);assert.equal((await call('/by-key/'+key,null,'GET')).data.id,first.data.id);assert.equal((await call('/by-key/'+key,null,'GET',jwt.sign({admin_id:admins[1],version:1},process.env.ADMIN_JWT_SECRET,{expiresIn:'10m'}))).data.found,false);
  const invalid=await call('/'+first.data.id,{client_request_id:randomUUID(),start_at:'2035-01-01T07:30:00Z'},'PATCH');assert.equal(invalid.status,400);const[[unchanged]]=await db.query('SELECT start_at,end_at FROM ticker_announcements WHERE id=?',[first.data.id]);assert.equal(unchanged.start_at.toISOString(),'2035-01-01T05:30:00.000Z');
  const updateKey=randomUUID(),edit={client_request_id:updateKey,text_my:stamp+' ပြင်ပြီး',start_at:'2035-01-01T06:00:00Z'};assert.equal((await call('/'+first.data.id,edit,'PATCH')).status,200);assert.equal((await call('/'+first.data.id,edit,'PATCH')).status,200);
  const invalidKey=randomUUID();assert.equal((await call('',{client_request_id:invalidKey,text_my:stamp+' invalid',text_zh:'失败',end_at:'2020-01-01T00:00:00Z',publish_now:true})).status,400);const[[bad]]=await db.query('SELECT COUNT(*) n FROM ticker_announcements WHERE text_my=?',[stamp+' invalid']);assert.equal(bad.n,0);assert.equal((await call('/by-key/'+invalidKey,null,'GET')).data.found,false);
  assert.equal((await call('',{...payload,client_request_id:randomUUID(),start_at:'2035-02-30T05:30:00Z'})).status,400);
  // Deleting a ticker must not make a delayed retry create it again.
  await db.query('DELETE FROM ticker_announcements WHERE id=?',[first.data.id]);assert.equal((await call('',payload)).data.id,first.data.id);assert.equal((await call('/by-key/'+key,null,'GET')).data.ticker,null);
  const list=await call('?status=scheduled&limit=1',null,'GET');assert.equal(list.status,200);assert(list.data.data.every(r=>r.status==='scheduled'));assert.equal((await call('?status=unknown',null,'GET')).status,400);
 }finally{
  if(created.length)await db.query('DELETE FROM ticker_announcements WHERE id IN (?)',[created]);if(admins.length){await db.query('DELETE FROM admin_ticker_operations WHERE admin_id IN (?)',[admins]);await db.query('DELETE FROM admin_audit_log WHERE admin_id IN (?)',[admins]);await db.query('DELETE FROM admin_users WHERE id IN (?)',[admins])}await db.end();
 }
});
