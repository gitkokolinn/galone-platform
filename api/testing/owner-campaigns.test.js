import './guard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import {randomUUID} from 'node:crypto';
import {getPool} from '../src/lib/db.js';
import {processOwnerCampaigns,campaignDetail} from '../src/services/ownerCampaigns.js';
import {queueRewardPushes} from '../src/services/rewardAutomation.js';
import {deliverPendingPush} from '../src/services/pushDelivery.js';
import {purgePlayerDeviceHistory} from '../src/services/playerDevices.js';
const db=getPool(),users=[],campaigns=[],admins=[],stamp=randomUUID().slice(0,8),events=[],app={mysql:db,wsConnections:new Map(),log:{error(value){if(value.err?.code!=='LOCAL_INJECTED')console.error('CAMPAIGN ERROR',value.err?.code,value.err?.message)},warn(){}},broadcastToUser:(id,event)=>events.push({id,event}),broadcastToAdmins(){}};
let owner,token;
const request=async(path,{body,method=body?'POST':'GET',status=200,auth=token}={})=>{const r=await fetch('http://127.0.0.1:4000/api/admin/campaigns'+path,{method,headers:{...(auth?{Authorization:'Bearer '+auth}:{}),'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(20000)}),data=await r.json();assert.equal(r.status,status,path+' '+JSON.stringify(data));return data};
const payload=patch=>({kind:'bonus',client_request_id:randomUUID(),selection:{mode:'ids',ids:users},title_my:'စမ်းသပ်ဆုကြေး',title_ch:'测试奖励',body_my:'အတည်ပြုစမ်းသပ်မှုအတွက် ဆုကြေးဖြစ်ပါသည်။',body_ch:'这是用于验证的测试奖励。',reason:'Local disposable campaign test',amount:2000,url:'/notifications?tab=bonus',...patch});
async function preview(body){const d=await request('/preview',{body});if(!campaigns.includes(d.campaign.id))campaigns.push(d.campaign.id);return d}
async function start(d){return request('/'+d.campaign.id+'/start',{body:{expected_version:d.campaign.version,client_request_id:d.campaign.client_request_id}})}
test.before(async()=>{
 const[a]=await db.query("INSERT INTO admin_users(name,email,password,role) VALUES('Campaign fixture owner',?,'not-a-login-hash','super_admin')",['campaign-'+stamp+'@example.test']);owner=a.insertId;admins.push(owner);token=jwt.sign({admin_id:owner,version:1},process.env.ADMIN_JWT_SECRET,{expiresIn:'10m'});
 for(let i=0;i<3;i++){const[u]=await db.query("INSERT INTO users(username,phone,password,balance,language) VALUES(?,?,'not-a-login-hash',1000,?)",['oc'+stamp+i,'09oc'+stamp+i,i===1?'ch':'my']);users.push(u.insertId);await db.query('INSERT INTO push_subscriptions(user_id,endpoint,subscription_keys) VALUES(?,?,?)',[u.insertId,'https://fcm.googleapis.com/fcm/send/owner-campaign-'+stamp+i,JSON.stringify({auth:'fixture',p256dh:'fixture'})])}
});
test.after(async()=>{try{
 for(const id of campaigns){const[rows]=await db.query('SELECT event_key FROM owner_campaign_recipients WHERE campaign_id=?',[id]);for(const r of rows)if(r.event_key)await db.query('DELETE FROM reward_push_events WHERE event_key=?',[r.event_key]);await db.query('DELETE FROM owner_notification_meta WHERE campaign_id=?',[id]);await db.query('DELETE FROM owner_campaign_recipients WHERE campaign_id=?',[id]);await db.query('DELETE FROM owner_campaigns WHERE id=?',[id])}
 for(const id of users){await purgePlayerDeviceHistory(db,id);for(const table of ['push_delivery','push_notifications','push_subscriptions','notifications','bonuses'])await db.query('DELETE FROM '+table+' WHERE user_id=?',[id]);await db.query('DELETE FROM users WHERE user_id=?',[id])}
 for(const id of admins){await db.query('DELETE FROM admin_audit_log WHERE admin_id=?',[id]);await db.query('DELETE FROM admin_users WHERE id=?',[id])}
}finally{await db.end()}});
test('preview, lost acknowledgements and concurrent workers create one pending bonus and receipt per frozen recipient',async()=>{
 const body=payload({selection:{mode:'ids',ids:[...users,users[0]]}}),[one,two]=await Promise.all([preview(body),preview(body)]);assert.equal(one.campaign.id,two.campaign.id);assert.equal(one.summary.total,3);assert.equal(one.campaign.total_amount,6000);
 assert.equal((await db.query('SELECT COUNT(*) n FROM bonuses WHERE user_id IN (?)',[users]))[0][0].n,0,'preview never awards money');
 const confirmations=await Promise.all([start(one),start(one),start(one)]);assert(confirmations.every(d=>d.campaign.state==='scheduled'));
 await Promise.all([processOwnerCampaigns(app,{limit:1}),processOwnerCampaigns(app,{limit:1})]);await processOwnerCampaigns(app,{limit:1});await processOwnerCampaigns(app);
 const done=await campaignDetail(app,one.campaign.id);assert.equal(done.campaign.state,'completed');assert.equal(done.summary.processed,3);assert.equal(done.summary.pending,0);
 const[bonuses]=await db.query('SELECT user_id,amount,status FROM bonuses WHERE user_id IN (?)',[users]);assert.equal(bonuses.length,3);assert(bonuses.every(b=>b.status==='pending'&&Number(b.amount)===2000));const[balances]=await db.query('SELECT balance FROM users WHERE user_id IN (?)',[users]);assert(balances.every(u=>Number(u.balance)===1000),'awarding never silently claims a bonus');
 const[notices]=await db.query('SELECT notification,myanmar_notification FROM notifications WHERE user_id IN (?)',[users]);assert.equal(notices.length,3);assert(notices.every(n=>/奖励/.test(n.notification)&&/ဆုကြေး/.test(n.myanmar_notification)));
 await queueRewardPushes(app);assert.equal((await db.query('SELECT COUNT(*) n FROM push_delivery WHERE user_id IN (?)',[users]))[0][0].n,3,'reward worker cannot queue a duplicate award push');const delivery={...app,mysql:{query:(sql,args)=>db.query(sql.startsWith('SELECT * FROM push_delivery WHERE')?sql.replace(' ORDER BY',' AND user_id IN ('+users.join(',')+') ORDER BY'):sql,args)}};let sent=0;await deliverPendingPush(delivery,{send:async()=>{sent++}});await deliverPendingPush(delivery,{send:async()=>{sent++}});assert.equal(sent,3);assert.equal((await campaignDetail(app,one.campaign.id)).recipients.data.reduce((n,r)=>n+Number(r.push_accepted),0),3);
 const after=await start(one);assert.equal(after.summary.processed,3);assert.equal(events.filter(e=>users.includes(e.id)).length,3);
 await request('/preview',{body:{...body,amount:3000},status:409});
});
test('scheduled work respects time, supports rescheduling and cancels only unsent recipients',async()=>{
 const future=new Date(Date.now()+3600000).toISOString(),draft=await preview(payload({kind:'notification',amount:undefined,scheduled_at:future,url:'/customer-service'})),scheduled=await start(draft);
 await processOwnerCampaigns(app);assert.equal((await campaignDetail(app,draft.campaign.id)).summary.processed,0);
 const changed=await request('/'+draft.campaign.id+'/reschedule',{body:{expected_version:scheduled.campaign.version,scheduled_at:new Date(Date.now()+7200000).toISOString()}});
 const cancelled=await request('/'+draft.campaign.id+'/cancel',{body:{expected_version:changed.campaign.version,reason:'Local cancellation'}});assert.equal(cancelled.summary.cancelled,3);await processOwnerCampaigns(app,{now:new Date(Date.now()+3*3600000)});assert.equal((await campaignDetail(app,draft.campaign.id)).summary.processed,0);
 const running=await preview(payload({kind:'notification',amount:undefined,url:'/customer-service'}));await start(running);await processOwnerCampaigns(app,{limit:1});const current=await campaignDetail(app,running.campaign.id);assert.equal(current.summary.processed,1);await request('/'+running.campaign.id+'/cancel',{body:{expected_version:current.campaign.version,reason:'Stop remaining recipients'}});await processOwnerCampaigns(app);const stopped=await campaignDetail(app,running.campaign.id);assert.equal(stopped.summary.processed,1);assert.equal(stopped.summary.cancelled,2);
});
test('a recipient transaction rolls back its partial bonus and retries only failed recipients',async()=>{
 const draft=await preview(payload({selection:{mode:'ids',ids:[users[0]]}}));await start(draft);const before=(await db.query('SELECT COUNT(*) n FROM bonuses WHERE user_id=?',[users[0]]))[0][0].n;
 const broken={...app,mysql:{query:db.query.bind(db),async getConnection(){const conn=await db.getConnection();return new Proxy(conn,{get(target,key){if(key==='query')return async(sql,...args)=>{if(sql.startsWith('INSERT INTO notifications'))throw Object.assign(Error('injected local outage'),{code:'LOCAL_INJECTED'});return target.query(sql,...args)};const value=target[key];return typeof value==='function'?value.bind(target):value}})}}};
 for(let i=0;i<5;i++)await processOwnerCampaigns(broken);const failed=await campaignDetail(app,draft.campaign.id);assert.equal(failed.campaign.state,'partial');assert.equal(failed.summary.failed,1);assert.equal((await db.query('SELECT COUNT(*) n FROM bonuses WHERE user_id=?',[users[0]]))[0][0].n,before);
 await request('/'+draft.campaign.id+'/retry',{body:{expected_version:failed.campaign.version}});await processOwnerCampaigns(app,{limit:1});await processOwnerCampaigns(app);const done=await campaignDetail(app,draft.campaign.id);assert.equal(done.summary.processed,1,JSON.stringify(done));assert.equal(done.summary.failed,0);assert.equal((await db.query('SELECT COUNT(*) n FROM bonuses WHERE user_id=?',[users[0]]))[0][0].n,Number(before)+1);
});
test('campaign operations enforce owner permissions and recover the original key',async()=>{
 await request('',{status:401,auth:null});const[a]=await db.query("INSERT INTO admin_users(name,email,password,role) VALUES('Campaign non-owner',?,'not-a-login-hash','support_admin')",['campaign-staff-'+stamp+'@example.test']);admins.push(a.insertId);await request('',{status:403,auth:jwt.sign({admin_id:a.insertId,version:1},process.env.ADMIN_JWT_SECRET,{expiresIn:'10m'})});
 const draft=await preview(payload({kind:'notification',amount:undefined}));const recovered=await request('/by-key/'+draft.campaign.client_request_id);assert.equal(recovered.campaign.id,draft.campaign.id);assert.equal(recovered.found,true);await request('/preview',{body:payload({amount:1.5}),status:400});
 const list=await request('?kind=notification&state=draft');assert(list.data.some(r=>r.id===draft.campaign.id));
});
test('a player sees bilingual titles and the relevant action, scoped only to their own receipt',async()=>{
 const d=await campaignDetail(app,campaigns[0]),own=d.recipients.data.find(r=>r.user_id===users[0]),other=d.recipients.data.find(r=>r.user_id===users[1]);
 const auth=jwt.sign({user_id:users[0],auth_version:0,language:'my'},process.env.JWT_SECRET,{expiresIn:'10m'}),headers={Authorization:'Bearer '+auth};
 const response=await fetch('http://127.0.0.1:4000/api/notifications/private/'+users[0],{headers});assert.equal(response.status,200);const inbox=await response.json(),notice=inbox.notifications.find(r=>r.id===own.notification_id);assert.equal(notice.title_my,'စမ်းသပ်ဆုကြေး');assert.equal(notice.title_ch,'测试奖励');assert.equal(notice.action_url,'/notifications?tab=bonus');assert.match(notice.chinese_message,/奖励/);assert.match(notice.myanmar_message,/ဆုကြေး/);
 const myBonus=await fetch('http://127.0.0.1:4000/api/bonuses/'+users[0],{headers});assert.match((await myBonus.json()).bonuses.find(b=>b.id===own.bonus_id).description,/ဆုကြေး/);await db.query("UPDATE users SET language='ch' WHERE user_id=?",[users[0]]);const chineseBonus=await fetch('http://127.0.0.1:4000/api/bonuses/'+users[0],{headers});assert.match((await chineseBonus.json()).bonuses.find(b=>b.id===own.bonus_id).description,/奖励/);
 const item=await fetch('http://127.0.0.1:4000/api/notifications/item/private/'+own.notification_id,{headers});assert.equal(item.status,200);assert.equal((await item.json()).notification.title_ch,'测试奖励');assert.equal((await fetch('http://127.0.0.1:4000/api/notifications/item/private/'+other.notification_id,{headers})).status,404);
});
