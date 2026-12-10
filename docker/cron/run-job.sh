#!/usr/bin/env bash
set -euo pipefail

APP_URL="${APP_URL:-http://app:3000}"
CRON_SECRET="${CRON_SECRET:-}"
PATH_SUFFIX="${1:-}"

if [[ -z "$PATH_SUFFIX" ]]; then
  echo "[cron] missing job path" >&2
  exit 1
fi
if [[ -z "$CRON_SECRET" ]]; then
  echo "[cron] CRON_SECRET is empty — refusing to call $PATH_SUFFIX" >&2
  exit 1
fi

url="${APP_URL%/}${PATH_SUFFIX}"
echo "[cron] GET $url"
curl -fsS -X GET \
  -H "Authorization: Bearer ${CRON_SECRET}" \
  -H "Accept: application/json" \
  "$url"
echo
