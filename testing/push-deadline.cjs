// Push permission remains a browser decision; technical failures must be retryable.
// Compiled auth/registration reward UI. Every API/WS/media/account/reward action is a fixture.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const base=process.env.PUSH_DEADLINE_BASE||'http://127.0.0.1:4201',origin=new URL(base).origin,local=['127.0.0.1','localhost'].includes(new URL(base).hostname),out=process.env.PUSH_DEADLINE_OUT||'/tmp/galone-push-deadline';
assert(local||(process.env.PUSH_DEADLINE_HOSTED==='1'&&base==='https://galonegalone.com'),'Hosted tests require opt-in and fully mocked account/reward operations');fs.mkdirSync(out,{recursive:true});
const labels={my:require('../user/src/locales/my.json'),ch:require('../user/src/locales/ch.json')},stamp=()=>new Date().toISOString(),pushOnly=process.env.AUTH_UI_PUSH_ONLY==='1',report={mode:'All API/WS/account/bonus/push operations mocked; no production writes',layouts:[],flows:[],preview:[]};
(async()=>{const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox'],...(!local&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{})});
 async function setup(language='my',options={}){
  const state={pushAsked:false,pushAnswers:[],bonusReadFails:false,language,signed:!!options.member,balance:0,registers:[],logins:[],claims:0,credits:0,claimMode:options.claimMode||'success',holdAuth:false,held:[],holdClaim:false,claimWaiters:[],calls:[],errors:[],bonus:{id:501,amount:options.amount||2000,bonus_type:'register',description:'Server registration reward',status:options.claimed?'claimed':'pending',created_at:stamp(),claimed_at:null}},user=()=>({user_id:'42',username:'Auth Fixture',phone:'09123456789',balance:state.balance,commission_balance:0,verified_recharge_amount:0,total_wagered:0,last_recharge_amount:0,role:'user',is_frozen:false,vip_level:1,lifetime_deposit:0,language});
  const drawing={id:999990,status:'closed',operation:'break',resultOne:'none',resultTwo:'none',resultThree:'none',game_paused:false,created_at:stamp(),ended_at:stamp(),betting_state:{type:'closed_for_today',can_bet:false,results:[]}},settings={video:'',video_status:'pause',betting_status:'open'},empty={history:[],rounds:[],notifications:[],bonuses:[],pending_withdrawals:[],pending_recharges:[],pending_commission_withdrawals:[],unread_count:0,unclaimed_count:0,count:0,one_bets:[],two_bets:[],videos:[]};
  const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',ignoreHTTPSErrors:!local,reducedMotion:'reduce'});
  await c.addInitScript(({language,member,marker})=>{localStorage.setItem('language',language);if(member)localStorage.setItem('token','auth-fixture-token');if(marker)sessionStorage.setItem('galone.registration-welcome.v1',marker)},{language,member:!!options.member,marker:options.marker||null});
  if(options.push)await c.addInitScript(()=>{const fake={permission:'default',requestPermission:async()=>{window.__permissionCalls=(window.__permissionCalls||0)+1;fake.permission='denied';return 'denied'}};Object.defineProperty(window,'Notification',{value:fake,configurable:true});Object.defineProperty(navigator.serviceWorker,'register',{value:async()=>({}),configurable:true});Object.defineProperty(navigator.serviceWorker,'ready',{value:Promise.resolve({}),configurable:true})});
  await c.routeWebSocket('**/*',ws=>ws.onMessage(()=>{}));
  await c.route('**/*',async route=>{const req=route.request(),url=new URL(req.url()),p=url.pathname;if(url.origin!==origin)return route.abort();if(!p.startsWith('/api/'))return route.continue();state.calls.push({path:p,method:req.method()});const json=(data,status=200)=>route.fulfill({json:data,status}).catch(()=>{});
   if(p==='/api/auth/register'||p==='/api/auth/login'){
    assert.equal(req.method(),'POST');const data=req.postDataJSON(),signup=p.endsWith('/register');(signup?state.registers:state.logins).push(data);if(state.holdAuth)await new Promise(r=>state.held.push(r));state.signed=true;
    return json({...user(),username:signup?data.username:user().username,token:'auth-fixture-token',register_bonus:signup?state.bonus.amount:undefined});
   }
   if(p==='/api/bonus/claim/501'){
    assert.equal(req.method(),'POST');state.claims++;if(state.claimMode==='reject')return json({detail:labels[language].network_error_retry},503);
    if(state.bonus.status==='claimed')return json({detail:'Already claimed'},409);
    state.bonus.status='claimed';state.bonus.claimed_at=stamp();state.credits++;state.balance+=state.bonus.amount;
    if(state.holdClaim)await new Promise(r=>state.claimWaiters.push(r));
    if(state.claimMode==='drop')return route.abort('connectionreset');
    return json({status:'success',message:'',bonus_id:501,amount:state.bonus.amount,new_balance:state.balance});
   }
   if(p==='/api/user/change-language')return json({success:true});
   if(p==='/api/push/prompt/claim'){state.pushAsked=true;return json({claimed:!!options.push})}
   if(p==='/api/push/prompt'&&req.method()==='POST'){state.pushAnswers.push(req.postDataJSON().answer);state.pushAsked=true;return json({ok:true})}
   if(p==='/api/push/subscribe'&&req.method()==='POST')return json({success:true});
   if(req.method()!=='GET')throw Error('Unexpected fixture mutation '+p);
   if(p==='/api/auth/me')return state.signed?json(user()):json({detail:'Not signed in'},401);
   if(p==='/api/user/42')return json(user());
   if(p==='/api/user/profile/42')return json({...user(),is_agent:false,created_at:stamp(),direct_invites:0,second_level_invites:0,all_time_commission:0,today_bet_amount:0,today_bet_count:0,all_time_deposit:0,all_time_withdraw:0,all_time_bet_amount:0,all_time_bet_count:0});
   if(p==='/api/init/42')return json({user:user(),drawing,settings,recent_bets:empty,drawing_history:[],current_bets:{drawing_id:drawing.id,bets:{one:[],two:[]},total_bets:0},pending_withdrawals:[],withdraw_history:[],pending_recharges:[],recharge_history:[],private_notifications:[],unread_notification_count:0,public_notifications:[],bonuses:[state.bonus],unclaimed_bonus_count:state.bonus.status==='pending'?1:0,system_notifications:[],system_notifications_unread_count:0});
   if(p==='/api/bonuses/42')return state.bonusReadFails?json({detail:labels[language].network_error_retry},503):json({bonuses:[state.bonus],unclaimed_count:state.bonus.status==='pending'?1:0,total:1});
   if(p==='/api/settings')return json(settings);
   if(p==='/api/drawing/current')return json(drawing);
   if(p==='/api/drawing/current-bets')return json({drawing_id:drawing.id,bets:{one:[],two:[]},total_bets:0});
   if(p==='/api/live-display')return json({mode:'youtube',video_status:'pause',live_ended:true});
   if(p==='/api/payment/status')return json({open:false,mode:'AUTO',server_time:stamp()});
   if(p==='/api/ticker')return json({active:false});
   if(p==='/api/support/chat/unread')return json({unread_count:0});
   if(p==='/api/push/prompt')return json({should_ask:!state.pushAsked,subscribed:false});
   if(p==='/api/vip/42')return json({level:1,lifetime_deposit:0,benefits:{daily_first_deposit_bonus_pct:3,loss_cashback_pct:2},next_level:null,levels:[{level:1,min_deposit:0,daily_first_deposit_bonus_pct:3,loss_cashback_pct:2}],daily_bonus:{received_today:false,today_amount:0},upgrade_history:[]});
   if(p==='/api/agent/code/42')return json({code:'AG042'});
   if(p==='/api/cashback/42')return json({unclaimed:[],unclaimed_total:0,count:0,history:[],current_rate:2,expires:false});
   if(p==='/api/draw-wait')return json({});if(p==='/api/time')return json({remaining_sec:0});
   return json(empty);
  });
  const p=await c.newPage();p.setDefaultTimeout(15000);p.on('pageerror',e=>state.errors.push(e.message));
  return{c,p,state,close:async()=>{state.held.splice(0).forEach(r=>r());state.claimWaiters.splice(0).forEach(r=>r());await c.unrouteAll({behavior:'ignoreErrors'});await c.close()}};
 }
 const panel=p=>p.locator('[data-auth-panel]'),reward=p=>p.locator('[data-registration-reward]');
 async function signup(s){const p=s.p;await p.locator('input[name=username]').fill('မောင်မောင်');await p.locator('input[name=phone]').fill('၀၉၁၂၃၄၅၆၇၈၉');await p.locator('input[name=password]').fill('မြန်မာစကားဝှက်၁၂၃');await p.locator('input[name=confirmPassword]').fill('မြန်မာစကားဝှက်၁၂၃');await panel(p).getByRole('button',{name:labels[s.state.language].auth_register_action,exact:true}).click()}
 async function settled(p){await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))}
 async function within(p,loc){return loc.evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1&&r.top>=-1&&r.bottom<=innerHeight+1})}
 async function mandatory(p){assert.equal(await reward(p).locator('button').count(),1,'one claim/recheck action only');await p.keyboard.press('Escape');await p.locator('.welcome-reward-overlay').click({position:{x:2,y:2}});assert(await reward(p).isVisible());assert.equal(await p.locator('[data-home-active=true]').count(),0,'game does not open before reward confirmation');assert.equal(await p.locator('.legacy-shell[inert]').count(),1)}
 try{
  for(const language of ['my','ch'])for(const entry of ['prompt','profile']){
   const s=await setup(language,{member:true,claimed:entry==='profile'}),p=s.p,waiters=[];let fail=true,keyReads=0;try{
    await s.c.addInitScript(({entry})=>{window.__nativePermissionRequests=0;const permission={permission:entry==='prompt'?'default':'granted',requestPermission:async()=>{window.__nativePermissionRequests++;permission.permission='granted';return 'granted'}};Object.defineProperty(window,'Notification',{configurable:true,value:permission});Object.defineProperty(window,'PushManager',{configurable:true,value:{}});const reg={pushManager:{getSubscription:async()=>({toJSON:()=>({endpoint:'https://fcm.googleapis.com/fcm/send/disposable-fixture',keys:{p256dh:'fixture',auth:'fixture'}})})}};Object.defineProperty(navigator,'serviceWorker',{configurable:true,value:{register:async()=>reg,getRegistration:async()=>reg,ready:Promise.resolve(reg),controller:null,addEventListener(){},removeEventListener(){}}})},{entry});
    await s.c.route('**/api/push/prompt/claim',route=>{s.state.pushAsked=true;return route.fulfill({json:{claimed:true}})});
    await s.c.route('**/api/push/public-key',async route=>{keyReads++;if(fail)await new Promise(r=>waiters.push(r));return route.fulfill({json:{enabled:true,public_key:'B'+'A'.repeat(86)}}).catch(()=>{})});
    await p.goto(base+(entry==='prompt'?'/':'/profile'));const host=p.locator(entry==='prompt'?'[data-push-prompt]':'.account-push'),button=host.getByRole('button');await button.click();await p.waitForTimeout(10800);
    assert.equal(await button.isDisabled(),false);if(entry==='prompt'){assert.equal(await host.locator('button').count(),1);assert.equal(await host.getByRole('alert').count(),1);assert.equal(await p.locator('[data-registration-reward]').count(),0)}else await p.getByRole('alert').waitFor();
    const prompts=await p.evaluate(()=>window.__nativePermissionRequests);assert.equal(prompts,entry==='prompt'?1:0);assert.equal(keyReads,1);fail=false;waiters.splice(0).forEach(r=>r());await button.click();
    if(entry==='prompt'){await host.waitFor({state:'detached'});await p.locator('[data-registration-reward]').waitFor()}else{await p.getByText(labels[language].account_push_connected,{exact:true}).first().waitFor()}
    assert.equal(await p.evaluate(()=>window.__nativePermissionRequests),prompts,'retry reuses the native Allow decision');assert.equal(keyReads,2);assert.deepEqual(s.state.errors,[]);report.flows.push({language,entry,deadline:10000,retryEnabledAfter10800:true,nativePermissionRequests:prompts,retrySucceeded:true});
   }finally{waiters.splice(0).forEach(r=>r());await s.c.close()}
  }
 }finally{await browser.close();fs.writeFileSync(out+'/results.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report.flows,null,2))}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
