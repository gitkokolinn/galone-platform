import test from 'node:test';
import assert from 'node:assert/strict';
import {supportRequest} from '../admin/support-staff/transport.js';
import {SUPPORT_FILE_ACCEPT,SUPPORT_FILE_LIMIT,supportFileIssue} from '../admin/support-staff/files.js';
import {supportText} from '../admin/support-staff/messages.js';
import {readSupportAttachment} from '../admin/support-staff/attachmentTransport.js';
import {chatDay,insertReply,shouldSendOnEnter} from '../admin/support-staff/chatLayout.js';
import {createComposerStore,fingerprintFile,sameFile} from '../admin/support-staff/composerStore.js';
import {when} from '../admin/support-staff/viewHelpers.js';

test('support dates distinguish years, use Myanmar midnight, and contain only English numeric digits',()=>{
 assert.equal(when('2025-11-26T06:30:00Z',true),'2025/11/26');assert.equal(when('2026-11-26T06:30:00Z',true),'2026/11/26');assert.equal(when('2026-11-25T17:30:00Z',true),'2026/11/26');assert.equal(when('2026-11-25T17:30:00Z'),'00:00');assert.equal(when('invalid',true),'—');
});

function draftStorage(){const map=new Map();let blocked=false;return{getItem:k=>map.get(k)||null,setItem(k,v){if(blocked)throw Error('Storage unavailable');map.set(k,String(v))},removeItem(k){if(blocked)throw Error('Storage unavailable');map.delete(k)},block:v=>{blocked=v}}}
test('uncertain support sends retain their identity through thread changes and reloads',()=>{
 const storage=draftStorage(),workspace=createComposerStore(7,storage),id=crypto.randomUUID();workspace.setDraft(101,'မူလစာ');workspace.stage(101,{clientId:id,text:'မူလစာ',file:null,localFile:null});workspace.uncertain(101,id);
 workspace.setDraft(102,'ဒုတိယစာ');assert.equal(workspace.get(101).pending.clientId,id);const restored=createComposerStore(7,storage);assert.equal(restored.get(101).pending.clientId,id);assert.equal(restored.get(101).pending.state,'uncertain');assert.equal(createComposerStore(8,storage).get(101).pending,null);
 restored.setDraft(101,'နောက်တစ်စောင်');restored.complete(101,'wrong-request-id');assert(restored.get(101).pending);restored.complete(101,id);assert.equal(restored.get(101).draft,'နောက်တစ်စောင်');assert.equal(restored.get(101).pending,null);assert.equal(createComposerStore(7,storage).get(101).pending,null);
});
test('blocked browser storage preserves drafts in the workspace and reports failed persistence until recovery',()=>{
 const storage=draftStorage(),workspace=createComposerStore(7,storage);storage.block(true);workspace.setDraft(101,'မြန်မာစာ 中文');workspace.setDraft(102,'Other thread');assert.equal(workspace.get(101).draft,'မြန်မာစာ 中文');assert.equal(workspace.get(101).draftPersisted,false);storage.block(false);workspace.persist(101);assert.equal(workspace.get(101).draftPersisted,true);assert.equal(createComposerStore(7,storage).get(101).draft,'မြန်မာစာ 中文');
});
test('a failed file read can recover on retry without caching a rejected fingerprint',async()=>{
 let attempts=0;const file={name:'read.txt',size:1,arrayBuffer:async()=>{if(!attempts++)throw Error('Unavailable');return new Uint8Array([1]).buffer}};
 await assert.rejects(fingerprintFile(file),{code:'FILE_READ_FAILED'});assert.match((await fingerprintFile(file)).sha256,/^[a-f0-9]{64}$/);assert.equal(attempts,2);
});
test('reselected attachment bytes must match and a confirmed receipt clears only its own file and draft',async()=>{
 const first=new File(['same'],'reply.txt'),repicked=new File(['same'],'reply.txt'),changed=new File(['diff'],'reply.txt');const a=await fingerprintFile(first);assert(sameFile(a,await fingerprintFile(repicked)));assert(!sameFile(a,await fingerprintFile(changed)));
 const storage=draftStorage(),workspace=createComposerStore(7,storage),id=crypto.randomUUID();workspace.setDraft(101,'Original');workspace.setFile(101,first);workspace.stage(101,{clientId:id,text:'Original',file:a,localFile:first});const restored=createComposerStore(7,storage);restored.setFile(101,repicked);restored.bindFile(101,id,repicked);restored.complete(101,id);assert.equal(restored.get(101).draft,'');assert.equal(restored.get(101).file,null);
 workspace.setFile(101,changed);workspace.setDraft(101,'Next reply');workspace.complete(101,id);assert.equal(workspace.get(101).draft,'Next reply');assert.equal(workspace.get(101).file,changed);
});

test('chat date groups use Myanmar midnight with English digits',()=>{
 assert.equal(chatDay('2026-11-25T17:29:59Z'),chatDay('2026-11-25T00:00:00Z'));
 assert.notEqual(chatDay('2026-11-25T17:29:59Z'),chatDay('2026-11-25T17:30:00Z'));
 assert(!/[\u1040-\u1049]/.test(chatDay('2026-11-25T18:00:00Z')));
});
test('quick replies insert at the selection without discarding unsent Burmese/Chinese text or exceeding the limit',()=>{
 assert.deepEqual(insertReply('ရှိပြီးသားစာ','您好',12,12),{text:'ရှိပြီးသားစာ\n您好',caret:15});
 const value=insertReply('Start OLD end','New',6,9);assert.equal(value.text,'Start New end');
 assert.equal(insertReply('a'.repeat(1999),'xx'),null);
 assert.equal(insertReply('a'.repeat(2000),'ok',0,2000).text,'ok');
});
test('phone Enter creates a line break, explicit send shortcut remains IME safe',()=>{
 assert.equal(shouldSendOnEnter({key:'Enter'},true),false);
 assert.equal(shouldSendOnEnter({key:'Enter',ctrlKey:true},true),true);
 assert.equal(shouldSendOnEnter({key:'Enter'},false),true);
 for(const composing of [{isComposing:true},{keyCode:229},{shiftKey:true}])assert.equal(shouldSendOnEnter({key:'Enter',ctrlKey:true,...composing},false),false);
});
test('support attachment deadline includes stalled blob reads and caller cancellation',async t=>{
 replace(t,'fetch',async(_url,{signal,credentials})=>{assert.equal(credentials,'include');return{ok:true,blob:()=>pendingFetch('',{signal})}});
 await assert.rejects(readSupportAttachment(12,{timeoutMs:25}),{name:'TimeoutError'});
 const caller=new AbortController(),read=readSupportAttachment(12,{signal:caller.signal});caller.abort();await assert.rejects(read,{name:'AbortError'});
});
test('support attachment rejects oversized or denied files and returns valid content',async t=>{
 replace(t,'fetch',async()=>({ok:true,blob:async()=>new Blob(['picture'])}));assert.equal(await (await readSupportAttachment(1)).text(),'picture');
 globalThis.fetch=async()=>({ok:false});await assert.rejects(readSupportAttachment(1));
 globalThis.fetch=async()=>({ok:true,blob:async()=>({size:10*1024*1024+1})});await assert.rejects(readSupportAttachment(1));
});

const fakeFile=(name,size=1)=>({name,size});
test('support picker permits the server/user file types, rejecting executables, empty and oversized files',()=>{
 assert.equal(SUPPORT_FILE_ACCEPT,'.jpg,.jpeg,.png,.gif,.webp,.pdf,.txt,.csv,.docx,.xlsx,.zip');
 for(const extension of SUPPORT_FILE_ACCEPT.split(','))assert.equal(supportFileIssue(fakeFile('reply'+extension.toUpperCase())), '',extension);
 for(const name of ['reply.exe','reply.jpg.exe','reply','reply.pdf '])assert.equal(supportFileIssue(fakeFile(name)),'file_type',name);
 assert.equal(supportFileIssue(fakeFile('reply.txt',0)),'file_empty');
 assert.equal(supportFileIssue(fakeFile('reply.pdf',SUPPORT_FILE_LIMIT)),'');
 assert.equal(supportFileIssue(fakeFile('reply.pdf',SUPPORT_FILE_LIMIT+1)),'file_limit');
});

function replace(t,name,value){const original=globalThis[name];globalThis[name]=value;t.after(()=>{globalThis[name]=original})}
function pendingFetch(_url,{signal}){return new Promise((_,reject)=>{if(signal.aborted)reject(signal.reason);else signal.addEventListener('abort',()=>reject(signal.reason),{once:true})})}
function xhrFixture(t){
 const all=[];
 class FakeXHR{
  constructor(){this.upload={};this.headers={};all.push(this)}
  open(method,url){this.method=method;this.url=url}
  setRequestHeader(name,value){this.headers[name]=value}
  send(body){this.body=body;this.sent=true}
  abort(){this.aborts=(this.aborts||0)+1;this.onabort?.()}
  respond(status,data){this.status=status;this.responseText=JSON.stringify(data);this.onload?.()}
 }
 replace(t,'XMLHttpRequest',FakeXHR);return all;
}
function multipart(){const body=new FormData();body.append('text','fixture draft');body.append('client_id','fixture-id');body.append('file',new Blob(['fixture bytes'],{type:'text/plain'}),'reply.txt');return body}

test('caller cancellation signal and request timeout both remain active for inbox fetches',async t=>{
 replace(t,'fetch',pendingFetch);
 const owner=new AbortController();
 await assert.rejects(supportRequest('/fixture',{signal:owner.signal,timeoutMs:20}),error=>error.code==='REQUEST_TIMEOUT'&&error.name==='TimeoutError');
 assert.equal(owner.signal.aborted,false,'deadline does not mutate caller signal');
 const next=new AbortController(),reason=new DOMException('View changed','AbortError');
 const request=supportRequest('/fixture',{signal:next.signal,timeoutMs:1000});next.abort(reason);
 await assert.rejects(request,error=>error===reason);
});

test('bounded signal covers response-body decoding, preserving session credentials and CSRF',async t=>{
 let options;
 replace(t,'fetch',async(_url,value)=>{options=value;return{ok:true,status:200,text:()=>new Promise((_,reject)=>value.signal.addEventListener('abort',()=>reject(value.signal.reason),{once:true}))}});
 await assert.rejects(supportRequest('/fixture',{method:'POST',body:{text:'fixture'},csrf:'csrf-fixture',signal:new AbortController().signal,timeoutMs:20}),error=>error.code==='REQUEST_TIMEOUT');
 assert.equal(options.credentials,'include');assert.equal(options.headers['X-Support-CSRF'],'csrf-fixture');assert.equal(options.headers['Content-Type'],'application/json');assert.equal(options.body,'{"text":"fixture"}');
});

test('multipart progress is reported, cancellation aborts once and late events are ignored',async t=>{
 const all=xhrFixture(t),owner=new AbortController(),progress=[];
 const request=supportRequest('/fixture',{method:'POST',body:multipart(),csrf:'csrf-fixture',signal:owner.signal,onProgress:value=>progress.push(value),timeoutMs:1000});
 const xhr=all[0];assert.equal(xhr.method,'POST');assert.equal(xhr.withCredentials,true);assert.deepEqual(xhr.headers,{'X-Support-CSRF':'csrf-fixture'});
 const late=xhr.upload.onprogress;xhr.upload.onprogress({lengthComputable:true,loaded:37,total:100});xhr.upload.onload();assert.deepEqual(progress,[37,100]);
 owner.abort();await assert.rejects(request,error=>error.name==='AbortError');assert.equal(xhr.aborts,1);assert.equal(xhr.onload,null);assert.equal(xhr.upload.onprogress,null);
 late({lengthComputable:true,loaded:80,total:100});assert.deepEqual(progress,[37,100],'disposed upload cannot mutate a new thread');
});

test('multipart deadline also works with a caller signal; already-cancelled upload never starts',async t=>{
 const all=xhrFixture(t),owner=new AbortController();
 await assert.rejects(supportRequest('/fixture',{method:'POST',body:multipart(),signal:owner.signal,timeoutMs:20}),error=>error.code==='REQUEST_TIMEOUT');
 assert.equal(all[0].aborts,1);assert.equal(owner.signal.aborted,false);
 const cancelled=new AbortController();cancelled.abort();
 await assert.rejects(supportRequest('/fixture',{method:'POST',body:multipart(),signal:cancelled.signal,timeoutMs:20}),error=>error.name==='AbortError');assert.equal(all.length,1);
});

test('multipart completion waits for its receipt, then cleans handlers and cancels deadline',async t=>{
 const all=xhrFixture(t),owner=new AbortController();
 const request=supportRequest('/fixture',{method:'POST',body:multipart(),signal:owner.signal,timeoutMs:1000});
 const xhr=all[0];xhr.respond(200,{message:{id:21},duplicate:true});
 assert.deepEqual(await request,{ok:true,status:200,data:{message:{id:21},duplicate:true}});assert.equal(xhr.onload,null);owner.abort();assert.equal(xhr.aborts,undefined,'completed receipt is not aborted on later unmount');
 const errorRequest=supportRequest('/fixture',{method:'POST',body:multipart(),timeoutMs:1000});all[1].respond(415,{detail:'Unsupported file'});assert.deepEqual(await errorRequest,{ok:false,status:415,data:{detail:'Unsupported file'}});
});

test('new loading, retry, validation and upload states have MY and CH feedback',()=>{
 for(const language of ['my','ch'])for(const key of ['request_timeout','request_failed','inbox_loading','inbox_refreshing','inbox_error','inbox_stale','inbox_retry','inbox_empty','inbox_empty_help','unread','notices_connected','notices_reconnecting','file_type','file_limit','file_empty','file_help','upload','upload_wait','upload_cancel','upload_cancelled','send_failed']){
  const value=supportText(key,language);assert(value.length>0,language+':'+key);assert(!/[၀-၉]/u.test(value),language+':'+key+' uses English numbers');
 }
});

test('inbox timestamps distinguish Myanmar days and preserve full dates for older conversations',async()=>{const{inboxWhen}=await import('../admin/support-staff/viewHelpers.js');const now=new Date('2026-11-27T12:00:00Z');assert.equal(inboxWhen('2026-11-27T01:23:00Z',now),'07:53');assert.equal(inboxWhen('2026-11-26T01:00:00Z',now),'မနေ့က');assert.equal(inboxWhen('2025-11-26T01:00:00Z',now),'26/11/2025');assert.equal(inboxWhen('broken',now),'—')});
