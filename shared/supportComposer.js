// Drafts and uncertain sends belong to the signed-in workspace, not a mounted
// thread. Files stay in memory; durable send metadata permits receipt recovery
// after a reload without persisting private attachment bytes in Web Storage.
const clientId=value=>typeof value==='string'&&/^[-\w]{12,80}$/.test(value);
function batchValue(value){if(!value||!clientId(value.albumId)||!Array.isArray(value.items)||!value.items.length||value.items.length>20)return null;const items=value.items.map(item=>{const p=pendingValue({...item,state:'uncertain'});return p?.file?{...p,sent:!!item.sent,localFile:null}:null});return items.every(Boolean)?{albumId:value.albumId,items}:null}
function pendingValue(value){
 if(!value||!clientId(value.clientId)||typeof value.text!=='string'||value.text.length>2000)return null;
 if(value.file&&!(typeof value.file.name==='string'&&Number.isSafeInteger(value.file.size)&&value.file.size>0&&value.file.size<=10485760&&/^[a-f0-9]{64}$/.test(value.file.sha256)))return null;
 return{clientId:value.clientId,text:value.text,file:value.file||null,state:'uncertain',localFile:null,...(Number.isSafeInteger(value.replyTo)&&value.replyTo>0?{replyTo:value.replyTo}:{}),...(Number.isSafeInteger(value.forwardFrom)&&value.forwardFrom>0?{forwardFrom:value.forwardFrom,forwardVersion:value.forwardVersion}:{}),...(Number.isSafeInteger(value.savedFrom)&&value.savedFrom>0?{savedFrom:value.savedFrom,savedVersion:value.savedVersion,savedLanguage:value.savedLanguage==='ch'?'ch':'my',savedAttachmentOnly:!!value.savedAttachmentOnly}:{}),...(typeof value.albumId==='string'?{albumId:value.albumId}:{})};
}
export function createComposerStore(staffId,providedStorage){
 let storage=providedStorage;
 if(providedStorage===undefined)try{storage=globalThis.sessionStorage}catch{storage=null}
 const records=new Map(),listeners=new Map(),prefix='support:',key=(kind,id)=>`${prefix}${kind}:${staffId}:${id}`;
 const read=(kind,id)=>{try{return{value:storage?.getItem(key(kind,id))||'',ok:!!storage}}catch{return{value:'',ok:false}}};
 const write=(kind,id,value)=>{try{if(!storage)return false;if(value===null)storage.removeItem(key(kind,id));else storage.setItem(key(kind,id),value);return true}catch{return false}};
 const get=id=>{
  if(!records.has(id)){
   const draft=read('draft',id),saved=read('pending',id),modeSaved=read('mode',id),batchSaved=read('batch',id);let pending=null,mode=null,batch=null;
   try{if(saved.value)pending=pendingValue(JSON.parse(saved.value))}catch{}
   try{const m=JSON.parse(modeSaved.value);if(['reply','edit','saved'].includes(m?.type)&&Number.isSafeInteger(m.message?.id)&&typeof m.message?.body==='string'&&m.message.body.length<=2000)mode=m}catch{}
   try{batch=batchValue(JSON.parse(batchSaved.value))}catch{}
   records.set(id,{draft:draft.value,file:null,files:[],batch,pending,mode,draftPersisted:draft.ok,pendingPersisted:saved.ok&&batchSaved.ok});
  }
  return records.get(id);
 };
 const publish=(id,next)=>{records.set(id,next);for(const listener of listeners.get(id)||[])listener();return next};
 const store={
  get,subscribe(id,listener){const group=listeners.get(id)||new Set();group.add(listener);listeners.set(id,group);return()=>{group.delete(listener);if(!group.size)listeners.delete(id)}},
  setDraft(id,draft){const old=get(id);return publish(id,{...old,draft,draftPersisted:write('draft',id,draft)})},
  setFile(id,file){return publish(id,{...get(id),file,files:file?[file]:[]})},
  setFiles(id,files){return publish(id,{...get(id),files,file:files[0]||null})},
  startBatch(id,batch){const old=get(id);return publish(id,{...old,batch,pendingPersisted:write('batch',id,JSON.stringify({...batch,items:batch.items.map(({localFile,...item})=>item)}))})},
  stopBatch(id){const old=get(id);write('batch',id,null);const file=old.pending?.localFile||null;return publish(id,{...old,batch:null,file,files:file?[file]:[]})},
  bindBatchFiles(id,matches){const old=get(id);if(!old.batch)return;const batch={...old.batch,items:old.batch.items.map(item=>matches.has(item.clientId)?{...item,localFile:matches.get(item.clientId)}:item)},next=batch.items.find(item=>!item.sent);publish(id,{...old,batch,files:batch.items.filter(item=>!item.sent&&item.localFile).map(item=>item.localFile),file:next?.localFile||null,pending:old.pending?{...old.pending,localFile:matches.get(old.pending.clientId)||old.pending.localFile}:null})},
  setMode(id,mode){const old=get(id);write('mode',id,mode?JSON.stringify(mode):null);return publish(id,{...old,mode})},
  bindFile(id,requestId,file){const old=get(id);if(old.pending?.clientId!==requestId)return;publish(id,{...old,pending:{...old.pending,localFile:file}})},
  stage(id,pending){const old=get(id);if(old.pending)return old.pending;const next={...pending,state:'sending'};publish(id,{...old,pending:next,pendingPersisted:write('pending',id,JSON.stringify({...next,localFile:undefined}))&&(!old.batch||write('batch',id,JSON.stringify({...old.batch,items:old.batch.items.map(({localFile,...item})=>item)})))});return next},
  uncertain(id,requestId){const old=get(id);if(old.pending?.clientId!==requestId)return;publish(id,{...old,pending:{...old.pending,state:'uncertain'}})},
  reject(id,requestId){const old=get(id);if(old.pending?.clientId!==requestId)return;publish(id,{...old,pending:null,pendingPersisted:write('pending',id,null)})},
  complete(id,requestId){
   const old=get(id),pending=old.pending;if(pending?.clientId!==requestId)return;
   const draft=old.draft.trim()===pending.text?'':old.draft;let file=pending.localFile&&old.file===pending.localFile?null:old.file,batch=old.batch,files=old.files||[],batchOK=true;
   if(batch){batch={...batch,items:batch.items.map(item=>item.clientId===requestId?{...item,sent:true}:item)};if(batch.items.every(item=>item.sent))batch=null;files=batch?batch.items.filter(item=>!item.sent&&item.localFile).map(item=>item.localFile):[];file=batch?.items.find(item=>!item.sent)?.localFile||null;batchOK=write('batch',id,batch?JSON.stringify({...batch,items:batch.items.map(({localFile,...item})=>item)}):null)}else if(!file)files=[];
   const mode=(old.mode?.type==='reply'&&old.mode.message.id===pending.replyTo||old.mode?.type==='saved'&&old.mode.message.id===pending.savedFrom)?null:old.mode;if(mode!==old.mode)write('mode',id,null);
   publish(id,{...old,draft,file,files,batch,mode,pending:null,draftPersisted:write('draft',id,draft),pendingPersisted:write('pending',id,null)&&batchOK});
  },
  persist(id){const old=get(id);const batchOK=write('batch',id,old.batch?JSON.stringify({...old.batch,items:old.batch.items.map(({localFile,...item})=>item)}):null);return publish(id,{...old,draftPersisted:write('draft',id,old.draft),pendingPersisted:write('pending',id,old.pending?JSON.stringify({...old.pending,localFile:undefined}):null)&&batchOK})},
 };
 return store;
}
const fingerprints=new WeakMap();
export function fingerprintFile(file){
 if(!file)return Promise.resolve(null);
 if(!fingerprints.has(file))fingerprints.set(file,(async()=>({name:file.name,size:file.size,sha256:[...new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()))].map(x=>x.toString(16).padStart(2,'0')).join('')}))().catch(cause=>{fingerprints.delete(file);throw Object.assign(Error('File unavailable'),{code:'FILE_READ_FAILED',cause})}));
 return fingerprints.get(file);
}
export const sameFile=(a,b)=>!a&&!b||!!a&&!!b&&a.name===b.name&&a.size===b.size&&a.sha256===b.sha256;
