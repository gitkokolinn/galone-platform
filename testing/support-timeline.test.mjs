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
test('photo queue recovery keeps successful items and the same identities for remaining items',()=>{
 const data=new Map(),storage={getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)},store=createComposerStore(7,storage),first=new File(['first'],'first.png',{type:'image/png'}),second=new File(['second'],'second.png',{type:'image/png'}),a={clientId:'album-image-one-001',text:'caption',file:{name:'first.png',size:5,sha256:'a'.repeat(64)},localFile:first,state:'sending',sent:false,albumId:'album-test-identifier'},b={clientId:'album-image-two-002',text:'',file:{name:'second.png',size:6,sha256:'b'.repeat(64)},localFile:second,state:'sending',sent:false,albumId:'album-test-identifier'};
 store.setDraft(101,'caption');store.setFiles(101,[first,second]);store.startBatch(101,{albumId:'album-test-identifier',items:[a,b]});store.stage(101,a);store.complete(101,a.clientId);assert.equal(store.get(101).batch.items[0].sent,true);assert.equal(store.get(101).file,second);
 const recovered=createComposerStore(7,storage);assert.equal(recovered.get(101).batch.items[0].sent,true);assert.equal(recovered.get(101).batch.items[1].clientId,b.clientId);assert.equal(recovered.get(101).files.length,0);recovered.bindBatchFiles(101,new Map([[b.clientId,second]]));recovered.stage(101,recovered.get(101).batch.items[1]);recovered.setDraft(101,'Next text');recovered.complete(101,b.clientId);assert.equal(recovered.get(101).batch,null);assert.equal(recovered.get(101).file,null);assert.equal(recovered.get(101).draft,'Next text');
});
test('stopping the remaining photos retains an uncertain current photo for receipt reconciliation',()=>{
 const store=createComposerStore(7,null),pending={clientId:'album-uncertain-one',text:'',file:{name:'one.png',size:3,sha256:'a'.repeat(64)},state:'uncertain',sent:false};store.startBatch(1,{albumId:'album-stop-identifier',items:[pending]});store.stage(1,pending);store.uncertain(1,pending.clientId);store.stopBatch(1);assert.equal(store.get(1).batch,null);assert.equal(store.get(1).pending.clientId,pending.clientId);assert.equal(store.get(1).pending.state,'uncertain');
});
