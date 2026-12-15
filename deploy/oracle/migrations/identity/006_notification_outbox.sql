CREATE TABLE IF NOT EXISTS notification_outbox (
 id uuid PRIMARY KEY,recipient_id uuid NOT NULL,type varchar(80) NOT NULL,reference_type varchar(30) NOT NULL,
 reference_id uuid NOT NULL,title varchar(255) NOT NULL,content text,
 created_at timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
 next_attempt_at timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
 attempts integer NOT NULL DEFAULT 0,claim_token uuid,delivered_at timestamp with time zone
);
CREATE INDEX IF NOT EXISTS idx_notification_outbox_pending ON notification_outbox(next_attempt_at,created_at) WHERE delivered_at IS NULL;
