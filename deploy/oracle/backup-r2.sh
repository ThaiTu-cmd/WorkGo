#!/usr/bin/env bash
# Online zero-downtime database backup for WorkGo on Oracle Cloud VPS (ARM64) -> Cloudflare R2.
# Dumps all 6 PostgreSQL databases + authenticated MongoDB (rs0) without stopping app containers,
# writes a SHA-256 manifest, optionally encrypts with AES-256-CBC (PBKDF2), and uploads to R2 via rclone.
#
# Intended for daily cron, e.g. 03:00 Asia/Ho_Chi_Minh (20:00 UTC):
#   0 20 * * * /home/ubuntu/workgo/shared/backup-r2.sh >> /home/ubuntu/workgo/logs/backup-r2.log 2>&1
set -euo pipefail
umask 077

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
if [[ -n "${BACKUP_ENCRYPTION_KEY:-}" ]]; then
  command -v openssl >/dev/null || { echo "ERROR: Missing required binary: openssl" >&2; exit 1; }
fi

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

marker="$(date -u +%Y%m%dT%H%M%SZ)"
year="$(date -u +%Y)"
month="$(date -u +%m)"
bundle_dir="$staging/$marker"
mkdir -p "$bundle_dir"

printf '%s\n' "$marker" > "$bundle_dir/recovery-marker.txt"
if [[ -e "$workgo_root/current" ]]; then
  readlink -f "$workgo_root/current" > "$bundle_dir/source-release.txt" || true
fi

echo "[$marker] Starting online PostgreSQL dumps (6 databases)..."
for owner in identity catalog order payment job trust; do
  "$dc" exec -T "postgres-$owner" sh -c \
    'pg_dump --username="$POSTGRES_USER" --dbname="$POSTGRES_DB" --format=custom' \
    > "$bundle_dir/$owner.dump"
  test -s "$bundle_dir/$owner.dump"
done

echo "[$marker] Starting online MongoDB dump (rs0 with auth)..."
"$dc" exec -T \
  -e MONGO_ROOT_USER="$MONGO_ROOT_USER" \
  -e MONGO_ROOT_PASSWORD="$MONGO_ROOT_PASSWORD" \
  mongodb-communication sh -c \
  'mongodump --username="$MONGO_ROOT_USER" --password="$MONGO_ROOT_PASSWORD" --authenticationDatabase=admin --archive --gzip --oplog' \
  > "$bundle_dir/mongo.archive.gz"
test -s "$bundle_dir/mongo.archive.gz"

(
  cd "$bundle_dir"
  sha256sum identity.dump catalog.dump order.dump payment.dump job.dump trust.dump mongo.archive.gz \
    > database-manifest.sha256
)

archive="$staging/workgo-db-${marker}.tar.gz"
tar -czf "$archive" -C "$staging" "$marker"

artifact="$archive"
artifact_name="workgo-db-${marker}.tar.gz"
if [[ -n "${BACKUP_ENCRYPTION_KEY:-}" ]]; then
  artifact="${archive}.enc"
  artifact_name="${artifact_name}.enc"
  export BACKUP_ENCRYPTION_KEY
  openssl enc -aes-256-cbc -pbkdf2 -salt -in "$archive" -out "$artifact" -pass env:BACKUP_ENCRYPTION_KEY
  rm -f "$archive"
fi

remote_path="db-backups/${year}/${month}/${artifact_name}"
echo "[$marker] Uploading ${artifact_name} to r2:${R2_BACKUP_BUCKET}/${remote_path}..."
rclone copyto "$artifact" "r2:${R2_BACKUP_BUCKET}/${remote_path}"
rclone lsf "r2:${R2_BACKUP_BUCKET}/${remote_path}" | grep -Fxq "$artifact_name"

echo "[$marker] Backup complete: r2:${R2_BACKUP_BUCKET}/${remote_path}"
