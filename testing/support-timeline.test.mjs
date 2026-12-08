import test from 'node:test';
import assert from 'node:assert/strict';
import {mergeChatMessages} from '../shared/supportTimeline.js';
import {createComposerStore} from '../shared/supportComposer.js';
import {addChatWindow,chatWindowGaps} from '../shared/supportTimeline.js';
import {chatTextParts} from '../shared/chatLinks.js';
import {createTypingPublisher} from '../shared/supportTyping.js';
test('late poll and receipt results cannot restore deleted or older edited text',()=>{
 const current=[{id:2,version:3,body:'',deleted_at:'2026-12-08T00:00:00Z'},{id:3,version:2,body:'new'}];
 assert.deepEqual(mergeChatMessages(current,[{id:2,version:1,body:'secret old text'},{id:3,version:1,body:'old'}]),current);
 const changed=mergeChatMessages(current,[],[{id:1,version:4,body:'unloaded history'},{id:3,version:3,body:'newest',reply:{deleted:true}}]);assert.equal(changed.length,2);assert.equal(changed[1].body,'newest');assert.equal(changed[1].reply.deleted,true);
});
test('separate history windows retain an explicit gap until its messages are loaded',()=>{
 let ranges=addChatWindow([],100,150);ranges=addChatWindow(ranges,10,35);assert.deepEqual(chatWindowGaps(ranges),[{after:35,before:100}]);ranges=addChatWindow(ranges,35,80);assert.deepEqual(chatWindowGaps(ranges),[{after:80,before:100}]);ranges=addChatWindow(ranges,80,120);assert.deepEqual(ranges,[[10,150]]);assert.deepEqual(chatWindowGaps(ranges),[]);
});
test('chat links preserve text and accept only explicit HTTP links',()=>{
 const input='သွားရန် https://example.com/help?x=1။ javascript:alert(1) <img onerror=bad> 中文';const parts=chatTextParts(input);assert.equal(parts.map(p=>p.text).join(''),input);assert.equal(parts.filter(p=>p.href).length,1);assert.equal(parts.find(p=>p.href).href,'https://example.com/help?x=1');assert(!chatTextParts('javascript:alert(1)').some(p=>p.href));
});
test('typing is throttled, stops on idle and never includes the draft text',async()=>{
 const sent=[];let time=1000,timer;const publisher=createTypingPublisher(async body=>{sent.push(body)},{now:()=>time,schedule:fn=>(timer=fn,1),cancel:()=>{}});publisher.change();publisher.change();await Promise.resolve();assert.equal(sent.length,1);time+=3100;publisher.change();await Promise.resolve();assert.equal(sent.length,2);timer();await Promise.resolve();assert.equal(sent.at(-1).active,false);assert.deepEqual(Object.keys(sent[0]).sort(),['active','typing_id']);assert.equal(new Set(sent.map(r=>r.typing_id)).size,1);
});
test('reply drafts and uncertain-send identities survive remount without losing the next draft',()=>{
 const values=new Map(),storage={getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)},store=createComposerStore(7,storage);
 store.setDraft(101,'Reply text');store.setMode(101,{type:'reply',message:{id:22,version:1,body:'Original'}});store.stage(101,{clientId:'reply-test-client-001',text:'Reply text',file:null,replyTo:22});
 const restored=createComposerStore(7,storage);assert.equal(restored.get(101).pending.replyTo,22);assert.equal(restored.get(101).mode.message.id,22);restored.setDraft(101,'Next reply in progress');restored.complete(101,'reply-test-client-001');assert.equal(restored.get(101).draft,'Next reply in progress');assert.equal(restored.get(101).mode,null);assert.equal(createComposerStore(8,storage).get(101).draft,'');
});
