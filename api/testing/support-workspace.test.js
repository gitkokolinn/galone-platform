import './guard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import bcrypt from 'bcrypt';
import {getPool} from '../src/lib/db.js';
const base='http://127.0.0.1:4000/api/support-staff';
async function call(path,staff,body,status=200){const response=await fetch(base+path,{method:body?'POST':'GET',headers:{...(body?{'Content-Type':'application/json'}:{}),...(staff?{Cookie:staff.cookie,'X-Support-CSRF':staff.csrf}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(10000)});const data=await response.json();assert.equal(response.status,status,JSON.stringify(data));return{data,response}}
async function login(username=process.env.TEST_SUPPORT_STAFF_USERNAME,password=process.env.TEST_SUPPORT_STAFF_PASSWORD){const{data,response}=await call('/login',null,{username,password});return{csrf:data.csrf,cookie:response.headers.get('set-cookie').split(';')[0]}}
test('Saved replies persist, isolate staff, keep deletion, reject stale edits and deduplicate retries',{timeout:30000},async()=>{
 const db=getPool(),staff=await login(),nonce=randomUUID(),created=[];let otherId;
 try{
  await call('/saved-messages',null,undefined,401);
  const first=(await call('/saved-messages',staff)).data;assert(first.messages.length>=14);assert(first.messages.every(r=>r.body_my&&r.body_ch));
  const value={operation_id:nonce,title:'Local saved reply',category:'money',shortcut:'local',body_my:'ငွေသွင်းမှုကို စစ်ဆေးပေးနေပါတယ်။',body_ch:'正在核查充值。',favorite:true};
  const results=await Promise.all([call('/saved-messages',staff,value),call('/saved-messages',staff,value)]);assert.equal(results[0].data.id,results[1].data.id);const id=results[0].data.id;created.push(id);
  await call('/saved-messages',staff,{...value,title:'different'},409);
  const edit={...value,operation_id:randomUUID(),expected_version:1,title:'Updated reply'};const updated=(await call('/saved-messages/'+id,staff,edit)).data;assert.equal(updated.version,2);assert.equal((await call('/saved-messages/'+id,staff,edit)).data.version,2);
  await call('/saved-messages/'+id,staff,{...edit,operation_id:randomUUID(),title:'Stale edit'},409);
  const[insert]=await db.query("INSERT INTO staff_accounts(name,username,password_hash,role) VALUES(?,?,?,'support_staff')",['Saved fixture','saved_'+nonce.slice(0,12),await bcrypt.hash(nonce,4)]);otherId=insert.insertId;const other=await login('saved_'+nonce.slice(0,12),nonce);
  assert(!(await call('/saved-messages',other)).data.messages.some(r=>r.id===id));await call('/saved-messages/'+id,other,{...edit,operation_id:randomUUID(),expected_version:2},404);
  const use={operation_id:randomUUID()};await call('/saved-messages/'+id+'/use',staff,use);await call('/saved-messages/'+id+'/use',staff,use);await call('/saved-messages/'+id+'/use',other,{operation_id:randomUUID()},404);const used=(await call('/saved-messages',staff)).data.messages.find(m=>m.id===id);assert(used.last_used_at);assert.equal(used.version,2);
  await call('/saved-messages/'+id,staff,{operation_id:randomUUID(),expected_version:2,action:'delete'});assert(!(await call('/saved-messages',staff)).data.messages.some(r=>r.id===id));
  const[[audit]]=await db.query('SELECT COUNT(*) n FROM support_workspace_audit WHERE target_id=? AND action IN (\'saved-create\',\'saved-edit\',\'saved-delete\')',[id]);assert.equal(Number(audit.n),3);
  await call('/saved-messages',staff,{...value,operation_id:randomUUID(),body_my:'x'.repeat(2001)},400);
 }finally{if(created.length){await db.query('DELETE FROM support_workspace_audit WHERE target_id IN (?)',[created]);await db.query('DELETE FROM support_saved_messages WHERE id IN (?)',[created])}if(otherId){await db.query('DELETE FROM support_saved_messages WHERE staff_id=?',[otherId]);await db.query('DELETE FROM staff_accounts WHERE id=?',[otherId])}await db.end()}
});
