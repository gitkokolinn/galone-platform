// Real compiled browser -> local API -> disposable MySQL. Never use production.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),{randomUUID,createHmac}=require('node:crypto');
const root=path.resolve(__dirname,'..');require('../api/node_modules/dotenv').config({path:path.join(root,'api/.env'),quiet:true});
const jwt=require('../api/node_modules/jsonwebtoken'),base=process.env.DEPOSIT_ROUND_BASE||'http://127.0.0.1:4202',origin=new URL(base).origin;
assert(['localhost','127.0.0.1'].includes(new URL(base).hostname));
(async()=>{
 await import('../api/testing/guard.js');assert.equal((await(await fetch(base+'/health')).json()).real_money,false);
 const {getPool}=await import('../api/src/lib/db.js'),{snapshotPaymentOverrides,restorePaymentOverrides,setAllPaymentOverrides}=await import('../api/testing/payment-state-fixture.js'),{settleRound}=await import('../api/src/services/roundLifecycle.js');
 const db=getPool(),prior=await snapshotPaymentOverrides(db),[[control]]=await db.query('SELECT mode,close_requested FROM game_control WHERE id=1'),rounds=[],stamp=String(Date.now()),quiet=()=>{},app={mysql:db,wsConnections:new Map(),log:{info:quiet,error:quiet,warn:quiet},broadcastToUser:quiet,broadcastToAll:quiet,broadcastToAdmins:quiet,broadcastPublicNotification:quiet};
 const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']}),cases=[];
 try{
  await setAllPaymentOverrides(db);await db.query("UPDATE game_control SET mode='paused',close_requested=0 WHERE id=1");
  for(const[serial,language]of ['my','ch'].entries()){
   const t=require('../user/src/locales/'+language+'.json'),errors=[],unexpected=[];
   const[u]=await db.query("INSERT INTO users(username,phone,password,balance,verified_recharge_amount,language) VALUES(?,?,'not-a-login-hash',20000,5000,?)",['dr'+stamp.slice(-6)+serial,'09dr'+stamp+serial,language]);const id=String(u.insertId),token=jwt.sign({user_id:id,username:'Deposit browser',language,version:1},process.env.JWT_SECRET);
   const[d]=await db.query("INSERT INTO drawing(status,operation,resultOne,resultTwo,resultThree,betting_deadline_at) VALUES('active','continue','none','none','none',DATE_ADD(UTC_TIMESTAMP(),INTERVAL 5 MINUTE))");rounds.push(d.insertId);
   const bet=await fetch(base+'/api/bet/one',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({user_id:id,play_id:d.insertId,amount:1000,animal:'ကျား',client_request_id:randomUUID()})});assert.equal(bet.status,200);
   if(language==='ch')await db.query("UPDATE drawing SET status='closed' WHERE id=?",[d.insertId]);
   let transaction=String((Date.now()+serial)%100000).padStart(5,'0');
   for(let attempt=0;attempt<100;attempt++){const[[used]]=await db.query("SELECT COUNT(*) n FROM recharge_requests WHERE transaction_number=? AND status IN ('pending','completed')",[transaction]);if(!Number(used.n))break;transaction=String((Number(transaction)+1)%100000).padStart(5,'0')}
   const assigned={id:null,method:'kpay',phone:'09123456789',name:'LOCAL TEST RECEIVER',user_id:id},recipient={...assigned,expires_at:new Date(Date.now()+1800000).toISOString(),token:jwt.sign(assigned,createHmac('sha256',process.env.JWT_SECRET).update('galone:deposit-recipient:v1').digest('hex'),{algorithm:'HS256',audience:'deposit-recipient',issuer:'galone',expiresIn:'30m'})};
   const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
   await context.addInitScript(({token,language})=>{if(window!==window.top)return;localStorage.setItem('token',token);localStorage.setItem('language',language)},{token,language});
   await context.routeWebSocket('**/*',ws=>ws.onMessage(()=>{}));
   await context.route('**/*',route=>{const req=route.request(),url=new URL(req.url());if(url.origin!==origin)return route.abort();if(url.pathname==='/api/recharge/recipient')return route.fulfill({json:recipient});if(url.pathname==='/api/push/prompt')return route.fulfill({json:{should_ask:false,subscribed:false}});if(!['GET','HEAD'].includes(req.method())&&!['/api/recharge','/api/user/change-language'].includes(url.pathname)){unexpected.push(url.pathname);return route.abort()}return route.continue()});
   const page=await context.newPage();page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e.message));await page.goto(base+'/recharge');await page.locator('#recharge-form').waitFor();
   for(const width of [320,390,768]){await page.setViewportSize({width,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))}
   await page.locator('#recharge-accountHolderName').fill('Local Sender');await page.locator('#recharge-phoneNumber').fill('09123456789');await page.locator('#recharge-transactionId').fill(transaction);await page.locator('#recharge-amount').fill('5000');await page.locator('.wallet-submit button').click();
   const review=page.getByRole('dialog',{name:t.wallet_review_title,exact:true});await review.waitFor();const submitted=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/recharge'&&response.request().method()==='POST');await review.getByRole('button',{name:t.wallet_send_request,exact:true}).click();const response=await submitted,receipt=await response.json();assert.equal(response.status(),200,JSON.stringify(receipt));await page.locator('[data-wallet-pending]').waitFor();assert.equal(await page.locator('#recharge-form').count(),0);
   const[[deposit]]=await db.query('SELECT user_id,amount,status FROM recharge_requests WHERE id=?',[receipt.recharge_id]);assert.deepEqual([String(deposit.user_id),Number(deposit.amount),deposit.status],[id,5000,'pending']);const[[wallet]]=await db.query('SELECT balance,turnover_required,turnover_done FROM users WHERE user_id=?',[id]);assert.deepEqual([Number(wallet.balance),Number(wallet.turnover_required),Number(wallet.turnover_done)],[19000,0,0]);
   const[[stake]]=await db.query('SELECT status FROM requestone WHERE user_id=? AND play_id=?',[id,d.insertId]);assert.equal(stake.status,'pending');assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);cases.push({language,pendingRound:language==='my'?'active':'closed',realApiAndDatabase:true,passed:true});await context.close();
  }
  console.log(JSON.stringify({cases,productionWrites:0}));
 }finally{
  await browser.close();for(const id of rounds){const[[row]]=await db.query('SELECT resultOne FROM drawing WHERE id=?',[id]);if(row?.resultOne==='none')await settleRound(app,id,{reason:'manual'}).catch(()=>{})}
  await restorePaymentOverrides(db,prior);if(control)await db.query('UPDATE game_control SET mode=?,close_requested=? WHERE id=1',[control.mode,control.close_requested]);await db.end();
 }
})().catch(error=>{console.error(error);process.exitCode=1});
