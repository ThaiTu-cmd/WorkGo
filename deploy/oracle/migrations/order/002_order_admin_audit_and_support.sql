BEGIN;
CREATE TABLE IF NOT EXISTS admin_action_logs (
    admin_action_log_id uuid NOT NULL,
    actor_id uuid NOT NULL,
    actor_role varchar(32) NOT NULL,
    action varchar(64) NOT NULL,
    target_type varchar(64) NOT NULL,
    target_id varchar(128),
    reason varchar(1000),
    before_state text,
    after_state text,
    correlation_id varchar(128),
    source varchar(32) NOT NULL DEFAULT 'ORDER',
    created_at timestamp(6) with time zone NOT NULL DEFAULT now(),
    PRIMARY KEY (admin_action_log_id)
);

CREATE INDEX IF NOT EXISTS idx_admin_action_logs_target
    ON admin_action_logs (target_type, target_id, created_at);

CREATE INDEX IF NOT EXISTS idx_admin_action_logs_actor
    ON admin_action_logs (actor_id, created_at);

ALTER TABLE revision_requests ADD COLUMN IF NOT EXISTS version bigint DEFAULT 0;
ALTER TABLE revision_requests ALTER COLUMN version SET DEFAULT 0;
UPDATE revision_requests SET version = 0 WHERE version IS NULL;
ALTER TABLE revision_requests ADD COLUMN IF NOT EXISTS support_resolved_at timestamp(6) with time zone;
COMMIT;
