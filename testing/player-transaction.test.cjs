const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),ts=require('../user/node_modules/typescript'),{webcrypto}=require('node:crypto');
const root=path.resolve(__dirname,'..');
function fixture(file,{storage=new Map(),axios={},navigator={},window={},fetch=()=>{throw Error('Unexpected fetch')},Notification={permission:'granted'},shortTimers=false}={}){
 const exports={},localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)};
 const context={exports,require:name=>name==='axios'?axios:name==='react'?{}:name==='../config'?{TEST_API_BASE:'http://127.0.0.1:4201/api'}:name==='../i18n'?{translate:k=>k}:name==='./lastBetAmount'?fixture('user/src/utils/lastBetAmount.ts',{storage}).exports:name==='./betLimits'?fixture('api/src/services/betAmounts.js').exports:(()=>{throw Error('Unexpected import '+name)})(),localStorage,window:{isSecureContext:true,Notification,...window,dispatchEvent(){}},navigator,Notification,fetch,crypto:webcrypto,TextEncoder,Event,AbortController,AbortSignal,Uint8Array,setTimeout:(fn,ms)=>setTimeout(fn,shortTimers?Math.min(ms,5):ms),clearTimeout,console};
 vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root,file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,context,{filename:file});
 return{exports,storage,localStorage};
}
const axiosError=(status,data={})=>Object.assign(Error('HTTP '+status),{isAxiosError:true,response:{status,data}});
const original={user_id:'7',play_id:100,animal:'ကျား',amount:500};
test('unknown bet keeps immutable identity across module reload, blocks changed stake, and lets a confirmed new intent proceed',async()=>{
 const storage=new Map(),sent=[],axios={isAxiosError:e=>!!e.isAxiosError,get:async()=>{throw axiosError(404)},post:async(_,body)=>{sent.push(JSON.parse(JSON.stringify(body)));throw Error('lost response')}};
 let f=fixture('user/src/utils/betSubmission.ts',{storage,axios}).exports;
 await assert.rejects(f.submitBet('one',original),/bet_outcome_unknown/);const id=f.pendingBet('7').body.client_request_id;assert.equal(sent.length,1);
 await assert.rejects(f.submitBet('one',{...original,amount:1000}),/bet_pending_first/);assert.equal(sent.length,1);
 f=fixture('user/src/utils/betSubmission.ts',{storage,axios}).exports;assert.equal(f.pendingBet('7').body.client_request_id,id);
 axios.post=async(_,body)=>{sent.push(JSON.parse(JSON.stringify(body)));return{data:{status:'success',bet_id:9}}};
 const result=await f.submitBet('one',original);assert.equal(result.bet_id,9);assert.deepEqual(sent[0],sent[1]);assert.equal(f.pendingBet('7'),null);
 await f.submitBet('one',original);assert.notEqual(sent[2].client_request_id,id);
});
test('lost response recovers committed receipt without another POST and durable rejection ends its original intent',async()=>{
 let posts=0,known=false;
 const axios={isAxiosError:e=>!!e.isAxiosError,post:async()=>{posts++;known=true;throw Error('response dropped')},get:async()=>{if(!known)throw axiosError(404);return{data:{status:'confirmed',status_code:200,response:{bet_id:13}}}}};
 const f=fixture('user/src/utils/betSubmission.ts',{axios}).exports;assert.equal((await f.submitBet('one',original)).bet_id,13);assert.equal(posts,1);assert.equal(f.pendingBet('7'),null);
 known=false;axios.post=async()=>{throw axiosError(400,{detail:'Closed',action_rejected:true})};await assert.rejects(f.submitBet('one',original));assert.equal(f.pendingBet('7'),null);
 axios.post=async()=>{throw axiosError(403,{detail:'Frozen'})};await assert.rejects(f.submitBet('one',original));assert(f.pendingBet('7'),'authorization failure alone cannot discard an uncertain receipt');
});
test('only confirmed bets remember their per-choice amount, including recovered receipts, without mixing accounts',async()=>{
 const storage=new Map(),saved=fixture('user/src/utils/lastBetAmount.ts',{storage}).exports;
 assert.equal(saved.lastBetAmount('7'),'1000');
 const recent={one_bets:[{amount:3000,created_at:'2026-12-04T01:00:00Z'}],two_bets:[{amount:2000,created_at:'2026-12-04T02:00:00Z'}]};
 assert.equal(saved.lastBetAmount('7',recent),'2000');
 const axios={isAxiosError:e=>!!e.isAxiosError,get:async()=>{throw axiosError(404)},post:async()=>{throw Error('lost response')}};
 const f=fixture('user/src/utils/betSubmission.ts',{storage,axios}).exports;
 await assert.rejects(f.submitBet('three',{user_id:'7',play_id:100,animal1:'ကျား',animal2:'ဆင်',animal3:'ငါး',amount:5000}));
 assert.equal(saved.lastBetAmount('7'),'1000','uncertain submissions are not remembered');
 axios.get=async()=>({data:{status:'confirmed',status_code:200,response:{bet_ids:[1,2,3],total_amount:15000}}});
 await f.retryBet(f.pendingBet('7'));
 assert.equal(saved.lastBetAmount('7'),'5000','three-choice bets remember the input, not the combined debit');
 assert.equal(saved.lastBetAmount('7',recent),'2000','fresh account history takes priority over a preference from this browser');
 assert.equal(saved.lastBetAmount('8'),'1000');assert.equal(saved.lastBetAmount(null),'1000');
 axios.post=async()=>{throw axiosError(400,{detail:'Closed',action_rejected:true})};
 await assert.rejects(f.submitBet('one',{...original,amount:7000}));
 assert.equal(saved.lastBetAmount('7'),'5000','rejection preserves the last confirmed amount');
 storage.set('bet:last-amount:v1:8','500.5');assert.equal(saved.lastBetAmount('8'),'1000');
 const set=storage.set.bind(storage);storage.set=(key,value)=>{if(key.startsWith('bet:last-amount:'))throw Error('preference storage unavailable');return set(key,value)};
 axios.post=async()=>({data:{bet_id:4}});
 assert.equal((await f.submitBet('one',{...original,amount:6000})).bet_id,4,'preference failure cannot fail a confirmed bet');
});
test('push registration, worker-ready, public-key body, subscription and POST are all bounded',async()=>{
 const forever=()=>new Promise(()=>{}),subscription={toJSON:()=>({endpoint:'https://example.test/push',keys:{auth:'test',p256dh:'test'}})};
 for(const stage of ['register','ready','key','key-body','subscription','post']){
  const registration={pushManager:{getSubscription:stage==='subscription'?forever:async()=>subscription}};
  const navigator={serviceWorker:{register:stage==='register'?forever:async()=>registration,ready:stage==='ready'?forever():Promise.resolve(registration)}};
  const fetch=async url=>url.endsWith('/public-key')?(stage==='key'?forever():{ok:true,json:stage==='key-body'?forever:async()=>({enabled:true,public_key:'unused-with-existing-subscription'})}):(stage==='post'?forever():{ok:true});
  const f=fixture('user/src/utils/pushNoti.ts',{navigator,fetch,window:{PushManager:{}},shortTimers:true}).exports;
  await assert.rejects(f.subscribeToPush(),/push_connection_timeout/,stage);
 }
});
test('push retry reuses granted permission and refuses to register a late subscription for a changed login',async()=>{
 const storage=new Map([['token','owner']]);let asks=0,post=0,resolve;
 const subscription={toJSON:()=>({endpoint:'fixture',keys:{}})},navigator={serviceWorker:{register:async()=>({pushManager:{getSubscription:()=>new Promise(r=>{resolve=r})}}),ready:Promise.resolve({})}};
 const f=fixture('user/src/utils/pushNoti.ts',{storage,navigator,Notification:{permission:'granted',requestPermission:async()=>{asks++;return'granted'}},window:{PushManager:{}},fetch:async url=>{if(!url.endsWith('/public-key'))post++;return{ok:true,json:async()=>({enabled:true,public_key:'fixture'})}}}).exports;
 const pending=f.subscribeToPush();while(!resolve)await new Promise(r=>setTimeout(r,1));storage.set('token','another-user');resolve(subscription);await assert.rejects(pending,/push_account_changed/);assert.equal(asks,0);assert.equal(post,0);
});
test('logout retains only a non-secret pending marker and confirms server revocation before dismissing it',async()=>{
 let closed=false;const client={post:async()=>{if(!closed)throw axiosError(503)},get:async()=>{if(closed)throw axiosError(401);return{data:{user_id:'7'}}}};
 const storage=new Map(),f=fixture('user/src/utils/logoutConfirmation.ts',{storage,axios:{create:()=>client,isAxiosError:e=>!!e.isAxiosError}}).exports;
 f.beginLogout('7','private-token');assert(!JSON.stringify([...storage]).includes('private-token'));assert.equal(await f.confirmLogout(),false);assert.equal(f.logoutPending().userId,'7');closed=true;assert.equal(await f.confirmLogout(),true);assert.equal(f.logoutPending(),null);
});

test('an explicitly disabled push service preserves the existing supported fallback without trapping welcome claim',async()=>{
 const navigator={serviceWorker:{register:async()=>({}),ready:Promise.resolve({})}};
 const f=fixture('user/src/utils/pushNoti.ts',{navigator,window:{PushManager:{}},fetch:async()=>({ok:true,json:async()=>({enabled:false})})}).exports;
 assert.equal(await f.subscribeToPush(),false);
});
