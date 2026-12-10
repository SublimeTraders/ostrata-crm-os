# Troubleshooting

Run diagnostics first:

```bash
./ostrata doctor
./ostrata status
./ostrata logs
```

Paste the `ostrata doctor` JSON block into bug reports ([template](../.github/ISSUE_TEMPLATE/bug_report.md)).

## Installer fails on preflight

- Start Docker Desktop / `dockerd`
- Install Compose v2 (`docker compose version`)
- Free ports 80/443/3000 or change published ports in Compose

## Health check never becomes ready

- Confirm containers are up: `./ostrata status`
- Check `NEXT_PUBLIC_SITE_URL` matches how you browse the app (scheme + host + port)
- Verify Supabase URL/keys; service role must be valid
- Inspect app logs for migration or env errors

## Cannot complete `/setup`

- `email_taken` — use another email or `./ostrata create-admin --email … --confirm-only`
- `unknown` — service role key wrong, or `platform_admins` table missing (migrations not applied)
- Setup already done — go to `/login`

## Auth redirects to the wrong host

- Set `NEXT_PUBLIC_SITE_URL` exactly (no trailing slash)
- Align Supabase Auth Site URL / redirect allowlist
- Optional: `AUTH_ALLOWED_ORIGINS` for extra origins

## Email codes never arrive

- `EMAIL_PROVIDER=console` → codes are in `./ostrata logs`
- SMTP: check host/port/TLS and credentials
- Brevo: verify API key + sender email / domain

## Integrations fail to connect

- Confirm callback URLs use your public HTTPS origin
- Ensure `INTEGRATION_TOKEN_ENCRYPTION_KEY` is set and stable across restarts
- See [Composio](integrations/composio.md) / [Google OAuth](integrations/google-oauth.md)

## Still stuck?

- Docs: [install](install/index.md), [configuration](configuration.md)
- Security issues: [SECURITY.md](../SECURITY.md) (private)
- Hosted alternative: [ostrata.io](https://ostrata.io)
