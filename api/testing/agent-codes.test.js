import './guard.js';
import test from 'node:test';import assert from 'node:assert/strict';
import {getPool} from '../src/lib/db.js';
import {ensureAgentCode,backfillAgentCodes,normalizeAgentCode,agentCodesEnabled,resolveInviter,formatAgentCode} from '../src/services/agentCodes.js';
const base=process.env.AGENT_TEST_API||'http://127.0.0.1:4000';
const request=async(path,body,token)=>{const r=await fetch(base+'/api'+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});return{status:r.status,data:await r.json()}};
test('points codes: registration, lowercase, legacy links, ownership, duplicate/self prevention and preserved attribution',async()=>{
 const health=await(await fetch(base+'/health')).json();assert.equal(health.real_money,false);assert.equal(health.mode,'local-testing');const db=getPool();const suffix=String(Date.now()).slice(-9);let index=0;
 const register=(code,extra={})=>{index++;return request('/auth/register',{username:'agent'+String(suffix).slice(-5)+index,phone:'097'+suffix+index,password:'AgentTest#2026',language:'my',...(code===undefined?{}:{inviteCode:code}),...extra})};
 try{
  const a=await register();assert.equal(a.status,200);const b=await register();assert.equal(b.status,200);
  const own=await request('/agent/code/'+a.data.user_id,null,a.data.token);assert.equal(own.status,200);assert.match(own.data.code,/^AG[0-9]{3,}$/);const code=own.data.code;
  const oldCode='AG'+suffix+'OLD';await db.query('INSERT INTO agent_referral_codes(user_id,code) VALUES(?,?)',[a.data.user_id,oldCode]);assert.equal(String((await resolveInviter(db,oldCode.toLowerCase())).user_id),a.data.user_id);assert.equal(await ensureAgentCode(db,a.data.user_id),code);const oldReferral=await register(oldCode);assert.equal(oldReferral.status,200);assert.equal(String(oldReferral.data.inviter_id),a.data.user_id);
  await db.query('INSERT INTO agent_referral_short_codes(user_id,code) VALUES(?,?)',[a.data.user_id,'AG00XY']);try{const shortReferral=await register('ag00xy');assert.equal(shortReferral.status,200);assert.equal(String(shortReferral.data.inviter_id),a.data.user_id)}finally{await db.query('DELETE FROM agent_referral_short_codes WHERE user_id=?',[a.data.user_id])}
  assert.equal((await request('/agent/code/'+a.data.user_id,null,b.data.token)).status,403);
  const fresh=await register();assert.equal(fresh.status,200);assert.equal(fresh.data.inviter_id,null);
  const byCode=await register(code);assert.equal(byCode.status,200);assert.equal(String(byCode.data.inviter_id),a.data.user_id);
  const lower=await register(code.toLowerCase());assert.equal(lower.status,200);assert.equal(String(lower.data.inviter_id),a.data.user_id);
  const legacy=await register(a.data.user_id);assert.equal(legacy.status,200);assert.equal(String(legacy.data.inviter_id),a.data.user_id);
  assert.equal((await register('AGWRONG')).status,400);assert.equal((await register({bad:1})).status,400);
  assert.equal((await register(code,{username:a.data.username})).status,400);
  const[[player]]=await db.query('SELECT phone,inviter_id FROM users WHERE user_id=?',[byCode.data.user_id]);assert.equal((await register((await request('/agent/code/'+b.data.user_id,null,b.data.token)).data.code,{phone:player.phone})).status,400);
  const[[after]]=await db.query('SELECT inviter_id FROM users WHERE user_id=?',[byCode.data.user_id]);assert.equal(after.inviter_id,player.inviter_id);
  const concurrent=await Promise.all(Array.from({length:8},()=>ensureAgentCode(db,a.data.user_id)));assert(concurrent.every(value=>value===code));
  await db.query('DELETE FROM agent_referral_sequence WHERE user_id=?',[b.data.user_id]);await db.query('UPDATE users SET is_agent=1 WHERE user_id=?',[b.data.user_id]);
  const[before]=await db.query('SELECT user_id,inviter_id,second_inviter_id FROM users ORDER BY user_id');await backfillAgentCodes(db);const[afterMigration]=await db.query('SELECT user_id,inviter_id,second_inviter_id FROM users ORDER BY user_id');assert.deepEqual(afterMigration,before);assert((await ensureAgentCode(db,b.data.user_id)).startsWith('AG'));
  const reserved='AG'+suffix+'ABCDEF';await db.query('INSERT INTO agent_referral_codes(user_id,code) VALUES(?,?)',[999999901,reserved]);try{assert.equal(await resolveInviter(db,reserved),null);await assert.rejects(db.query('INSERT INTO agent_referral_codes(user_id,code) VALUES(?,?)',[999999902,reserved]),e=>e.code==='ER_DUP_ENTRY')}finally{await db.query('DELETE FROM agent_referral_codes WHERE user_id IN (999999901,999999902)')}
  await db.query('INSERT INTO agent_referral_short_codes(user_id,code) VALUES(?,?)',[999999903,'AGZZZZ']);try{assert.equal(await resolveInviter(db,'agzzzz'),null);await assert.rejects(db.query('INSERT INTO agent_referral_short_codes(user_id,code) VALUES(?,?)',[999999904,'AGZZZZ']),e=>e.code==='ER_DUP_ENTRY')}finally{await db.query('DELETE FROM agent_referral_short_codes WHERE user_id IN (999999903,999999904)')}
  for(const [id,expected] of [[1,'AG001'],[134,'AG134'],[999,'AG999'],[1000,'AG1000']])assert.equal(formatAgentCode(id),expected);assert.equal(normalizeAgentCode('ag001'),'AG001');assert.equal(await resolveInviter(db,'AG0001'),null);
  assert.equal(normalizeAgentCode(' ag1234 '),'AG1234');assert.equal(normalizeAgentCode('abc'),null);assert.equal(normalizeAgentCode(12),'12');
  const old=process.env.GALONE_TESTING,oldMode=process.env.GALONE_APP_MODE;try{process.env.GALONE_TESTING='false';delete process.env.GALONE_APP_MODE;assert.equal(agentCodesEnabled(),false);assert.equal(await resolveInviter(db,code),null);await assert.rejects(ensureAgentCode(db,a.data.user_id),/approved/);process.env.GALONE_APP_MODE='production';assert.equal(agentCodesEnabled(),true);assert.equal(await ensureAgentCode(db,a.data.user_id),code);assert.equal(String((await resolveInviter(db,code)).user_id),a.data.user_id)}finally{process.env.GALONE_TESTING=old;if(oldMode===undefined)delete process.env.GALONE_APP_MODE;else process.env.GALONE_APP_MODE=oldMode}
 }finally{await db.end()}
});

test('numeric allocation skips a historical code without reassigning it',async()=>{
 let sequence='1000',skipped=false;
 const db={query:async(sql,params)=>{
  if(sql.startsWith('SELECT CAST'))return [[{sequence_id:sequence}]];
  if(sql.startsWith('SELECT user_id FROM agent_referral_codes'))return [params[0]==='AG1000'?[{user_id:99}]:[]];
  if(sql.startsWith('UPDATE agent_referral_sequence')){skipped=true;sequence='1001';return [{affectedRows:1}]}
  throw Error('Unexpected allocation query');
 }};
 assert.equal(await ensureAgentCode(db,42),'AG1001');assert.equal(skipped,true);
});
