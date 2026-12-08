import test from 'node:test';
import assert from 'node:assert/strict';
import {createSavedDraftStore,savedDraftKey} from '../admin/support-staff/savedDrafts.js';
const memory=()=>{const values=new Map();return{getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key),values}};
const value={title:'ရေးလက်စစာ',category:'general',shortcut:'draft',body_my:'စာရေးနေဆဲ',body_ch:'未写完',favorite:false};
test('saved drafts survive remount/reload and isolate staff and editor identities',()=>{
 const storage=memory(),store=createSavedDraftStore(7,storage);assert(store.put('new',value));store.put('edit:12',{...value,id:12,version:3});
 const restored=createSavedDraftStore(7,storage);assert.deepEqual(restored.get('new').value,value);assert.equal(restored.list().length,2);assert.equal(createSavedDraftStore(8,storage).list().length,0);assert.equal(savedDraftKey({source_message_id:19}),'source:19');
});
test('file bytes stay in memory while file metadata and the uncertain operation identity survive reload',()=>{
 const storage=memory(),store=createSavedDraftStore(7,storage),file={name:'private.png',size:22,privateBytes:'never serialize'},intent={key:'same-content',body:{operation_id:'same-operation-id'}};
 store.put('new',value,{file,intent});assert.equal(store.get('new').file,file);assert(!storage.values.get('support:saved-editor:7').includes('privateBytes'));
 const restored=createSavedDraftStore(7,storage).get('new');assert.equal(restored.file,null);assert.deepEqual(restored.fileInfo,{name:'private.png',size:22});assert.deepEqual(restored.intent,intent);
});
test('successful-save cleanup or explicit discard removes only the selected draft',()=>{
 const storage=memory(),store=createSavedDraftStore(7,storage);store.put('new',value);store.put('edit:12',{...value,id:12});store.remove('new');assert.equal(store.get('new'),null);assert(store.get('edit:12'));store.remove('edit:12');assert.equal(storage.values.has('support:saved-editor:7'),false);
});
test('blocked storage preserves the in-memory draft and rejects malformed restored entries',()=>{
 const store=createSavedDraftStore(7,{getItem(){throw Error('blocked')},setItem(){throw Error('blocked')}});assert.equal(store.put('new',value),false);assert.deepEqual(store.get('new').value,value);
 const storage=memory();storage.setItem('support:saved-editor:7',JSON.stringify({bad:{value:{title:'incomplete'}}}));assert.equal(createSavedDraftStore(7,storage).list().length,0);
});
