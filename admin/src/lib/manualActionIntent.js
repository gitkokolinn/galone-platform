// Persist an owner's confirmed intent before dispatch. Timeout/reload must not
// replace its identity or copy a newly edited amount into an uncertain retry.
const prefix='galone:admin-manual-action:v1:';
const storageError=()=>new Error('ယခင်တောင်းဆိုချက်ကို လုံခြုံစွာ သိမ်းဆည်း/ဖတ်ရှုမရပါ။ စာရင်းမှတ်တမ်းကို ပြန်စစ်ပြီး browser သိမ်းဆည်းခွင့်ကို ဖွင့်ပေးပါ။');
const slot=(actorId,kind,userId)=>{
  const actor=String(actorId||''),user=String(userId||'');
  if(!/^[1-9]\d*$/.test(actor)||!/^[1-9]\d*$/.test(user)||!['bonus','adjust'].includes(kind))
    throw new Error('ဝင်ထားသော စီမံခန့်ခွဲသူအကောင့်နှင့် ကစားသူအကောင့်ကို ပြန်စစ်ပေးပါ။');
  return prefix+actor+':'+kind+':'+user;
};
function stored(key){
  try {return globalThis.localStorage.getItem(key);}catch{throw storageError();}
}
function persist(key,value){
  try {
    const encoded=JSON.stringify(value);globalThis.localStorage.setItem(key,encoded);
    if(globalThis.localStorage.getItem(key)!==encoded)throw storageError();
  }catch{throw storageError();}
}
function normalize(kind,payload){
  const amount=String(payload?.amount??'').trim(),reason=typeof payload?.reason==='string'?payload.reason.trim():'';
  if(!/^-?(?:0|[1-9]\d{0,15})(?:\.\d{1,2})?$/.test(amount))throw new Error('ပမာဏကို ဒသမ 2 နေရာအထိ မှန်ကန်စွာ ထည့်ပေးပါ။');
  const [whole,fraction='']=amount.replace(/^-/,'').split('.');
  const cents=(BigInt(whole)*100n+BigInt(fraction.padEnd(2,'0')))*(amount.startsWith('-')?-1n:1n);
  if(cents===0n||kind==='bonus'&&cents<0n)throw new Error('ဆောင်ရွက်မည့် ပမာဏကို ပြန်စစ်ပေးပါ။');
  if(reason.length>1000||kind==='adjust'&&!reason)throw new Error('အကြောင်းအရင်းကို စာလုံး 1000 အတွင်း ဖြည့်ပေးပါ။');
  const absolute=cents<0n?-cents:cents;
  return {amount:(cents<0n?'-':'')+String(absolute/100n)+'.'+String(absolute%100n).padStart(2,'0'),reason};
}
function identity(){
  if(globalThis.crypto?.randomUUID)return globalThis.crypto.randomUUID();
  if(!globalThis.crypto?.getRandomValues)throw storageError();
  return Array.from(globalThis.crypto.getRandomValues(new Uint8Array(24)),n=>n.toString(16).padStart(2,'0')).join('');
}
function decodeIntent(raw,actorId,kind,userId){
  let value;
  try{value=JSON.parse(raw);}catch{throw storageError();}
  if(!value||value.actor_id!==String(actorId)||value.user_id!==String(userId)||value.kind!==kind||
    typeof value.client_request_id!=='string'||!/^[A-Za-z0-9-]{16,64}$/.test(value.client_request_id)||!['pending','unknown'].includes(value.state))throw storageError();
  const payload=normalize(kind,value);
  if(payload.amount!==value.amount||payload.reason!==value.reason)throw storageError();
  return value;
}
function pendingRecords(actorId,kind,userId){
  const base=slot(actorId,kind,userId),keys=new Set();
  // Read a legacy single-slot record too, but never overwrite it. Separate
  // per-request records preserve every uncertain identity if two tabs both
  // confirm while neither has yet observed the other's localStorage write.
  if(stored(base)!==null)keys.add(base);
  try{
    for(let i=0;i<globalThis.localStorage.length;i++){
      const key=globalThis.localStorage.key(i);
      if(key?.startsWith(base+':request:'))keys.add(key);
    }
  }catch{throw storageError();}
  const records=[];
  for(const key of keys){
    const raw=stored(key);if(raw===null)continue;
    const value=decodeIntent(raw,actorId,kind,userId);
    if(key!==base&&key!==base+':request:'+value.client_request_id)throw storageError();
    records.push({key,value});
  }
  return records.sort((a,b)=>String(a.value.created_at).localeCompare(String(b.value.created_at))||a.value.client_request_id.localeCompare(b.value.client_request_id));
}
export function loadManualIntent(actorId,kind,userId){
  return pendingRecords(actorId,kind,userId)[0]?.value??null;
}
export function prepareManualIntent(actorId,kind,userId,payload){
  const key=slot(actorId,kind,userId),next=normalize(kind,payload),previous=loadManualIntent(actorId,kind,userId);
  if(previous){
    if(previous.amount!==next.amount||previous.reason!==next.reason)
      throw new Error('ယခင်တောင်းဆိုချက်၏ အဖြေကို မသိရသေးပါ။ မူလအချက်အလက်ဖြင့် ပြန်စစ်ပေးပါ။');
    return previous;
  }
  if(!/\.00$/.test(next.amount))throw new Error('ပမာဏကို ကျပ်အပြည့် ကိန်းပြည့်ဖြင့် ထည့်ပေးပါ။');
  const intent={actor_id:String(actorId),user_id:String(userId),kind,...next,client_request_id:identity(),state:'pending',created_at:new Date().toISOString()};
  persist(key+':request:'+intent.client_request_id,intent);return intent;
}
export function markManualIntentUnknown(actorId,kind,userId,expectedId){
  const record=pendingRecords(actorId,kind,userId).find(row=>row.value.client_request_id===expectedId);
  if(!record)return null;
  const previous=record.value;
  const next={...previous,state:'unknown'};
  // The original pending record was already durable before the request. If
  // storage becomes unavailable now, it still carries exactly the same key.
  try{persist(record.key,next);}catch{/* Keep the original pending receipt. */}
  return next;
}
export function completeManualIntent(actorId,kind,userId,expectedId){
  const records=pendingRecords(actorId,kind,userId).filter(row=>row.value.client_request_id===expectedId);
  if(!records.length)return false;
  try{for(const record of records)globalThis.localStorage.removeItem(record.key);}
  catch{throw storageError();}
  return true;
}
