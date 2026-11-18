-- Additive only. Run against the disposable points database for this review.
CREATE TABLE IF NOT EXISTS agent_referral_codes (
 user_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
 code VARCHAR(24) CHARACTER SET ascii COLLATE ascii_general_ci NOT NULL UNIQUE,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;
-- No foreign key cascade: codes stay reserved if an account is removed.
