ALTER TABLE users ADD COLUMN IF NOT EXISTS google_subject varchar(255);
CREATE UNIQUE INDEX IF NOT EXISTS uk_google_subject ON users(google_subject) WHERE google_subject IS NOT NULL;
CREATE TABLE IF NOT EXISTS google_login_flows (
 id uuid PRIMARY KEY, state_hash varchar(64) NOT NULL UNIQUE, client_challenge varchar(64) NOT NULL,
 google_verifier varchar(64) NOT NULL, nonce varchar(64) NOT NULL, channel varchar(10) NOT NULL,
 locale varchar(2) NOT NULL, status varchar(20) NOT NULL, created_at timestamp with time zone NOT NULL,
 expires_at timestamp with time zone NOT NULL, ticket_hash varchar(64), user_id uuid REFERENCES users(user_id)
);
CREATE INDEX IF NOT EXISTS idx_google_flow_rate ON google_login_flows(created_at);
