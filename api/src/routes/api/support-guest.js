import {publishTyping} from '../../services/supportTyping.js';
import {assertChatAllowed,moderationView,appealChat} from '../../services/supportModeration.js';
import {translateSupportMessage,supportTranslationResponse} from '../../services/supportTranslation.js';
import {userMessageReceipt} from '../../services/supportChat.js';
import {browserDeviceHash} from '../../services/playerDevices.js';
import crypto from 'node:crypto';
import {runtimeInfo} from '../../services/runtime.js';
import {supportOrigin} from '../../services/supportAuth.js';
import {ensureSupportSchema,initSupportEvents,conversationForGuest,chatHistory,sendChat,readChat,chatRateLimiter,onlineSupport,chatFail} from '../../services/supportChat.js';
import {CHAT_FILE_LIMIT,receiveChatFile,discardUnreferencedFile,downloadChatFile} from '../../services/supportFiles.js';
const COOKIE='galone_support_guest',YEAR=365*24*60*60;
const hash=value=>crypto.createHash('sha256').update(value).digest('hex');
export default async function guestSupportRoutes(app){
 await ensureSupportSchema(app.mysql);initSupportEvents(app);
 const limit=chatRateLimiter(app),options={path:'/api/support/guest',httpOnly:true,sameSite:'strict',secure:runtimeInfo().real_money,maxAge:YEAR};
 const owner=guest=>'guest:'+guest.id;
 async function identity(req){const token=req.cookies?.[COOKIE];if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))return null;const[[guest]]=await app.mysql.query('SELECT id,language FROM support_guests WHERE session_hash=? AND expires_at>UTC_TIMESTAMP(3)',[hash(token)]);return guest?{id:Number(guest.id),language:guest.language}:null}
 app.addHook('onRequest',async(req,reply)=>{reply.header('Cache-Control','no-store');if(!['GET','HEAD'].includes(req.method)||req.headers.upgrade==='websocket')supportOrigin(req);if(req.url.split('?')[0]==='/api/support/guest/session')return;const guest=await identity(req);if(!guest)return reply.code(401).send({code:'guest_support_required',detail:'စာမျက်နှာကို ပြန်ဖွင့်ပေးပါ။'});req.supportGuest=guest;req.supportBrowser=browserDeviceHash(req,reply)});
 app.post('/session',{bodyLimit:1024},async(req,reply)=>{
  let guest=await identity(req),token;
  const language=req.body?.language==='ch'?'ch':'my',expires=new Date(Date.now()+YEAR*1000);
  if(!guest){limit('guest-session:'+req.ip,6);token=crypto.randomBytes(32).toString('hex');const[result]=await app.mysql.query('INSERT INTO support_guests(session_hash,language,expires_at) VALUES(?,?,?)',[hash(token),language,expires]);guest={id:Number(result.insertId),language}}
  else{token=req.cookies[COOKIE];await app.mysql.query('UPDATE support_guests SET language=?,expires_at=? WHERE id=?',[language,expires,guest.id]);guest.language=language}
  reply.setCookie(COOKIE,token,options);
  const device=browserDeviceHash(req,reply);await app.mysql.query('UPDATE registration_approval_requests SET guest_id=? WHERE device_hash=? AND guest_id IS NULL',[guest.id,device]);
  return {guest:{id:guest.id,owner_id:owner(guest),name:'ဧည့်သည် #'+guest.id,language:guest.language}};
 });
 app.post('/chat/messages/:messageId/translation',{bodyLimit:1024},async(req,reply)=>{limit('translation:support-guest:'+req.supportGuest.id,60);const c=await conversationForGuest(app.mysql,req.supportGuest.id);if(!c)throw Object.assign(Error('စကားဝိုင်း မတွေ့ပါ။'),{statusCode:404});return supportTranslationResponse(reply,()=>translateSupportMessage(app,{conversationId:c.id,messageId:req.params.messageId,target:req.body?.language,reader:'user'}))});
 app.get('/chat',async req=>{const c=await conversationForGuest(app.mysql,req.supportGuest.id);if(c)await app.mysql.query('UPDATE support_conversations SET last_browser_hash=? WHERE id=?',[req.supportBrowser,c.id]);return chatHistory(app,c,req.query,false,{guestId:req.supportGuest.id,browserHash:req.supportBrowser,requesterKey:'browser:'+req.supportBrowser})});
 app.get('/chat/receipts/:clientId',async req=>userMessageReceipt(app,await conversationForGuest(app.mysql,req.supportGuest.id),req.supportGuest.id,req.params.clientId));
 app.get('/chat/unread',async req=>{const c=await conversationForGuest(app.mysql,req.supportGuest.id);if(!c)return{unread_count:0,staff_online:onlineSupport(app)};const[[row]]=await app.mysql.query("SELECT COUNT(*) n FROM support_messages WHERE conversation_id=? AND author_role='staff' AND deleted_at IS NULL AND id>?",[c.id,c.user_read_id]);return {unread_count:Number(row.n),staff_online:onlineSupport(app)}});
 app.post('/chat/typing',{bodyLimit:1024},async req=>{limit('typing-guest:'+req.supportGuest.id,90);const c=await conversationForGuest(app.mysql,req.supportGuest.id);await assertChatAllowed(app.mysql,{conversation:c,guestId:req.supportGuest.id,browserHash:req.supportBrowser});return publishTyping(app,c,'user',req.body)});
 app.post('/chat/messages',{bodyLimit:16384},async req=>{limit('guest-message:'+req.ip,30);limit('guest:'+req.supportGuest.id,30);if(req.body?.owner_id!==undefined&&req.body.owner_id!==owner(req.supportGuest))chatFail('အကောင့်ပြောင်းထားပါသည်။ ပြန်ပို့ပေးပါ။',403);return sendChat(app,{guestId:req.supportGuest.id,browserHash:req.supportBrowser,body:req.body})});
 app.post('/chat/appeal',{bodyLimit:1024},async req=>{limit('appeal:'+req.supportGuest.id,5);return appealChat(app,{conversation:await conversationForGuest(app.mysql,req.supportGuest.id),...{guestId:req.supportGuest.id,browserHash:req.supportBrowser,requesterKey:'browser:'+req.supportBrowser}},req.body)});
 app.post('/chat/read',async req=>{const c=await conversationForGuest(app.mysql,req.supportGuest.id);return c?readChat(app,c,'user',req.body?.last_id):{ok:true}});
 app.post('/chat/attachments',{bodyLimit:CHAT_FILE_LIMIT+16384},async req=>{limit('guest-upload:'+req.ip,10);await assertChatAllowed(app.mysql,{conversation:await conversationForGuest(app.mysql,req.supportGuest.id),guestId:req.supportGuest.id,browserHash:req.supportBrowser});const upload=await receiveChatFile(req,owner(req.supportGuest));try{return await sendChat(app,{guestId:req.supportGuest.id,browserHash:req.supportBrowser,...upload})}finally{await discardUnreferencedFile(app.mysql,upload.attachment)}});
 app.get('/chat/attachments/:id',async(req,reply)=>downloadChatFile(app,req,reply,{guestId:req.supportGuest.id}));
 app.get('/events',{websocket:true},(socket,req)=>{
  const guest=req.supportGuest;
  if([...app.supportGuestSockets].filter(s=>s.guestId===guest.id).length>=3){socket.close(4429,'too many connections');return}
  socket.guestId=guest.id;socket.lastSeen=Date.now();socket.on('pong',()=>{socket.lastSeen=Date.now()});app.supportGuestSockets.add(socket);socket.send(JSON.stringify({type:'ready'}));
  socket.on('message',raw=>{if(raw.length>512)socket.close(1009,'message too large')});socket.on('error',()=>{});
  const timer=setInterval(async()=>{try{const valid=await identity(req);if(!valid||Date.now()-socket.lastSeen>65000)socket.close(4401,'session expired');else if(socket.readyState===1)socket.ping()}catch{socket.close(1011,'unavailable')}},30000);timer.unref();
  socket.on('close',()=>{clearInterval(timer);app.supportGuestSockets.delete(socket)});
 });

}
