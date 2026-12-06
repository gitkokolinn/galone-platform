import {seedPayoutReceipt} from './payout-fixture.js';
import './guard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {randomBytes} from 'node:crypto';
import {getPool} from '../src/lib/db.js';
import staffRoutes from '../src/routes/api/staff.js';
import {handleWalletUi} from '../../staff-bot/walletUi.mjs';
test('guided Telegram wallet -> staff connector -> real local money ledger, with duplicate and actor protection',{timeout:30000},async()=>{
 const db=getPool(),app=Fastify(),previous=process.env.STAFF_API_KEY,key=randomBytes(32).toString('hex');process.env.STAFF_API_KEY=key;
 app.decorate('mysql',db);app.decorate('wsConnections',new Map());
 for(const name of['broadcastToAll','broadcastToAdmins','broadcastToUser','broadcastPublicNotification'])app.decorate(name,()=>{});
 app.decorate('emitAdminTx',async()=>{});await app.register(staffRoutes,{prefix:'/staff'});await app.ready();
 const apiCalls=[],sent=[],state={},groups={control:'-101',deposit:'-102',withdraw:'-103',admin:'-104'};let messageId=100;
 const staff=async(path,body)=>{apiCalls.push(path);const r=await app.inject({url:'/staff'+path,method:body?'POST':'GET',headers:{'x-staff-key':key},...(body?{payload:body}:{})});assert.equal(r.statusCode,200,path);return r.json()};
 const api=async(path,body,token)=>{const r=await fetch('http://127.0.0.1:4000/api'+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});assert.equal(r.status,200,path);return r.json()};
 const balance=async id=>(await db.query('SELECT balance,withdraw_hold FROM users WHERE user_id=?',[id]))[0][0];
 const run=(type,args)=>handleWalletUi({c:{ready:true,groups},chat:groups[type],user:'111',isAdmin:true,state,api:staff,save:async()=>{},tg:async()=>{},send:async(chat,text,keyboard)=>{sent.push({chat,text,keyboard,message_id:++messageId});return{message_id:messageId}},...args});
 const callback=(type,id,action,mid=10)=>({data:`wallet:${action}:${type}:${id}`,message:{message_id:mid}});
 const reply=(type,value)=>run(type,{text:value,message:{reply_to_message:{message_id:sent.at(-1).message_id}}});
 try{
  const suffix=Date.now().toString().slice(-9),u=await api('/auth/register',{username:'tgready_'+String(suffix).slice(-4),phone:'09'+suffix,password:'WalletTest#2026',language:'my'});
  const deposit=await api('/recharge',{user_id:u.user_id,amount:5000,method:'kpay',acc_name:'TEST ONLY',acc_number:'09000000000',transaction_number:'tg-ready-'+suffix},u.token),id=deposit.recharge_id;
  await staff(`/requests/deposit/${id}/posted`,{chat_id:groups.deposit,message_id:10});
  await run('deposit',{callback:callback('deposit',id,'review')});await reply('deposit','၅၀၀၀');
  assert.equal(Number((await balance(u.user_id)).balance),0);
  const confirmation=sent.at(-1).message_id;await assert.rejects(()=>run('deposit',{user:'222',callback:callback('deposit',id,'confirm',confirmation)}));
  await run('deposit',{callback:callback('deposit',id,'confirm',confirmation)});const credited=Number((await balance(u.user_id)).balance);assert.ok(credited>=5000);
  await staff(`/deposit/${id}/approve`,{amount:5000,actor:'111'});assert.equal(Number((await balance(u.user_id)).balance),credited);
  // Isolated dummy fixture: funding/turnover setup for wallet tests, not a wager-rule bypass in the app.
  await db.query('UPDATE users SET balance=20000,turnover_done=turnover_required WHERE user_id=?',[u.user_id]);
  const create=async()=>api('/withdraw',{user_id:u.user_id,amount:5000,method:'kpay',acc_name:'TEST ONLY',acc_number:'09000000000'},u.token);
  const first=(await create()).withdraw_id;assert.equal(Number((await balance(u.user_id)).balance),15000);
  await staff(`/requests/withdraw/${first}/posted`,{chat_id:groups.withdraw,message_id:20});
  await run('withdraw',{callback:callback('withdraw',first,'reject',20)});await reply('withdraw','စမ်းသပ် အကောင့်အချက်အလက် မှားနေပါသည်');
  assert.equal(Number((await balance(u.user_id)).withdraw_hold),5000);
  await run('withdraw',{callback:callback('withdraw',first,'confirm',sent.at(-1).message_id)});assert.equal(Number((await balance(u.user_id)).balance),20000);assert.equal(Number((await balance(u.user_id)).withdraw_hold),0);
  await staff(`/withdraw/${first}/cancel`,{reason:'duplicate test',actor:'111'});assert.equal(Number((await balance(u.user_id)).balance),20000);
  const second=(await create()).withdraw_id;await staff(`/requests/withdraw/${second}/posted`,{chat_id:groups.withdraw,message_id:30});
  await run('withdraw',{callback:callback('withdraw',second,'review',30)});await reply('withdraw','၅၀၀၀');await reply('withdraw','၀၃၁၂၇');const confirm=sent.at(-1).message_id;
  const denied=await staff(`/withdraw/${second}/complete`,{actor:'222'});assert.equal(denied.result,'claimed_by_other');assert.equal(Number((await balance(u.user_id)).withdraw_hold),5000);
  await seedPayoutReceipt(db,'withdraw',second,'111');
  await run('withdraw',{callback:callback('withdraw',second,'confirm',confirm)});assert.equal(Number((await balance(u.user_id)).balance),15000);assert.equal(Number((await balance(u.user_id)).withdraw_hold),0);
  await seedPayoutReceipt(db,'withdraw',second,'111');
  await staff(`/withdraw/${second}/complete`,{actor:'111'});assert.equal(Number((await balance(u.user_id)).balance),15000);
  const[[ledger]]=await db.query("SELECT COUNT(*) AS n FROM transactions WHERE ref_type='withdraw' AND ref_id=? AND type='withdraw'",[second]);assert.equal(ledger.n,1);
  assert.equal(apiCalls.filter(p=>p===`/deposit/${id}/approve`).length,2); // guided approval plus the intentional duplicate check
 }finally{process.env.STAFF_API_KEY=previous;await new Promise(resolve=>setTimeout(resolve,100));await app.close();await db.end()}
});
