import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import fs from 'node:fs';
const source=fs.readFileSync(new URL('../user/public/sw.js',import.meta.url),'utf8');
test('empty and malformed push payloads use the saved language when every page is closed',async()=>{
 const handlers={},saved=new Map(),notices=[];
 const context={Response,URL,clients:{claim(){}},caches:{open:async()=>({put:async(k,v)=>saved.set(k,v),match:async k=>saved.get(k)?.clone()})},self:{addEventListener:(type,fn)=>handlers[type]=fn,skipWaiting(){},registration:{showNotification:async(title,options)=>notices.push({title,...options})}}};
 vm.runInNewContext(source,context);
 const run=async(type,data)=>{let promise;handlers[type]({...data,waitUntil:p=>promise=p});await promise};
 await run('message',{data:{type:'galone:push-language',language:'ch'}});
 await run('push',{});assert.equal(notices[0].title,'咕隆咕隆');assert.match(notices[0].body,/新通知/);
 await run('push',{data:{json:()=>({language:'my'})}});assert.match(notices[1].body,/အသိပေးချက်အသစ်/);
 await run('push',{data:{json:()=>null}});assert.match(notices[2].body,/新通知/);
 await run('push',{data:{json:()=>{throw Error('bad JSON')},text:()=>''}});assert.match(notices[3].body,/新通知/);
 assert(!notices.some(n=>n.body.includes('New message received')));
});
