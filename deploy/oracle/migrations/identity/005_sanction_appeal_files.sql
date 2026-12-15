CREATE TABLE IF NOT EXISTS sanction_appeal_files (
 id uuid PRIMARY KEY, sanction_id uuid NOT NULL REFERENCES provider_sanctions(id), owner_id uuid NOT NULL REFERENCES users(user_id),
 original_name varchar(255) NOT NULL,mime_type varchar(255) NOT NULL,size_bytes bigint NOT NULL,sha256 varchar(64) NOT NULL,
 storage_key varchar(255) NOT NULL,created_at timestamp with time zone NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_sanction_appeal_file_source ON sanction_appeal_files(sanction_id,owner_id,sha256);
