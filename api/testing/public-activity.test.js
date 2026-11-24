import './guard.js';
import test from 'node:test';import assert from 'node:assert/strict';import {getPool} from '../src/lib/db.js';
test('public activity is bounded, localized and excludes account/private fields',async()=>{
 const db=getPool(),tag='activity-'+Date.now();let uid;
 try{const[u]=await db.query("INSERT INTO users(username,phone,password) VALUES(?,?,'not-a-login-hash')",[tag,'09'+Date.now()]);uid=u.insertId;
 await db.query('INSERT INTO public_notifications(user_id,message,myanmar_message) VALUES(?,?,?)',[uid,tag+' 中文',tag+' မြန်မာ']);
 for(const lang of ['my','ch']){const r=await fetch('http://127.0.0.1:4000/api/activity?limit=99999&language='+lang);assert.equal(r.status,200);const d=await r.json();assert(d.notifications.length<=20);const n=d.notifications.find(n=>n.message.startsWith(tag));assert(n);assert(n.message.includes(lang==='my'?'မြန်မာ':'中文'));assert.deepEqual(Object.keys(n).sort(),['id','message','timestamp']);assert(d.server_time)}
 }finally{if(uid){await db.query('DELETE FROM public_notifications WHERE user_id=?',[uid]);await db.query('DELETE FROM users WHERE user_id=?',[uid])}await db.end()}
});
