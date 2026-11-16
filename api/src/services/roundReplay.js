import {youtubeEmbed} from './youtube.js';
export function replayUrl(value){
 const base=youtubeEmbed(value);if(!base)throw new Error('အံစောင်းဖြစ်ချိန် ဗီဒီယိုလင့်ခ် ထည့်ပေးပါ။');
 const u=new URL(value);const raw=u.searchParams.get('start')??u.searchParams.get('t')??'';
 let seconds=0;if(raw){if(/^\d+$/.test(raw))seconds=Number(raw);else if(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.test(raw)){const m=raw.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);seconds=Number(m[1]||0)*3600+Number(m[2]||0)*60+Number(m[3]||0)}else throw new Error('ဗီဒီယို စတင်ချိန် မှန်ကန်စွာ ထည့်ပေးပါ။');if(!Number.isSafeInteger(seconds)||seconds>604800)throw new Error('ဗီဒီယို စတင်ချိန် မှားနေပါတယ်။')}
 return base+(seconds?'?start='+seconds:'');
}
export async function setRoundReplay(app,{drawingId,url,actor}){
 if(!Number.isSafeInteger(Number(drawingId))||Number(drawingId)<1){const e=new Error('ပွဲစဉ်နံပါတ် မှန်ကန်စွာ ထည့်ပေးပါ။');e.statusCode=400;throw e}
 let link;try{link=replayUrl(url)}catch(e){e.statusCode=400;throw e}
 const conn=await app.mysql.getConnection();try{await conn.beginTransaction();const[[d]]=await conn.query('SELECT id,cancel_reason,refund_type FROM drawing WHERE id=? FOR UPDATE',[drawingId]);if(!d||!(d.cancel_reason==='an_sao'||d.refund_type==='an_sao')){const e=new Error('အံစောင်းကြောင့် ပယ်ဖျက်ထားတဲ့ ပွဲစဉ်ကိုသာ ဗီဒီယိုချိတ်နိုင်ပါတယ်။');e.statusCode=409;throw e}const[[evidence]]=await conn.query('SELECT status FROM tilted_video_evidence WHERE drawing_id=?',[drawingId]);if(evidence&&evidence.status!=='complete'){const e=new Error('ဒီပွဲအတွက် Staff Group ထဲမှာ MP4 ဗီဒီယိုဖိုင်ကို Reply လုပ်ပြီး ပို့ပေးပါ။');e.statusCode=409;throw e}await conn.query('UPDATE drawing SET web_link=? WHERE id=?',[link,drawingId]);await conn.query("INSERT INTO admin_audit_log(admin_id,action,target_type,target_id,detail) VALUES(NULL,'telegram_replay','drawing',?,?)",[String(drawingId),JSON.stringify({actor:String(actor),url:link})]);await conn.commit()}catch(e){await conn.rollback();throw e}finally{conn.release()}
 return{ok:true,drawing_id:Number(drawingId),web_link:link};
}
