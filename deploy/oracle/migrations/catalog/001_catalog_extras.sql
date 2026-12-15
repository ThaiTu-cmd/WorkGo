BEGIN;
ALTER TABLE services ADD COLUMN IF NOT EXISTS moderation_hidden boolean NOT NULL DEFAULT false;
ALTER TABLE services ADD COLUMN IF NOT EXISTS moderation_reason varchar(1000);
ALTER TABLE services ADD COLUMN IF NOT EXISTS moderation_version bigint NOT NULL DEFAULT 0;
ALTER TABLE services ADD COLUMN IF NOT EXISTS faq_json text DEFAULT '[]';
CREATE TABLE IF NOT EXISTS saved_services (
    user_id uuid NOT NULL,
    service_id uuid NOT NULL REFERENCES services(service_id),
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY(user_id,service_id)
);
CREATE INDEX IF NOT EXISTS idx_saved_services_user ON saved_services(user_id,created_at DESC);
COMMIT;
