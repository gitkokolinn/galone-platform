import {advanceLiveGeneration} from './liveAutoPause.js';
import {youtubeEmbed} from './youtube.js';
import {livePayload} from './announcements.js';
import {markLiveRecoveryOutage} from './liveRecovery.js';
function fail(message,statusCode=400){const error=new Error(message);error.statusCode=statusCode;throw error;}
export async function setTestingStream(app,{url,status,actor,skipUnchanged=false,publish=true,expectedVideo}={}){
 if(url===undefined && status===undefined)fail('YouTube လင့်ခ် သို့မဟုတ် Live ရပ်/ဖွင့် အခြေအနေ ထည့်ပေးပါ။');
 let video;
 if(url!==undefined){try{video=youtubeEmbed(typeof url==='string'?url.trim():url)}catch(error){fail(error.message)}}
 if(status!==undefined&&!['pause','resume'].includes(status))fail('Live ရပ်/ဖွင့် အခြေအနေ မှားနေပါသည်။');
 let unchanged=false;
 const conn=await app.mysql.getConnection();
 try{
  await conn.beginTransaction();
  // Keep the shared lock order, but Live preparation does not open a round.
  await conn.query('SELECT id FROM game_control WHERE id=1 FOR UPDATE');
  const[[settings]]=await conn.query('SELECT video,video_status FROM settings WHERE id=1 FOR UPDATE');
  if(!settings)fail('Live ဆက်တင် မရှိသေးပါ။',404);
  if(expectedVideo!==undefined&&settings.video!==expectedVideo)fail('Live လင့်ခ် ပြောင်းသွားပါပြီ။',409);
  const nextVideo=video===undefined?settings.video:video;
  const nextStatus=status??(nextVideo?settings.video_status:'pause');
  if(nextStatus==='resume'&&!nextVideo)fail('YouTube လင့်ခ်ကို အရင် ထည့်ပေးပါ။');
  unchanged=skipUnchanged&&nextVideo===settings.video&&nextStatus===settings.video_status;
  if(!unchanged){
   if(settings.video_status==='resume'&&nextStatus==='pause')await markLiveRecoveryOutage(conn);
   await conn.query('UPDATE settings SET video=?,video_status=? WHERE id=1',[nextVideo,nextStatus]);
   await advanceLiveGeneration(conn,nextVideo,{clearReason:nextStatus==='resume'||nextVideo!==settings.video});
   if(nextStatus==='resume')await conn.query("UPDATE live_display SET mode='youtube',auto_restore_at=NULL,updated_at=UTC_TIMESTAMP() WHERE id=1");
   await conn.query("INSERT INTO admin_audit_log(admin_id,action,target_type,target_id,detail) VALUES (NULL,'telegram_live','settings','1',?)",[JSON.stringify({actor:String(actor||'telegram-staff'),video:nextVideo,status:nextStatus})]);
  }
  await conn.commit();
 }catch(error){await conn.rollback();throw error}finally{conn.release()}
 const live=await livePayload(app);
 if(!unchanged&&publish){
  app.broadcastToAll({type:'stream_changed',video:live.video});
  app.broadcastToAll({type:'video_status',status:live.video_status});
  app.broadcastToAll({type:'live_display_changed',...live,live_ended:live.video_status==='pause'});
  app.broadcastToAdmins('settings_changed',{});
 }
 return{ok:true,video:live.video,status:live.video_status,...(unchanged?{unchanged:true}:{})};
}
