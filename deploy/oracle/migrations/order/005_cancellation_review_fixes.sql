-- Additive, idempotent migration for cancellation review fixes:
-- 1. Attempt identity & versioning on cancellation_requests
-- 2. Durable idempotency receipts for cancellation commands
-- 3. Obsolete tracking & attempt binding on order_input_notices
-- 4. Clear expires_at on legacy DELIVERED cancellations closed by migration 004

ALTER TABLE cancellation_requests ADD COLUMN IF NOT EXISTS attempt_id uuid;
ALTER TABLE cancellation_requests ADD COLUMN IF NOT EXISTS request_version integer;

UPDATE cancellation_requests
SET attempt_id = COALESCE(attempt_id, cancellation_request_id),
    request_version = COALESCE(request_version, 1)
WHERE attempt_id IS NULL OR request_version IS NULL;

UPDATE cancellation_requests c
SET status = 'REJECTED',
    responded_at = COALESCE(c.responded_at, now()),
    expires_at = NULL,
    execution_status = COALESCE(c.execution_status, 'NOT_APPLICABLE')
FROM orders o
WHERE o.order_id = c.order_id
  AND c.status = 'PENDING'
  AND o.order_status = 'DELIVERED';

UPDATE cancellation_requests c
SET expires_at = NULL
FROM orders o
WHERE o.order_id = c.order_id
  AND c.status = 'REJECTED'
  AND c.expires_at IS NOT NULL;

CREATE TABLE IF NOT EXISTS cancellation_command_receipts (
    receipt_id uuid PRIMARY KEY,
    order_id uuid NOT NULL REFERENCES orders(order_id),
    actor_id uuid NOT NULL,
    idempotency_key varchar(128) NOT NULL,
    request_hash varchar(64) NOT NULL,
    cancellation_request_id uuid,
    attempt_id uuid,
    request_version integer,
    requested_by uuid,
    requested_by_role varchar(32),
    reason_code varchar(255),
    note text,
    refund_percent integer,
    status varchar(64),
    responded_by uuid,
    responded_at timestamptz,
    expires_at timestamptz,
    case_id uuid,
    decision_id uuid,
    execution_status varchar(64),
    counterpart_agreed boolean,
    fee_exempt_before_24h boolean,
    projected_cancellation_fee bigint,
    cancellation_created_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_cancel_receipt_order_actor_key UNIQUE (order_id, actor_id, idempotency_key)
);

ALTER TABLE order_input_notices ADD COLUMN IF NOT EXISTS cancellation_attempt_id uuid;
ALTER TABLE order_input_notices ADD COLUMN IF NOT EXISTS obsolete boolean NOT NULL DEFAULT false;

-- Backfill valid legacy cancellation notices so upgraded jobs reuse them instead of sending duplicates.
UPDATE order_input_notices n
SET cancellation_attempt_id = c.attempt_id
FROM cancellation_requests c
JOIN orders o ON o.order_id = c.order_id
WHERE n.order_id = c.order_id
  AND n.cancellation_attempt_id IS NULL
  AND (
    (
      n.type IN ('ORDER_CANCEL_REQUESTED', 'ORDER_CANCEL_REMINDER')
      AND c.status = 'PENDING'
      AND o.order_status IN ('CONFIRMED', 'IN_PROGRESS')
      AND o.delivered_at IS NULL
      AND (c.expires_at IS NULL OR c.expires_at > now())
      AND NOT EXISTS (
        SELECT 1
        FROM executions e
        WHERE e.order_id = o.order_id
          AND (
            e.delivered_at IS NOT NULL
            OR EXISTS (SELECT 1 FROM delivery_packages dp WHERE dp.execution_id = e.execution_id)
          )
      )
    )
    OR (
      n.type = 'ORDER_CANCEL_EXPIRED'
      AND c.status = 'AUTO_APPROVED'
      AND o.order_status = 'CANCELLED'
    )
  );

-- Mark remaining legacy/stale cancellation notices obsolete so retries stop immediately.
UPDATE order_input_notices n
SET obsolete = true
WHERE n.obsolete = false
  AND n.type IN ('ORDER_CANCEL_REQUESTED', 'ORDER_CANCEL_REMINDER', 'ORDER_CANCEL_EXPIRED')
  AND (
    n.cancellation_attempt_id IS NULL
    OR NOT EXISTS (
      SELECT 1
      FROM cancellation_requests c
      JOIN orders o ON o.order_id = c.order_id
      WHERE c.order_id = n.order_id
        AND c.attempt_id = n.cancellation_attempt_id
        AND (
          (
            n.type IN ('ORDER_CANCEL_REQUESTED', 'ORDER_CANCEL_REMINDER')
            AND c.status = 'PENDING'
            AND o.order_status IN ('CONFIRMED', 'IN_PROGRESS')
            AND o.delivered_at IS NULL
            AND (c.expires_at IS NULL OR c.expires_at > now())
            AND NOT EXISTS (
              SELECT 1
              FROM executions e
              WHERE e.order_id = o.order_id
                AND (
                  e.delivered_at IS NOT NULL
                  OR EXISTS (SELECT 1 FROM delivery_packages dp WHERE dp.execution_id = e.execution_id)
                )
            )
          )
          OR (
            n.type = 'ORDER_CANCEL_EXPIRED'
            AND c.status = 'AUTO_APPROVED'
            AND o.order_status = 'CANCELLED'
          )
        )
    )
  );

DROP INDEX IF EXISTS idx_order_input_notice_pending;
CREATE INDEX IF NOT EXISTS idx_order_input_notice_pending
    ON order_input_notices(next_attempt_at)
    WHERE acknowledged_at IS NULL AND obsolete = false;
