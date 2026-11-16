import {ensureSupportSchema,initSupportEvents,conversationForUser,chatHistory,sendChat,readChat,chatRateLimiter,onlineSupport} from '../../services/supportChat.js';import {supportUserAuth,supportOrigin} from '../../services/supportAuth.js';
export default async function supportRoutes(app){
 await ensureSupportSchema(app.mysql);initSupportEvents(app);const limit=chatRateLimiter(app);
 app.addHook('onRequest',async(req,reply)=>{reply.header('Cache-Control','no-store');if(req.method!=='GET')supportOrigin(req);await supportUserAuth(app,req,reply)});
 app.get('/chat',async req=>chatHistory(app,await conversationForUser(app.mysql,req.supportUser.id),req.query));
 app.get('/chat/unread',async req=>{const c=await conversationForUser(app.mysql,req.supportUser.id);let unread=0;if(c){const[[r]]=await app.mysql.query("SELECT COUNT(*) AS n FROM support_messages WHERE conversation_id=? AND author_role='staff' AND id>?",[c.id,c.user_read_id]);unread=Number(r.n)}return{unread_count:unread,staff_online:onlineSupport(app)}});
 app.post('/chat/messages',{bodyLimit:16384},async req=>{limit('user:'+req.supportUser.id);return sendChat(app,{userId:req.supportUser.id,body:req.body})});
 app.post('/chat/read',async req=>{const c=await conversationForUser(app.mysql,req.supportUser.id);if(!c)return{ok:true};return readChat(app,c,'user',req.body?.last_id)});
}
