import './guard.js';
import test from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
import {getPool} from '../src/lib/db.js';import {sendChat} from '../src/services/supportChat.js';
test('simultaneous retries serialize on one conversation without lock upgrade deadlocks or duplicate messages',{timeout:30000},async()=>{
 const db=getPool(),stamp=Date.now();let uid;
 try{const[u]=await db.query('INSERT INTO users(username,phone,password) VALUES(?,?,?)',['concurrent'+stamp,'098'+stamp,'not-used-for-login']);uid=u.insertId;const app={mysql:db,supportChanged:async()=>{}};
  for(let round=0;round<8;round++){const body={text:'local parallel retry '+round,client_id:randomUUID()},attempts=await Promise.allSettled(Array.from({length:5},()=>sendChat(app,{userId:uid,body})));
   assert(attempts.every(r=>r.status==='fulfilled'),attempts.filter(r=>r.status==='rejected').map(r=>r.reason.code||r.reason.message).join(','));assert.equal(new Set(attempts.map(r=>r.value.message.id)).size,1);assert.equal(attempts.filter(r=>!r.value.duplicate).length,1);
  }
  const[[count]]=await db.query('SELECT COUNT(*) n FROM support_messages m JOIN support_conversations c ON c.id=m.conversation_id WHERE c.user_id=?',[uid]);assert.equal(Number(count.n),8);
 }finally{if(uid){await db.query('DELETE m FROM support_messages m JOIN support_conversations c ON c.id=m.conversation_id WHERE c.user_id=?',[uid]);await db.query('DELETE FROM support_conversations WHERE user_id=?',[uid]);await db.query('DELETE FROM users WHERE user_id=?',[uid])}await db.end()}
});
