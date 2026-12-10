# Installing Ostrata CRM OS

Self-host Ostrata on your own servers, or use the managed product at **[ostrata.io](https://ostrata.io)** if you prefer not to operate infrastructure.

## Requirements

- Docker Engine + Docker Compose v2 (`docker compose`)
- A public hostname (or localhost for trials)
- Outbound HTTPS for AI providers / integrations (optional)
- For the recommended path: a [Supabase](https://supabase.com) project

## Choose a path

| Path | When to use | Guide |
|------|-------------|--------|
| **Supabase Cloud + Compose** | Production self-host (recommended) | [supabase-cloud.md](supabase-cloud.md) |
| **Bundled Postgres** | Lab / air-gapped experiments | [docker-bundled.md](docker-bundled.md) |
| **Local Node** | Contributors developing overlays | [local.md](local.md) |

## One-command installer

```bash
git clone https://github.com/SublimeTraders/ostrata-crm-os.git
cd ostrata-crm-os
./install.sh
```

The wizard:

1. Checks Docker, Compose, and common ports
2. Asks for **external** (Supabase Cloud) or **bundled** mode
3. Collects site URL, email provider, optional AI/integration keys
4. Writes `.env` and fills missing secrets (`CRON_SECRET`, `INTEGRATION_TOKEN_ENCRYPTION_KEY`)
5. Runs `docker compose --profile <mode> up -d`
6. Waits for `/api/health` and prints the `/setup` URL

### Non-interactive

```bash
cp overlay/files/.env.example .env
# edit .env — set SITE_URL, Supabase keys, etc.
./install.sh --non-interactive --env-file .env --profile external
```

## After install

1. Open `https://your-domain/setup` (or the URL printed by the installer)
2. Create the first platform admin
3. Sign in and create your first workspace

CLI alternative:

```bash
./ostrata create-admin --email admin@example.com
./ostrata doctor
```

## Next

- [Configuration](../configuration.md)
- [Email](../email.md)
- [Security hardening](../operations/security-hardening.md)
