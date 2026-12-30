-- Reconstructed development schema. Empty local galone_test database only.
-- This is NOT a production migration and contains no production data.
CREATE TABLE IF NOT EXISTS users (
 user_id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT, username VARCHAR(100) NOT NULL UNIQUE,
 phone VARCHAR(50) NOT NULL UNIQUE, password VARCHAR(255) NOT NULL,
 balance DECIMAL(18,2) NOT NULL DEFAULT 0, commisionBalance DECIMAL(18,2) NOT NULL DEFAULT 0,
 commision DECIMAL(18,2) NOT NULL DEFAULT 0, verified_betting_amount DECIMAL(18,2) NOT NULL DEFAULT 0,
 verified_recharge_amount DECIMAL(18,2) NOT NULL DEFAULT 0, verified_total_recharge_amount DECIMAL(18,2) NOT NULL DEFAULT 0,
 turnover_required DECIMAL(18,2) NOT NULL DEFAULT 0, turnover_done DECIMAL(18,2) NOT NULL DEFAULT 0,
 withdraw_hold DECIMAL(18,2) NOT NULL DEFAULT 0, lifetime_deposit DECIMAL(18,2) NOT NULL DEFAULT 0,
 vip_level INT NOT NULL DEFAULT 1, inviter_id BIGINT UNSIGNED NULL, second_inviter_id BIGINT UNSIGNED NULL,
 telegram_id VARCHAR(100) NULL UNIQUE, ip_address VARCHAR(255) NULL,
 language VARCHAR(5) NOT NULL DEFAULT 'my', role VARCHAR(30) NOT NULL DEFAULT 'user',
 is_agent TINYINT NOT NULL DEFAULT 0, is_frozen VARCHAR(5) NOT NULL DEFAULT 'false', freeze_reason TEXT NULL,
 first_time_bonus VARCHAR(30) NOT NULL DEFAULT 'pending', push_prompted_at DATETIME NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 INDEX (inviter_id), INDEX (second_inviter_id), CHECK (balance >= 0), CHECK (withdraw_hold >= 0)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS admin_users (
 id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT, name VARCHAR(100) NOT NULL, email VARCHAR(190) NOT NULL UNIQUE,
 password VARCHAR(255) NOT NULL, role VARCHAR(30) NOT NULL DEFAULT 'support_admin', created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS settings (
 id INT PRIMARY KEY, betting_status VARCHAR(30) DEFAULT 'open', betting_paused TINYINT(1) NOT NULL DEFAULT 0, video TEXT NULL, video_status VARCHAR(30) DEFAULT 'pause',
 recharge_kpay_phone_1 VARCHAR(50) DEFAULT '', recharge_wave_phone_1 VARCHAR(50) DEFAULT '',
 k_pay_name VARCHAR(100) DEFAULT 'TEST ONLY', wave_name VARCHAR(100) DEFAULT 'TEST ONLY',
 min_bet INT DEFAULT 100, max_bet INT DEFAULT 100000, commission_rate DECIMAL(8,5) DEFAULT 0.01,
 second_commission_rate DECIMAL(8,5) DEFAULT 0.005, cashback_rate DECIMAL(8,5) DEFAULT 0.01,
 payment_override VARCHAR(20) DEFAULT 'none', payment_override_until DATETIME NULL,
 payment_override_by VARCHAR(100) NULL, payment_override_at DATETIME NULL
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS drawing (
 id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT, status VARCHAR(30) NOT NULL DEFAULT 'open',
 resultOne VARCHAR(30) NOT NULL DEFAULT 'none', resultTwo VARCHAR(30) NOT NULL DEFAULT 'none', resultThree VARCHAR(30) NOT NULL DEFAULT 'none',
 operation VARCHAR(50) DEFAULT 'none', refund_type VARCHAR(30) NULL, web_link TEXT NULL,
 auto_result_json JSON NULL, auto_result_at DATETIME(3) NULL, manual_requested_at DATETIME(3) NULL, high_bet_notified_at DATETIME(3) NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, ended_at DATETIME(3) NULL
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS requestone (
 id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT, user_id BIGINT UNSIGNED NOT NULL, play_id BIGINT UNSIGNED NOT NULL,
 resultOne VARCHAR(30) NOT NULL, amount DECIMAL(18,2) NOT NULL, commision DECIMAL(18,2) NOT NULL DEFAULT 0,
 status VARCHAR(30) DEFAULT 'pending', created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 telegram_message_id BIGINT UNSIGNED NULL,
 telegram_message_text VARCHAR(1000) NULL,
 INDEX (user_id,play_id), INDEX (play_id), CHECK (amount > 0),
 FOREIGN KEY (user_id) REFERENCES users(user_id), FOREIGN KEY (play_id) REFERENCES drawing(id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS requesttwo (
 id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT, user_id BIGINT UNSIGNED NOT NULL, play_id BIGINT UNSIGNED NOT NULL,
 resultOne VARCHAR(30) NOT NULL, resultTwo VARCHAR(30) NOT NULL,
 amount DECIMAL(18,2) NOT NULL, commision DECIMAL(18,2) NOT NULL DEFAULT 0,
 status VARCHAR(30) DEFAULT 'pending', created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 telegram_message_id BIGINT UNSIGNED NULL,
 telegram_message_text VARCHAR(1000) NULL,
 INDEX (user_id,play_id), INDEX (play_id), CHECK (amount > 0),
 FOREIGN KEY (user_id) REFERENCES users(user_id), FOREIGN KEY (play_id) REFERENCES drawing(id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS recharge_requests (
 id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT, user_id BIGINT UNSIGNED NOT NULL,
 amount DECIMAL(18,2) NOT NULL, original_amount DECIMAL(18,2) NULL, pending_edit_amount DECIMAL(18,2) NULL,
 method VARCHAR(30) NOT NULL, acc_name VARCHAR(150) NOT NULL, acc_number VARCHAR(60) NOT NULL,
 transaction_number VARCHAR(190) NOT NULL, status VARCHAR(30) DEFAULT 'pending', cancel_reason TEXT NULL,
 bonus_amount DECIMAL(18,2) NOT NULL DEFAULT 0, edit_count INT NOT NULL DEFAULT 0,
 processing_by VARCHAR(100) NULL, processing_at DATETIME NULL, completed_by VARCHAR(100) NULL,
 tg_chat_id BIGINT NULL, tg_message_id BIGINT NULL, tg_base_text TEXT NULL,
 reminder_3_at DATETIME NULL, reminder_5_at DATETIME NULL, reminder_10_at DATETIME NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME NULL,
 INDEX (user_id,status), INDEX (transaction_number), CHECK (amount > 0), FOREIGN KEY (user_id) REFERENCES users(user_id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS withdraw_requests (
 transfer_reference_last5 CHAR(5) NULL,
 id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT, user_id BIGINT UNSIGNED NOT NULL, amount DECIMAL(18,2) NOT NULL,
 method VARCHAR(30) NOT NULL, acc_name VARCHAR(150) NOT NULL, acc_number VARCHAR(60) NOT NULL,
 status VARCHAR(30) DEFAULT 'pending', cancel_reason TEXT NULL, hold_state VARCHAR(30) DEFAULT 'none',
 claimed_by VARCHAR(100) NULL, claimed_at DATETIME NULL, amount_verified_at DATETIME NULL,
 processing_by VARCHAR(100) NULL, processing_at DATETIME NULL, completed_by VARCHAR(100) NULL,
 tg_chat_id BIGINT NULL, tg_message_id BIGINT NULL, tg_base_text TEXT NULL,
 reminder_3_at DATETIME NULL, reminder_5_at DATETIME NULL, reminder_10_at DATETIME NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME NULL,
 INDEX (user_id,status), CHECK (amount > 0), FOREIGN KEY (user_id) REFERENCES users(user_id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS commission_withdraw_requests (
 transfer_reference_last5 CHAR(5) NULL,
 id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT, user_id BIGINT UNSIGNED NOT NULL, amount DECIMAL(18,2) NOT NULL,
 method VARCHAR(30), acc_name VARCHAR(150), acc_number VARCHAR(60), status VARCHAR(30) DEFAULT 'pending',
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME NULL, INDEX(user_id,status), CHECK (amount > 0)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS notifications (
 id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT, user_id BIGINT UNSIGNED NOT NULL, type VARCHAR(50),
 notification TEXT, myanmar_notification TEXT, notification_data JSON NULL, mode VARCHAR(30) DEFAULT 'info', is_seen TINYINT DEFAULT 0,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, INDEX(user_id,is_seen)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS public_notifications (
 id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT, user_id BIGINT UNSIGNED NULL, message TEXT, myanmar_message TEXT,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS system_notifications (
 id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT, user_id BIGINT UNSIGNED NULL, title TEXT, message TEXT,
 notification_type VARCHAR(50), is_seen TINYINT DEFAULT 0, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS bonuses (
 id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT, user_id BIGINT UNSIGNED NOT NULL, amount DECIMAL(18,2) NOT NULL,
 description TEXT, status VARCHAR(30) DEFAULT 'pending', bonus_type VARCHAR(50),
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, claimed_at DATETIME NULL, INDEX(user_id,status)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS transactions (
 id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT, user_id BIGINT UNSIGNED NOT NULL, username VARCHAR(100),
 type VARCHAR(50), amount DECIMAL(18,2) NOT NULL, turnover DECIMAL(18,2) DEFAULT 0, method VARCHAR(30),
 ref_type VARCHAR(50) NULL, ref_id BIGINT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE KEY(ref_type,ref_id,type), INDEX(user_id,created_at)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS admin_audit_log (
 id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT, admin_id BIGINT UNSIGNED, action VARCHAR(100), target_type VARCHAR(100),
 target_id VARCHAR(100), detail JSON, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS request_audit (
 id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT, request_type VARCHAR(30), request_id BIGINT UNSIGNED,
 action VARCHAR(100), actor VARCHAR(100), detail JSON, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS payment_events (
 id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT, action VARCHAR(30), actor VARCHAR(100), until_at DATETIME NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS request_amount_edits (
 id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT, request_id BIGINT UNSIGNED, original_amount DECIMAL(18,2),
 old_amount DECIMAL(18,2), new_amount DECIMAL(18,2), reason TEXT, edited_by VARCHAR(100), needs_supervisor TINYINT DEFAULT 0,
 status VARCHAR(30), supervisor_approved_by VARCHAR(100) NULL, supervisor_approved_at DATETIME NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS daily_deposit_bonus (
 id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT, user_id BIGINT UNSIGNED, bonus_date DATE, recharge_id BIGINT UNSIGNED,
 vip_level INT, rate DECIMAL(10,6), amount DECIMAL(18,2), created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE KEY(user_id,bonus_date)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS vip_upgrade_history (
 id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT, user_id BIGINT UNSIGNED, from_level INT, to_level INT,
 lifetime_deposit DECIMAL(18,2), recharge_id BIGINT UNSIGNED, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE KEY(user_id,to_level)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS turnover_ledger (
 id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT, user_id BIGINT UNSIGNED, bet_type VARCHAR(10), bet_id BIGINT UNSIGNED,
 amount DECIMAL(18,2), counted DECIMAL(18,2), reversed TINYINT DEFAULT 0, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE KEY(bet_type,bet_id), INDEX(user_id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS daily_cashback (
 id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT, user_id BIGINT UNSIGNED, date DATE, total_bet_amount DECIMAL(18,2),
 total_win_amount DECIMAL(18,2), net_loss DECIMAL(18,2), cashback_amount DECIMAL(18,2), promo_excluded DECIMAL(18,2),
 rate DECIMAL(10,6), vip_level INT, status VARCHAR(30) DEFAULT 'pending', claim_id BIGINT UNSIGNED NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME NULL, claimed_at DATETIME NULL,
 UNIQUE KEY(user_id,date)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS cashback_claims (
 id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT, user_id BIGINT UNSIGNED, total_amount DECIMAL(18,2), days_count INT,
 details JSON, claimed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, INDEX(user_id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS cashback_runs (
 run_date DATE PRIMARY KEY, for_date DATE, users_count INT, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS fraud_alerts (
 id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT, user_id BIGINT UNSIGNED, event_type VARCHAR(50), flag VARCHAR(255),
 related_user_ids JSON, resolved TINYINT DEFAULT 0, event_key VARCHAR(190) UNIQUE, risk_type VARCHAR(100),
 reason TEXT, evidence TEXT, related_refs TEXT, review_status VARCHAR(30) DEFAULT 'open',
 reviewed_at DATETIME NULL, reviewed_by VARCHAR(100) NULL, resolved_at DATETIME NULL, resolved_by_admin_id BIGINT NULL,
 tg_chat_id BIGINT NULL, tg_message_id BIGINT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS live_display (
 id INT PRIMARY KEY, mode VARCHAR(30) DEFAULT 'custom', title_my TEXT, title_zh TEXT, message_my TEXT, message_zh TEXT,
 reopening_at DATETIME NULL, auto_restore_at DATETIME NULL, published_by VARCHAR(100),
 published_at DATETIME NULL, updated_at DATETIME NULL
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS live_display_history (
 id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT, action VARCHAR(50), snapshot JSON, actor VARCHAR(100),
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS ticker_announcements (
 id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT, text_my TEXT, text_zh TEXT, status VARCHAR(30) DEFAULT 'draft',
 enabled TINYINT DEFAULT 1, start_at DATETIME NULL, end_at DATETIME NULL, activated_at DATETIME NULL,
 ended_at DATETIME NULL, ended_reason VARCHAR(100), created_by VARCHAR(100),
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME NULL
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS push_subscriptions (
 id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT, user_id BIGINT UNSIGNED, endpoint TEXT, subscription_keys JSON,
 expiration_time BIGINT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME NULL
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS push_notifications (
 id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT, user_id BIGINT UNSIGNED, title TEXT, body TEXT,
 notification_data JSON, sent_at DATETIME NULL, status VARCHAR(30)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS telegram_login_tokens (
 id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT, login_token VARCHAR(190) UNIQUE, invite_code VARCHAR(100),
 status VARCHAR(30) DEFAULT 'pending', telegram_id VARCHAR(100), user_id BIGINT UNSIGNED NULL,
 jwt_token TEXT, exchange_code VARCHAR(100), created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, expires_at DATETIME
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS system_notification_reads (notification_id BIGINT UNSIGNED NOT NULL,user_id BIGINT UNSIGNED NOT NULL,read_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(user_id,notification_id),INDEX(notification_id)) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS finance_request_holds(request_type VARCHAR(20) NOT NULL,request_id BIGINT UNSIGNED NOT NULL,on_hold TINYINT NOT NULL DEFAULT 1,reason VARCHAR(1000) NOT NULL,staff_id INT UNSIGNED NOT NULL,updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),PRIMARY KEY(request_type,request_id)) ENGINE=InnoDB;

-- Additive only. Run against the disposable points database for this review.
CREATE TABLE IF NOT EXISTS agent_referral_codes (
 user_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
 code VARCHAR(24) CHARACTER SET ascii COLLATE ascii_general_ci NOT NULL UNIQUE,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;
-- No foreign key cascade: codes stay reserved if an account is removed.

-- Short display codes. Historical codes remain in the original registry.
CREATE TABLE IF NOT EXISTS agent_referral_short_codes (
 user_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
 code CHAR(6) CHARACTER SET ascii COLLATE ascii_general_ci NOT NULL UNIQUE,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- Sequential display codes. Both earlier registries remain valid aliases.
CREATE TABLE IF NOT EXISTS agent_referral_sequence (
 sequence_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 user_id BIGINT UNSIGNED NULL UNIQUE,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS agent_referral_milestones (
 user_id BIGINT UNSIGNED NOT NULL,
 threshold INT UNSIGNED NOT NULL,
 amount DECIMAL(18,2) NOT NULL,
 bonus_id BIGINT UNSIGNED NOT NULL UNIQUE,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(user_id,threshold)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS support_attachments (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,message_id BIGINT UNSIGNED NOT NULL UNIQUE,
 conversation_id BIGINT UNSIGNED NOT NULL,storage_key CHAR(36) NOT NULL UNIQUE,
 original_name VARCHAR(255) NOT NULL,mime_type VARCHAR(120) NOT NULL,size_bytes INT UNSIGNED NOT NULL,
 sha256 CHAR(64) NOT NULL,created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),INDEX(conversation_id,id)
) ENGINE=InnoDB;
