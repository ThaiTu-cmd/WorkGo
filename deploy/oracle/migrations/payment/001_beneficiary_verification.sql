CREATE TABLE IF NOT EXISTS beneficiary_verification_attempts (
 id uuid PRIMARY KEY, user_id uuid NOT NULL, created_at timestamp with time zone NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_beneficiary_verification_rate ON beneficiary_verification_attempts(user_id,created_at);
