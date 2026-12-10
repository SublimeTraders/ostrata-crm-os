# Configuration

Environment variables for Ostrata CRM OS. Canonical annotated list: `overlay/files/.env.example` (copied into generated `app/.env.example` on sync).

## Required

| Variable | Purpose |
|----------|---------|
| `NEXT_PUBLIC_SITE_URL` | Canonical public origin (no trailing slash). **No** fallback to ostrata.io. |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase (or compatible) API URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Anon / publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role key (server only) |
| `CRON_SECRET` | Bearer secret for `/api/cron/*` |
| `INTEGRATION_TOKEN_ENCRYPTION_KEY` | 64 hex chars (32 bytes) for token-at-rest encryption |

Generate missing secrets:

```bash
node scripts/generate-secrets.mjs --env-file .env
```

## Email

See [email.md](email.md). `EMAIL_PROVIDER` = `smtp` | `brevo` | `console`.

## AI

See [ai-providers.md](ai-providers.md).

## Integrations

See [integrations/](integrations/mcp-and-api.md). Keys are optional; skip until you enable a feature.

## Edition / About

| Variable | Purpose |
|----------|---------|
| `OSTRATA_EDITION` | Informational; OS builds use `self_hosted` |
| `SOURCE_CODE_URL` | Shown on `/about` (default GitHub repo URL) |

## Compose profiles

| Variable | Purpose |
|----------|---------|
| `COMPOSE_PROFILES` | `external` (recommended) or `bundled`; optional `,dev` for Mailpit |
| `DOMAIN` | Caddy hostname (`:80` for local HTTP, or `crm.example.com`) |
| `APP_URL` | Internal app URL for the cron container (default `http://app:3000`) |

## Reconfigure

```bash
./ostrata configure
# or
./install.sh --skip-start
```
