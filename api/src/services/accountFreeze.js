export const financeCanUnfreeze=row=>row?.is_frozen==='true'&&/^finance#[1-9]\d*$/.test(row?.account_freeze_by||'');
export const freezeState=row=>({active:row?.is_frozen==='true',reason:row?.freeze_reason||null,actor:row?.account_freeze_by||null,at:row?.account_freeze_at||null,version:Number(row?.account_freeze_version||0)});
export async function ensureAccountFreezeSchema(db){
 const[rows]=await db.query("SHOW COLUMNS FROM users"),names=new Set(rows.map(r=>r.Field));
 for(const[name,type]of[['account_freeze_by','VARCHAR(100) NULL'],['account_freeze_at','DATETIME(3) NULL'],['account_freeze_version','BIGINT UNSIGNED NOT NULL DEFAULT 0']])if(!names.has(name))try{await db.query(`ALTER TABLE users ADD COLUMN ${name} ${type}`)}catch(e){if(e.code!=='ER_DUP_FIELDNAME')throw e}
}
// The caller owns the transaction and the user lock until the audit is saved.
export async function setAccountFreeze(conn,id,active,reason,actor,expectedVersion){
 const[[row]]=await conn.query("SELECT user_id,is_frozen,freeze_reason,account_freeze_by,account_freeze_at,account_freeze_version FROM users WHERE user_id=? AND role='user' FOR UPDATE",[id]);
 if(!row)throw Object.assign(Error('ကစားသူအကောင့် မတွေ့ပါ။'),{statusCode:404});
 const before=freezeState(row);
 if(expectedVersion!==undefined&&expectedVersion!==before.version)throw Object.assign(Error('အကောင့်ပိတ်ထားမှု ပြောင်းသွားပါပြီ။ နောက်ဆုံးအချက်အလက်ကို ပြန်ဖတ်ပေးပါ။'),{statusCode:409});
 await conn.query('UPDATE users SET is_frozen=?,freeze_reason=?,account_freeze_by=?,account_freeze_at=UTC_TIMESTAMP(3),account_freeze_version=account_freeze_version+1,auth_version=COALESCE(auth_version,0)+1 WHERE user_id=?',[active?'true':'false',active?reason:null,actor,id]);
 const[[after]]=await conn.query('SELECT is_frozen,freeze_reason,account_freeze_by,account_freeze_at,account_freeze_version FROM users WHERE user_id=?',[id]);
 return{before,after:freezeState(after)};
}
export async function changeAccountFreeze(app,id,active,reason,actor){
 const conn=await app.mysql.getConnection();
 try{await conn.beginTransaction();const result=await setAccountFreeze(conn,id,active,reason,actor);await conn.commit();return result}catch(error){await conn.rollback();throw error}finally{conn.release()}
}
