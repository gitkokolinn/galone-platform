import './guard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {getPool} from '../src/lib/db.js';

test('old pending rewards remain claimable across bounded owner-scoped pages',{timeout:30000},async()=>{
 const db=getPool(),base='http://127.0.0.1:4000/api',stamp=String(Date.now());
 const call=async(path,user,{body,expected=200}={})=>{
  const response=await fetch(base+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(user?{Authorization:'Bearer '+user.token}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(12000)});
  const data=await response.json();assert.equal(response.status,expected,JSON.stringify(data));return data;
 };
 try{
  const register=n=>call('/auth/register',null,{body:{username:'bp'+stamp.slice(-7)+n,phone:'095'+stamp+n,password:'InboxPagination2026',language:'my'}});
  const u=await register(1),other=await register(2);
  const[[welcome]]=await db.query("SELECT id FROM bonuses WHERE user_id=? AND bonus_type='register'",[u.user_id]);await call('/bonus/claim/'+welcome.id,u,{body:{}});
  const[old]=await db.query("INSERT INTO bonuses(user_id,amount,description,status,bonus_type) VALUES(?,1234,'old pending pagination fixture','pending','admin')",[u.user_id]);
  for(let i=0;i<23;i++)await db.query("INSERT INTO bonuses(user_id,amount,description,status,bonus_type,claimed_at) VALUES(?,500,'newer claimed fixture','claimed','admin',NOW())",[u.user_id]);
  for(let i=0;i<21;i++)await db.query("INSERT INTO bonuses(user_id,amount,description,status,bonus_type) VALUES(?,500,'newer pending fixture','pending','admin')",[u.user_id]);
  const first=await call('/bonuses/'+u.user_id+'?pending_only=true',u);
  assert.equal(first.total,22);assert.equal(first.unclaimed_count,22);assert.equal(first.bonuses.length,20);assert(first.bonuses.every(b=>b.status==='pending'));assert(first.has_more);
  const second=await call('/bonuses/'+u.user_id+'?pending_only=true&before_id='+first.next_before,u);
  assert.equal(second.total,22);assert.equal(second.bonuses.length,2);assert.equal(second.has_more,false);assert.equal(second.next_before,null);assert(second.bonuses.some(b=>b.id===old.insertId));
  assert.equal(new Set([...first.bonuses,...second.bonuses].map(b=>b.id)).size,22);
  const all=[];let before;
  do{const page=await call('/bonuses/'+u.user_id+(before?'?before_id='+before:''),u);assert.equal(page.total,46);all.push(...page.bonuses);before=page.next_before}while(before);
  assert.equal(all.length,46);assert.equal(new Set(all.map(b=>b.id)).size,46);assert(all.every((b,i)=>i===0||b.id<all[i-1].id));
  const receipts=await Promise.all([1,2].map(()=>fetch(base+'/bonus/claim/'+old.insertId,{method:'POST',headers:{Authorization:'Bearer '+u.token,'Content-Type':'application/json'},body:'{}'})));
  assert.equal(receipts.filter(r=>r.status===200).length,1);assert(receipts.every(r=>[200,400,409].includes(r.status)));
  const [[balance]]=await db.query('SELECT balance FROM users WHERE user_id=?',[u.user_id]);assert.equal(Number(balance.balance),3234);
  const pending=await call('/bonuses/'+u.user_id+'?pending_only=true&limit=100',u);assert.equal(pending.unclaimed_count,21);assert.equal(pending.total,21);assert(!pending.bonuses.some(b=>b.id===old.insertId));assert.equal(pending.has_more,false);
  await call('/bonuses/'+u.user_id,other,{expected:403});
  for(const cursor of ['0','-1','Infinity','bad','1.5'])await call('/bonuses/'+u.user_id+'?before_id='+cursor,u,{expected:400});
 }finally{await db.end()}
});
