-- Use only before providers edit prices under the new API.
BEGIN;

UPDATE packages p SET package_status = b.old_package_status
FROM catalog_single_price_backup b
WHERE p.package_id = b.package_id;

UPDATE services s SET base_price = b.old_service_base_price
FROM (SELECT DISTINCT ON (service_id) service_id, old_service_base_price
      FROM catalog_single_price_backup ORDER BY service_id, package_id) b
WHERE s.service_id = b.service_id;

DROP TABLE catalog_single_price_backup;

COMMIT;
