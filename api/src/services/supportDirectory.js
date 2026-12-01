import {chatFail,chatId,conversationForStaff} from './supportChat.js';

// The support-staff portal can message any registered player, not only players
// who already opened a chat. Presence comes from the player WebSocket map, the
// same source the admin panel uses for its online indicator.
const PAGE_SIZE=30;
const ready=sockets=>{if(!sockets)return false;for(const socket of sockets)if(socket.readyState===1)return true;return false};
export function supportUserOnline(app,userId){
 if(userId==null)return false;
 return ready(app.wsConnections?.get(String(userId)));
}
export function supportConversationOnline(app,conversation){
 if(conversation?.is_guest||conversation?.guest_id!=null){
  const guestId=Number(conversation.guest_id);
  for(const socket of app.supportGuestSockets||[])if(socket.readyState===1&&socket.guestId===guestId)return true;
  return false;
 }
 return supportUserOnline(app,conversation?.user_id);
}
function onlineUserIds(app){
 const ids=[];
 for(const [key,sockets] of app.wsConnections||[]){
  if(!/^[1-9]\d*$/.test(String(key))||!ready(sockets))continue;
  ids.push(Number(key));
 }
 return ids;
}
const escapeLike=value=>'%'+value.replace(/[=%_]/g,'=$&')+'%';
async function lastActiveAt(db,userId){
 if(userId==null)return null;
 const[[row]]=await db.query('SELECT MAX(last_seen_at) AS last_active_at FROM player_devices WHERE user_id=?',[userId]);
 return row?.last_active_at||null;
}
export async function listSupportUsers(app,query={}){
 const requested=Number(query.page||1);
 if(!Number.isSafeInteger(requested)||requested<1||requested>10000)chatFail('စာမျက်နှာ မမှန်ပါ။');
 const search=String(query.q||'').trim().slice(0,80);
 const where=[],params=[];
 if(search){where.push("(u.username LIKE ? ESCAPE '=' OR u.user_id = ?)");params.push(escapeLike(search),/^\d+$/.test(search)?Number(search):0)}
 const filter=where.length?'WHERE '+where.join(' AND '):'';
 const[[{total}]]=await app.mysql.query(`SELECT COUNT(*) AS total FROM users u ${filter}`,params);
 const totalPages=Math.max(1,Math.ceil(Number(total)/PAGE_SIZE)),page=Math.min(requested,totalPages);
 const online=onlineUserIds(app),onlineSet=new Set(online);
 const onlineClause=online.length?'(u.user_id IN ('+online.map(()=>'?').join(',')+'))':'0';
 const[rows]=await app.mysql.query(`SELECT u.user_id,u.username,u.language,u.created_at,c.id AS conversation_id,c.status AS conversation_status,COALESCE((SELECT MAX(d.last_seen_at) FROM player_devices d WHERE d.user_id=u.user_id),u.created_at) AS last_active_at,(SELECT COUNT(*) FROM support_messages m WHERE m.conversation_id=c.id AND m.author_role='user' AND m.id>c.staff_read_id) AS unread FROM users u LEFT JOIN support_conversations c ON c.user_id=u.user_id ${filter} ORDER BY ${onlineClause} DESC,u.user_id DESC LIMIT ? OFFSET ?`,[...params,...online,PAGE_SIZE,(page-1)*PAGE_SIZE]);
 return{data:rows.map(row=>({user_id:Number(row.user_id),username:row.username||'',language:row.language==='ch'?'ch':'my',is_online:onlineSet.has(Number(row.user_id)),last_active_at:row.last_active_at||null,conversation_id:row.conversation_id==null?null:Number(row.conversation_id),conversation_status:row.conversation_status||null,unread:Number(row.unread||0)})),total:Number(total),page,total_pages:totalPages,counts:{total:Number(total),online:online.length}};
}
export async function openSupportConversation(app,userId){
 userId=chatId(userId);
 const conn=await app.mysql.getConnection();
 try{
  const[[player]]=await conn.query('SELECT user_id FROM users WHERE user_id=?',[userId]);
  if(!player)chatFail('ကစားသူအကောင့် မတွေ့ပါ။',404);
  const[insert]=await conn.query('INSERT INTO support_conversations(user_id) VALUES(?) ON DUPLICATE KEY UPDATE id=LAST_INSERT_ID(id)',[userId]);
  const conversationId=Number(insert.insertId);
  const conversation=await conversationForStaff(conn,conversationId);
  return{conversation_id:conversationId,conversation:{...conversation,user_online:supportUserOnline(app,userId),user_last_active_at:(await lastActiveAt(conn,userId))||conversation.created_at||null}};
 }finally{conn.release()}
}
export const supportUserLastActive=lastActiveAt;
