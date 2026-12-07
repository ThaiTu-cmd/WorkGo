#!/usr/bin/env bash
set -euo pipefail
workgo_root="${WORKGO_DEPLOY_ROOT:-$HOME/workgo}"
env_file="$workgo_root/shared/.env.oracle"

low_memory="${WORKGO_LOW_MEMORY:-}"
if [[ -z "$low_memory" && -f "$env_file" ]]; then
  low_memory="$(grep -E '^WORKGO_LOW_MEMORY=' "$env_file" | tail -n 1 | cut -d= -f2- | tr -d '\r"'\'' ' || true)"
fi

compose_args=(
  --project-name workgo
  --project-directory "$workgo_root/current"
  --env-file "$env_file"
  -f "$workgo_root/current/docker-compose.yml"
  -f "$workgo_root/shared/compose.oracle.yml"
)

if [[ "${low_memory,,}" == "true" ]]; then
  low_mem_file="$workgo_root/shared/compose.oracle.low-memory.yml"
  if [[ -f "$low_mem_file" ]]; then
    compose_args+=(-f "$low_mem_file")
  fi
fi

exec sudo docker compose "${compose_args[@]}" "$@"
