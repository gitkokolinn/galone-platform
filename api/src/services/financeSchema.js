import {ensureRiskEvidence} from './riskEvidence.js';
import {ensureRejectionSchema} from './financeRejections.js';
import {ensurePayoutReceipts} from './payoutReceipts.js';
import {ensurePayoutWork} from './payoutWork.js';
export async function ensureFinanceSchema(db) {
  await ensurePayoutReceipts(db);
  await ensurePayoutWork(db);
  const ddl = [
    `CREATE TABLE IF NOT EXISTS staff_accounts(id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,name VARCHAR(100) NOT NULL,username VARCHAR(80) NOT NULL UNIQUE,password_hash VARCHAR(255) NOT NULL,role VARCHAR(30) NOT NULL DEFAULT 'live_staff',is_active TINYINT NOT NULL DEFAULT 1,session_version INT NOT NULL DEFAULT 1,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB`,
    `CREATE TABLE IF NOT EXISTS finance_request_holds(request_type VARCHAR(20) NOT NULL,request_id BIGINT UNSIGNED NOT NULL,on_hold TINYINT NOT NULL DEFAULT 1,reason VARCHAR(1000) NOT NULL,staff_id INT UNSIGNED NOT NULL,updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),PRIMARY KEY(request_type,request_id)) ENGINE=InnoDB`,
    `CREATE TABLE IF NOT EXISTS finance_withdraw_checks(request_id BIGINT UNSIGNED PRIMARY KEY,staff_id INT UNSIGNED NOT NULL,fingerprint CHAR(64) NOT NULL,verified_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)) ENGINE=InnoDB`,
    `CREATE TABLE IF NOT EXISTS finance_transfer_receipts(request_id BIGINT UNSIGNED PRIMARY KEY,staff_id INT UNSIGNED NOT NULL,method VARCHAR(30) NOT NULL,reference VARCHAR(120) NOT NULL,reference_hash CHAR(64) NOT NULL UNIQUE,created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)) ENGINE=InnoDB`,
    `CREATE TABLE IF NOT EXISTS finance_user_notes(id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,user_id BIGINT UNSIGNED NOT NULL,staff_id INT UNSIGNED NOT NULL,note VARCHAR(1500) NOT NULL,created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),INDEX(user_id,created_at)) ENGINE=InnoDB`,
    `CREATE TABLE IF NOT EXISTS finance_operations(id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,staff_id INT UNSIGNED NOT NULL,operation_id VARCHAR(80) NOT NULL,action VARCHAR(50) NOT NULL,target_type VARCHAR(30) NOT NULL,target_id BIGINT UNSIGNED NOT NULL,request_hash CHAR(64) NOT NULL,response JSON NULL,created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),UNIQUE KEY(staff_id,operation_id)) ENGINE=InnoDB`,
    `CREATE TABLE IF NOT EXISTS finance_audit(id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,staff_id INT UNSIGNED NOT NULL,action VARCHAR(50) NOT NULL,target_type VARCHAR(30) NOT NULL,target_id BIGINT UNSIGNED NOT NULL,detail JSON NULL,created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),INDEX(created_at),INDEX(target_type,target_id)) ENGINE=InnoDB`,
  ];
  for (const sql of ddl) await db.query(sql);
  await db.query('CREATE TABLE IF NOT EXISTS owner_finance_operations LIKE finance_operations');
  for(const table of ['withdraw_requests','commission_withdraw_requests']){
    const[[column]]=await db.query('SELECT COUNT(*) n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND COLUMN_NAME=?',[table,'transfer_reference_last5']);
    if(!Number(column.n))await db.query(`ALTER TABLE ${table} ADD COLUMN transfer_reference_last5 CHAR(5) NULL`);
  }
  for(const table of ['finance_request_holds','finance_withdraw_checks','finance_transfer_receipts','finance_user_notes']){
    const[[column]]=await db.query('SELECT COUNT(*) n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND COLUMN_NAME=?',[table,'actor_kind']);
    if(!Number(column.n))await db.query(`ALTER TABLE ${table} ADD COLUMN actor_kind VARCHAR(10) NOT NULL DEFAULT 'finance'`);
  }
  // Preserve legacy withdrawal records while namespacing payout IDs.
  for(const table of ['finance_withdraw_checks','finance_transfer_receipts']){
    const[[c]]=await db.query('SELECT COUNT(*) n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND COLUMN_NAME=?',[table,'request_type']);
    if(!c.n)await db.query(`ALTER TABLE ${table} ADD COLUMN request_type VARCHAR(20) NOT NULL DEFAULT 'withdraw'`);
    const[pk]=await db.query("SELECT COLUMN_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND INDEX_NAME='PRIMARY' ORDER BY SEQ_IN_INDEX",[table]);
    if(pk.map(p=>p.COLUMN_NAME).join(',')!=='request_type,request_id')await db.query(`ALTER TABLE ${table} DROP PRIMARY KEY,ADD PRIMARY KEY(request_type,request_id)`);
  }
  for(const[name,definition]of Object.entries({claimed_by:'VARCHAR(100) NULL',claimed_at:'DATETIME NULL',processing_by:'VARCHAR(100) NULL',processing_at:'DATETIME NULL',amount_verified_at:'DATETIME NULL',completed_by:'VARCHAR(100) NULL',cancel_reason:'VARCHAR(255) NULL'})){
    const[[c]]=await db.query("SELECT COUNT(*) n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='commission_withdraw_requests' AND COLUMN_NAME=?",[name]);
    if(!c.n)await db.query(`ALTER TABLE commission_withdraw_requests ADD COLUMN ${name} ${definition}`);
  }
  await ensureRejectionSchema(db);await ensureRiskEvidence(db);
  for (const [table,name,cols] of [
    ['commission_withdraw_requests','finance_status_created','status,created_at,id'],['commission_withdraw_requests','finance_status_updated','status,updated_at,id'],
    ['recharge_requests','finance_reference_suffix',"method,(RIGHT(transaction_number,5)),created_at,id"],
    ['recharge_requests','finance_status_created','status,created_at,id'],['withdraw_requests','finance_status_created','status,created_at,id'],
    ['recharge_requests','finance_status_updated','status,updated_at,id'],['withdraw_requests','finance_status_updated','status,updated_at,id'],
    ['users','finance_user_created','role,created_at,user_id'],['users','finance_user_balance','role,balance,user_id'],
    ['recharge_requests','finance_user_status','user_id,status,id'],['withdraw_requests','finance_user_status','user_id,status,id'],['commission_withdraw_requests','finance_user_status','user_id,status,id'],
    ['fraud_alerts','finance_type_created','review_status,risk_type,created_at,id'],['fraud_alerts','finance_reviewer_created','reviewed_by,created_at,id'],
    ['fraud_alerts','finance_review_created','review_status,created_at'],['fraud_alerts','finance_user_review','user_id,review_status'],
  ]) {
    const [[r]]=await db.query('SELECT COUNT(*) AS n FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND INDEX_NAME=?',[table,name]);
    if(!r.n)try{await db.query(`ALTER TABLE ${table} ADD INDEX ${name} (${cols})`)}catch(e){if(e.code!=='ER_DUP_KEYNAME')throw e}
  }
}
