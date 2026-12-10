# Install with Supabase Cloud (recommended)

This is the supported production path: Ostrata app containers on your host, database and Auth on [Supabase Cloud](https://supabase.com).

Prefer zero ops? Use **[ostrata.io](https://ostrata.io)** instead.

## 1. Create a Supabase project

1. Create a project in the Supabase dashboard
2. Open **Settings → API** and copy:
   - Project URL → `NEXT_PUBLIC_SUPABASE_URL`
   - `anon` `public` key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `service_role` `secret` key → `SUPABASE_SERVICE_ROLE_KEY` (server only)
3. Apply Ostrata migrations (see `db/` and release notes). Until the migrator ships in your checkout, apply the SQL baseline provided with the release tag you deploy.

## 2. Auth settings

In Supabase **Authentication**:

- Set **Site URL** to your Ostrata origin (e.g. `https://crm.example.com`)
- Add the same origin under **Redirect URLs**
- Enable Email provider; optionally Google (see [Google OAuth](../integrations/google-oauth.md))

If you use `EMAIL_PROVIDER=console` (dev), set autoconfirm carefully — see [email.md](../email.md).

## 3. Run the installer

```bash
./install.sh
```

Choose **external** when prompted. Provide the Supabase values and your public `NEXT_PUBLIC_SITE_URL`.

Or non-interactive:

```bash
./install.sh --non-interactive --env-file .env --profile external
```

Ensure `.env` contains at least:

```bash
COMPOSE_PROFILES=external
DOMAIN=crm.example.com
NEXT_PUBLIC_SITE_URL=https://crm.example.com
NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...
DATABASE_URL=...   # Supabase database connection string (migrator)
```

Secrets (`CRON_SECRET`, `INTEGRATION_TOKEN_ENCRYPTION_KEY`, and others) are filled by `npm run generate-secrets` / the installer when missing.

## 4. Finish setup

Open `/setup`, create the admin, then run:

```bash
./ostrata doctor
```

## Backups

Database backups are owned by Supabase (dashboard / PITR on paid plans). Still back up your `.env` and any local volumes — see [backups-restore.md](../operations/backups-restore.md).
