import {getPool} from '../src/lib/db.js';
import {seedPayoutPath,seedPayoutReceipt} from './payout-fixture.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import WebSocket from 'ws';

// Run against an already started local testing backend only. No external requests.
const db=getPool();test.after(()=>db.end());
const base='http://127.0.0.1:4000/api';
async function request(path,{token,body,method='GET',status=200}={}) {
  if(/^\/bet\/(one|two|three)$/.test(path)&&body)body={...body,client_request_id:body.client_request_id||randomUUID()};
  if(body?.transfer_reference&&status===200)await seedPayoutPath(db,path);
  const r=await fetch(base+path,{method,headers:{...(body!==undefined?{'Content-Type':'application/json'}:{}),...(token?{Authorization:`Bearer ${token}`}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(10000)});
  const data=await r.json();
  assert.equal(r.status,status,`${method} ${path}: ${JSON.stringify(data)}`);
  return data;
}
const post=(path,body,token,status=200)=>request(path,{method:'POST',body,token,status});
async function socketMessages(path,send) {
  return new Promise((resolve,reject)=>{
    const ws=new WebSocket('ws://127.0.0.1:4000/ws/'+path);
    const messages=[]; const timer=setTimeout(()=>{ws.close();resolve({messages});},500);
    ws.on('open',()=>{if(send)ws.send(JSON.stringify(send));});
    ws.on('message',raw=>messages.push(JSON.parse(raw.toString())));
    ws.on('close',code=>{clearTimeout(timer);resolve({code,messages});});
    ws.on('error',reject);
  });
}
test('local account, wallet, game and live-update flow',{timeout:60000},async t=>{
  const admin=await post('/admin/auth/login',{email:'owner@example.test',password:'TestAdmin#2026'});
  const a=admin.token;
  const suffix=String(Date.now()).slice(-10);
  const user=await post('/auth/register',{username:'test_'+String(suffix).slice(-7),phone:'09'+suffix,password:'TestFlow#2026',language:'my'});
  const u=user.token,id=user.user_id;
  await t.test('login and full bootstrap',async()=>{
    const login=await post('/auth/login',{phone:'09'+suffix,password:'TestFlow#2026'});
    assert.equal(login.user_id,id);
    const init=await request('/init/'+id,{token:u});
    assert.equal(String(init.user.user_id),id);
    await post('/auth/login',{phone:'09'+suffix,password:'WrongPass#2026'},null,401);
    await post('/auth/register',{username:'weakuser',phone:'1234567',password:'123456'},null,400);
  });
  await t.test('private records and websockets require the correct identity',async()=>{
    await request('/user/1',{token:u,status:403});
    await request('/admin/dashboard',{status:401});
    assert.equal((await socketMessages(id)).code,4401);
    assert.equal((await socketMessages('1?token='+encodeURIComponent(u))).code,4401);
    const own=await socketMessages(id+'?token='+encodeURIComponent(u),{type:'get_balance'});
    assert.ok(own.messages.some(m=>m.type==='balance_update'));
    const guest=await socketMessages('guest',{type:'get_private_notifications'});
    assert.ok(guest.messages.some(m=>m.type==='drawing_update'));
    assert.ok(!guest.messages.some(m=>['balance_update','private_notifications_history','unclaimed_bonuses'].includes(m.type)));
  });
  let deposit;
  await t.test('deposit submission, approval and duplicate protection',async()=>{
    deposit=await post('/recharge',{user_id:id,amount:10000,method:'kpay',acc_name:'TEST ONLY',acc_number:'09000000000',transaction_number:'TEST-'+suffix},u);
    await post(`/admin/recharge/${deposit.recharge_id}/approve`,{},a);
    const before=(await request('/user/'+id,{token:u})).balance;
    assert.ok(before>=10000);
    await post(`/admin/recharge/${deposit.recharge_id}/approve`,{},a,400);
    assert.equal((await request('/user/'+id,{token:u})).balance,before);
    await post('/recharge',{user_id:id,amount:10000,method:'kpay',acc_name:'TEST ONLY',acc_number:'09000000000',transaction_number:'TEST-'+suffix},u,409);
  });
  let draw,bet;
  await t.test('game: bet, invalid amounts, close, settle once and credit winnings',async()=>{
    const current=await request('/drawing/current');
    if(current?.id && current.resultOne==='none') await post(`/testing/drawings/${current.id}/cancel`,{},a);
    draw=(await post('/testing/drawings/new',{},a)).id;
    const before=(await request('/user/'+id,{token:u})).balance;
    bet=await post('/bet/one',{user_id:id,play_id:draw,animal:'ကျား',amount:1000},u);
    assert.equal(bet.new_balance,before-1000);
    await post('/bet/one',{user_id:id,play_id:draw,animal:'ကျား',amount:-1000},u,400);
    await post('/bet/one',{user_id:id,play_id:draw,animal:'ကျား',amount:'1000'},u,400);
    await post('/bet/two',{user_id:id,play_id:draw,animal1:'ကျား',animal2:'ကျား',amount:1000},u,400);
    await post(`/testing/drawings/${draw}/close`,{},a);
    await post('/bet/one',{user_id:id,play_id:draw,animal:'ကျား',amount:1000},u,400);
    await post(`/testing/drawings/${draw}/settle`,{results:['ကျား','ကျား','ဆင်']},a);
    assert.equal((await request('/user/'+id,{token:u})).balance,before+2000);
    await post(`/testing/drawings/${draw}/settle`,{results:['ကျား','ကျား','ဆင်']},a,409);
    assert.equal((await request('/user/'+id,{token:u})).balance,before+2000);
    const result=await request('/bet/check/one/'+bet.bet_id,{token:u});
    assert.equal(result.won,true);
  });
  await t.test('withdrawal hold, rejection, duplicate protection and approval',async()=>{
    // Deposit turnover is 3x. Meet it through a real settled test bet first.
    const round=(await post('/testing/drawings/new',{},a)).id;
    await post('/bet/one',{user_id:'1',play_id:round,animal:'ကျား',amount:1000},u,403);
    // The isolated test user receives only dummy funds through the admin balance tool.
    await post(`/admin/users/${id}/adjust-balance`,{amount:100000,reason:'Local test balance',client_request_id:randomUUID()},a);
    await post('/bet/one',{user_id:id,play_id:round,animal:'ဆင်',amount:50000},u);
    await post(`/testing/drawings/${round}/close`,{},a);
    await post(`/testing/drawings/${round}/settle`,{results:['ဆင်','ကျား','ငါး']},a);
    const eligibility=await request('/withdraw/eligibility/'+id,{token:u});
    assert.equal(eligibility.canWithdraw,true,JSON.stringify(eligibility));
    const before=(await request('/user/'+id,{token:u})).balance;
    const body={user_id:id,amount:10000,method:'kpay',acc_name:'TEST ONLY',acc_number:'09000000000'};
    const w=await post('/withdraw',body,u);
    assert.equal(w.new_balance,before-10000);
    await post('/withdraw',body,u,400);
    await post(`/admin/withdraw/${w.withdraw_id}/reject`,{reason:'Local test rejection'},a);
    assert.equal((await request('/user/'+id,{token:u})).balance,before);
    await post(`/admin/withdraw/${w.withdraw_id}/reject`,{reason:'Repeated'},a,400);
    const w2=await post('/withdraw',body,u);
    await post(`/admin/withdraw/${w2.withdraw_id}/approve`,{transfer_reference:'03127'},a);
    assert.equal((await request('/user/'+id,{token:u})).balance,before-10000);
  });
  await t.test('pair and three-animal bets refund once; frozen accounts cannot spend',async()=>{
    const round=(await post('/testing/drawings/new',{},a)).id;
    const before=(await request('/user/'+id,{token:u})).balance;
    await post('/bet/two',{user_id:id,play_id:round,animal1:'ကျား',animal2:'ဆင်',amount:1000},u);
    await post('/bet/three',{user_id:id,play_id:round,animal1:'ကျား',animal2:'ဆင်',animal3:'ငါး',amount:1000},u);
    assert.equal((await request('/user/'+id,{token:u})).balance,before-4000);
    await post(`/admin/users/${id}/freeze`,{reason:'Local freeze test'},a);
    await post('/bet/one',{user_id:id,play_id:round,animal:'ကျား',amount:1000},u,403);
    await post(`/admin/users/${id}/unfreeze`,{},a);
    await post(`/testing/drawings/${round}/cancel`,{},a);
    assert.equal((await request('/user/'+id,{token:u})).balance,before);
    await post(`/testing/drawings/${round}/cancel`,{},a,409);
    assert.equal((await request('/user/'+id,{token:u})).balance,before);
  });
  await t.test('admin screens and external integrations',async()=>{
    for(const path of ['/admin/dashboard','/admin/users','/admin/drawings','/admin/recharge','/admin/withdraw','/admin/fraud','/admin/settings','/vip/'+id,'/cashback/'+id])await request(path,{token:path.startsWith('/admin')?a:u});
    await post('/auth/telegram/init',{},null,503);
    await post('/push/subscribe',{},u,503);
    await post('/broadcast/betting-open',{},null,404);
  });
});
