# Ostrata CRM OS

Open-source, self-hostable AI CRM. Run Ostrata on your own infrastructure with Docker, bring your own Supabase (recommended) or bundled Postgres, and keep full control of your data.

> **Prefer managed hosting?** Use the hosted product at **[ostrata.io](https://ostrata.io)** — no servers to operate, same CRM experience.

## Features

- **Multi-workspace** CRM for teams and organizations
- **Pilot AI** assistant with optional provider keys (OpenAI, Anthropic, Google, Qwen, and more)
- **Integrations** — Gmail, Calendar, Drive, Outlook via Composio; Telegram; Google OAuth paths
- **Plugins** — extensible workspace features
- **MCP & API** — Model Context Protocol and HTTP APIs for automation and agents

## Quickstart

```bash
git clone https://github.com/SublimeTraders/ostrata-crm-os.git
cd ostrata-crm-os
./install.sh
```

The installer checks Docker, walks you through Supabase Cloud (recommended) or bundled Postgres, writes `.env`, generates secrets, and starts Compose. When healthy, open the printed `/setup` URL to create the first platform admin.

Prefer a non-interactive install? See [docs/install](docs/install/index.md).

## Documentation

- [Installation](docs/install/index.md)
- [Configuration](docs/configuration.md)
- [Email](docs/email.md)
- [AI providers](docs/ai-providers.md)
- [Integrations](docs/integrations/mcp-and-api.md)
- [Operations](docs/operations/upgrading.md)
- [Admin guide](docs/admin-guide.md)
- [Troubleshooting](docs/troubleshooting.md)
- [Self-hosting overview](SELF_HOSTING.md)
- [Upgrading](UPGRADING.md)
- [Contributing](CONTRIBUTING.md)
- [Security](SECURITY.md)
- [Trademarks](TRADEMARKS.md)

## License

Licensed under the **GNU Affero General Public License v3.0** (AGPL-3.0). See [LICENSE](LICENSE).

## Trademark

**Ostrata** name and logo are trademarks of Ostrata / ASC Digital. See [TRADEMARKS.md](TRADEMARKS.md). Using this software does not grant permission to use Ostrata branding for your own hosted or redistributed product beyond fair descriptive use.
