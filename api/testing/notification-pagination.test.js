import './guard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {getPool} from '../src/lib/db.js';
test('old unread private and public system notices paginate with isolated read receipts',{timeout:30000},async()=>{
 const db=getPool(),base='http://127.0.0.1:4000/api',stamp=String(Date.now());let globalId;
 const call=async(path,u,{method='GET',body,expected=200}={})=>{const r=await fetch(base+path,{method,headers:{'Content-Type':'application/json',...(u?{Authorization:'Bearer '+u.token}:{})},...(method==='GET'?{}:{body:JSON.stringify(body??{})}),signal:AbortSignal.timeout(12000)});const d=await r.json();assert.equal(r.status,expected,JSON.stringify(d));return d};
 try{
  const make=n=>call('/auth/register',null,{method:'POST',body:{username:'np'+stamp.slice(-7)+n,phone:'097'+stamp+n,password:'NoticePagination2026',language:'my'}}),u=await make(1),other=await make(2);
  await db.query('DELETE FROM notifications WHERE user_id=?',[u.user_id]);
  const addPrivate=async seen=>{const[r]=await db.query("INSERT INTO notifications(user_id,type,notification,myanmar_notification,is_seen,mode) VALUES(?,'bonus','Pagination fixture','စမ်းသပ်အသိပေးချက်',?,'info')",[u.user_id,seen]);return r.insertId};
  const old=await addPrivate(0);for(let i=0;i<24;i++)await addPrivate(1);for(let i=0;i<21;i++)await addPrivate(0);
  const first=await call('/notifications/private/'+u.user_id+'?unread_only=true',u);assert.equal(first.count,22);assert.equal(first.unread_count,22);assert.equal(first.notifications.length,20);assert(first.has_more);assert(first.notifications.every(n=>!n.read&&n.message==='စမ်းသပ်အသိပေးချက်'));
  const second=await call('/notifications/private/'+u.user_id+'?unread_only=true&before_id='+first.next_before,u);assert.equal(second.notifications.length,2);assert(second.notifications.some(n=>n.id===old));assert.equal(second.next_before,null);
  const once=await call('/notifications/mark-seen/'+old,u,{method:'PUT'}),twice=await call('/notifications/mark-seen/'+old,u,{method:'PUT'});assert.equal(once.updated,1);assert.equal(twice.updated,0);
  assert.equal((await call('/notifications/private/'+u.user_id+'?unread_only=true',u)).unread_count,21);
  await call('/notifications/private/'+u.user_id,other,{expected:403});
  const all=await call('/notifications/private/'+u.user_id+'?limit=100',u);assert.equal(all.count,46);assert.equal(all.notifications.length,46);assert(all.notifications.every(n=>String(n.user_id)===String(u.user_id)));
  await call('/notifications/system/mark-all-seen/'+u.user_id,u,{method:'PUT'});
  const addSystem=async(user,seen)=>{const[r]=await db.query("INSERT INTO system_notifications(user_id,title,message,notification_type,is_seen) VALUES(?,'Pagination fixture','Local dummy notice','info',?)",[user,seen]);return r.insertId};
  const own=await addSystem(u.user_id,0);globalId=await addSystem(null,0);for(let i=0;i<24;i++)await addSystem(u.user_id,1);for(let i=0;i<20;i++)await addSystem(u.user_id,0);
  const s1=await call('/notifications/system/'+u.user_id+'?unread_only=true',u);assert.equal(s1.count,22);assert.equal(s1.notifications.length,20);assert(s1.has_more);
  const s2=await call('/notifications/system/'+u.user_id+'?unread_only=true&before_id='+s1.next_before,u);assert.equal(s2.notifications.length,2);assert(s2.notifications.some(n=>n.id===globalId));assert(s2.notifications.some(n=>n.id===own));assert.equal(s2.has_more,false);
  await call('/notifications/system/mark-seen/'+globalId,u,{method:'PUT'});
  assert.equal((await call('/notifications/item/system/'+globalId,u)).notification.read,true);assert.equal((await call('/notifications/item/system/'+globalId,other)).notification.read,false);
  await call('/notifications/system/'+u.user_id,other,{expected:403});
  for(const type of ['private','system'])for(const cursor of ['0','bad','1.5'])await call('/notifications/'+type+'/'+u.user_id+'?before_id='+cursor,u,{expected:400});
 }finally{if(globalId){await db.query('DELETE FROM system_notification_reads WHERE notification_id=?',[globalId]);await db.query('DELETE FROM system_notifications WHERE id=?',[globalId])}await db.end()}
});
