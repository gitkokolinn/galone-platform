import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {MessageChannel} from 'node:worker_threads';
import {sendSystemNotificationToUser,sendSystemNotificationToRange} from '../api/src/controllers/broadcast/notification.js';
const source=await readFile(new URL('../user/public/sw.js',import.meta.url),'utf8');
async function click(target,existing=null,windowPath='/'){
 const handlers={},opened=[],navigated=[],messages=[];let focused=0;
 const window=existing?{url:'https://galonegalone.com'+windowPath,focused:true,focus:async()=>{focused++},navigate:async url=>navigated.push(url),postMessage:(data,ports)=>{messages.push(data);if(existing==='handled')ports[0].postMessage({handled:true});ports[0].close()}}:null;
 const clients={matchAll:async()=>window?[window]:[],openWindow:async url=>opened.push(url),claim:async()=>{}};
 const self={location:{origin:'https://galonegalone.com'},addEventListener:(name,fn)=>handlers[name]=fn,skipWaiting:()=>{},registration:{showNotification:async()=>{}}};
 vm.runInNewContext(source,{self,clients,URL,MessageChannel,setTimeout,clearTimeout});
 let pending;handlers.notificationclick({notification:{data:{url:target},close:()=>{}},waitUntil:p=>pending=p});await pending;
 return {opened,navigated,messages,focused};
}
test('push click focuses the existing app and asks its router to show the notification',async()=>{
 const result=await click('/notifications?tab=private&notification=42','handled');
 assert.equal(result.focused,1);assert.deepEqual(result.opened,[]);assert.deepEqual(result.navigated,[]);
 assert.equal(result.messages[0].url,'https://galonegalone.com/notifications?tab=private&notification=42');
});
test('old app without the router listener reuses its window with a safe fallback',async()=>{
 const result=await click('/notifications?tab=system&notification=3','old');
 assert.equal(result.focused,1);assert.deepEqual(result.opened,[]);assert.deepEqual(result.navigated,['https://galonegalone.com/notifications?tab=system&notification=3']);
});
test('push targets reject external, malformed and privileged routes',async()=>{
 for(const target of ['https://outside.example/x','javascript:alert(1)','http://[','/owner-testing/','//outside.example/']){
  const result=await click(target);assert.deepEqual(result.opened,['https://galonegalone.com/notifications']);
 }
});
test('a new browser window receives the exact internal notification deep link',async()=>{
 assert.deepEqual((await click('/notifications?tab=private&notification=123')).opened,['https://galonegalone.com/notifications?tab=private&notification=123']);
});
test('notifications for one recipient never broadcast to other players',async()=>{
 const targets=[],global=[];let insert=100;
 const app={mysql:{query:async sql=>sql.includes('SELECT username')?[[{username:'dummy'}]]:[{insertId:++insert}]},broadcastToUser:(id,message)=>targets.push({id,message}),broadcastToAll:message=>global.push(message),log:{info:()=>{},warn:()=>{}}};
 const reply={code:()=>({send:()=>{throw Error('unexpected rejection')}})};
 await sendSystemNotificationToUser({server:app,body:{user_id:9,title:'test',message:'recipient only'}},reply);
 assert.deepEqual(global,[]);assert(targets.every(row=>row.id===9));assert.equal(targets[0].message.user_id,9);
});
test('notifications for a recipient range keep all events inside that range',async()=>{
 const targets=[],global=[];let insert=200;
 const app={mysql:{query:async sql=>sql.includes('SELECT user_id')?[[{user_id:12},{user_id:13}]]:[{insertId:++insert}]},broadcastToUser:(id,message)=>targets.push({id,message}),broadcastToAll:message=>global.push(message),log:{info:()=>{},warn:()=>{}}};
 await sendSystemNotificationToRange({server:app,body:{start_user_id:12,end_user_id:13,title:'test',message:'range only'}},{code:()=>({send:()=>{throw Error('unexpected rejection')}})});
 assert.deepEqual(global,[]);assert.equal(targets.length,4);assert(targets.every(row=>[12,13].includes(row.id)));
});

test('push clicks leave a staff dashboard open and create a player window',async()=>{const result=await click('/notifications','handled','/finance-staff/');assert.equal(result.focused,0);assert.deepEqual(result.navigated,[]);assert.deepEqual(result.opened,['https://galonegalone.com/notifications']);});
