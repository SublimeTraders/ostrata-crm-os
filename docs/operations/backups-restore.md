# Backups and restore

## What to back up

| Asset | External (Supabase Cloud) | Bundled |
|-------|---------------------------|---------|
| Database | Supabase dashboard / PITR | `./ostrata backup` or `pg_dump` |
| `.env` / secrets | Encrypted secret store | Same + copy from `backups/` |
| Docker volumes | N/A or app uploads volume | Volume snapshots |
| Object storage | Your bucket provider | Your bucket provider |

## CLI

```bash
./ostrata backup
./ostrata restore backups/ostrata-backup-<timestamp>
# or
./ostrata restore path/to/database.sql
```

`backup` prefers a Compose `backup` service when defined; otherwise it copies `.env` and attempts `pg_dump` from a `db` service. On Supabase Cloud, dump the project from Supabase and still archive `.env`.

## Restore checklist

1. Stop writers / put the app in maintenance if needed
2. Restore DB
3. Restore `.env` and recreate containers: `docker compose --profile <mode> up -d`
4. Run `./ostrata doctor`
5. Sign in and spot-check critical records

## Retention

Keep at least one recent backup off-box. Test restore on a staging host before you need it.
