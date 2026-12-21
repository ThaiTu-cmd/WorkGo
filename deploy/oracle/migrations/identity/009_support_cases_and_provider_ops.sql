BEGIN;

ALTER TABLE security_support_requests
    ADD COLUMN IF NOT EXISTS assigned_team varchar(24) NOT NULL DEFAULT 'ADMIN',
    ADD COLUMN IF NOT EXISTS received_by uuid,
    ADD COLUMN IF NOT EXISTS received_at timestamp(6) with time zone,
    ADD COLUMN IF NOT EXISTS escalated_at timestamp(6) with time zone,
    ADD COLUMN IF NOT EXISTS escalated_by uuid,
    ADD COLUMN IF NOT EXISTS updated_at timestamp(6) with time zone;

CREATE TABLE IF NOT EXISTS security_support_events (
    id uuid PRIMARY KEY,
    case_id uuid NOT NULL,
    actor_id uuid,
    actor_label varchar(120) NOT NULL,
    action varchar(32) NOT NULL,
    visibility varchar(16) NOT NULL DEFAULT 'INTERNAL',
    message varchar(2000),
    created_at timestamp(6) with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_security_support_events_case
    ON security_support_events (case_id, created_at);

COMMIT;
