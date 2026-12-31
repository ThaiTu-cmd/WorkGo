BEGIN;

ALTER TABLE wallet_top_ups
    ADD COLUMN IF NOT EXISTS last_queried_at timestamp(6) with time zone;

-- Job hoi cong loc theo status + created_at.
CREATE INDEX IF NOT EXISTS idx_wallet_top_up_status_created ON wallet_top_ups (status, created_at);

COMMIT;
