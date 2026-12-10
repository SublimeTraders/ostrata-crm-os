# Security hardening

## Essentials

- HTTPS everywhere in production (`NEXT_PUBLIC_SITE_URL` must be `https://…`)
- Never commit `.env`; restrict file permissions (`chmod 600 .env`)
- Keep `SUPABASE_SERVICE_ROLE_KEY` and `CRON_SECRET` off the client and out of logs
- Generate strong `INTEGRATION_TOKEN_ENCRYPTION_KEY` (installer does this)
- Apply OS and Docker updates; pin image digests when you need reproducibility

## Network

- Expose only 80/443 (or your reverse proxy); do not publish Postgres publicly
- Firewall the host; allow SSH from known IPs
- Optional: IP allowlist or SSO at Caddy/Traefik for `/admin`

## Auth

- Enforce MFA for platform admins when the UI exposes the toggle
- Confirm Supabase Site URL / redirect allowlist matches your domain only
- Disable public signup if your deployment is private (Supabase Auth settings)

## Supply chain

- Pull images from `ghcr.io/sublimetraders/ostrata-crm-os` (when published) over HTTPS
- Review Dependabot PRs; run CI before merging
- Report vulnerabilities per [SECURITY.md](../../SECURITY.md)

## AGPL

Network use of modified versions requires source offer compliance — see [LICENSE](../../LICENSE) and the in-app `/about` page (`SOURCE_CODE_URL`).
