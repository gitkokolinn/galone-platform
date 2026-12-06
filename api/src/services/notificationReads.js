export async function ensureNotificationReads(db){
 const[columns]=await db.query("SHOW COLUMNS FROM notifications LIKE 'notification_data'");
 if(!columns.length)try{await db.query('ALTER TABLE notifications ADD COLUMN notification_data JSON NULL')}catch(error){if(error.code!=='ER_DUP_FIELDNAME')throw error}
 await db.query(`CREATE TABLE IF NOT EXISTS system_notification_reads (
  notification_id BIGINT UNSIGNED NOT NULL,user_id BIGINT UNSIGNED NOT NULL,
  read_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(user_id,notification_id),INDEX(notification_id)
 ) ENGINE=InnoDB`);
}
export function notificationContext(value){
 if(typeof value==='string')try{value=JSON.parse(value)}catch{return null}
 return value&&typeof value==='object'&&!Array.isArray(value)?value:null;
}
export async function markSystemRead(db,userId,id){
 const conn=await db.getConnection();try{await conn.beginTransaction();
 const filter=id===undefined?'':' AND id=?',args=id===undefined?[userId]:[userId,id];
 const[personal]=await conn.query(`UPDATE system_notifications SET is_seen=1 WHERE user_id=? AND is_seen=0${filter}`,args);
 const[global]=await conn.query(`INSERT IGNORE INTO system_notification_reads(notification_id,user_id) SELECT id,? FROM system_notifications WHERE user_id IS NULL${filter}`,args);
 await conn.commit();return personal.affectedRows+global.affectedRows;
 }catch(e){await conn.rollback();throw e}finally{conn.release()}
}
