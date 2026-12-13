BEGIN;
CREATE TABLE IF NOT EXISTS profile_media (
    media_id uuid PRIMARY KEY,
    owner_user_id uuid NOT NULL,
    context varchar(32) NOT NULL,
    storage_key varchar(255) NOT NULL,
    mime_type varchar(100) NOT NULL,
    original_name varchar(255),
    size_bytes bigint NOT NULL,
    sha256 varchar(64) NOT NULL,
    status varchar(32) NOT NULL DEFAULT 'READY',
    created_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_profile_media_owner ON profile_media (owner_user_id);
COMMIT;
