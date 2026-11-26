import {staffRoundKinds,staffHistorySources} from '../../../shared/staffHistory.js';
export async function ensureStaffHistoryIndexes(db){
 for(const[table,definitions]of[
  ['staff_round_events',{staff_history_round:'drawing_id,id',staff_history_kind:'kind,id',staff_history_date:'created_at,id'}],
  ['staff_action_audit',{staff_audit_round:'drawing_id,id',staff_audit_action:'action,id',staff_audit_date:'created_at,id'}],
 ]){
  const[indexes]=await db.query('SHOW INDEX FROM '+table),known=new Set(indexes.map(row=>row.Key_name));
  const missing=Object.entries(definitions).filter(([name])=>!known.has(name));
  if(missing.length)await db.query('ALTER TABLE '+table+' '+missing.map(([name,columns])=>'ADD INDEX '+name+' ('+columns+')').join(', ')+', ALGORITHM=INPLACE, LOCK=NONE');
 }
}
const fail=message=>{throw Object.assign(Error(message),{statusCode:400})};
function positive(value,label){
 if(value==null||value==='')return null;
 if(typeof value!=='string'||!/^\d+$/.test(value)||!Number.isSafeInteger(Number(value))||Number(value)<1)fail(label+' မမှန်ပါ။');
 return Number(value);
}
function day(value,end=false){
 if(value==null||value==='')return null;
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))fail('ရက်စွဲကို ပြန်စစ်ပေးပါ။');
 const date=new Date(value+'T00:00:00Z');if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==value||Number(value.slice(0,4))<1000)fail('ရက်စွဲကို ပြန်စစ်ပေးပါ။');
 return new Date(date.getTime()-390*60000+(end?86400000:0));
}
export async function staffHistory(db,q={}){
 const source=q.source||'round';if(!Object.hasOwn(staffHistorySources,source))fail('မှတ်တမ်းအမျိုးအစား မမှန်ပါ။');
 const kind=q.kind||'';if(typeof kind!=='string'||kind&&(source!=='round'||!Object.hasOwn(staffRoundKinds,kind)))fail('လုပ်ဆောင်ချက်အမျိုးအစား မမှန်ပါ။');
 const drawing=positive(q.drawing_id,'ပွဲစဉ်နံပါတ်'),before=positive(q.before,'ဆက်ဖတ်ရန်အမှတ်'),limit=positive(q.limit,'စာရင်းအရေအတွက်')||25;if(limit>50)fail('တစ်ခါဖတ်ရန် အများဆုံး 50 ခုသာ ရွေးနိုင်ပါသည်။');
 const from=day(q.from),to=day(q.to,true);if(from&&to&&from>=to)fail('စတင်ရက်နှင့် ဆုံးရက်ကို ပြန်စစ်ပေးပါ။');
 const where=[],params=[],audit=source!=='round',prefix=audit?'a.':'';
 if(audit){where.push(source==='live'?"a.action='live'":"a.action IN ('camera-video','tilted-video')")}
 if(drawing){where.push(prefix+'drawing_id=?');params.push(drawing)}
 if(kind){where.push('kind=?');params.push(kind)}
 if(from){where.push(prefix+'created_at>=?');params.push(from)}
 if(to){where.push(prefix+'created_at<?');params.push(to)}
 if(before){where.push(prefix+'id<?');params.push(before)}
 const select=audit?'SELECT a.id,a.action,a.drawing_id,a.outcome,a.created_at,s.name AS staff_name FROM staff_action_audit a LEFT JOIN staff_accounts s ON s.id=a.staff_id':'SELECT id,kind,drawing_id,message,created_at FROM staff_round_events';
 const[rows]=await db.query(select+(where.length?' WHERE '+where.join(' AND '):'')+' ORDER BY '+prefix+'id DESC LIMIT ?',[...params,limit+1]);
 const events=rows.slice(0,limit).map(row=>audit?{id:row.id,source,kind:source,drawing_id:row.drawing_id,created_at:row.created_at,staff_name:row.staff_name,outcome:row.outcome,message:(source==='live'?'တိုက်ရိုက်သတ်မှတ်ချက် ပြင်ဆင်ခြင်း':row.action==='camera-video'?'ကင်မရာဖြင့်ရိုက်ထားသော ဗီဒီယိုပို့ခြင်း':'ဗီဒီယိုဖိုင်ပို့ခြင်း')+' — '+(row.outcome==='success'?'အောင်မြင်':'မအောင်မြင်')+(row.staff_name?' · '+row.staff_name:'')}:{...row,source});
 const has_more=rows.length>limit;
 return{events,has_more,next_before:has_more?events.at(-1).id:null,source,server_time:new Date().toISOString()};
}
