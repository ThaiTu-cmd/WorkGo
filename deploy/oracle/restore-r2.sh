#!/usr/bin/env bash
# Disaster-recovery restore script for WorkGo on Oracle Cloud VPS (ARM64) from Cloudflare R2.
# Downloads a timestamped backup archive from R2_BACKUP_BUCKET, decrypts if needed, verifies
# SHA-256 checksums BEFORE stopping app writers, restores all 6 PostgreSQL DBs + MongoDB,
# and restarts the application stack.
set -euo pipefail
umask 077

usage() {
  cat >&2 <<'EOF'
Usage: restore-r2.sh <r2-object-path> --yes-overwrite-databases

Example:
  restore-r2.sh db-backups/2026/12/workgo-db-20261207T200000Z.tar.gz --yes-overwrite-databases
  restore-r2.sh db-backups/2026/12/workgo-db-20261207T200000Z.tar.gz.enc --yes-overwrite-databases
EOF
  exit 2
}

if [[ $# -ne 2 || -z "$1" || "$2" != "--yes-overwrite-databases" ]]; then
  usage
fi

remote_path="$1"
workgo_root="${WORKGO_DEPLOY_ROOT:-$HOME/workgo}"
env_file="${WORKGO_ENV_FILE:-$workgo_root/shared/.env.oracle}"
dc="${WORKGO_DC_BIN:-$workgo_root/dc}"

if [[ ! -f "$env_file" ]]; then
  echo "ERROR: Environment file not found: $env_file" >&2
  exit 1
fi
if [[ ! -x "$dc" ]]; then
  echo "ERROR: Compose wrapper not executable: $dc" >&2
  exit 1
fi

load_env_file() {
  local file="$1" line key val
  while IFS= read -r line || [[ -n "$line" ]]; do
    line="${line%$'\r'}"
    [[ -z "$line" || "$line" =~ ^[[:space:]]*# ]] && continue
    [[ "$line" != *=* ]] && continue
    key="${line%%=*}"
    val="${line#*=}"
    key="${key#"${key%%[![:space:]]*}"}"
    key="${key%"${key##*[![:space:]]}"}"
    [[ "$key" =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]] || continue
    if [[ "$val" =~ ^\"(.*)\"$ ]]; then
      val="${BASH_REMATCH[1]}"
    elif [[ "$val" =~ ^\'(.*)\'$ ]]; then
      val="${BASH_REMATCH[1]}"
    fi
    export "$key=$val"
  done < "$file"
}

load_env_file "$env_file"

r2_access_key="${R2_BACKUP_ACCESS_KEY:-${R2_ACCESS_KEY:-}}"
r2_secret_key="${R2_BACKUP_SECRET_KEY:-${R2_SECRET_KEY:-}}"
: "${R2_ENDPOINT:?Set R2_ENDPOINT in $env_file}"
: "${R2_BACKUP_BUCKET:?Set R2_BACKUP_BUCKET in $env_file}"
: "${r2_access_key:?Set R2_BACKUP_ACCESS_KEY or R2_ACCESS_KEY in $env_file}"
: "${r2_secret_key:?Set R2_BACKUP_SECRET_KEY or R2_SECRET_KEY in $env_file}"
: "${MONGO_ROOT_USER:?Set MONGO_ROOT_USER in $env_file}"
: "${MONGO_ROOT_PASSWORD:?Set MONGO_ROOT_PASSWORD in $env_file}"

for bin in rclone tar sha256sum; do
  command -v "$bin" >/dev/null || { echo "ERROR: Missing required binary: $bin" >&2; exit 1; }
done

export RCLONE_CONFIG_R2_TYPE=s3
export RCLONE_CONFIG_R2_PROVIDER=Cloudflare
export RCLONE_CONFIG_R2_ENDPOINT="$R2_ENDPOINT"
export RCLONE_CONFIG_R2_ACCESS_KEY_ID="$r2_access_key"
export RCLONE_CONFIG_R2_SECRET_ACCESS_KEY="$r2_secret_key"
export RCLONE_CONFIG_R2_ACL=private
export RCLONE_CONFIG_R2_NO_CHECK_BUCKET=true

staging="$(mktemp -d)"
cleanup() {
  rm -rf "$staging"
}
trap cleanup EXIT

downloaded="$staging/$(basename "$remote_path")"
echo "Downloading r2:${R2_BACKUP_BUCKET}/${remote_path}..."
rclone copyto "r2:${R2_BACKUP_BUCKET}/${remote_path}" "$downloaded"

archive="$downloaded"
if [[ "$downloaded" == *.enc ]]; then
  command -v openssl >/dev/null || { echo "ERROR: Missing required binary: openssl" >&2; exit 1; }
  : "${BACKUP_ENCRYPTION_KEY:?Set BACKUP_ENCRYPTION_KEY in $env_file to decrypt .enc archive}"
  export BACKUP_ENCRYPTION_KEY
  archive="${downloaded%.enc}"
  openssl enc -d -aes-256-cbc -pbkdf2 -in "$downloaded" -out "$archive" -pass env:BACKUP_ENCRYPTION_KEY
fi

extract_dir="$staging/extracted"
mkdir -p "$extract_dir"
tar -xzf "$archive" -C "$extract_dir"

bundle_dir="$(find "$extract_dir" -mindepth 1 -maxdepth 1 -type d | head -n 1)"
if [[ -z "$bundle_dir" || ! -f "$bundle_dir/database-manifest.sha256" ]]; then
  echo "ERROR: Invalid backup archive structure (missing database-manifest.sha256)" >&2
  exit 1
fi

echo "Verifying SHA-256 checksums before modifying databases..."
(
  cd "$bundle_dir"
  sha256sum -c database-manifest.sha256
)

apps=(web api-gateway identity-service catalog-service order-service payment-service job-service communication-service trust-service)
echo "Stopping application writers..."
"$dc" stop "${apps[@]}"

echo "Restoring 6 PostgreSQL databases..."
for owner in identity catalog order payment job trust; do
  "$dc" exec -T "postgres-$owner" sh -c \
    'pg_restore --username="$POSTGRES_USER" --dbname="$POSTGRES_DB" --clean --if-exists --no-owner --no-privileges' \
    < "$bundle_dir/$owner.dump"
done

echo "Restoring MongoDB (${COMMUNICATION_DB:-communication_db} only, preserving admin users)..."
"$dc" exec -T \
  -e MONGO_ROOT_USER="$MONGO_ROOT_USER" \
  -e MONGO_ROOT_PASSWORD="$MONGO_ROOT_PASSWORD" \
  -e COMMUNICATION_DB="${COMMUNICATION_DB:-communication_db}" \
  mongodb-communication sh -c \
  'mongorestore --username="$MONGO_ROOT_USER" --password="$MONGO_ROOT_PASSWORD" --authenticationDatabase=admin --archive --gzip --drop --oplogReplay --nsInclude="$COMMUNICATION_DB.*"' \
  < "$bundle_dir/mongo.archive.gz"

echo "Starting application services..."
"$dc" start "${apps[@]}"
"$dc" ps
echo "Restore complete from r2:${R2_BACKUP_BUCKET}/${remote_path}"
