#!/usr/bin/env bash
# Nightly logical dump; retain last BACKUP_KEEP_DAYS days (default 7).
set -euo pipefail

KEEP_DAYS="${BACKUP_KEEP_DAYS:-7}"
HOST="${POSTGRES_HOST:-db}"
PORT="${POSTGRES_PORT:-5432}"
USER="${POSTGRES_USER:-postgres}"
DB="${POSTGRES_DB:-postgres}"
PASS="${POSTGRES_PASSWORD:-}"
OUT_DIR="${BACKUP_DIR:-/backups}"

mkdir -p "$OUT_DIR"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
FILE="${OUT_DIR}/ostrata-${DB}-${STAMP}.sql.gz"

echo "[backup] dumping ${USER}@${HOST}:${PORT}/${DB} → ${FILE}"
export PGPASSWORD="$PASS"
pg_dump -h "$HOST" -p "$PORT" -U "$USER" -d "$DB" --no-owner --no-acl \
  | gzip -c > "$FILE"

# Also keep a rolling "latest" pointer for operators.
ln -sfn "$(basename "$FILE")" "${OUT_DIR}/latest.sql.gz"

echo "[backup] pruning dumps older than ${KEEP_DAYS} days"
find "$OUT_DIR" -maxdepth 1 -type f -name 'ostrata-*.sql.gz' -mtime "+${KEEP_DAYS}" -print -delete

echo "[backup] done"
