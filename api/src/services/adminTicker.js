import {createHash} from 'node:crypto';
import {parseAdminDateTime,dateToDbStr,dbStrToDate} from '../lib/time.js';
import {fillPlaceholders,hasPlaceholders,activateTickerInTransaction,broadcastTicker} from './announcements.js';
const fail=(detail,statusCode=400)=>{throw Object.assign(Error(detail),{statusCode})};
const validKey=value=>typeof value==='string'&&/^[A-Za-z0-9-]{16,64}$/.test(value);
export async function ensureTickerOperations(db){
 await db.query(`CREATE TABLE IF NOT EXISTS admin_ticker_operations(admin_id BIGINT UNSIGNED NOT NULL,request_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,action VARCHAR(10) NOT NULL,fingerprint CHAR(64) CHARACTER SET ascii NOT NULL,ticker_id BIGINT UNSIGNED NULL,created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(admin_id,request_id),KEY ticker_operation_date(created_at)) ENGINE=InnoDB`);
}
function time(value){
 if(value===undefined)return undefined;if(value===null||value==='')return null;
 if(typeof value!=='string')fail('ရက်စွဲနှင့် အချိန်ကို ပြန်ရွေးပေးပါ။');
 const day=value.slice(0,10),parsed=parseAdminDateTime(value);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||Number(day.slice(0,4))<1000||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day||!parsed||!Number.isFinite(parsed.getTime()))fail('ရက်စွဲနှင့် အချိန်ကို ပြန်ရွေးပေးပါ။');
 return parsed;
}
function texts(body,existing,reopening){
 const result={};for(const key of ['text_my','text_zh']){
  const value=body[key]===undefined?existing?.[key]:body[key];
  if(value!==undefined&&value!==null&&typeof value!=='string'||String(value||'').length>4000)fail('ပြေးစာတန်းစာသားကို စာလုံး 4,000 အတွင်း ရေးပေးပါ။');
  result[key]=fillPlaceholders(String(value||'').trim(),reopening)||null;
  if(hasPlaceholders(result[key]))fail('စာသားထဲရှိ ရက်စွဲနှင့် အချိန်နေရာများအတွက် ပြန်ဖွင့်ချိန် ရွေးပေးပါ။');
 }if(!result.text_my&&!result.text_zh)fail('ပြေးစာတန်းအတွက် စာသား ဖြည့်ပေးပါ။');return result;
}
export async function tickerOperation(app,actor,key){
 if(!validKey(key))fail('မူလတောင်းဆိုချက်အမှတ် မမှန်ပါ။');
 const[[operation]]=await app.mysql.query('SELECT action,ticker_id FROM admin_ticker_operations WHERE admin_id=? AND request_id=?',[actor,key]);
 if(!operation?.ticker_id)return {found:false};
 const[[ticker]]=await app.mysql.query('SELECT id,status,text_my,text_zh,start_at,end_at FROM ticker_announcements WHERE id=?',[operation.ticker_id]);
 return {found:true,action:operation.action,id:Number(operation.ticker_id),ticker:ticker||null};
}
export async function saveAdminTicker(app,actor,id,body={}){
 if(id!==null&&(!/^[1-9]\d*$/.test(String(id))||!Number.isSafeInteger(Number(id))))fail('ပြေးစာတန်းအမှတ် မမှန်ပါ။');
 const key=body.client_request_id;if(key!==undefined&&!validKey(key))fail('မူလတောင်းဆိုချက်အမှတ် မမှန်ပါ။');
 if(body.publish_now!==undefined&&typeof body.publish_now!=='boolean'||body.enabled!==undefined&&typeof body.enabled!=='boolean')fail('ပြေးစာတန်းအခြေအနေကို ပြန်ရွေးပေးပါ။');
 const parsed={start_at:time(body.start_at),end_at:time(body.end_at),reopening_at:time(body.reopening_at)},action=id===null?'create':'update';
 const fingerprint=createHash('sha256').update(JSON.stringify({action,id:id===null?null:Number(id),text_my:body.text_my,text_zh:body.text_zh,...parsed,publish_now:body.publish_now,enabled:body.enabled})).digest('hex');
 const conn=await app.mysql.getConnection();let tickerId;
 try{
  await conn.beginTransaction();
  if(key){await conn.query('INSERT INTO admin_ticker_operations(admin_id,request_id,action,fingerprint) VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE admin_id=VALUES(admin_id)',[actor,key,action,fingerprint]);const[[prior]]=await conn.query('SELECT * FROM admin_ticker_operations WHERE admin_id=? AND request_id=? FOR UPDATE',[actor,key]);if(prior.fingerprint!==fingerprint)fail('မူလတောင်းဆိုချက်နှင့် အချက်အလက် မတူပါ။ အခြေအနေကို အရင်ပြန်စစ်ပေးပါ။',409);if(prior.ticker_id){await conn.commit();return {success:true,id:Number(prior.ticker_id),replayed:true}}}
  let existing=null;if(id!==null){const[[row]]=await conn.query('SELECT * FROM ticker_announcements WHERE id=? FOR UPDATE',[id]);if(!row||!['draft','scheduled','active'].includes(row.status))fail('ဤပြေးစာတန်းကို ပြင်ဆင်မရတော့ပါ။ စာရင်းပြန်ဖတ်ပေးပါ။',409);existing=row}
  const text=texts(body,existing,parsed.reopening_at),now=new Date(),start=body.publish_now?now:parsed.start_at===undefined?dbStrToDate(existing?.start_at):parsed.start_at,end=parsed.end_at===undefined?dbStrToDate(existing?.end_at):parsed.end_at;
  if(end&&(end<=now||start&&end<=start))fail('ဆုံးချိန်သည် လက်ရှိအချိန်နှင့် စတင်ချိန်ထက် နောက်ကျရပါမည်။');
  if(!body.publish_now&&parsed.start_at&&existing?.status!=='active'&&start<=now)fail('စတင်ချိန်ကို လက်ရှိအချိန်ထက် နောက်ကျအောင် ရွေးပေးပါ။');
  const status=existing?.status==='active'?'active':body.publish_now?'draft':start?'scheduled':'draft';
  if(existing){tickerId=Number(id);await conn.query('UPDATE ticker_announcements SET text_my=?,text_zh=?,start_at=?,end_at=?,status=?,updated_at=UTC_TIMESTAMP() WHERE id=?',[text.text_my,text.text_zh,start?dateToDbStr(start):null,end?dateToDbStr(end):null,status,id])}
  else{const[r]=await conn.query('INSERT INTO ticker_announcements(text_my,text_zh,status,enabled,start_at,end_at,created_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,UTC_TIMESTAMP(),UTC_TIMESTAMP())',[text.text_my,text.text_zh,status,body.enabled===false?0:1,body.publish_now?null:start?dateToDbStr(start):null,end?dateToDbStr(end):null,'admin#'+actor]);tickerId=r.insertId}
  if(body.publish_now){const activated=await activateTickerInTransaction(conn,tickerId,{manual:true});if(!activated.ok)fail(activated.detail,activated.code||400)}
  if(key)await conn.query('UPDATE admin_ticker_operations SET ticker_id=? WHERE admin_id=? AND request_id=?',[tickerId,actor,key]);
  await conn.query("INSERT INTO admin_audit_log(admin_id,action,target_type,target_id,detail,created_at) VALUES(?,?,'ticker',?,?,UTC_TIMESTAMP())",[actor,action==='create'?'create_ticker':'update_ticker',String(tickerId),JSON.stringify({publish_now:!!body.publish_now,start_at:start?.toISOString()||null,end_at:end?.toISOString()||null})]);
  await conn.commit();
 }catch(error){await conn.rollback();throw error}finally{conn.release()}
 await broadcastTicker(app);return {success:true,id:Number(tickerId)};
}
