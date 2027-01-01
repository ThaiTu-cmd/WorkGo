ALTER TABLE cancellation_requests ADD COLUMN IF NOT EXISTS expires_at timestamptz;

-- Delivered orders can no longer be cancelled by request; the review timer resumes in DeadlineNoticeService.
UPDATE cancellation_requests c SET status = 'REJECTED', responded_at = now(), expires_at = NULL
FROM orders o
WHERE o.order_id = c.order_id AND c.status = 'PENDING' AND o.order_status = 'DELIVERED';

-- Requests sent before this release get a full 48 hours from now, so the job never cancels them in bulk.
UPDATE cancellation_requests c SET expires_at = now() + interval '48 hours'
FROM orders o
WHERE o.order_id = c.order_id AND c.status = 'PENDING' AND c.expires_at IS NULL
  AND o.order_status IN ('CONFIRMED', 'IN_PROGRESS');

CREATE INDEX IF NOT EXISTS idx_cancellation_requests_due ON cancellation_requests(expires_at)
    WHERE status = 'PENDING';
