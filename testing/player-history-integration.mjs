// Local-only browser -> API -> database acceptance; synthetic accounts only.
import '../api/testing/guard.js';
import {getPool} from '../api/src/lib/db.js';
import jwt from '../api/node_modules/jsonwebtoken/index.js';
import {chromium} from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const db=getPool(),out=process.env.PLAYER_HISTORY_INTEGRATION_OUT||'/workspace/audits/player-account-history-20261125/integration';
fs.mkdirSync(out,{recursive:true});
let adminId,userId,drawId,browser,server;
const root=path.resolve('admin/dist'),stamp=randomUUID().slice(0,7),reads=[];
try{
 const[a]=await db.query("INSERT INTO admin_users(name,email,password,role) VALUES('History acceptance',?,'not-a-login-hash','super_admin')",['accept'+stamp+'@example.test']);adminId=a.insertId;
 const[u]=await db.query("INSERT INTO users(username,phone,password,balance,created_at) VALUES(?,?,'not-a-login-hash',20000,'2026-11-01 00:00:00')",['accept'+stamp,'09accept'+stamp]);userId=u.insertId;
 const[d]=await db.query("INSERT INTO drawing(status,resultOne,resultTwo,resultThree,created_at,ended_at) VALUES('closed','ကျား','ဆင်','ငါး','2026-11-25 00:00:00','2026-11-25 01:00:00')");drawId=d.insertId;
 await db.query("INSERT INTO requestone(user_id,play_id,resultOne,amount,commision,status,created_at) VALUES(?,?,'ကျား',1000,2000,'true','2026-11-25 00:00:00')",[userId,drawId]);
 await db.query("INSERT INTO recharge_requests(user_id,amount,method,acc_name,acc_number,transaction_number,status,created_at,updated_at) VALUES(?,21000,'kpay','Local acceptance','09000000001','0001234567','completed','2026-11-24 12:00:00','2026-11-25 01:00:00')",[userId]);
 await db.query("INSERT INTO withdraw_requests(user_id,amount,method,acc_name,acc_number,status,created_at,updated_at) VALUES(?,5000,'wave','Local acceptance','09000000002','completed','2026-11-25 00:30:00','2026-11-25 01:30:00')",[userId]);
 const token=jwt.sign({admin_id:adminId,version:1},process.env.ADMIN_JWT_SECRET,{expiresIn:'10m'});
 server=http.createServer(async(req,res)=>{try{
  if(req.method!=='GET'){res.writeHead(405);return res.end()}
  const url=new URL(req.url,'http://127.0.0.1:4373');
  if(url.pathname.startsWith('/api/')){reads.push(req.url);const upstream=await fetch('http://127.0.0.1:4000'+req.url,{headers:{Authorization:'Bearer '+token}});res.writeHead(upstream.status,{'Content-Type':upstream.headers.get('content-type')||'application/json'});return res.end(Buffer.from(await upstream.arrayBuffer()))}
  let file=path.resolve(root,'.'+url.pathname.replace(/^\/owner-testing/,''));if(!file.startsWith(root+'/')||!fs.existsSync(file)||!fs.statSync(file).isFile())file=root+'/index.html';res.setHeader('Content-Type',({'.js':'application/javascript','.css':'text/css','.html':'text/html','.woff2':'font/woff2'})[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);
 }catch(error){res.writeHead(500);res.end(JSON.stringify({detail:error.message}))}});
 await new Promise(r=>server.listen(4373,'127.0.0.1',r));
 browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']});const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
 await context.addInitScript(({token,adminId})=>localStorage.setItem('golone_admin_auth',JSON.stringify({token,admin:{id:adminId,admin_id:adminId,name:'History acceptance',role:'super_admin'}})),{token,adminId});
 await context.route('**/*',r=>new URL(r.request().url()).origin==='http://127.0.0.1:4373'?r.continue():r.abort());await context.routeWebSocket('**/*',ws=>ws.onMessage(()=>{}));
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:4373/owner-testing/users/'+userId);const history=page.locator('.player-history');await history.locator('[data-player-event]').first().waitFor();assert((await history.locator('.ph-stats').innerText()).includes('21,000'));assert((await history.locator('.ph-stats').innerText()).includes('+1,000'));
 const categories=history.getByRole('group',{name:'မှတ်တမ်းအမျိုးအစား အမြန်ရွေးရန်',exact:true});for(const[category,label]of [['deposit','ငွေသွင်း'],['withdraw','ငွေထုတ်'],['bet','လောင်းကြေး']]){await categories.getByRole('button',{name:label,exact:true}).click();await history.locator('[data-player-event]').first().waitFor();const ids=await history.locator('[data-player-event]').evaluateAll(rows=>rows.map(e=>e.getAttribute('data-player-event')));assert(ids.length>0&&ids.every(id=>id.startsWith(category==='bet'?'bet:':category+':')));assert(reads.some(path=>path.includes('category='+category)))}await categories.getByRole('button',{name:'အားလုံး',exact:true}).click();await history.locator('[data-player-event]').first().waitFor();
 await history.getByRole('tab',{name:'နေ့ရက်အနှစ်ချုပ်',exact:true}).click();await history.locator('.ph-daily-card').first().waitFor();assert((await history.locator('.ph-daily-metrics').first().innerText()).includes('21,000'));await history.getByRole('button',{name:'2026/11/25 မှတ်တမ်းကြည့်ရန်',exact:true}).click();await history.locator('[data-player-event]').first().waitFor();assert((await history.innerText()).includes('0001234567'));assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);await page.screenshot({path:out+'/real-api-phone.png',fullPage:true});fs.writeFileSync(out+'/result.json',JSON.stringify({passed:true,reads,checks:['deposit/withdraw/bet server category filters','real owner authorization','database totals','stake-inclusive return versus net','Myanmar daily drilldown','leading-zero transfer reference','phone overflow','no browser errors']},null,2));
 console.log('PASS browser -> authenticated API -> database -> daily drilldown');
}finally{
 if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));if(userId){for(const table of ['player_request_devices','player_security_events','player_devices','requestone','recharge_requests','withdraw_requests','withdrawal_bet_funding','withdrawal_wallets']){try{await db.query('DELETE FROM '+table+' WHERE user_id=?',[userId])}catch(error){if(error.code!=='ER_NO_SUCH_TABLE')throw error}}await db.query('DELETE FROM users WHERE user_id=?',[userId])}if(drawId)await db.query('DELETE FROM drawing WHERE id=?',[drawId]);if(adminId){await db.query('DELETE FROM admin_audit_log WHERE admin_id=?',[adminId]);await db.query('DELETE FROM admin_users WHERE id=?',[adminId])}await db.end();
}
