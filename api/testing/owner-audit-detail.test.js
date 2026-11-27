import './guard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import {randomUUID} from 'node:crypto';
import {getPool} from '../src/lib/db.js';
test('owner audit drilldown reads all departments, excludes secrets and denies nonowners',async()=>{
 const db=getPool(),tag=randomUUID(),admins=[],logs=[];let staff,user,chat;
 try{
  for(const role of ['super_admin','support_admin']){const[r]=await db.query("INSERT INTO admin_users(name,email,password,role) VALUES('Audit fixture',?,'no-login',?)",[role+tag+'@example.test',role]);admins.push(r.insertId)}
  const[s]=await db.query("INSERT INTO staff_accounts(name,username,password_hash,role) VALUES('Audit staff',?,'no-login','support_staff')",['audit'+tag]);staff=s.insertId;
  const[u]=await db.query("INSERT INTO users(username,phone,password) VALUES(?,?,'no-login')",['ad'+tag.slice(0,8),'09'+tag]);user=u.insertId;
  const[c]=await db.query("INSERT INTO support_conversations(user_id,status) VALUES(?,'open')",[user]);chat=c.insertId;
  const[a]=await db.query("INSERT INTO admin_audit_log(admin_id,action,target_type,target_id,detail) VALUES(?,'adjust_balance','user',?,?)",[admins[0],String(user),JSON.stringify({reason:'Local audited correction',old_balance:12000,new_balance:10000,password:'secret-password',api_key:'secret-key'})]);logs.push(['admin_audit_log','admin',a.insertId]);
  const[f]=await db.query("INSERT INTO finance_audit(staff_id,action,target_type,target_id,detail) VALUES(?,'note','user',?,?)",[staff,user,JSON.stringify({reason:'Finance check',amount:5000})]);logs.push(['finance_audit','finance',f.insertId]);
  const[l]=await db.query("INSERT INTO staff_action_audit(staff_id,action,drawing_id,outcome) VALUES(?,'close',NULL,'success')",[staff]);logs.push(['staff_action_audit','live',l.insertId]);
  const[m]=await db.query("INSERT INTO support_chat_audit(staff_id,conversation_id,action) VALUES(?,?,'resolve')",[staff,chat]);logs.push(['support_chat_audit','chat',m.insertId]);
  const call=async(key,actor=admins[0])=>{const r=await fetch('http://127.0.0.1:4000/api/admin/control/audit/'+key,{headers:{Authorization:'Bearer '+jwt.sign({admin_id:actor,version:1},process.env.ADMIN_JWT_SECRET,{expiresIn:'10m'})}});return{status:r.status,data:await r.json()}};
  for(const[,source,id]of logs){const response=await call(source+'-'+id);assert.equal(response.status,200,JSON.stringify(response.data));assert.equal(response.data.source,source);assert.equal(response.data.id,source+'-'+id);assert(!JSON.stringify(response.data).includes('secret-'))}
  const d=(await call('admin-'+a.insertId)).data;assert.equal(d.details.find(r=>r.key==='new_balance').value,'10000');assert.equal((await call('admin-'+a.insertId,admins[1])).status,403);assert.equal((await call('constructor-1')).status,400);assert.equal((await call('admin-900000000000')).status,404);
 }finally{for(const[table,,id]of logs)await db.query('DELETE FROM '+table+' WHERE id=?',[id]);if(chat)await db.query('DELETE FROM support_conversations WHERE id=?',[chat]);if(user)await db.query('DELETE FROM users WHERE user_id=?',[user]);if(staff)await db.query('DELETE FROM staff_accounts WHERE id=?',[staff]);if(admins.length)await db.query('DELETE FROM admin_users WHERE id IN (?)',[admins]);await db.end()}
});
