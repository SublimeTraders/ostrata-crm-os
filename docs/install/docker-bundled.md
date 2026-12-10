# Install with bundled Postgres

Use the **bundled** Compose profile when you want Postgres (and related stack pieces) on the same host. Suitable for labs and constrained networks. For production, prefer [Supabase Cloud](supabase-cloud.md).

## Overview

```bash
./install.sh
# choose: bundled
```

Compose starts with:

```bash
docker compose --profile bundled up -d
```

Exact services depend on the `docker-compose.yml` shipped with your release (app, db, optional Caddy, cron, backup).

## Notes

- You still need Supabase-compatible Auth/API URLs and keys pointing at the bundled stack (or a linked Supabase self-host). Fill `NEXT_PUBLIC_SUPABASE_*` and `SUPABASE_SERVICE_ROLE_KEY` when the wizard asks, or edit `.env` after first boot.
- Persist Postgres data on a Docker volume; never delete volumes without a backup.
- TLS: put Caddy/Traefik/nginx in front, or use the included Caddy config under `docker/caddy/` when present.

## Ops

```bash
./ostrata status
./ostrata logs
./ostrata backup
./ostrata doctor
```

See [backups-restore.md](../operations/backups-restore.md) and [security-hardening.md](../operations/security-hardening.md).
