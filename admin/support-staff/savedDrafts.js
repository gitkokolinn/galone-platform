// Saved editor drafts are separate from customer messages and scoped to the
// staff account. File bytes stay in memory; only re-selection metadata persists.
const stores=new Map();
export const savedDraftKey=value=>value?.id?'edit:'+value.id:value?.source_message_id?'source:'+value.source_message_id:'new';
function valid(entry){const value=entry?.value;return value&&['title','category','shortcut','body_my','body_ch'].every(key=>typeof value[key]==='string')&&value.title.length<=200&&value.body_my.length<=4000&&value.body_ch.length<=4000&&(!value.id||Number.isSafeInteger(value.id))}
export function createSavedDraftStore(staffId,providedStorage){
 if(providedStorage===undefined&&stores.has(staffId))return stores.get(staffId);
 let storage=providedStorage;if(providedStorage===undefined)try{storage=globalThis.sessionStorage}catch{storage=null}
 const storageKey='support:saved-editor:'+staffId,entries=new Map();
 try{for(const [key,entry]of Object.entries(JSON.parse(storage?.getItem(storageKey)||'{}')))if(valid(entry))entries.set(key,{...entry,file:null})}catch{}
 const persist=()=>{try{if(!storage)return false;if(!entries.size)storage.removeItem(storageKey);else storage.setItem(storageKey,JSON.stringify(Object.fromEntries([...entries].map(([key,{file,...entry}])=>[key,entry]))));return true}catch{return false}};
 const store={
  get(key){return entries.get(key)||null},
  list(){return[...entries].map(([key,entry])=>({key,...entry})).sort((a,b)=>b.updated-a.updated)},
  put(key,value,{file=null,fileInfo=null,intent=null}={}){entries.set(key,{value:{...value},file,fileInfo:file?{name:file.name,size:file.size}:fileInfo,intent,updated:Date.now()});return persist()},
  remove(key){entries.delete(key);return persist()},
 };
 if(providedStorage===undefined)stores.set(staffId,store);
 return store;
}
