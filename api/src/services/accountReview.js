export const REVIEW_MESSAGE={my:'သင့်ငွေစာရင်းကို စစ်ဆေးနေသဖြင့် ကစားခြင်းနှင့် ငွေထုတ်ခြင်းကို ယာယီရပ်ထားပါသည်။ အသေးစိတ်အတွက် ဖောက်သည်ဝန်ဆောင်မှုကို ဆက်သွယ်ပေးပါ။',ch:'您的账户资金正在核查，投注和提现暂时受限。您仍可查看记录，请联系客服协助处理。'};
export async function ensureAccountReviewSchema(db){
 const[rows]=await db.query("SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users'");const names=new Set(rows.map(r=>r.COLUMN_NAME));
 for(const[name,type]of[['account_restricted','TINYINT NOT NULL DEFAULT 0'],['account_restriction_reason','VARCHAR(1000) NULL'],['account_restriction_by','VARCHAR(100) NULL'],['account_restriction_at','DATETIME(3) NULL'],['account_review_version','BIGINT UNSIGNED NOT NULL DEFAULT 0']])if(!names.has(name))try{await db.query(`ALTER TABLE users ADD COLUMN ${name} ${type}`)}catch(e){if(e.code!=='ER_DUP_FIELDNAME')throw e}
}
export function reviewState(row){return{active:!!Number(row?.account_restricted),reason:row?.account_restriction_reason||null,actor:row?.account_restriction_by||null,at:row?.account_restriction_at||null,version:Number(row?.account_review_version||0)}}
// Only server-assigned finance actors may be released by finance. An owner
// review must never be relabelled as a finance review to bypass this boundary.
export const financeCanReleaseReview=row=>!!Number(row?.account_restricted)&&/^finance#[1-9]\d*$/.test(row?.account_restriction_by||'');
export async function setAccountReview(conn,userId,active,reason,actor,expectedVersion){
 const[[u]]=await conn.query('SELECT user_id,account_restricted,account_restriction_reason,account_restriction_by,account_restriction_at,account_review_version FROM users WHERE user_id=? FOR UPDATE',[userId]);if(!u)throw Object.assign(Error('ကစားသူအကောင့် မတွေ့ပါ။'),{statusCode:404});
 const before=reviewState(u);
 if(expectedVersion!==undefined&&expectedVersion!==before.version)throw Object.assign(Error('ကန့်သတ်မှုအခြေအနေ ပြောင်းသွားပါပြီ။ နောက်ဆုံးအချက်အလက်ကို ပြန်ဖတ်ပြီး စစ်ဆေးပေးပါ။'),{statusCode:409});
 await conn.query('UPDATE users SET account_restricted=?,account_restriction_reason=?,account_restriction_by=?,account_restriction_at=UTC_TIMESTAMP(3),account_review_version=account_review_version+1 WHERE user_id=?',[active?1:0,reason,actor,userId]);
 const[[after]]=await conn.query('SELECT account_restricted,account_restriction_reason,account_restriction_by,account_restriction_at,account_review_version FROM users WHERE user_id=?',[userId]);return{before,after:reviewState(after)};
}
export function publishAccountReview(app,userId,state){app.broadcastToUser?.(userId,{type:'account_review',data:{account_restricted:state.active,account_review_version:state.version}});app.broadcastToAdmins?.('user_updated',{user_id:Number(userId)});if(app.supportChanged)void app.mysql.query('SELECT id FROM support_conversations WHERE user_id=?',[userId]).then(([[row]])=>row&&app.supportChanged(userId,Number(row.id))).catch(error=>app.log?.error(error,'Account review support refresh failed'))}
