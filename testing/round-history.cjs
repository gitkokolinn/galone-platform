// Real compiled history view; isolated API/WS data and no financial operations.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const base=process.env.HISTORY_UI_BASE||'http://127.0.0.1:4202',origin=new URL(base).origin;
assert(['localhost','127.0.0.1'].includes(new URL(base).hostname));
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']});const cases=[];
try{for(const language of ['my','ch']){
 const t=require('../user/src/locales/'+language+'.json'),errors=[],requests=[];let failed=false;
 const rounds=Array.from({length:35},(_,i)=>({id:40-i,status:'closed',operation:'continue',resultOne:'ကျား',resultTwo:'ဆင်',resultThree:'ငါး',created_at:'2026-11-01T12:00:00Z',ended_at:'2026-11-01T12:00:00Z',betting_state:{type:'results_announced',can_bet:false,results:['ကျား','ဆင်','ငါး']}}));
 const statistics=id=>({drawing_id:id,total_bet_amount:id===40?1500:[35,15].includes(id)?1000:0,total_won_amount:id===35?2000:0,profit_loss:id===40?1500:id===15?1000:0,bets:{one:[40,35,15].includes(id)?[{id,amount:id===40?1500:1000,status:id===35?'true':'false'}]:[],two:[]}});
 const user={user_id:'42',username:'History Test',phone:'09123456789',balance:10000,commission_balance:0,verified_recharge_amount:0,is_frozen:false,role:'user',vip_level:1,language};
 const settings={video:'',video_status:'pause',betting_status:'close'},empty={history:[],rounds:[],notifications:[],bonuses:[],pending_recharges:[],pending_withdrawals:[],pending_commission_withdrawals:[],unread_count:0,unclaimed_count:0,count:0,one_bets:[],two_bets:[],videos:[]};
 const c=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});await c.addInitScript(language=>{if(window!==window.top)return;localStorage.setItem('language',language);localStorage.setItem('token','history-fixture-only')},language);await c.routeWebSocket('**/*',ws=>ws.onMessage(()=>{}));
 await c.route('**/*',route=>{
  const req=route.request(),u=new URL(req.url()),p=u.pathname,json=(data,status=200)=>route.fulfill({json:data,status});if(u.origin!==origin)return route.abort();if(!p.startsWith('/api/'))return route.continue();
  if(p==='/api/user/change-language')return json({success:true});assert.equal(req.method(),'GET','history never sends financial operations');
  if(p==='/api/drawing/bet-history'){
   requests.push(u.search);if(failed)return json({detail:'Controlled history outage'},503);
   const ids=u.searchParams.has('drawing_ids')?u.searchParams.get('drawing_ids').split(',').map(Number):rounds.slice(1,11).map(r=>r.id);return json({rounds:ids.map(statistics)});
  }
  if(p==='/api/drawing/history')return json({history:rounds.slice(0,Number(u.searchParams.get('limit'))||10)});
  if(p==='/api/drawing/bet-betted-history')return json({rounds:[40,35,15].map(statistics)});
  if(p==='/api/auth/me'||p==='/api/user/42')return json(user);if(p.startsWith('/api/init/'))return json({...empty,user,settings,drawing:rounds[0],recent_bets:empty,drawing_history:rounds.slice(0,10),current_bets:{drawing_id:40,bets:{one:[],two:[]},total_bets:0},private_notifications:[],public_notifications:[],unclaimed_bonus_count:0,system_notifications:[],system_notifications_unread_count:0});
  if(p==='/api/settings')return json(settings);if(p==='/api/drawing/current')return json(rounds[0]);if(p==='/api/live-display')return json({mode:'youtube',video_status:'pause',live_ended:true});if(p==='/api/push/prompt')return json({should_ask:false,subscribed:false});if(p==='/api/ticker')return json({active:false});if(p==='/api/payment/status')return json({open:true,mode:'AUTO'});return json(empty);
 });
 const p=await c.newPage();p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message));await p.goto(base+'/');await p.locator('[data-lobby-tabs]').getByRole('button',{name:t.drawing_history_tab,exact:true}).click();const row=id=>p.locator('[data-history-row]').filter({hasText:'#'+id});
 await row(40).waitFor();assert((await row(40).innerText()).includes('1,500'));assert(!(await row(40).innerText()).includes(t.no_bet));
 await p.getByRole('button',{name:t.load_more,exact:true}).click();await row(15).waitFor();assert((await row(15).innerText()).includes('1,000'));assert(!(await row(15).innerText()).includes(t.no_bet));await p.getByRole('button',{name:t.load_more,exact:true}).click();await row(6).waitFor();assert.equal(await p.locator('[data-history-row]').count(),35);assert.equal(await p.getByRole('button',{name:t.load_more,exact:true}).count(),0);assert(requests.some(q=>new URLSearchParams(q).get('drawing_ids')?.split(',').length===35));
 for(const[width,height]of[[320,568],[390,844],[768,1024]]){await p.setViewportSize({width,height});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));}
 cases.push({language,case:'latest and older displayed rounds retain their own exact bet totals',passed:true});
 assert.deepEqual(errors,[]);await c.close();
}console.log(JSON.stringify({cases,productionWrites:0}));}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
