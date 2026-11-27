const fail=(detail,statusCode=400)=>{throw Object.assign(Error(detail),{statusCode})};
const labels={reason:'ဆောင်ရွက်ရသည့်အကြောင်း',amount:'ဆောင်ရွက်သည့်ပမာဏ',old_balance:'မူလလက်ကျန်ငွေ',new_balance:'ပြင်ပြီးလက်ကျန်ငွေ',mode:'သတ်မှတ်အခြေအနေ',service:'ဝန်ဆောင်မှု',status:'အခြေအနေ',final_status:'ပြီးဆုံးအခြေအနေ',outcome:'ဆောင်ရွက်မှုအဖြေ',count:'အရေအတွက်',total_amount:'စုစုပေါင်းပမာဏ',scheduled_at:'ပို့ရန်သတ်မှတ်ချိန်',start_at:'စတင်ချိန်',end_at:'ဆုံးချိန်'};
const money=new Set(['amount','old_balance','new_balance','total_amount']);
export function auditDetails(raw){
 let value=raw;try{if(typeof raw==='string')value=JSON.parse(raw)}catch{return []}if(!value||typeof value!=='object'||Array.isArray(value))return [];
 const details=[];for(const[key,label]of Object.entries(labels)){
  const v=value[key];if(v===null||v===undefined||!['string','number','boolean'].includes(typeof v))continue;
  if(money.has(key)){if(!/^-?\d+(?:\.\d{1,2})?$/.test(String(v))||!Number.isFinite(Number(v)))continue;details.push({key,label,kind:'money',value:String(v)})}
  else details.push({key,label,kind:key.endsWith('_at')?'time':['status','final_status','outcome','mode','service'].includes(key)?'state':'text',value:String(v).slice(0,2000)});
 }
 const fieldNames={username:'အမည်',phone:'ဖုန်းနံပါတ်',password:'စကားဝှက်',is_agent:'အေးဂျင့်ခွင့်',role:'တာဝန်',is_active:'ဝင်ခွင့်',name:'အမည်',email:'အီးမေးလ်'};
 if(Array.isArray(value.fields)){const fields=value.fields.filter(k=>Object.hasOwn(fieldNames,k)).map(k=>fieldNames[k]);if(fields.length)details.push({key:'fields',label:'ပြင်ဆင်ထားသည့်အချက်များ',kind:'text',value:fields.join('၊ ')})}
 const results=value.results||value.body?.results;if(Array.isArray(results)&&results.length===3&&results.every(v=>['ကျား','ဆင်','ငါး','လိပ်','ကြက်','ပုဇွန်'].includes(v)))details.push({key:'results',label:'ရလဒ်',kind:'text',value:results.join('၊ ')});
 return details;
}
export async function ownerAuditDetail(app,key){
 const match=/^(admin|finance|live|chat)-([1-9]\d*)$/.exec(String(key));if(!match||!Number.isSafeInteger(Number(match[2])))fail('မှတ်တမ်းအမှတ် မမှန်ပါ။');
 const source=match[1],id=Number(match[2]),definitions={admin:['admin_audit_log','admin_users','admin_id','l.target_type,l.target_id,l.detail'],finance:['finance_audit','staff_accounts','staff_id','l.target_type,l.target_id,l.detail'],live:['staff_action_audit','staff_accounts','staff_id',"'drawing' target_type,l.drawing_id target_id,JSON_OBJECT('outcome',l.outcome) detail"],chat:['support_chat_audit','staff_accounts','staff_id',"'conversation' target_type,l.conversation_id target_id,NULL detail"]};
 const[table,actors,actorField,columns]=definitions[source];
 const[[row]]=await app.mysql.query(`SELECT l.action,l.created_at,a.name actor,${columns} FROM ${table} l LEFT JOIN ${actors} a ON a.id=l.${actorField} WHERE l.id=?`,[id]);if(!row)fail('ဤမှတ်တမ်းကို ရှာမတွေ့ပါ။',404);
 return {id:key,source,action:row.action,created_at:row.created_at,actor:row.actor||null,target_type:row.target_type,target_id:row.target_id,details:auditDetails(row.detail)};
}
