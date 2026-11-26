import {CHAT_FILE_LIMIT,receiveChatFile,discardUnreferencedFile,downloadChatFile} from '../../services/supportFiles.js';
import {ensureSupportSchema,initSupportEvents,listChats,conversationForStaff,chatHistory,sendChat,readChat,chatAssignment,chatRateLimiter,staffMessageReceipt} from '../../services/supportChat.js';import {registerSupportAuth} from '../../services/supportAuth.js';
export default async function supportStaffRoutes(app){
 await ensureSupportSchema(app.mysql);initSupportEvents(app);await registerSupportAuth(app);const limit=chatRateLimiter(app);
 app.get('/attachments/:id',async(req,reply)=>downloadChatFile(app,req,reply));
 app.post('/conversations/:id/attachments',{bodyLimit:CHAT_FILE_LIMIT+16384},async req=>{limit('upload-staff:'+req.supportStaff.id,30);const upload=await receiveChatFile(req);try{return await sendChat(app,{staffId:req.supportStaff.id,conversationId:req.params.id,...upload})}finally{await discardUnreferencedFile(app.mysql,upload.attachment)}});
 app.get('/conversations',async req=>listChats(app,req.query,req.supportStaff.id));
 app.get('/conversations/:id/messages',async req=>chatHistory(app,await conversationForStaff(app.mysql,req.params.id),req.query,true));
 app.get('/conversations/:id/receipts/:clientId',async req=>staffMessageReceipt(app,req.params.id,req.supportStaff.id,req.params.clientId));
 app.post('/conversations/:id/messages',{bodyLimit:16384},async req=>{limit('staff:'+req.supportStaff.id,90);return sendChat(app,{staffId:req.supportStaff.id,conversationId:req.params.id,body:req.body})});
 app.post('/conversations/:id/read',async req=>readChat(app,await conversationForStaff(app.mysql,req.params.id),'staff',req.body?.last_id));
 app.post('/conversations/:id/:action',async req=>chatAssignment(app,req.params.id,req.supportStaff.id,req.params.action));
 app.get('/events',{websocket:true},(socket,req)=>{const s=req.supportStaff;if([...app.supportSockets].filter(x=>x.staffId===s.id).length>=5){socket.close(4429,'too many connections');return}socket.staffId=s.id;socket.version=Number(s.session_version);socket.expires=s.expires;socket.lastSeen=Date.now();socket.on('pong',()=>{socket.lastSeen=Date.now()});app.supportSockets.add(socket);app.broadcastToAll?.({type:'support_presence_changed'});socket.send(JSON.stringify({type:'ready'}));socket.on('message',raw=>{if(raw.length>512)return socket.close(1009,'message too large');try{if(JSON.parse(raw.toString()).type==='ping'){socket.lastSeen=Date.now();socket.send(JSON.stringify({type:'pong'}))}}catch{}});socket.on('error',()=>{});socket.on('close',()=>{app.supportSockets.delete(socket);app.broadcastToAll?.({type:'support_presence_changed'})});
 const timer=setInterval(async()=>{try{const[[row]]=await app.mysql.query("SELECT session_version FROM staff_accounts WHERE id=? AND role='support_staff' AND is_active=1",[s.id]);if(Date.now()-socket.lastSeen>65000){socket.terminate();return}if(!row||Number(row.session_version)!==socket.version||socket.expires<Date.now())socket.close(4401,'session expired');else if(socket.readyState===1)socket.ping()}catch{socket.close(1011,'service unavailable')}},30000);timer.unref();socket.on('close',()=>clearInterval(timer));
 });
}
