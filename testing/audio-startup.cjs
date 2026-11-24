// Real browser load ordering: hold a required board image; speculative audio waits, real cues do not.
// All API, socket and audio requests are isolated fixtures.
const{chromium}=require('playwright'),assert=require('node:assert/strict');
const base=process.env.AUDIO_STARTUP_BASE||'http://127.0.0.1:4202',origin=new URL(base).origin;assert(['localhost','127.0.0.1'].includes(new URL(base).hostname));
const paths=['/api/settings','/api/live-display','/api/activity','/api/ticker'];
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']});const cases=[];
try{for(const language of ['my','ch'])for(const mode of ['guest','member'])for(const scenario of ['idle','muted','urgent']){
 const counts={},errors=[],writes=[],sockets=[],audio=[];let held=false,release;const critical=new Promise(resolve=>release=resolve),member=mode==='member',blocked=false;const now=()=>new Date().toISOString();
 const user={user_id:'42',username:'Bootstrap',phone:'09123456789',balance:10000,commission_balance:0,verified_recharge_amount:0,is_frozen:false,role:'user',vip_level:1,language};
 const drawing={id:900,status:'closed',operation:'long_refund',resultOne:'refund',resultTwo:'refund',resultThree:'refund',game_paused:true,ended_at:'2026-01-01T00:00:00Z',server_time:now(),betting_state:{type:'cancelled_refund',can_bet:false,results:['refund','refund','refund']}},settings={video:'',video_status:'pause',betting_status:'close'},empty={history:[],rounds:[],notifications:[],bonuses:[],pending_recharges:[],pending_withdrawals:[],pending_commission_withdrawals:[],unread_count:0,unclaimed_count:0,count:0,one_bets:[],two_bets:[],videos:[]};
 const c=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});await c.addInitScript(({language,member,blocked,scenario})=>{if(window!==window.top)return;localStorage.setItem('language',language);if(scenario==='muted')localStorage.setItem('animal_draw_muted','true');const NativeAudio=window.Audio;window.__audioCreated=[];window.Audio=function(src){window.__audioCreated.push({src,ready:document.readyState,at:performance.now()});return new NativeAudio(src)};if(member)localStorage.setItem('token','bootstrap-fixture');if(blocked)window.WebSocket=class extends EventTarget{static CONNECTING=0;static OPEN=1;static CLOSING=2;static CLOSED=3;constructor(url){super();this.url=url;this.readyState=0}send(){}close(){this.readyState=3}}},{language,member,blocked,scenario});
 if(!blocked)await c.routeWebSocket('**/*',ws=>{sockets.push(ws);ws.onMessage(()=>{})});
 await c.route('**/*',async r=>{const u=new URL(r.request().url()),p=u.pathname,json=(data,status=200)=>r.fulfill({json:data,status});if(u.origin!==origin)return r.abort();if(p.endsWith('/tiger.webp')){held=true;await critical;return r.continue()}if(p.endsWith('.mp3')){audio.push({path:p,at:Date.now()});return r.fulfill({contentType:'audio/mpeg',body:Buffer.alloc(0)})}if(!p.startsWith('/api/'))return r.continue();counts[p]=(counts[p]||0)+1;
  if(p==='/api/user/change-language')return json({success:true});if(r.request().method()!=='GET'){writes.push(p);return r.abort()}
  if(p==='/api/auth/me'||p==='/api/user/42')return json(user,member?200:401);if(p.startsWith('/api/init/'))return json({...empty,user,settings,drawing,recent_bets:empty,drawing_history:[],current_bets:{drawing_id:900,bets:{one:[],two:[]},total_bets:0},private_notifications:[],public_notifications:[],unclaimed_bonus_count:0,system_notifications:[],system_notifications_unread_count:0});
  if(p==='/api/settings')return json(settings);if(p==='/api/drawing/current')return json(drawing);if(p==='/api/live-display')return json({mode:'youtube',video_status:'pause',live_ended:true});if(p==='/api/ticker')return json({active:false});if(p==='/api/payment/status')return json({open:true,mode:'AUTO',server_time:now()});if(p==='/api/push/prompt')return json({should_ask:false,subscribed:false});return json(empty);
 });
 try { const p=await c.newPage();p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));await p.goto(base+(member?'/':'/preview'),{waitUntil:'domcontentloaded'});await p.locator('[data-lobby-tabs]').waitFor();
 for(let i=0;i<40&&!held;i++)await p.waitForTimeout(50);assert(held,'required board image is held');await p.waitForTimeout(700);
 assert.deepEqual(await p.evaluate(()=>window.__audioCreated),[],'no speculative audio before essential page load');assert.equal(audio.length,0);
 if(scenario==='urgent'){
  const next={...drawing,id:901,status:'active',operation:'continue',game_paused:false,resultOne:'none',resultTwo:'none',resultThree:'none',ended_at:null,created_at:now(),betting_deadline_at:new Date(Date.now()+180000).toISOString(),betting_state:{type:'betting_open',can_bet:true,results:[]}};
  for(const ws of sockets)ws.send(JSON.stringify({type:'drawing_update',data:next}));
  await p.waitForFunction(()=>window.__audioCreated.some(x=>x.src.includes('/start.mp3')));assert(held,'actual phase cue is never delayed behind the held primary image');
 }
 release();await p.waitForLoadState('load');await p.waitForTimeout(1800);
 const created=await p.evaluate(()=>window.__audioCreated);
 if(scenario==='muted'){assert.deepEqual(created,[]);assert.equal(audio.length,0,'saved mute never fetches speculative voices')}
 else {assert(created.some(x=>x.src.includes('/start.mp3')),'likely next voice is prepared');if(scenario==='idle')assert(created.every(x=>x.ready==='complete'),'warm only after primary assets');assert(created.every(x=>x.src.startsWith(language==='my'?'/myanmarSongs/':'/songs/')))}
 assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);cases.push({language,mode,scenario,audioRequests:audio.length,created,passed:true});console.log('PASS',language,mode,scenario); } catch(error){console.error(language,mode,scenario,error);throw error} finally {release();await c.unrouteAll({behavior:'ignoreErrors'});await c.close()}
}console.log(JSON.stringify({cases,productionWrites:0}));}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
