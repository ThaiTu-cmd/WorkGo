BEGIN;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS provider_accepted_at timestamptz;
DO $order_status_check$ DECLARE r record; BEGIN
 FOR r IN SELECT c.conname, t.relname FROM pg_constraint c JOIN pg_class t ON t.oid=c.conrelid
          WHERE t.relname IN ('orders','order_status_history') AND c.contype='c'
            AND (pg_get_constraintdef(c.oid) LIKE '%order_status%' OR pg_get_constraintdef(c.oid) LIKE '%from_status%' OR pg_get_constraintdef(c.oid) LIKE '%to_status%') LOOP
  EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I',r.relname,r.conname);
 END LOOP;
END $order_status_check$;
ALTER TABLE orders ADD CONSTRAINT ck_orders_status_flow CHECK (order_status IN ('PENDING_PROVIDER','PENDING_PAYMENT','CONFIRMED','IN_PROGRESS','DELIVERED','COMPLETED','CANCELLED'));
ALTER TABLE order_status_history ADD CONSTRAINT ck_order_history_from_flow CHECK (from_status IS NULL OR from_status IN ('PENDING_PROVIDER','PENDING_PAYMENT','CONFIRMED','IN_PROGRESS','DELIVERED','COMPLETED','CANCELLED'));
ALTER TABLE order_status_history ADD CONSTRAINT ck_order_history_to_flow CHECK (to_status IS NULL OR to_status IN ('PENDING_PROVIDER','PENDING_PAYMENT','CONFIRMED','IN_PROGRESS','DELIVERED','COMPLETED','CANCELLED'));
COMMIT;
-- Rollback after clearing PENDING_PROVIDER rows: drop the three named flow checks,
-- restore the prior status checks, then drop provider_accepted_at.
