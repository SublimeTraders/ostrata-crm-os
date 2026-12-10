<p align="center">
  <img src="docs/assets/logo-icon.png" alt="Ostrata" width="84" />
</p>

<h1 align="center">Ostrata CRM OS</h1>

<p align="center">
  <strong>Open-source, self-hostable AI CRM</strong><br />
  Run Ostrata on your own infrastructure. Bring your own Supabase (recommended) or bundled Postgres.<br />
  Full control of your data — Docker-first, AGPL-3.0.
</p>

<p align="center">
  <a href="https://github.com/SublimeTraders/ostrata-crm-os/blob/main/LICENSE"><img alt="License: AGPL-3.0" src="https://img.shields.io/badge/license-AGPL--3.0-blue.svg" /></a>
  <a href="https://github.com/SublimeTraders/ostrata-crm-os/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/SublimeTraders/ostrata-crm-os/actions/workflows/ci.yml/badge.svg" /></a>
  <a href="https://www.docker.com/"><img alt="Docker" src="https://img.shields.io/badge/deploy-Docker-2496ED?logo=docker&logoColor=white" /></a>
  <a href="https://supabase.com/"><img alt="Supabase" src="https://img.shields.io/badge/DB-Supabase%20%2F%20Postgres-3FCF8E?logo=supabase&logoColor=white" /></a>
  <a href="https://ostrata.io"><img alt="Hosted" src="https://img.shields.io/badge/hosted-ostrata.io-f9ab02" /></a>
</p>

<p align="center">
  <a href="https://ostrata.io">Hosted Ostrata</a> ·
  <a href="docs/install/index.md">Install docs</a> ·
  <a href="SELF_HOSTING.md">Self-hosting</a> ·
  <a href="CONTRIBUTING.md">Contributing</a> ·
  <a href="SECURITY.md">Security</a>
</p>

<p align="center">
  <img src="docs/assets/social-preview.png" alt="Ostrata CRM OS — Pilot AI creating a CRM record from natural language" width="920" />
</p>

> **Prefer managed hosting?** Use the hosted product at **[ostrata.io](https://ostrata.io)** — no servers to operate, same CRM experience.

---

## Why Ostrata CRM OS?

Most CRMs force you into their objects and workflows. Ostrata is a **headless, schema-flexible CRM** you shape to your business — then talk to with **Pilot AI**.

| | |
|---|---|
| **Your data model** | Custom objects, fields, and permissions — not a locked contact/deal schema |
| **Conversational ops** | Create, search, and update records in natural language |
| **Self-hosted** | Docker Compose, your Postgres/Supabase, your keys |
| **Agent-ready** | MCP server + HTTP APIs for automation and external agents |
| **Multi-workspace** | Organizations, members, roles, and plugins |

---

## Screenshots

<p align="center">
  <img src="docs/assets/screenshot-pilot.png" alt="Pilot workspace — create opportunities from chat" width="900" />
  <br /><em>Pilot AI — describe a record in plain language; Ostrata creates and opens it</em>
</p>

<p align="center">
  <img src="docs/assets/screenshot-dashboards.jpg" alt="Dashboard builder grid" width="440" />
  &nbsp;
  <img src="docs/assets/screenshot-charts.jpg" alt="Chart settings" width="440" />
  <br /><em>Dashboards &amp; charts — build Live Views over your custom objects</em>
</p>

<p align="center">
  <img src="docs/assets/screenshot-mcp.jpg" alt="MCP / Claude custom connector" width="720" />
  <br /><em>MCP — connect Ostrata to Claude and other MCP clients</em>
</p>

---

## Quickstart

**Requirements:** Docker + Docker Compose, and a host with ~4 GB RAM recommended.

```bash
git clone https://github.com/SublimeTraders/ostrata-crm-os.git
cd ostrata-crm-os
./install.sh
```

The installer:

1. Checks Docker
2. Walks you through **Supabase Cloud** (recommended) or **bundled Postgres**
3. Writes `.env` and generates secrets
4. Starts Compose

When healthy, open the printed **`/setup`** URL to create the first platform admin.

Non-interactive / advanced install → [docs/install](docs/install/index.md)

```bash
# After install
./ostrata status
./ostrata logs
./ostrata backup
```

---

## Stack

```text
┌─────────────┐     ┌──────────────┐     ┌─────────────────────┐
│  Caddy      │────▶│  Ostrata app │────▶│  Supabase / Postgres│
│  (TLS)      │     │  (Next.js)   │     │  Auth · DB · Storage│
└─────────────┘     └──────┬───────┘     └─────────────────────┘
                           │
                    ┌──────▼───────┐
                    │  Pilot AI    │  your provider keys
                    │  MCP · API   │  cron · backups
                    └──────────────┘
```

- **App** — Next.js CRM + Pilot + admin
- **Data** — Supabase (hosted) or local Supabase/Postgres stack
- **Edge** — optional Caddy for HTTPS
- **Ops** — migrator container, backup scripts, health endpoint

---

## Features

- **Multi-workspace CRM** for teams and organizations
- **Pilot AI** with optional providers (OpenAI, Anthropic, Google, Qwen, and more)
- **Integrations** — Gmail, Calendar, Drive, Outlook via Composio; Telegram; Google OAuth
- **Plugins** — extensible workspace features
- **MCP & API** — Model Context Protocol and HTTP APIs for agents
- **Platform admin** — orgs, users, prompts, notifications (no billing in the OS edition)

---

## Documentation

| Topic | Link |
|------|------|
| Installation | [docs/install](docs/install/index.md) |
| Configuration | [docs/configuration.md](docs/configuration.md) |
| Email | [docs/email.md](docs/email.md) |
| AI providers | [docs/ai-providers.md](docs/ai-providers.md) |
| MCP & API | [docs/integrations/mcp-and-api.md](docs/integrations/mcp-and-api.md) |
| Operations / upgrades | [docs/operations/upgrading.md](docs/operations/upgrading.md) |
| Admin guide | [docs/admin-guide.md](docs/admin-guide.md) |
| Troubleshooting | [docs/troubleshooting.md](docs/troubleshooting.md) |
| Self-hosting overview | [SELF_HOSTING.md](SELF_HOSTING.md) |
| Upgrading | [UPGRADING.md](UPGRADING.md) |

---

## Contributing

We welcome issues and pull requests. Please read [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md).

Owner review is required before merge. Sign your commits with a [DCO](https://developercertificate.org/) sign-off (`git commit -s`).

---

## Security

Report vulnerabilities privately — see [SECURITY.md](SECURITY.md). Do not open public issues for undisclosed security bugs.

---

## License

Licensed under the **GNU Affero General Public License v3.0** — see [LICENSE](LICENSE).

---

## Trademark

**Ostrata** name and logo are trademarks of Ostrata / ASC Digital. See [TRADEMARKS.md](TRADEMARKS.md).

Using this software does not grant permission to use Ostrata branding for your own hosted or redistributed product beyond fair descriptive use.
