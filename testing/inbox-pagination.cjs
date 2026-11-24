// Compiled user inbox; all API/WS/rewards are isolated fixtures.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const base=process.env.INBOX_PAGES_BASE||'http://127.0.0.1:4202',origin=new URL(base).origin;
assert(['localhost','127.0.0.1'].includes(new URL(base).hostname));
const iso=()=>new Date().toISOString();
(async()=>{const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']});const cases=[];
try{for(const language of ['my','ch']){
 const t=require('../user/src/locales/'+language+'.json'),errors=[],unexpected=[];let failure=false,noticeFailure=false,balance=10000,claims=0;const marks=[];
 const bonuses=[{id:1,amount:2500,description:'Older reward',status:'pending',bonus_type:'admin',created_at:'2026-11-01T00:00:00Z',claimed_at:null},...Array.from({length:25},(_,i)=>({id:i+2,amount:500,description:'Newer reward',status:'claimed',bonus_type:'admin',created_at:new Date(Date.UTC(2026,10,2+i)).toISOString(),claimed_at:iso()}))];
 const privateNotices=[{id:1,user_id:'42',type:'bonus',message:'Older unread '+('Detailed message for reading. '.repeat(30)),myanmar_message:'စာဟောင်း '+('အသေးစိတ်အကြောင်းအရာကို ဖတ်နိုင်ပါတယ်။ '.repeat(20)),read:false,created_at:'2026-11-01T00:00:00Z'},...Array.from({length:25},(_,i)=>({id:i+2,user_id:'42',type:'bonus',message:'Newer read',read:true,created_at:new Date(Date.UTC(2026,10,2+i)).toISOString()}))];
 const systemNotices=[{id:101,user_id:null,title:'Older announcement',message:'Old unread announcement',notification_type:'info',read:false,created_at:'2026-11-01T00:00:00Z'},...Array.from({length:25},(_,i)=>({id:i+102,user_id:null,title:'Read announcement',message:'Newer read',notification_type:'info',read:true,created_at:new Date(Date.UTC(2026,10,2+i)).toISOString()}))];
 const unread=rows=>rows.filter(row=>!row.read).length;
 const pending=()=>bonuses.filter(b=>b.status==='pending').length;
 const user=()=>({user_id:'42',username:'Inbox Test',phone:'09123456789',balance,commission_balance:0,verified_recharge_amount:0,is_frozen:false,role:'user',vip_level:1,language});
 const drawing={id:900,status:'closed',operation:'long_refund',resultOne:'refund',resultTwo:'refund',resultThree:'refund',game_paused:true,ended_at:'2026-01-01T00:00:00Z',server_time:iso(),betting_state:{type:'cancelled_refund',can_bet:false,results:['refund','refund','refund']}};
 const settings={video:'',video_status:'pause',betting_status:'close'},empty={history:[],rounds:[],notifications:[],bonuses:[],pending_recharges:[],pending_withdrawals:[],pending_commission_withdrawals:[],unread_count:0,unclaimed_count:0,count:0,one_bets:[],two_bets:[],videos:[]};
 const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
 await c.addInitScript(language=>{if(window!==window.top)return;localStorage.setItem('language',language);localStorage.setItem('token','inbox-fixture-only')},language);
 await c.routeWebSocket('**/*',ws=>ws.onMessage(()=>{}));
 await c.route('**/*',route=>{
  const req=route.request(),url=new URL(req.url()),p=url.pathname,json=(data,status=200)=>route.fulfill({json:data,status});
  if(url.origin!==origin)return route.abort();if(!p.startsWith('/api/'))return route.continue();
  if(p==='/api/user/change-language')return json({success:true});
  if(p==='/api/bonus/claim/1'){claims++;if(bonuses[0].status!=='pending')return json({detail:'Already claimed'},409);bonuses[0].status='claimed';bonuses[0].claimed_at=iso();balance+=2500;return json({status:'success',bonus_id:1,amount:2500,new_balance:balance})}
  if(p==='/api/notifications/mark-seen/1'){marks.push(p);const changed=privateNotices[0].read?0:1;privateNotices[0].read=true;return json({updated:changed})}
  if(p==='/api/notifications/system/mark-all-seen/42'){marks.push(p);systemNotices.forEach(row=>row.read=true);return json({updated:1})}
  if(req.method()!=='GET'){unexpected.push(p);return route.abort()}
  if(p==='/api/auth/me'||p==='/api/user/42')return json(user());
  if(p.startsWith('/api/init/'))return json({...empty,user:user(),settings,drawing,recent_bets:empty,drawing_history:[],current_bets:{drawing_id:900,bets:{one:[],two:[]},total_bets:0},private_notifications:privateNotices.slice(-20).reverse(),unread_notification_count:unread(privateNotices),public_notifications:[],bonuses:bonuses.slice(-20).reverse(),unclaimed_bonus_count:pending(),system_notifications:systemNotices.slice(-20).reverse(),system_notifications_unread_count:unread(systemNotices)});
  if(p==='/api/notifications/private/42'||p==='/api/notifications/system/42'){
   if(noticeFailure)return json({detail:'Controlled inbox outage'},503);
   const source=p.includes('/private/')?privateNotices:systemNotices,all=source.filter(row=>url.searchParams.get('unread_only')!=='true'||!row.read).slice().sort((a,b)=>b.id-a.id),before=Number(url.searchParams.get('before_id'))||Infinity,limit=Number(url.searchParams.get('limit'))||20,remaining=all.filter(row=>row.id<before),rows=remaining.slice(0,limit),more=remaining.length>limit;
   return json({notifications:rows,unread_count:unread(source),count:all.length,has_more:more,next_before:more?rows.at(-1).id:null});
  }
  if(p==='/api/bonuses/42'){
   if(failure)return json({detail:'Controlled outage'},503);
   const all=bonuses.filter(b=>url.searchParams.get('pending_only')!=='true'||b.status==='pending').slice().sort((a,b)=>b.id-a.id),before=Number(url.searchParams.get('before_id'))||Infinity,limit=Number(url.searchParams.get('limit'))||20,rest=all.filter(b=>b.id<before),rows=rest.slice(0,limit),more=rest.length>limit;
   return json({bonuses:rows,unclaimed_count:pending(),total:all.length,has_more:more,next_before:more?rows.at(-1).id:null});
  }
  if(p==='/api/settings')return json(settings);if(p==='/api/drawing/current')return json(drawing);if(p==='/api/live-display')return json({mode:'youtube',video_status:'pause',live_ended:true});
  if(p==='/api/push/prompt')return json({should_ask:false,subscribed:false});if(p==='/api/payment/status')return json({open:true,mode:'AUTO',server_time:iso()});if(p==='/api/ticker')return json({active:false});if(p.startsWith('/api/cashback/'))return json({unclaimed:[],unclaimed_total:0,count:0,history:[],current_rate:2});return json(empty);
 });
 const p=await c.newPage();p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message));await p.goto(base+'/notifications?tab=bonus&unread=1');const old=p.locator('[data-bonus-id="1"]');await old.waitFor();assert((await old.innerText()).includes('2,500'));assert.equal(await p.locator('[data-bonus-id]').count(),1);
 for(const[width,height]of[[320,568],[390,844],[768,1024]]){await p.setViewportSize({width,height});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));}
 await old.getByRole('button',{name:t.ui_claim_bonus,exact:true}).click();await old.waitFor({state:'detached'});await p.locator('.notification-action-feedback.success').waitFor();assert.equal(claims,1);assert.equal(balance,12500);cases.push({language,case:'old pending reward remains visible and claimable once',passed:true});
 await p.getByRole('button',{name:t.notification_all,exact:true}).click();const more=p.locator('[data-inbox-load-more="bonus"]');await more.waitFor();assert.equal(await p.locator('[data-bonus-id]').count(),20);await more.click();await old.waitFor();assert.equal(await p.locator('[data-bonus-id]').count(),26);assert.equal(await more.count(),0);assert((await p.locator('.inbox-footer').innerText()).includes('26'));cases.push({language,case:'all reward pages have no duplicates or missing history',passed:true});
 failure=true;await p.locator('.inbox-refresh').click();await p.getByRole('alert').filter({hasText:t.notification_refresh_failed}).waitFor();assert.equal(await p.locator('[data-bonus-id]').count(),26);failure=false;await p.locator('.inbox-refresh').click();await more.waitFor();await p.getByRole('alert').waitFor({state:'detached'});cases.push({language,case:'failed refresh preserves loaded rewards and retry recovers',passed:true});
 await p.goto(base+'/notifications?tab=private&unread=1');const oldNotice=p.locator('[data-notification-kind="private"][data-notification-id="1"]');await oldNotice.waitFor();await oldNotice.locator('button.inbox-row-toggle').click();await p.waitForFunction(()=>document.querySelector('[data-notification-kind="private"][data-notification-id="1"]')?.getAttribute('data-notification-read')==='true');assert.equal(marks.filter(path=>path==='/api/notifications/mark-seen/1').length,1);assert.equal(privateNotices[0].read,true);await oldNotice.locator('button.inbox-row-toggle').click();await p.getByText(t.notification_no_unread,{exact:true}).waitFor();cases.push({language,case:'older unread message is reachable, marked once and remains readable while open',passed:true});
 await p.getByRole('button',{name:t.notification_all,exact:true}).click();const noticeMore=p.locator('[data-inbox-load-more="private"]');await noticeMore.waitFor();await noticeMore.click();await oldNotice.waitFor();assert.equal(await p.locator('[data-notification-kind="private"]').count(),26);
 noticeFailure=true;await p.locator('.inbox-refresh').click();await p.getByRole('alert').filter({hasText:t.notification_refresh_failed}).waitFor();assert.equal(await p.locator('[data-notification-kind="private"]').count(),26);noticeFailure=false;await p.locator('.inbox-refresh').click();await p.getByRole('alert').waitFor({state:'detached'});cases.push({language,case:'notification pagination and retry preserve earlier messages',passed:true});
 await p.goto(base+'/notifications?tab=system&unread=1');await p.locator('[data-notification-kind="system"][data-notification-id="101"]').waitFor();await p.getByRole('button',{name:t.notification_mark_all,exact:true}).click();await p.getByText(t.notification_no_unread,{exact:true}).waitFor();assert(systemNotices[0].read);assert.equal(marks.filter(path=>path==='/api/notifications/system/mark-all-seen/42').length,1);cases.push({language,case:'unread announcement outside the first page is visible and mark-all works',passed:true});
 assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);await c.close();
}console.log(JSON.stringify({cases,productionWrites:0}));}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
