# Demo Cartridge Plugin

**Lot0 Test Plugin** — Minimal demonstration of the OSTRATA plugin system.

## Purpose

This is a **fake/demo plugin** created for Lot0 testing. It demonstrates the plugin framework cartridge system but does **NOT** implement any real ERP connector (Sage, Odoo, Pennylane, etc.).

## Features

- ✅ Minimal `plugin.json` manifest
- ✅ Stub schema pack (empty objects array)
- ✅ Feature flag: `demo-feature-flag`
- ❌ No real integrations
- ❌ No real migrations
- ❌ No Stripe billing (Lot0)

## Installation (Lot0)

Force-enable for test workspace:

```sql
INSERT INTO public.workspace_plugins (workspace_id, plugin_id, version, status, installed_by)
VALUES (
  '<workspace-uuid>',
  'demo-cartridge',
  '0.1.0',
  'active',
  '<user-uuid>'
)
ON CONFLICT (workspace_id, plugin_id) DO NOTHING;
```

## Structure

```
plugins/demo-cartridge/
├── plugin.json          # Plugin manifest
├── manifest/            # (Reserved for schema pack details)
├── migrations/          # (Reserved for plugin-specific migrations)
├── src/                 # (Reserved for plugin runtime code)
└── README.md            # This file
```

## Lot0 Scope

This plugin exists solely to prove the plugin platform cartridge system works. Real connectors and full CRUD for plugins are out of scope for Lot0.
