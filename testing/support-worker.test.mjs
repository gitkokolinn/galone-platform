import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFileSync} from 'node:fs';
const script=readFileSync(new URL('../admin/public/support-staff/support-sw.js',import.meta.url),'utf8');
test('staff worker keeps foreground quiet, uses a private message and focuses its own chat',async()=>{
 const handlers={},shown=[],messages=[],opened=[];let focused=true,focuses=0;
 const client={url:'https://example.test/support-staff/',visibilityState:'visible',get focused(){return focused},postMessage:m=>messages.push(m),focus:async()=>focuses++};
 const self={location:{origin:'https://example.test'},clients:{matchAll:async()=>[client],openWindow:async url=>opened.push(url)},registration:{showNotification:async(...args)=>shown.push(args)},addEventListener:(type,fn)=>handlers[type]=fn};vm.runInNewContext(script,{self,URL});assert(!handlers.fetch,'Staff worker must not cache API or account data');
 const push=async data=>{let work;handlers.push({data:{json:()=>data},waitUntil:p=>work=p});await work};
 await push({data:{conversation_id:42},body:'Private text'});assert.equal(shown.length,0);assert.equal(messages[0].conversation_id,42);
 focused=false;await push({data:{conversation_id:42},body:'Private text'});assert.equal(shown.length,1);assert(!JSON.stringify(shown).includes('Private text'));
 let work;handlers.notificationclick({notification:{data:{conversation_id:42},close(){}},waitUntil:p=>work=p});await work;assert.equal(focuses,1);assert.equal(messages.at(-1).type,'support_open');assert.equal(opened.length,0);
 await push({data:{conversation_id:'javascript:alert(1)'}});assert.equal(shown.length,1);
});
