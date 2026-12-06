// Every session, notification, wallet and socket action is intercepted. No
// customer, deposit, message or push is created on a hosted application.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(__dirname,'..'),out=process.env.PAYOUT_RECEIPT_OUT||'/tmp/galone-payout-receipt';
(async()=>{let server,browser;const checks=[];fs.mkdirSync(out,{recursive:true});try{
 const dist=root+'/user/dist';server=http.createServer((req,res)=>{if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);return res.end()}let file=path.resolve(dist,'.'+new URL(req.url,'http://fixture').pathname);if(!file.startsWith(dist+'/')||!fs.existsSync(file)||!fs.statSync(file).isFile())file=dist+'/index.html';res.setHeader('Content-Type',({'.html':'text/html','.js':'application/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2'})[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res)});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=process.env.DEPOSIT_CORRECTION_BASE||'http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({...(process.env.USE_BUNDLED_CHROMIUM==='1'?{}:{executablePath:'/usr/bin/chromium'}),args:['--no-sandbox']});
 const drawing=await browser.newPage({viewport:{width:360,height:620}});await drawing.setContent('<main style="font-family:Arial;background:#f3f7f4;padding:30px;height:550px;text-align:center"><h2>LOCAL TEST RECEIPT</h2><p>Transfer completed</p><h1>5,000 MMK</h1><hr><p>Recipient: Fixture User</p><p>Account: 09••••6789</p><p>2026/12/06 12:30</p><p>TEST DATA ONLY</p></main>');const receiptPNG=await drawing.screenshot();await drawing.close();
 for(const[language,method,width]of [['my','withdraw',390],['ch','commission',320]]){
  const t=require('../user/src/locales/'+language+'.json'),errors=[],writes=[],c=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
  const user={user_id:'1',username:'tx_fixture',phone:'09123456789',balance:23000,commission_balance:0,vip_level:1,first_time_bonus:'claimed',push_prompted_at:'2026-01-01T00:00:00Z',language};
  let downloads=0;const png=receiptPNG;const context={request_id:81,has_payout_receipt:true};
  const notice={id:51,user_id:'1',type:method==='commission'?'commission_withdraw':'withdraw',read:false,message:'Transfer completed',myanmar_message:'ငွေလွှဲပြီးပါပြီ။ ပြေစာကို ကြည့်နိုင်ပါသည်။',chinese_message:'转账已完成，请查看转账凭证。',created_at:'2026-12-06T01:00:00Z',context};
  const history=[{id:81,amount:5000,method:'kpay',status:'completed',has_payout_receipt:true,acc_name:'LOCAL USER',acc_number:'09123456789',created_at:'2026-12-06T01:00:00Z'}];
  await c.addInitScript(({language})=>{localStorage.setItem('language',language);localStorage.setItem('token','fixture-only-no-real-account')},{language});await c.routeWebSocket('**/*',ws=>ws.onMessage(()=>{}));
  await c.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url()),p=u.pathname;if(u.origin!==base)return route.abort();if(!p.startsWith('/api/'))return route.continue();const json=(value,status=200)=>route.fulfill({json:value,status});
   if(req.method()!=='GET'){
    writes.push({path:p,method:req.method(),body:req.postData()});
    if(p.startsWith('/api/notifications/mark-')){notice.read=true;return json({updated:1})}
    if(p==='/api/user/change-language'||p==='/api/push/locale')return json({success:true});
    throw Error('Unexpected mutation '+p);
   }
   const empty={history:[],rounds:[],notifications:[],bonuses:[],pending_recharges:[],pending_withdrawals:[],pending_commission_withdrawals:[],unread_count:0,unclaimed_count:0,count:0,bets:{one:[],two:[]},total_bets:0,one_bets:[],two_bets:[],videos:[]},settings={video:'',video_status:'pause',betting_status:'closed'};
   if(p==='/api/auth/me'||p==='/api/user/1'||p.startsWith('/api/user/profile/'))return json(user);
   if(p.startsWith('/api/init/'))return json({...empty,user,settings,drawing:null,recent_bets:empty,drawing_history:[],current_bets:{bets:{one:[],two:[]},total_bets:0},pending_recharges:[],recharge_history:[],pending_withdrawals:[],withdraw_history:method==='withdraw'?history:[],pending_commission_withdrawals:[],commission_withdraw_history:method==='commission'?history:[],private_notifications:[notice],unread_notification_count:notice.read?0:1,public_notifications:[],unclaimed_bonus_count:0,system_notifications:[],system_notifications_unread_count:0});
   if(p==='/api/settings')return json(settings);if(p==='/api/drawing/current')return json({drawing:null});if(p==='/api/live-display')return json({mode:'youtube',video_status:'pause'});if(p==='/api/payment/status')return json({open:true,mode:'AUTO'});if(p==='/api/push/prompt')return json({should_ask:false,subscribed:false});
   if(p==='/api/recharge/recipient')return json({id:1,method:u.searchParams.get('method'),name:'Receiver',phone:'09900000001',token:'fixture-recipient',expires_at:new Date(Date.now()+1800000).toISOString()});
   if(p==='/api/recharge/history/1')return json({history,count:history.length});
   if(p==='/api/notifications/item/private/51')return json({notification:notice});if(p==='/api/notifications/private/1')return json({notifications:[notice],unread_count:notice.read?0:1,count:1,has_more:false});
   if(p==='/api/withdraw/'+method+'/81/receipt'){assert.equal(req.headers()['authorization'],'Bearer fixture-only-no-real-account');downloads++;if(downloads===1)return json({detail:'LOCAL retry'},503);return route.fulfill({status:200,contentType:'image/png',body:png})}
   if(p==='/api/withdraw/'+(method==='commission'?'commission/':'')+'history/1')return json({history,count:1});
   return json(empty);
  });
  const p=await c.newPage();p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
  try{
   await p.goto(base+'/notifications?tab=private&notification=51');const card=p.locator('[data-notification-kind=private][data-notification-id="51"]').first();await card.waitFor();const proof=card.locator('[data-user-payout-receipt]');await proof.waitFor();await proof.getByRole('button',{name:t.payout_receipt_view,exact:true}).click();await proof.getByRole('alert').waitFor();assert((await proof.getByRole('alert').innerText()).includes(t.payout_receipt_failed));await proof.getByRole('button',{name:t.payout_receipt_view,exact:true}).click();let dialog=p.locator('.payout-image-dialog');await dialog.waitFor();await dialog.locator('img').evaluate(img=>img.decode());assert((await dialog.locator('img').getAttribute('src')).startsWith('blob:'));assert.equal(downloads,2);assert(await dialog.getByRole('link',{name:t.payout_receipt_save,exact:true}).isVisible());await p.screenshot({path:out+`/receipt-${language}-${method}-${width}.png`});await p.keyboard.press('Escape');await dialog.waitFor({state:'detached'});await proof.getByRole('button',{name:t.payout_receipt_view,exact:true}).click();await dialog.waitFor();await p.evaluate(()=>window.dispatchEvent(new Event('galone:player-session-changed')));await dialog.waitFor({state:'detached'});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.equal(writes.filter(w=>/\/(withdraw|recharge)(?:$|\/)/.test(w.path)).length,0);assert.deepEqual(errors.filter(e=>!e.includes('503')),[]);checks.push(language+': private receipt retries, decodes, saves, closes and clears on account change');
  }catch(error){await p.screenshot({path:out+`/failure-${language}.png`});fs.writeFileSync(out+`/failure-${language}.json`,JSON.stringify({url:p.url(),errors,writes,body:await p.locator('body').innerText()},null,2));throw error}finally{await c.close()}
 }
 fs.writeFileSync(out+'/results.json',JSON.stringify({checks},null,2));for(const line of checks)console.log('PASS '+line);
 }finally{await browser?.close();if(server)await new Promise(r=>server.close(r))}})().catch(e=>{console.error(e.stack);process.exitCode=1});
