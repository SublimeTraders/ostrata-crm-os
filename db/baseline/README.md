# Schema baseline

New installs should start from a schema that matches the live Ostrata database, because the private repo migrations lag production (for example the `workspace_admin` / `standard_user` permission profiles).

## How maintainers produce a baseline

1. Prefer a **read-only** role against **preprod**.
2. Dump schema + system seed rows only (no customer data):

```bash
pg_dump --schema-only --no-owner --no-privileges "$DATABASE_URL" \
  > "db/baseline/<upstream-commit>.sql"
```

3. Append seed INSERTs for:
   - `permission_profiles` (`...0001` workspace_admin, `...0002` standard_user, `...0003` guest)
   - `platform_settings` row `id = 1` with Stripe columns cleared
4. Name the file after the upstream commit SHA recorded in `upstream.lock`.
5. On sync, run a drift check: apply baseline + oss-migrations to an empty DB and diff against the dump.

Until a baseline file is committed, the migrator falls back to applying all upstream SQL migrations, then `db/oss-migrations/` (which seeds the missing permission profiles).

## Files

- Place baselines here as `<sha>.sql`.
- Do not commit dumps that contain customer rows or secrets.
