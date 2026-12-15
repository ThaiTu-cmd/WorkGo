ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified_at timestamp with time zone;
CREATE TABLE IF NOT EXISTS email_challenges (
 id uuid PRIMARY KEY, user_id uuid REFERENCES users(user_id), email varchar(254) NOT NULL,
 purpose varchar(30) NOT NULL, code_hash varchar(64) NOT NULL, encrypted_code varchar(200) NOT NULL,
 created_at timestamp with time zone NOT NULL, expires_at timestamp with time zone NOT NULL,
 attempts integer NOT NULL DEFAULT 0, delivery_attempts integer NOT NULL DEFAULT 0,
 sent_at timestamp with time zone, consumed_at timestamp with time zone
);
CREATE INDEX IF NOT EXISTS idx_email_challenge_rate ON email_challenges(email,created_at);
CREATE INDEX IF NOT EXISTS idx_email_challenge_delivery ON email_challenges(created_at) WHERE sent_at IS NULL;
