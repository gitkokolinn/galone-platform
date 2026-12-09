import {wholeKyat} from '../../shared/financeAdjustment.js';
const message='လုပ်ဆောင်ချက်အမှတ်ကို Browser တွင် လုံခြုံစွာ သိမ်း/ဖတ်မရသေးပါ။ Browser သိမ်းဆည်းခွင့်ကို စစ်ပြီး ပြန်ကြိုးစားပေးပါ။';
function prefix(actor,user){if(!/^(finance|admin)#[1-9]\d*$/.test(actor)||!Number.isSafeInteger(Number(user))||Number(user)<1)throw Error(message);return`galone:finance-adjustment:v1:${actor}:${user}:`;}
function valid(body){return body&&typeof body.operation_id==='string'&&/^[-\w]{12,80}$/.test(body.operation_id)&&wholeKyat(body.amount)!==null&&wholeKyat(body.amount)!==0&&wholeKyat(body.expected_balance)!==null&&wholeKyat(body.expected_balance)>=0&&typeof body.reason==='string'&&body.reason.trim()===body.reason&&body.reason.length>0&&body.reason.length<=1000;}
export function loadBalanceIntent(actor,user){
 const base=prefix(actor,user),rows=[];
 try{for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i);if(!key?.startsWith(base))continue;const row=JSON.parse(localStorage.getItem(key));if(row?.version!==1||!valid(row.body)||key!==base+row.body.operation_id)throw Error(message);rows.push(row);}}catch{throw Error(message);}
 rows.sort((a,b)=>String(a.created_at).localeCompare(String(b.created_at))||a.body.operation_id.localeCompare(b.body.operation_id));return rows[0]?.body||null;
}
export function saveBalanceIntent(actor,user,body){
 if(!valid(body))throw Error(message);
 const key=prefix(actor,user)+body.operation_id,record=JSON.stringify({version:1,created_at:new Date().toISOString(),body});
 try{localStorage.setItem(key,record);if(localStorage.getItem(key)!==record)throw Error(message);}catch{throw Error(message);}
}
export function clearBalanceIntent(actor,user,id){
 const key=prefix(actor,user)+id;try{localStorage.removeItem(key);if(localStorage.getItem(key)!==null)throw Error(message);}catch{throw Error(message);}
}
