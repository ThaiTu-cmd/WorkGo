#!/usr/bin/env bash
set -euo pipefail
workgo_root="${WORKGO_DEPLOY_ROOT:-$HOME/workgo}"
exec sudo docker compose \
  --project-name workgo \
  --project-directory "$workgo_root/current" \
  --env-file "$workgo_root/shared/.env.oracle" \
  -f "$workgo_root/current/docker-compose.yml" \
  -f "$workgo_root/shared/compose.oracle.yml" \
  "$@"
