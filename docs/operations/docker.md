# Docker packaging (v0.1)

## Recommended: `external` profile

Self-hosted Ostrata + **Supabase Cloud** (free tier) for Auth, Database, Storage, Realtime.

```bash
cp .env.example .env
npm run generate-secrets
# Edit .env: NEXT_PUBLIC_SUPABASE_URL, keys, DATABASE_URL (cloud), NEXT_PUBLIC_SITE_URL
docker compose --profile external up -d --build
```

Or set `COMPOSE_PROFILES=external` in `.env` and run `docker compose up -d --build`.

## Bundled Postgres

`bundled` starts Postgres + migrator + app + cron + caddy + nightly backup.

It does **not** include a working Auth/Storage/Realtime stack. See
`docker/supabase/README.md` for the official Supabase Docker path.

```bash
COMPOSE_PROFILES=bundled
docker compose --profile bundled up -d --build
```

## Dev mail

```bash
docker compose --profile external --profile dev up -d
# Mailpit UI: http://localhost:8025
```

## Migrations

The `migrate` one-shot service:

1. Waits for `DATABASE_URL` (or `POSTGRES_*` → constructed URL)
2. Tracks versions in `supabase_migrations.schema_migrations`
3. If empty + `db/baseline/*.sql` present → apply baseline, mark upstream filenames applied
4. Else apply each `app/supabase/migrations/*.sql` not yet recorded
5. Apply each `db/oss-migrations/*.sql` not yet recorded

## Secrets

`npm run generate-secrets` merges into `.env` (chmod 0600). Existing non-empty
values are kept unless `--force`.
