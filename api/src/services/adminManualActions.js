import {createHash} from 'node:crypto';

export async function ensureAdminManualActions(db) {
  await db.query(`CREATE TABLE IF NOT EXISTS admin_manual_actions (
    admin_id BIGINT UNSIGNED NOT NULL,
    client_request_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    operation VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    user_id BIGINT UNSIGNED NOT NULL,
    fingerprint CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    status_code SMALLINT UNSIGNED NULL,
    response JSON NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY(admin_id,client_request_id), KEY manual_action_user(user_id,created_at)
  ) ENGINE=InnoDB`);
}

const fail=(message,statusCode=400)=>{throw Object.assign(new Error(message),{statusCode});};
export function manualActionIdentity(request,operation,payload) {
  const id=request.body?.client_request_id;
  if(typeof id!=='string'||!/^[A-Za-z0-9-]{16,64}$/.test(id))
    fail('စီမံခန့်ခွဲမှုစာမျက်နှာကို အသစ်ပြန်ဖွင့်ပြီး တောင်းဆိုချက်ကို ပြန်စစ်ပေးပါ။');
  const adminId=String(request.currentAdmin?.admin_id||''),userId=String(request.params?.id||'');
  if(!/^[1-9]\d*$/.test(adminId)||!/^[1-9]\d*$/.test(userId)||!['adjust','bonus','account_review'].includes(operation))
    fail('အကောင့်နှင့် ဆောင်ရွက်ချက်ကို ပြန်စစ်ပေးပါ။');
  const fingerprint=createHash('sha256').update(JSON.stringify([operation,userId,payload])).digest('hex');
  return {adminId,userId,operation,id,fingerprint};
}

// Reserve and inspect the request inside the SAME transaction as its money,
// notification and audit writes. A duplicate insert waits for the first
// transaction; rollback/crash releases an uncommitted reservation completely.
export async function reserveManualAction(conn,key) {
  await conn.query(`INSERT INTO admin_manual_actions(admin_id,client_request_id,operation,user_id,fingerprint)
    VALUES(?,?,?,?,?) ON DUPLICATE KEY UPDATE client_request_id=client_request_id`,
  [key.adminId,key.id,key.operation,key.userId,key.fingerprint]);
  const [[row]]=await conn.query(`SELECT operation,user_id,fingerprint,status_code,response
    FROM admin_manual_actions WHERE admin_id=? AND client_request_id=? FOR UPDATE`,[key.adminId,key.id]);
  if(!row||row.fingerprint!==key.fingerprint||row.operation!==key.operation||String(row.user_id)!==key.userId)
    fail('ယခင်တောင်းဆိုချက်နှင့် အချက်အလက် မတူပါ။ ဆောင်ရွက်ပြီးမှုကို အရင်ပြန်စစ်ပေးပါ။',409);
  if(row.response===null)return null;
  return {status:Number(row.status_code),body:typeof row.response==='string'?JSON.parse(row.response):row.response};
}

export async function rememberManualAction(conn,key,status,body) {
  await conn.query(`UPDATE admin_manual_actions SET status_code=?,response=?
    WHERE admin_id=? AND client_request_id=? AND fingerprint=?`,
  [status,JSON.stringify(body),key.adminId,key.id,key.fingerprint]);
}

// Keep SQL arithmetic exact to the schema's two decimal places. JSON responses
// keep the established numeric shape; the ledger never rounds through a float.
export function moneyCents(value) {
  if(typeof value!=='number'&&typeof value!=='string')return null;
  const text=String(value);
  if(!/^-?(?:0|[1-9]\d{0,15})(?:\.\d{1,2})?$/.test(text))return null;
  const negative=text.startsWith('-'),[whole,fraction='']=text.replace(/^-/,'').split('.');
  return (BigInt(whole)*100n+BigInt(fraction.padEnd(2,'0')))*(negative?-1n:1n);
}
export function decimalMoney(cents) {
  const negative=cents<0n,absolute=negative?-cents:cents;
  return (negative?'-':'')+String(absolute/100n)+'.'+String(absolute%100n).padStart(2,'0');
}
