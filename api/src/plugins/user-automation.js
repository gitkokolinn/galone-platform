import fp from 'fastify-plugin';
import {trackOwnerJob} from '../services/ownerOperations.js';
import {ensureLiveRecoverySchema,queueLiveRecoveryNotifications} from '../services/liveRecovery.js';
import {ensureOwnerCampaigns,processOwnerCampaigns} from '../services/ownerCampaigns.js';
import {ensurePushDelivery,deliverPendingPush} from '../services/pushDelivery.js';
import {ensureRewardAutomation,syncQualifiedAgents,queueRewardPushes,queueDailyOpening} from '../services/rewardAutomation.js';
export default fp(async function userAutomation(app){
 const status=trackOwnerJob(app,'automation');
 await ensurePushDelivery(app.mysql);await ensureRewardAutomation(app.mysql);
 await ensureOwnerCampaigns(app.mysql);
 await ensureLiveRecoverySchema(app.mysql);
 if(process.env.USER_AUTOMATION==='off')return;
 let running=false;
 async function tick(){
  if(running||app.operationsMaintenance)return;
  running=true;status.start();let conn;
  try{
   conn=await app.mysql.getConnection();const[[lock]]=await conn.query("SELECT GET_LOCK('galone_user_automation',0) got");
   if(!lock.got)return;
   try{await processOwnerCampaigns(app);await queueDailyOpening(app);await syncQualifiedAgents(app);await queueRewardPushes(app);await queueLiveRecoveryNotifications(app)}finally{await conn.query("SELECT RELEASE_LOCK('galone_user_automation')");conn.release();conn=null}
   await deliverPendingPush(app);
   status.success();
  }catch(error){status.fail();app.log.error(error,'User automation failed; pending work will retry')}
  finally{conn?.release();running=false;status.finish()}
 }
 const timer=setInterval(()=>void tick(),15000),first=setTimeout(()=>void tick(),3000);timer.unref?.();first.unref?.();
 app.addHook('onClose',async()=>{clearInterval(timer);clearTimeout(first)});
});
