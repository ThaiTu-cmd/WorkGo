#!/bin/sh
set -eu
# postgres runs init scripts only for a new volume; never reset or upgrade existing data here.
psql --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  -v ON_ERROR_STOP=1 -v workgo_service="$WORKGO_SERVICE" -v workgo_mode=fresh \
  -f /workgo/postgres-schema.sql

# Apply versioned idempotent migrations on top of the baseline schema for new volumes.
migrations_dir="/workgo/migrations/$WORKGO_SERVICE"
if [ -d "$migrations_dir" ]; then
  for f in "$migrations_dir"/*.sql; do
    [ -f "$f" ] || continue
    echo "Applying migration $f to $POSTGRES_DB"
    psql --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
      -v ON_ERROR_STOP=1 -f "$f"
  done
fi
