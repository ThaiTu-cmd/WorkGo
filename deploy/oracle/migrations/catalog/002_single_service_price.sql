-- Run once before deploying the single-price catalog API. The first package
-- created for each service is the original Basic option; orders already placed
-- retain their Order snapshots and package IDs.
BEGIN;

CREATE TABLE IF NOT EXISTS catalog_single_price_backup (
    package_id uuid PRIMARY KEY,
    service_id uuid NOT NULL,
    old_package_status varchar(255),
    old_service_base_price numeric(38,2)
);

INSERT INTO catalog_single_price_backup (package_id, service_id, old_package_status, old_service_base_price)
SELECT p.package_id, p.service_id, p.package_status, s.base_price
FROM packages p JOIN services s ON s.service_id = p.service_id
WHERE p.is_deleted = 0 AND s.is_deleted = 0
ON CONFLICT (package_id) DO NOTHING;

WITH ranked AS (
    SELECT package_id, ROW_NUMBER() OVER (
        PARTITION BY service_id ORDER BY created_at ASC NULLS LAST, package_id ASC
    ) AS position
    FROM packages WHERE is_deleted = 0 AND package_status = 'ACTIVE'
)
UPDATE packages p SET package_status = 'INACTIVE'
FROM ranked r WHERE p.package_id = r.package_id AND r.position > 1;

UPDATE services s SET base_price = p.price
FROM packages p
WHERE p.service_id = s.service_id AND p.is_deleted = 0 AND p.package_status = 'ACTIVE'
  AND s.is_deleted = 0 AND s.base_price IS DISTINCT FROM p.price;

COMMIT;

-- Rollback before new prices are edited with
-- deploy/oracle/rollbacks/catalog/002_single_service_price.sql.
