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
