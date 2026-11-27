const prefix='galone:admin-ticker:v1:';
const problem=()=>new Error('မူလပြေးစာတန်းတောင်းဆိုချက်ကို သိမ်းဆည်း/ဖတ်ရှုမရပါ။ Browser သိမ်းဆည်းခွင့်နှင့် လုပ်ဆောင်မှုမှတ်တမ်းကို ပြန်စစ်ပေးပါ။');
const base=actor=>{if(!/^[1-9]\d*$/.test(String(actor)))throw problem();return prefix+actor+':'};
function validate(value,actor,key){
 if(!value||value.actor!==String(actor)||!/^[-A-Za-z0-9]{16,64}$/.test(value.body?.client_request_id)||key!==base(actor)+value.body.client_request_id||value.id!==null&&(!Number.isSafeInteger(value.id)||value.id<1)||!Number.isFinite(Date.parse(value.created_at)))throw problem();
 for(const field of ['text_my','text_zh'])if(typeof value.body[field]!=='string'||value.body[field].length>4000)throw problem();
 if(typeof value.body.publish_now!=='boolean')throw problem();
 return value;
}
export function loadTickerIntent(actor){try{const start=base(actor),rows=[];for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i);if(key?.startsWith(start))rows.push(validate(JSON.parse(localStorage.getItem(key)),actor,key))}return rows.sort((a,b)=>a.created_at.localeCompare(b.created_at))[0]||null}catch{throw problem()}}
export function prepareTickerIntent(actor,id,payload){
 const old=loadTickerIntent(actor);if(old){const{client_request_id,...body}=old.body;if(old.id!==id||JSON.stringify(body)!==JSON.stringify(payload))throw new Error('မပြီးသေးသော ပြေးစာတန်းတောင်းဆိုချက်ရှိပါသည်။ အရင်ပြန်စစ်ပေးပါ။');return old}
 const value={actor:String(actor),id,created_at:new Date().toISOString(),body:{...payload,client_request_id:crypto.randomUUID()}},key=base(actor)+value.body.client_request_id;
 try{const encoded=JSON.stringify(value);localStorage.setItem(key,encoded);if(localStorage.getItem(key)!==encoded)throw problem()}catch{throw problem()}return value;
}
export function clearTickerIntent(actor,key){try{const storageKey=base(actor)+key;localStorage.removeItem(storageKey);if(localStorage.getItem(storageKey)!==null)throw problem()}catch{throw problem()}}
