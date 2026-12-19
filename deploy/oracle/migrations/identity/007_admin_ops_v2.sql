BEGIN;
ALTER TABLE provider_sanctions ADD COLUMN IF NOT EXISTS version bigint DEFAULT 0;
ALTER TABLE provider_sanctions ALTER COLUMN version SET DEFAULT 0;
UPDATE provider_sanctions SET version = 0 WHERE version IS NULL;
ALTER TABLE security_support_requests ADD COLUMN IF NOT EXISTS resolved_at timestamp(6) with time zone;
ALTER TABLE security_support_requests ADD COLUMN IF NOT EXISTS resolved_by uuid;
ALTER TABLE security_support_requests ADD COLUMN IF NOT EXISTS resolution_note varchar(1000);
ALTER TABLE skills ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;
COMMIT;
