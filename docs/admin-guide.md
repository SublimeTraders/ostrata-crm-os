# Admin guide (self-hosted)

## First platform admin

After install, open `/setup` or run:

```bash
./ostrata create-admin --email admin@example.com --password '********' --instance-name "Acme"
```

That user receives **full** platform admin permissions (organizations, accounts, pricing, discount codes, feedback, SEO, blog, AI prompts, communications, admins, AI credits).

## Day-2 operations

| Task | Command / place |
|------|-----------------|
| Service status | `./ostrata status` |
| Logs | `./ostrata logs` |
| Diagnostics | `./ostrata doctor` |
| Change env | `./ostrata configure` then recreate containers |
| Backup | `./ostrata backup` |
| Upgrade | `./ostrata update` — see [upgrading](operations/upgrading.md) |

## Platform admin UI

Sign in and open `/admin` (when permitted). Invite additional admins only from accounts you trust; grant least privilege when the UI allows scoped permissions.

## Workspaces

Create organizations/workspaces from the product UI after setup. Seat and commercial billing gates are disabled in the self-hosted edition (`OSTRATA_EDITION=self_hosted`).

## Cron

Configure schedulers with `CRON_SECRET` — [cron.md](operations/cron.md).

## Compliance

- License: AGPL-3.0 — [LICENSE](../LICENSE); in-app `/about`
- Trademarks: [TRADEMARKS.md](../TRADEMARKS.md)
- Security reports: [SECURITY.md](../SECURITY.md)
