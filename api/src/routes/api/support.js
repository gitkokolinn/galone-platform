import {publishTyping} from '../../services/supportTyping.js';
import {assertChatAllowed,moderationView,appealChat} from '../../services/supportModeration.js';
import {browserDeviceHash} from '../../services/playerDevices.js';
import {translateSupportMessage,supportTranslationResponse} from '../../services/supportTranslation.js';
import {userMessageReceipt} from '../../services/supportChat.js';
import {CHAT_FILE_LIMIT,receiveChatFile,discardUnreferencedFile,downloadChatFile} from '../../services/supportFiles.js';
import {ensureSupportSchema,initSupportEvents,conversationForUser,chatHistory,sendChat,readChat,chatRateLimiter,onlineSupport} from '../../services/supportChat.js';import {supportUserAuth,supportOrigin} from '../../services/supportAuth.js';
export default async function supportRoutes(app){
 await ensureSupportSchema(app.mysql);initSupportEvents(app);const limit=chatRateLimiter(app);
 app.addHook('onRequest',async(req,reply)=>{reply.header('Cache-Control','no-store');if(req.method!=='GET')supportOrigin(req);await supportUserAuth(app,req,reply)});
 app.get('/chat/attachments/:id',async(req,reply)=>downloadChatFile(app,req,reply,{userId:req.supportUser.id}));
 app.post('/chat/attachments',{bodyLimit:CHAT_FILE_LIMIT+16384},async req=>{limit('upload-user:'+req.supportUser.id,10);await assertChatAllowed(app.mysql,{conversation:await conversationForUser(app.mysql,req.supportUser.id),});const upload=await receiveChatFile(req,req.supportUser.id);try{return await sendChat(app,{userId:req.supportUser.id,...upload})}finally{await discardUnreferencedFile(app.mysql,upload.attachment)}});
 app.post('/chat/messages/:messageId/translation',{bodyLimit:1024},async(req,reply)=>{limit('translation:support:'+req.supportUser.id,60);const c=await conversationForUser(app.mysql,req.supportUser.id);if(!c)throw Object.assign(Error('စကားဝိုင်း မတွေ့ပါ။'),{statusCode:404});return supportTranslationResponse(reply,()=>translateSupportMessage(app,{conversationId:c.id,messageId:req.params.messageId,target:req.body?.language,reader:'user'}))});
 app.get('/chat',async req=>chatHistory(app,await conversationForUser(app.mysql,req.supportUser.id),req.query,false,{requesterKey:'user:'+req.supportUser.id}));
 app.get('/chat/receipts/:clientId',async req=>userMessageReceipt(app,await conversationForUser(app.mysql,req.supportUser.id),req.supportUser.id,req.params.clientId));
 app.get('/chat/unread',async req=>{const c=await conversationForUser(app.mysql,req.supportUser.id);let unread=0;if(c){const[[r]]=await app.mysql.query("SELECT COUNT(*) AS n FROM support_messages WHERE conversation_id=? AND author_role='staff' AND deleted_at IS NULL AND id>?",[c.id,c.user_read_id]);unread=Number(r.n)}return{unread_count:unread,staff_online:onlineSupport(app)}});
 app.post('/chat/typing',{bodyLimit:1024},async req=>{limit('typing:'+req.supportUser.id,90);const c=await conversationForUser(app.mysql,req.supportUser.id);await assertChatAllowed(app.mysql,{conversation:c});return publishTyping(app,c,'user',req.body)});
 app.post('/chat/messages',{bodyLimit:16384},async req=>{limit('user:'+req.supportUser.id);if(req.body?.owner_id!==undefined&&String(req.body.owner_id)!==String(req.supportUser.id))throw Object.assign(Error('အကောင့်ပြောင်းထားပါသည်။ ပြန်ပို့ပေးပါ။'),{statusCode:403});return sendChat(app,{userId:req.supportUser.id,body:req.body})});
 app.post('/chat/appeal',{bodyLimit:1024},async req=>{limit('appeal:'+req.supportUser.id,5);return appealChat(app,{conversation:await conversationForUser(app.mysql,req.supportUser.id),...{requesterKey:'user:'+req.supportUser.id}},req.body)});
 app.post('/chat/read',async req=>{const c=await conversationForUser(app.mysql,req.supportUser.id);if(!c)return{ok:true};return readChat(app,c,'user',req.body?.last_id)});
}
