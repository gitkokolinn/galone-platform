import './guard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import {randomUUID} from 'node:crypto';
import {getPool} from '../src/lib/db.js';
test('operational status is owner-only, reports disabled workers honestly and excludes provider credentials',async()=>{
 const db=getPool(),ids=[];try{
  for(const role of ['super_admin','support_admin']){const[r]=await db.query("INSERT INTO admin_users(name,email,password,role) VALUES('Operations fixture',?,'no-login',?)",[randomUUID()+'@example.test',role]);ids.push(r.insertId)}
  const call=async(id)=>fetch('http://127.0.0.1:4000/api/admin/insights/operations',{headers:id?{Authorization:'Bearer '+jwt.sign({admin_id:id,version:1},process.env.ADMIN_JWT_SECRET,{expiresIn:'10m'})}:{}});
  const response=await call(ids[0]);assert.equal(response.status,200);const data=await response.json();assert.equal(data.cashback.enabled,false);assert.equal(data.automation.enabled,false);assert.equal(data.push.configured,false);assert.equal(typeof data.automation.recipients.pending,'number');assert.equal(typeof data.automation.recipients.failed,'number');assert(Number.isFinite(Date.parse(data.cashback.next_at)));assert(!Object.keys(data.translation).some(k=>/key|secret|token/.test(k)));assert.equal((await call(ids[1])).status,403);assert.equal((await call()).status,401);
 }finally{if(ids.length)await db.query('DELETE FROM admin_users WHERE id IN (?)',[ids]);await db.end()}
});
