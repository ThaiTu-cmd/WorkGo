UPDATE sanction_appeals AS appeal
   SET status = 'CLOSED',
       reviewed_at = sanction.revoked_at,
       reviewed_by = sanction.revoked_by,
       decision_reason = sanction.revocation_reason,
       version = COALESCE(appeal.version, 0) + 1
  FROM provider_sanctions AS sanction
 WHERE appeal.sanction_id = sanction.id
   AND appeal.status = 'PENDING'
   AND sanction.revoked_at IS NOT NULL;
