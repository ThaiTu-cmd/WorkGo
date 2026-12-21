BEGIN;

ALTER TABLE fee_policy_versions
    ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS ended_at timestamp(6) with time zone,
    ADD COLUMN IF NOT EXISTS version bigint NOT NULL DEFAULT 0;

UPDATE fee_policy_versions SET is_active = true WHERE is_active IS NULL;
UPDATE fee_policy_versions SET version = 0 WHERE version IS NULL;

COMMIT;
