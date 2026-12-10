# Upgrading

Also see root [UPGRADING.md](../../UPGRADING.md) and [CHANGELOG.md](../../CHANGELOG.md).

## Procedure

1. **Backup** — `./ostrata backup` and/or Supabase backup
2. **Read the changelog** for migrations and breaking env changes
3. **Update**

```bash
./ostrata update
```

This runs `git pull --ff-only`, `docker compose pull`, and `docker compose --profile <mode> up -d`.

Manual equivalent:

```bash
git pull --ff-only
docker compose --profile external pull
docker compose --profile external up -d
```

4. Apply any DB migrations documented for the release (`db/` migrator when available)
5. `./ostrata doctor`
6. Smoke-test login, Pilot (if configured), and one integration

## Rollback

Redeploy the previous image tag / git tag and restore DB if a migration is incompatible. Keep the old `.env` unless the release required additive variables only.

## App tree

If you maintain a synced `app/` directory, re-run `npm run sync` per release notes before rebuilding custom images.
