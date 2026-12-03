export async function ensureAiSupportSchema(db){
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
}
