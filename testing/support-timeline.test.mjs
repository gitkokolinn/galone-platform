import test from 'node:test';
import assert from 'node:assert/strict';
import {mergeChatMessages} from '../shared/supportTimeline.js';
import {createComposerStore} from '../shared/supportComposer.js';
test('late poll and receipt results cannot restore deleted or older edited text',()=>{
 const current=[{id:2,version:3,body:'',deleted_at:'2026-12-08T00:00:00Z'},{id:3,version:2,body:'new'}];
 assert.deepEqual(mergeChatMessages(current,[{id:2,version:1,body:'secret old text'},{id:3,version:1,body:'old'}]),current);
 const changed=mergeChatMessages(current,[],[{id:1,version:4,body:'unloaded history'},{id:3,version:3,body:'newest',reply:{deleted:true}}]);assert.equal(changed.length,2);assert.equal(changed[1].body,'newest');assert.equal(changed[1].reply.deleted,true);
});
test('reply drafts and uncertain-send identities survive remount without losing the next draft',()=>{
 const values=new Map(),storage={getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)},store=createComposerStore(7,storage);
 store.setDraft(101,'Reply text');store.setMode(101,{type:'reply',message:{id:22,version:1,body:'Original'}});store.stage(101,{clientId:'reply-test-client-001',text:'Reply text',file:null,replyTo:22});
 const restored=createComposerStore(7,storage);assert.equal(restored.get(101).pending.replyTo,22);assert.equal(restored.get(101).mode.message.id,22);restored.setDraft(101,'Next reply in progress');restored.complete(101,'reply-test-client-001');assert.equal(restored.get(101).draft,'Next reply in progress');assert.equal(restored.get(101).mode,null);assert.equal(createComposerStore(8,storage).get(101).draft,'');
});
