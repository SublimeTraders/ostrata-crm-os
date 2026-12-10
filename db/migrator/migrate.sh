#!/usr/bin/env bash
# Apply upstream Supabase migrations, then Ostrata CRM OS overlays.
set -euo pipefail

UPSTREAM_DIR="${UPSTREAM_DIR:-/migrations/upstream}"
OSS_DIR="${OSS_DIR:-/migrations/oss}"
BASELINE_DIR="${BASELINE_DIR:-/migrations/baseline}"
SCHEMA="${MIGRATIONS_SCHEMA:-supabase_migrations}"
TABLE="${MIGRATIONS_TABLE:-schema_migrations}"
WAIT_SECONDS="${MIGRATE_WAIT_SECONDS:-120}"

log() { printf '[migrate] %s\n' "$*"; }
die() { printf '[migrate] ERROR: %s\n' "$*" >&2; exit 1; }

resolve_database_url() {
  if [[ -n "${DATABASE_URL:-}" ]]; then
    printf '%s' "$DATABASE_URL"
    return
  fi
  local host="${POSTGRES_HOST:-db}"
  local port="${POSTGRES_PORT:-5432}"
  local user="${POSTGRES_USER:-postgres}"
  local db="${POSTGRES_DB:-postgres}"
  local pass="${POSTGRES_PASSWORD:-}"
  [[ -n "$pass" ]] || die "Set DATABASE_URL or POSTGRES_PASSWORD (+ optional POSTGRES_HOST)"
  # URL-encode is left to the operator for exotic passwords; generate-secrets uses safe alphabet.
  printf 'postgresql://%s:%s@%s:%s/%s' "$user" "$pass" "$host" "$port" "$db"
}

psql_url() {
  PGPASSWORD="${PGPASSWORD:-}" psql "$DATABASE_URL" -v ON_ERROR_STOP=1 "$@"
}

wait_for_db() {
  local deadline=$((SECONDS + WAIT_SECONDS))
  log "Waiting for database (up to ${WAIT_SECONDS}s)…"
  until psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c 'SELECT 1' >/dev/null 2>&1; do
    if (( SECONDS >= deadline )); then
      die "Database not reachable via DATABASE_URL"
    fi
    sleep 2
  done
  log "Database is up"
}

ensure_tracking() {
  psql_url <<SQL
CREATE SCHEMA IF NOT EXISTS ${SCHEMA};
CREATE TABLE IF NOT EXISTS ${SCHEMA}.${TABLE} (
  version text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);
SQL
}

version_applied() {
  local version="$1"
  local count
  count="$(psql "$DATABASE_URL" -Atc "SELECT count(*) FROM ${SCHEMA}.${TABLE} WHERE version = '${version//\'/\'\'}'")"
  [[ "$count" == "1" ]]
}

record_version() {
  local version="$1"
  psql_url -c "INSERT INTO ${SCHEMA}.${TABLE} (version) VALUES ('${version//\'/\'\'}') ON CONFLICT DO NOTHING"
}

apply_file() {
  local file="$1"
  local version
  version="$(basename "$file")"
  if version_applied "$version"; then
    log "Skip (already applied): $version"
    return
  fi
  log "Apply: $version"
  psql_url -f "$file"
  record_version "$version"
}

mark_upstream_as_applied() {
  local f version
  shopt -s nullglob
  for f in "$UPSTREAM_DIR"/*.sql; do
    version="$(basename "$f")"
    record_version "$version"
    log "Baseline mark: $version"
  done
  shopt -u nullglob
}

apply_dir_sorted() {
  local dir="$1"
  local label="$2"
  local f
  if [[ ! -d "$dir" ]]; then
    log "No ${label} directory at $dir — skipping"
    return
  fi
  shopt -s nullglob
  local files=("$dir"/*.sql)
  shopt -u nullglob
  if ((${#files[@]} == 0)); then
    log "No ${label} *.sql files"
    return
  fi
  # Lexicographic order matches timestamped migration filenames.
  IFS=$'\n' files=($(printf '%s\n' "${files[@]}" | sort))
  unset IFS
  for f in "${files[@]}"; do
    apply_file "$f"
  done
}

main() {
  export DATABASE_URL
  DATABASE_URL="$(resolve_database_url)"
  wait_for_db
  ensure_tracking

  local applied_count
  applied_count="$(psql "$DATABASE_URL" -Atc "SELECT count(*) FROM ${SCHEMA}.${TABLE}")"

  shopt -s nullglob
  local baselines=("$BASELINE_DIR"/*.sql)
  shopt -u nullglob

  if (( applied_count == 0 )) && ((${#baselines[@]} > 0)); then
    log "Empty schema_migrations + baseline present — applying baseline dump"
    # Prefer a single baseline dump if named baseline.sql; else apply all sorted.
    if [[ -f "$BASELINE_DIR/baseline.sql" ]]; then
      log "Apply baseline: baseline.sql"
      psql_url -f "$BASELINE_DIR/baseline.sql"
    else
      IFS=$'\n' baselines=($(printf '%s\n' "${baselines[@]}" | sort))
      unset IFS
      for f in "${baselines[@]}"; do
        log "Apply baseline: $(basename "$f")"
        psql_url -f "$f"
      done
    fi
    mark_upstream_as_applied
  else
    apply_dir_sorted "$UPSTREAM_DIR" "upstream"
  fi

  apply_dir_sorted "$OSS_DIR" "oss"

  log "Done"
}

main "$@"
