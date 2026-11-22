import {syncAgentMilestones} from './agentProgram.js';
import {enqueueUserPush} from './pushDelivery.js';
import {mmtDateStr,mmtMinuteOfDay} from '../lib/time.js';
export async function ensureRewardAutomation(db){
 await db.query(`CREATE TABLE IF NOT EXISTS reward_automation_state(name VARCHAR(40) PRIMARY KEY,value BIGINT UNSIGNED NOT NULL) ENGINE=InnoDB`);
 await db.query(`CREATE TABLE IF NOT EXISTS reward_push_events(event_key VARCHAR(190) PRIMARY KEY,created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB`);
 // First rollout establishes a durable floor. Existing historical rewards must
 // not suddenly send a backlog; subsequent restarts retain all undelivered work.
 await db.query("INSERT IGNORE INTO reward_automation_state(name,value) SELECT 'bonus_floor',COALESCE(MAX(id),0) FROM bonuses");
 await db.query("INSERT IGNORE INTO reward_automation_state(name,value) SELECT 'cashback_floor',COALESCE(MAX(id),0) FROM daily_cashback");
}
export async function syncQualifiedAgents(app){
 // Find only agents with a newly earned target. The same qualification rules
 // as Agent Center exclude pending, cancelled, refunded and unplayed accounts.
 const[agents]=await app.mysql.query(`SELECT u.inviter_id user_id,COUNT(*) verified FROM users u
 WHERE u.inviter_id IS NOT NULL AND u.inviter_id>0
 AND (SELECT COALESCE(SUM(r.amount),0) FROM recharge_requests r WHERE r.user_id=u.user_id AND r.status='completed')>=10000
 AND (EXISTS(SELECT 1 FROM requestone b JOIN drawing d ON d.id=b.play_id WHERE b.user_id=u.user_id AND b.status IN ('true','false') AND d.status='closed' AND d.resultOne NOT IN ('none','refund') AND d.resultTwo NOT IN ('none','refund') AND d.resultThree NOT IN ('none','refund'))
 OR EXISTS(SELECT 1 FROM requesttwo b JOIN drawing d ON d.id=b.play_id WHERE b.user_id=u.user_id AND b.status IN ('true','false') AND d.status='closed' AND d.resultOne NOT IN ('none','refund') AND d.resultTwo NOT IN ('none','refund') AND d.resultThree NOT IN ('none','refund')))
 GROUP BY u.inviter_id HAVING verified>=5 AND COALESCE((SELECT MAX(m.threshold) FROM agent_referral_milestones m WHERE m.user_id=u.inviter_id),0)<IF(verified<10,5,FLOOR(verified/10)*10) ORDER BY u.inviter_id LIMIT 50`);
 for(const agent of agents){
  try{const result=await syncAgentMilestones(app.mysql,agent.user_id);app.broadcastToUser?.(agent.user_id,{type:'bonus_received',data:{agent_progress:result}})}
  catch(error){app.log.error(error,'Automatic agent milestone synchronization failed')}
 }
 return agents.length;
}
export function dailyOpeningWindow(now){const minute=mmtMinuteOfDay(now);return minute>=720&&minute<730}
function rewardPayload(row,kind){
 const ch=row.language==='ch',amount=Number(row.amount).toLocaleString('en-US'),claimed=row.status==='claimed'||row.status==='credited';
 const body=kind==='cashback'?(claimed?(ch?`游戏返现 ${amount} 缅元已到账，可查看返现记录。`:`ကစားမှုအတွက် ပြန်အမ်းဆု ${amount} ကျပ်ကို သင့်လက်ကျန်ငွေထဲ ထည့်ပေးပြီးပါပြီ။ ပြန်အမ်းဆုမှတ်တမ်းတွင် ကြည့်နိုင်ပါတယ်။`):(ch?`游戏返现 ${amount} 缅元已可领取。请到通知中的奖金查看。`:`ကစားမှုအတွက် ပြန်အမ်းဆု ${amount} ကျပ် ရယူနိုင်ပါပြီ။ အသိပေးချက်ရှိ ဆုကြေးများတွင် ဝင်ကြည့်ပါ။`)):claimed?(ch?`奖励 ${amount} 缅元已到账，可查看奖金记录。`:`ဆုကြေး ${amount} ကျပ်ကို သင့်လက်ကျန်ငွေထဲ ထည့်ပေးပြီးပါပြီ။ ဆုကြေးမှတ်တမ်းတွင် ကြည့်နိုင်ပါတယ်။`):(ch?`您有 ${amount} 缅元奖励可领取，请到奖金查看。`:`ဆုကြေး ${amount} ကျပ် ရယူနိုင်ပါပြီ။ အသိပေးချက်ရှိ ဆုကြေးများတွင် ဝင်ကြည့်ပါ။`);
 return {title:ch?'咕隆咕隆':'ဂလုံးဂလုံး',body,language:ch?'ch':'my',icon:'/brand-myanmar.webp',badge:'/favicon.png',data:{url:'/notifications?tab=bonus',type:kind,bonus_id:kind==='bonus'?row.id:undefined,cashback_id:kind==='cashback'?row.id:undefined}};
}
export async function queueRewardPushes(app){
 const[rows]=await app.mysql.query(`SELECT b.id,b.user_id,b.amount,b.status,u.language,'bonus' kind FROM bonuses b JOIN users u ON u.user_id=b.user_id
 WHERE b.id>(SELECT value FROM reward_automation_state WHERE name='bonus_floor') AND b.status IN ('pending','claimed') AND COALESCE(b.bonus_type,'admin')<>'daily_first_deposit'
 AND NOT EXISTS(SELECT 1 FROM reward_push_events e WHERE e.event_key=CONCAT('bonus:',b.id)) ORDER BY b.id LIMIT 100`);
 const[cashbacks]=await app.mysql.query(`SELECT c.id,c.user_id,c.cashback_amount amount,c.status,u.language,'cashback' kind FROM daily_cashback c JOIN users u ON u.user_id=c.user_id
 WHERE c.id>(SELECT value FROM reward_automation_state WHERE name='cashback_floor') AND c.status IN ('pending','credited')
 AND NOT EXISTS(SELECT 1 FROM reward_push_events e WHERE e.event_key=CONCAT('cashback:',c.id)) ORDER BY c.id LIMIT 100`);
 for(const row of [...rows,...cashbacks]){
  const conn=await app.mysql.getConnection();
  try{await conn.beginTransaction();const key=`${row.kind}:${row.id}`;
   const[claim]=await conn.query('INSERT IGNORE INTO reward_push_events(event_key) VALUES(?)',[key]);
   if(claim.affectedRows)await enqueueUserPush(conn,row.user_id,key,rewardPayload(row,row.kind));
   await conn.commit();
   if(claim.affectedRows&&row.kind==='bonus')app.broadcastToUser?.(row.user_id,{type:'bonus_received',data:{bonus_id:row.id}});
  }catch(error){await conn.rollback();throw error}finally{conn.release()}
 }
 return rows.length+cashbacks.length;
}
export async function queueDailyOpening(app,now=new Date()){
 if(!dailyOpeningWindow(now))return 0;
 const key='daily-opening:'+mmtDateStr(now),conn=await app.mysql.getConnection();
 try{
  await conn.beginTransaction();const[claim]=await conn.query('INSERT IGNORE INTO reward_push_events(event_key) VALUES(?)',[key]);
  if(!claim.affectedRows){await conn.commit();return 0}
  const expiry=new Date(now.getTime()+10*60*1000);
  const payload=(ch)=>JSON.stringify({title:ch?'咕隆咕隆':'ဂလုံးဂလုံး',language:ch?'ch':'my',body:ch?'缅甸时间中午 12:00，每日游戏时段已开始。可进入查看今日直播和场次。':'မြန်မာအချိန် နေ့လည် 12:00 ရောက်ပါပြီ။ နေ့စဉ်ကစားချိန် စတင်ပြီမို့ ယနေ့တိုက်ရိုက်ထုတ်လွှင့်မှုနဲ့ ပွဲစဉ်တွေကို ဝင်ကြည့်နိုင်ပါပြီ။',tag:key,data:{type:'daily_opening',url:'/'}});
  const[result]=await conn.query(`INSERT IGNORE INTO push_delivery(event_key,user_id,endpoint_hash,endpoint,subscription_keys,payload,expires_at)
   SELECT ?,u.user_id,SHA2(s.endpoint,256),s.endpoint,s.subscription_keys,IF(u.language='ch',CAST(? AS JSON),CAST(? AS JSON)),?
   FROM users u JOIN push_subscriptions s ON s.user_id=u.user_id WHERE COALESCE(u.is_frozen,'false') IN ('false','0')`,[key,payload(true),payload(false),expiry]);
  const queued=result.affectedRows;
  await conn.commit();return queued;
 }catch(error){await conn.rollback();throw error}finally{conn.release()}
}
