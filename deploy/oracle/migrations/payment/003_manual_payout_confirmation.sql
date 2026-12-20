BEGIN;
ALTER TABLE wallet_payouts
    ADD COLUMN IF NOT EXISTS manual_confirmation_id uuid,
    ADD COLUMN IF NOT EXISTS manual_confirmation_proposed_by uuid,
    ADD COLUMN IF NOT EXISTS manual_confirmation_reference varchar(255),
    ADD COLUMN IF NOT EXISTS manual_confirmation_reason varchar(1000);
COMMIT;
