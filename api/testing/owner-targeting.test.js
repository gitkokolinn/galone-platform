import './guard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import {randomUUID} from 'node:crypto';
import {getPool} from '../src/lib/db.js';
import {outcomePatch} from '../../shared/ownerOutcome.js';
import {processOwnerCampaigns,campaignDetail} from '../src/services/ownerCampaigns.js';

test('amount-filtered lists, CSV and confirmed bonuses share exact settled recipients and freeze the preview',async()=>{
 const db=getPool(),stamp=randomUUID().slice(0,8),prefix='tr'+stamp,users=[],bets=[];const receiverIds=[],scheduleIds=[];let owner,drawing,campaign;
 const app={mysql:db,wsConnections:new Map(),broadcastToAdmins(){},broadcastToUser(){},log:{error:console.error,warn(){}}};
 try{
  const[a]=await db.query("INSERT INTO admin_users(name,email,password,role) VALUES('Target fixture',?,'no-login','super_admin')",[prefix+'@example.test']);owner=a.insertId;
  const token=jwt.sign({admin_id:owner,version:1},process.env.ADMIN_JWT_SECRET,{expiresIn:'10m'}),headers={Authorization:'Bearer '+token,'Content-Type':'application/json'};
  const call=async(path,body,status=200)=>{const r=await fetch('http://127.0.0.1:'+ (process.env.OWNER_TEST_API_PORT||'4000') +'/api/admin'+path,{headers,...(body?{method:'POST',body:JSON.stringify(body)}:{})});const text=await r.text();assert.equal(r.status,status,text);return r.headers.get('content-type').includes('json')?JSON.parse(text):text};
  const[d]=await db.query("INSERT INTO drawing(status,resultOne,resultTwo,resultThree,ended_at) VALUES('closed','ကျား','ဆင်','လိပ်','2026-11-20 12:00:00')");drawing=d.insertId;
  for(const[i,net]of[-5000,-15000,-4999,-15001,10000,0,null].entries()){
   const[u]=await db.query("INSERT INTO users(username,phone,password,balance,created_at) VALUES(?,?,'no-login',1000,'2026-01-01 00:00:00')",[prefix+i,'09'+prefix+i]);users.push(u.insertId);
   const[b]=await db.query("INSERT INTO requestone(user_id,play_id,resultOne,amount,commision,status,created_at) VALUES(?,?,'ကျား',100000,?,?,'2026-11-20 00:00:00')",[u.insertId,drawing,net===null?0:100000+net,net===null?'pending':net<0?'false':'true']);bets.push(b.insertId);
  }
  const filters={from:'2026-11-20',to:'2026-11-20',q:prefix,...outcomePatch({state:'lost',min:'5000',max:'15000'})},q=new URLSearchParams(filters),list=await call('/insights/users?'+q);
  assert.equal(list.total,2);assert.deepEqual(list.data.map(r=>r.user_id).sort((a,b)=>a-b),users.slice(0,2));assert.equal(list.summary.net,-20000);
  const csv=await call('/insights/users/export?'+q);assert(csv.includes(prefix+'0'));assert(csv.includes(prefix+'1'));for(let i=2;i<users.length;i++)assert(!csv.includes(prefix+i));
  const wins=await call('/insights/users?'+new URLSearchParams({...filters,...outcomePatch({state:'won',min:'10000',max:'10000'})}));assert.deepEqual(wins.data.map(r=>r.user_id),[users[4]]);
  const draft=await call('/campaigns/preview',{kind:'bonus',client_request_id:randomUUID(),selection:{mode:'filters',filters:{...filters,as_of:list.range.as_of}},title_my:'စမ်းသပ်ဆုကြေး',title_ch:'测试奖励',body_my:'စမ်းသပ်မှုအတွက် ဆုကြေးဖြစ်ပါသည်။',body_ch:'仅用于本地测试的奖励。',reason:'Disposable targeting verification',amount:2000,url:'/notifications?tab=bonus'});campaign=draft.campaign.id;
  assert.equal(draft.campaign.target_count,2);assert.equal(draft.campaign.total_amount,4000);assert.deepEqual(draft.recipients.data.map(r=>r.user_id).sort((a,b)=>a-b),users.slice(0,2));
  // A newly qualifying player cannot be silently added after the owner checked the preview.
  await db.query('UPDATE requestone SET commision=90000 WHERE id=?',[bets[2]]);assert.equal((await call('/insights/users?'+q)).total,3);
  await call('/campaigns/'+campaign+'/start',{expected_version:draft.campaign.version,client_request_id:draft.campaign.client_request_id});await processOwnerCampaigns(app);await processOwnerCampaigns(app);
  assert.equal((await campaignDetail(app,campaign)).summary.processed,2);
  const[awards]=await db.query('SELECT user_id,amount,status FROM bonuses WHERE user_id IN (?)',[users]);assert.deepEqual(awards.map(a=>a.user_id).sort((a,b)=>a-b),users.slice(0,2));assert(awards.every(a=>Number(a.amount)===2000&&a.status==='pending'));
  const[balances]=await db.query('SELECT balance FROM users WHERE user_id IN (?)',[users]);assert(balances.every(u=>Number(u.balance)===1000));
  // The same time slot is independent for KPay and Wave; invalid years fail before SQL.
  const {resolveDepositReceiver}=await import('../src/services/depositReceivers.js');
  for(const [i,method] of ['kpay','wave'].entries()){
   const phone='09'+String(Date.now()).slice(-8)+i,a=await call('/deposit-receivers/accounts',{method,phone,name:'Fixture '+method,is_default:false});receiverIds.push(a.id);
   await call('/deposit-receivers/schedules',{account_id:a.id,kind:'dated',starts_at:'0001-01-01T12:00:00Z',ends_at:'2035-01-01T06:30:00Z'},400);
   const slot=await call('/deposit-receivers/schedules',{account_id:a.id,kind:'dated',starts_at:'2035-01-01T05:30:00Z',ends_at:'2035-01-01T06:30:00Z'});scheduleIds.push(slot.id);
   assert.equal((await resolveDepositReceiver(db,method,{now:new Date('2035-01-01T06:00:00Z')})).id,a.id);
   await call('/deposit-receivers/schedules',{account_id:a.id,kind:'dated',starts_at:'2035-01-01T06:00:00Z',ends_at:'2035-01-01T07:00:00Z'},409);
  }

 }finally{
  if(scheduleIds.length)await db.query('DELETE FROM deposit_receiver_schedules WHERE id IN (?)',[scheduleIds]);if(receiverIds.length)await db.query('DELETE FROM deposit_receiver_accounts WHERE id IN (?)',[receiverIds]);
  if(campaign){const[rows]=await db.query('SELECT event_key FROM owner_campaign_recipients WHERE campaign_id=?',[campaign]);for(const r of rows)if(r.event_key)await db.query('DELETE FROM reward_push_events WHERE event_key=?',[r.event_key]);for(const t of ['owner_notification_meta','owner_campaign_recipients','owner_campaigns'])await db.query('DELETE FROM '+t+' WHERE '+(t==='owner_campaigns'?'id':'campaign_id')+'=?',[campaign])}
  for(const id of users){for(const t of ['requestone','bonuses','notifications','push_delivery','push_notifications'])await db.query('DELETE FROM '+t+' WHERE user_id=?',[id]);await db.query('DELETE FROM users WHERE user_id=?',[id])}
  if(drawing)await db.query('DELETE FROM drawing WHERE id=?',[drawing]);if(owner){await db.query('DELETE FROM admin_audit_log WHERE admin_id=?',[owner]);await db.query('DELETE FROM admin_users WHERE id=?',[owner])}await db.end();
 }
});
