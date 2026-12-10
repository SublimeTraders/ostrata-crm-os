# MCP and API

Ostrata exposes automation surfaces for agents and integrations:

- **MCP (Model Context Protocol)** — tool access for AI clients connected to your instance
- **HTTP APIs** — workspace and platform endpoints used by the web app and external automation

## Self-hosted notes

- Authenticate with the mechanisms documented for your release (session cookies for browsers; API / service tokens where enabled)
- Keep `NEXT_PUBLIC_SITE_URL` accurate — absolute callback and MCP endpoint URLs derive from it
- Restrict network exposure: put the stack behind TLS and, if needed, IP allowlists or SSO at the reverse proxy
- Cron and internal jobs use `Authorization: Bearer $CRON_SECRET` — never expose that secret to browsers

## Operators

- Discover objects and records via the Ostrata MCP server when enabled for your deployment
- Rotate secrets with `./ostrata configure` or by editing `.env` and recreating containers

For hosted Ostrata MCP credentials and marketplace connectors, see [ostrata.io](https://ostrata.io).
