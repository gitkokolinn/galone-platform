let ready=false
const columns=async(db,table)=>{const[rows]=await db.query(`SHOW COLUMNS FROM ${table}`);return new Map(rows.map(row=>[row.Field,row]))}
const addMissing=async(db,table,definitions)=>{
 const existing=await columns(db,table)
 for(const [name,definition] of Object.entries(definitions))if(!existing.has(name))await db.query(`ALTER TABLE ${table} ADD COLUMN ${name} ${definition}`)
 return existing
}

export async function ensureAiSupportSchema(db){
 if(ready)return
 await db.query(`CREATE TABLE IF NOT EXISTS ai_support_sessions(
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NULL,
  guest_id BIGINT UNSIGNED NULL,
  language VARCHAR(5) NOT NULL DEFAULT 'my',
  state VARCHAR(20) NOT NULL DEFAULT 'active',
  support_conversation_id BIGINT UNSIGNED NULL,
  handoff_reason VARCHAR(40) NULL,
  handoff_intent VARCHAR(40) NULL,
  handoff_summary TEXT NULL,
  handoff_confidence DECIMAL(4,3) NULL,
  handoff_at DATETIME(3) NULL,
  staff_handling_at DATETIME(3) NULL,
  last_staff_activity_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  expires_at DATETIME(3) NULL,
  INDEX ai_session_user(user_id,state),
  INDEX ai_session_guest(guest_id,state),
  INDEX ai_session_conversation(support_conversation_id)
 ) ENGINE=InnoDB`)
 await db.query(`CREATE TABLE IF NOT EXISTS ai_support_messages(
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  session_id BIGINT UNSIGNED NOT NULL,
  author_role VARCHAR(10) NOT NULL,
  body TEXT NOT NULL,
  sources JSON NULL,
  confidence DECIMAL(4,3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX ai_message_session(session_id,id)
 ) ENGINE=InnoDB`)
 // Deployments that created an earlier AI schema used CREATE TABLE IF NOT
 // EXISTS, so an older table can be missing newer columns. Add them before the
 // first session query instead of returning a 500.
 const sessions=await addMissing(db,'ai_support_sessions',{
  user_id:'BIGINT UNSIGNED NULL',
  guest_id:'BIGINT UNSIGNED NULL',
  language:"VARCHAR(5) NOT NULL DEFAULT 'my'",
  state:"VARCHAR(20) NOT NULL DEFAULT 'active'",
  support_conversation_id:'BIGINT UNSIGNED NULL',
  handoff_reason:'VARCHAR(40) NULL',
  handoff_intent:'VARCHAR(40) NULL',
  handoff_summary:'TEXT NULL',
  handoff_confidence:'DECIMAL(4,3) NULL',
  handoff_at:'DATETIME(3) NULL',
  staff_handling_at:'DATETIME(3) NULL',
  last_staff_activity_at:'DATETIME(3) NULL',
  created_at:'DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)',
  updated_at:'DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)',
  expires_at:'DATETIME(3) NULL'
 })
 if(sessions.get('user_id')?.Null==='NO')await db.query('ALTER TABLE ai_support_sessions MODIFY user_id BIGINT UNSIGNED NULL')
 if(sessions.get('guest_id')?.Null==='NO')await db.query('ALTER TABLE ai_support_sessions MODIFY guest_id BIGINT UNSIGNED NULL')
 await addMissing(db,'ai_support_messages',{
  session_id:'BIGINT UNSIGNED NOT NULL',
  author_role:'VARCHAR(10) NOT NULL',
  body:'TEXT NOT NULL',
  sources:'JSON NULL',
  confidence:'DECIMAL(4,3) NULL',
  created_at:'DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)'
 })
 ready=true
}
