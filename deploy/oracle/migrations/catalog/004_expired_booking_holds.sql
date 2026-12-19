CREATE INDEX IF NOT EXISTS idx_booking_slots_held_expiry
    ON booking_slots (hold_expires_at) WHERE status = 'HELD';
