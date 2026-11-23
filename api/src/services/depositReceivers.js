import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import {mmtMinuteOfDay,toMmt} from '../lib/time.js';
const METHODS=['kpay','wave'];
const fail=(message,statusCode=400)=>{throw Object.assign(new Error(message),{statusCode})};
const normalizeDigits=value=>String(value||'').replace(/[၀-၉]/g,c=>String(c.charCodeAt(0)-0x1040)).replace(/[０-９]/g,c=>String(c.charCodeAt(0)-0xff10));
const phoneValue=value=>normalizeDigits(value).replace(/[\s()-]/g,'');
const phoneValid=value=>/^(?:09\d{7,10}|\+?959\d{7,10})$/.test(value);
const minutes=value=>{if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(value)))fail('အချိန်ကို နာရီ၊ မိနစ်ဖြင့် ဖြည့်ပေးပါ။');return Number(value.slice(0,2))*60+Number(value.slice(3))};
const dateValue=value=>{if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{3})?)?Z$/.test(value)||!Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,16)!==value.slice(0,16))fail('စတင်ချိန်နှင့် ပြီးဆုံးချိန်ကို ပြန်စစ်ပေးပါ။');return new Date(value)};
const dailyParts=s=>{const start=minutes(s.start_time),end=minutes(s.end_time);return start<end?[[start,end]]:[[0,end],[start,1440]]};
const overlap=(a,b)=>a[0]<b[1]&&b[0]<a[1];

export function receiverScheduleMatches(s,now=new Date()) {
 if(s.kind==='dated')return now>=new Date(s.starts_at)&&now<new Date(s.ends_at);
 const n=mmtMinuteOfDay(now);return dailyParts(s).some(([a,b])=>n>=a&&n<b);
}
export function receiverSchedulesOverlap(a,b) {
 if(a.kind==='daily'&&b.kind==='daily')return dailyParts(a).some(x=>dailyParts(b).some(y=>overlap(x,y)));
 if(a.kind==='dated'&&b.kind==='dated')return overlap([+new Date(a.starts_at),+new Date(a.ends_at)],[+new Date(b.starts_at),+new Date(b.ends_at)]);
 const daily=a.kind==='daily'?a:b,dated=a.kind==='dated'?a:b,start=+new Date(dated.starts_at),end=+new Date(dated.ends_at);
 if(end-start>=86400000)return true;
 const day=toMmt(new Date(start));const midnight=Date.UTC(day.getUTCFullYear(),day.getUTCMonth(),day.getUTCDate())-390*60000;
 for(let d=-1;d<=2;d++)for(const [x,y]of dailyParts(daily))if(overlap([midnight+d*86400000+x*60000,midnight+d*86400000+y*60000],[start,end]))return true;
 return false;
}

export async function ensureDepositReceiverSchema(db) {
 await db.query(`CREATE TABLE IF NOT EXISTS deposit_receiver_control(id TINYINT PRIMARY KEY,migrated TINYINT NOT NULL DEFAULT 0) ENGINE=InnoDB`);
 await db.query('INSERT IGNORE INTO deposit_receiver_control(id) VALUES(1)');
 await db.query(`CREATE TABLE IF NOT EXISTS deposit_receiver_accounts(id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,method VARCHAR(10) NOT NULL,phone VARCHAR(30) NOT NULL,name VARCHAR(100) NOT NULL,is_active TINYINT NOT NULL DEFAULT 1,is_default TINYINT NOT NULL DEFAULT 0,created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),UNIQUE KEY(method,phone)) ENGINE=InnoDB`);
 await db.query(`CREATE TABLE IF NOT EXISTS deposit_receiver_schedules(id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,account_id INT UNSIGNED NOT NULL,kind VARCHAR(10) NOT NULL,start_time CHAR(5) NULL,end_time CHAR(5) NULL,starts_at DATETIME(3) NULL,ends_at DATETIME(3) NULL,is_active TINYINT NOT NULL DEFAULT 1,created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),KEY(account_id),FOREIGN KEY(account_id) REFERENCES deposit_receiver_accounts(id)) ENGINE=InnoDB`);
 const [cols]=await db.query('SHOW COLUMNS FROM recharge_requests');const names=new Set(cols.map(v=>v.Field));
 for(const [name,type]of [['recipient_id','INT UNSIGNED NULL'],['recipient_phone','VARCHAR(30) NULL'],['recipient_name','VARCHAR(100) NULL']])if(!names.has(name))await db.query(`ALTER TABLE recharge_requests ADD COLUMN ${name} ${type}`);
 const c=typeof db.getConnection==='function'?await db.getConnection():db;try{
  await c.beginTransaction();const [[state]]=await c.query('SELECT migrated FROM deposit_receiver_control WHERE id=1 FOR UPDATE');
  if(!state.migrated){const [[s]]=await c.query('SELECT * FROM settings WHERE id=1');
   for(const method of METHODS){const phone=phoneValue(s?.[method==='kpay'?'recharge_kpay_phone_1':'recharge_wave_phone_1']),name=String(s?.[method==='kpay'?'k_pay_name':'wave_name']||'').trim();if(phoneValid(phone)&&name)await c.query('INSERT IGNORE INTO deposit_receiver_accounts(method,phone,name,is_default) VALUES(?,?,?,1)',[method,phone,name]);}
   await c.query('UPDATE deposit_receiver_control SET migrated=1 WHERE id=1');
  }await c.commit();
 }catch(e){await c.rollback();throw e}finally{if(c!==db)c.release()}
}

export async function resolveDepositReceiver(db,method,{now=new Date()}={}) {
 if(!METHODS.includes(method))fail('KPay သို့မဟုတ် Wave Money ကို ရွေးပေးပါ။');
 const [accounts]=await db.query('SELECT * FROM deposit_receiver_accounts WHERE method=? ORDER BY id',[method]);
 const [schedules]=await db.query(`SELECT s.* FROM deposit_receiver_schedules s JOIN deposit_receiver_accounts a ON a.id=s.account_id WHERE a.method=? AND a.is_active=1 AND s.is_active=1 ORDER BY s.id`,[method]);
 const scheduled=schedules.find(s=>receiverScheduleMatches(s,now));
 const account=scheduled?accounts.find(a=>a.id===scheduled.account_id):accounts.find(a=>a.is_active&&a.is_default);
 if(account)return {id:account.id,method,phone:account.phone,name:account.name,scheduled:!!scheduled};
 if(!accounts.length){const [[s]]=await db.query('SELECT * FROM settings WHERE id=1');const phone=phoneValue(s?.[method==='kpay'?'recharge_kpay_phone_1':'recharge_wave_phone_1']),name=String(s?.[method==='kpay'?'k_pay_name':'wave_name']||'');if(phoneValid(phone)&&name)return{id:null,method,phone,name,scheduled:false};}
 return null;
}

const assignmentKey=()=>crypto.createHmac('sha256',process.env.JWT_SECRET).update('galone:deposit-recipient:v1').digest('hex');
export async function issueRecipient(app,userId,method) {
 if(app.paymentState&&!(await app.paymentState(undefined,'deposit')).open)throw Object.assign(new Error('ငွေသွင်းဝန်ဆောင်မှု ပိတ်ထားပါသည်။'),{statusCode:403,public_code:'payment_closed'});
 const recipient=await resolveDepositReceiver(app.mysql,method);
 if(!recipient)throw Object.assign(new Error('လောလောဆယ် ငွေလက်ခံအကောင့် မရှိသေးပါ။ ဝန်ဆောင်မှုဌာနကို ဆက်သွယ်ပေးပါ။'),{statusCode:409,public_code:'deposit_recipient_unavailable'});
 const token=jwt.sign({...recipient,user_id:String(userId)},assignmentKey(),{algorithm:'HS256',audience:'deposit-recipient',issuer:'galone',expiresIn:'30m'});
 return {...recipient,token,expires_at:new Date(jwt.decode(token).exp*1000).toISOString()};
}
export function verifyRecipient(token,userId,method) {
 let r;try{r=jwt.verify(token,assignmentKey(),{algorithms:['HS256'],audience:'deposit-recipient',issuer:'galone'})}catch{throw Object.assign(new Error('လက်ခံနံပါတ်ကို အသစ်ပြန်ယူပေးပါ။'),{statusCode:409,public_code:'deposit_recipient_expired'})}
 if(r.user_id!==String(userId)||r.method!==method||!phoneValid(r.phone))throw Object.assign(new Error('ရွေးထားသော ငွေလက်ခံအကောင့်ကို ပြန်စစ်ပေးပါ။'),{statusCode:409,public_code:'deposit_recipient_unavailable'});
 return {id:r.id,method,phone:r.phone,name:r.name};
}

const bool=(value,fallback)=>value===undefined?fallback:typeof value==='boolean'?value:fail('ဖွင့်/ပိတ် အခြေအနေ မှားနေပါသည်။');
export async function saveDepositAccount(app,actor,id,body={}) {
 const c=await app.mysql.getConnection();try{await c.beginTransaction();await c.query('SELECT id FROM deposit_receiver_control WHERE id=1 FOR UPDATE');
  const [[old]]=id?await c.query('SELECT * FROM deposit_receiver_accounts WHERE id=? FOR UPDATE',[id]):[[]];if(id&&!old)fail('အကောင့် မတွေ့ပါ။',404);
  if(body.name!==undefined&&typeof body.name!=='string')fail('အကောင့်အမည်ကို စာသားဖြင့် ဖြည့်ပါ။');
  const method=body.method??old?.method,phone=phoneValue(body.phone??old?.phone),name=String(body.name??old?.name??'').trim(),active=bool(body.is_active,old?!!old.is_active:true),requestedDefault=bool(body.is_default,old?!!old.is_default:false);
  let def=requestedDefault;const [[counts]]=await c.query('SELECT COUNT(*) n FROM deposit_receiver_accounts WHERE method=?',[method]);if(!old&&active&&Number(counts.n)===0)def=true;
  if(!METHODS.includes(method)||!phoneValid(phone)||!name||Array.from(name).length>100)fail('ငွေလွှဲနည်း၊ ဖုန်းနံပါတ်နှင့် အကောင့်အမည်ကို ပြန်စစ်ပါ။');
  if(old&&method!==old.method)fail('အကောင့်၏ ငွေလွှဲနည်းကို ပြောင်း၍ မရပါ။ နံပါတ်အသစ် ထည့်ပေးပါ။');
  if(def&&!active)fail('ပုံမှန်လက်ခံအကောင့်ကို ပိတ်ရန် အခြားအကောင့်တစ်ခုကို အရင် ရွေးပေးပါ။');
  if(def)await c.query('UPDATE deposit_receiver_accounts SET is_default=0 WHERE method=?',[method]);
  if(old)await c.query('UPDATE deposit_receiver_accounts SET phone=?,name=?,is_active=?,is_default=? WHERE id=?',[phone,name,active?1:0,def?1:0,id]);
  else{const [r]=await c.query('INSERT INTO deposit_receiver_accounts(method,phone,name,is_active,is_default) VALUES(?,?,?,?,?)',[method,phone,name,active?1:0,def?1:0]);id=r.insertId;}
  if(!active)await c.query('UPDATE deposit_receiver_schedules SET is_active=0 WHERE account_id=?',[id]);
  await c.query("INSERT INTO admin_audit_log(admin_id,action,target_type,target_id,detail) VALUES(?,'deposit_receiver_saved','deposit_receiver',?,?)",[actor,String(id),JSON.stringify({method,phone,name,is_active:active,is_default:def})]);
  await c.commit();app.broadcastToAdmins('settings_changed',{});return{success:true,id};
 }catch(e){await c.rollback();if(e.code==='ER_DUP_ENTRY')fail('ဒီဖုန်းနံပါတ်ကို ထည့်ထားပြီးပါပြီ။',409);throw e}finally{c.release()}
}

export async function saveReceiverSchedule(app,actor,id,body={}) {
 const c=await app.mysql.getConnection();try{await c.beginTransaction();await c.query('SELECT id FROM deposit_receiver_control WHERE id=1 FOR UPDATE');
  const [[old]]=id?await c.query('SELECT * FROM deposit_receiver_schedules WHERE id=? FOR UPDATE',[id]):[[]];if(id&&!old)fail('အချိန်ဇယား မတွေ့ပါ။',404);
  const accountId=Number(body.account_id??old?.account_id),[[account]]=await c.query('SELECT * FROM deposit_receiver_accounts WHERE id=?',[accountId]);if(!account)fail('ငွေလက်ခံအကောင့်ကို ရွေးပေးပါ။');
  const kind=body.kind??old?.kind,active=bool(body.is_active,old?!!old.is_active:true);
  const s={account_id:accountId,kind,is_active:active,start_time:null,end_time:null,starts_at:null,ends_at:null};
  if(kind==='daily'){s.start_time=body.start_time??old?.start_time;s.end_time=body.end_time??old?.end_time;if(minutes(s.start_time)===minutes(s.end_time))fail('စတင်ချိန်နှင့် ပြီးဆုံးချိန်ကို မတူအောင် သတ်မှတ်ပါ။');}
  else if(kind==='dated'){s.starts_at=body.starts_at===undefined?old?.starts_at:dateValue(body.starts_at);s.ends_at=body.ends_at===undefined?old?.ends_at:dateValue(body.ends_at);if(!s.starts_at||!s.ends_at||new Date(s.ends_at)<=new Date(s.starts_at))fail('ပြီးဆုံးချိန်သည် စတင်ချိန်ထက် နောက်ကျရပါမည်။');}
  else fail('နေ့စဉ် သို့မဟုတ် ရက်သတ်မှတ်အချိန်ဇယားကို ရွေးပေးပါ။');
  if(active){if(kind==='dated'&&new Date(s.ends_at)<=new Date())fail('ပြီးဆုံးချိန်ကို အနာဂတ်အချိန် သတ်မှတ်ပေးပါ။');if(!account.is_active)fail('အကောင့်ကို အရင်ဖွင့်ပေးပါ။');
   const [others]=await c.query('SELECT s.* FROM deposit_receiver_schedules s JOIN deposit_receiver_accounts a ON a.id=s.account_id WHERE a.method=? AND s.is_active=1 AND s.id<>?',[account.method,id||0]);
   if(others.filter(other=>other.kind==='daily'||new Date(other.ends_at)>new Date()).some(other=>receiverSchedulesOverlap(s,other)))fail('ဒီအချိန်မှာ အခြားဖုန်းနံပါတ်အတွက် အချိန်ဇယား ရှိပြီးသားပါ။ အချိန်မထပ်အောင် ပြင်ပေးပါ။',409);
  }
  const values=[accountId,kind,s.start_time,s.end_time,s.starts_at,s.ends_at,active?1:0];
  if(old)await c.query('UPDATE deposit_receiver_schedules SET account_id=?,kind=?,start_time=?,end_time=?,starts_at=?,ends_at=?,is_active=? WHERE id=?',[...values,id]);else{const [r]=await c.query('INSERT INTO deposit_receiver_schedules(account_id,kind,start_time,end_time,starts_at,ends_at,is_active) VALUES(?,?,?,?,?,?,?)',values);id=r.insertId;}
  await c.query("INSERT INTO admin_audit_log(admin_id,action,target_type,target_id,detail) VALUES(?,'deposit_schedule_saved','deposit_receiver_schedule',?,?)",[actor,String(id),JSON.stringify(s)]);
  await c.commit();app.broadcastToAdmins('settings_changed',{});return{success:true,id};
 }catch(e){await c.rollback();throw e}finally{c.release()}
}

export async function depositReceiverAdminView(db) {
 const [accounts]=await db.query('SELECT * FROM deposit_receiver_accounts ORDER BY method,is_default DESC,id');
 const [schedules]=await db.query('SELECT s.*,a.method,a.phone,a.name FROM deposit_receiver_schedules s JOIN deposit_receiver_accounts a ON a.id=s.account_id ORDER BY s.is_active DESC,s.id DESC');
 return{accounts:accounts.map(a=>({...a,is_active:!!a.is_active,is_default:!!a.is_default})),schedules:schedules.map(s=>({...s,is_active:!!s.is_active})),current:{kpay:await resolveDepositReceiver(db,'kpay'),wave:await resolveDepositReceiver(db,'wave')},timezone:'Asia/Yangon'};
}
