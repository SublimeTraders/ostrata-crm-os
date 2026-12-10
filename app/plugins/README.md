# OSTRATA Plugins

Plugin system for OSTRATA CRM — modular extensions, schema packs, and integrations.

## Package Layout

Each plugin lives in `plugins/<plugin-id>/`:

```
ostrata/plugins/<plugin-id>/
├── plugin.json          # Plugin manifest (metadata, schema packs, flags, permissions)
├── manifest/            # Detailed schema pack definitions (optional)
├── migrations/          # Plugin-specific DB migrations (optional)
├── src/                 # Runtime code (optional)
└── README.md            # Plugin documentation
```

## Lot0 Status (Current)

**Implemented:**
- ✅ Database schema: `plugins`, `plugin_versions`, `workspace_plugins`
- ✅ RLS policies (multi-tenant)
- ✅ Minimal demo plugin: `demo-cartridge`
- ✅ Entitlement gate (check `workspace_plugins.status = 'active'`)
- ✅ Force-enable for testing (no Stripe)

**NOT Implemented (Future Lots):**
- ❌ Stripe subscription/webhooks (Lot1)
- ❌ Schema apply/teardown (Lot2)
- ❌ Full admin CRUD UI (Lot3)
- ❌ Grace/purge jobs (Lot4)
- ❌ Real ERP connectors (Sage, Odoo, Pennylane, etc.)

## Development

### Force-Enable Plugin for Testing

To enable `demo-cartridge` for a workspace without Stripe:

```sql
-- Replace <workspace-uuid> and <user-uuid> with real values
INSERT INTO public.workspace_plugins (workspace_id, plugin_id, version, status, installed_by)
VALUES (
  '<workspace-uuid>',
  'demo-cartridge',
  '0.1.0',
  'active',
  '<user-uuid>'
)
ON CONFLICT (workspace_id, plugin_id) 
DO UPDATE SET 
  status = 'active',
  version = '0.1.0',
  updated_at = now();
```

### Check Entitlement

Server-side check (see `lib/plugins/workspace-plugin-entitlement.ts`):

```typescript
import { hasPluginEntitlement } from '@/lib/plugins/workspace-plugin-entitlement';

const hasDemo = await hasPluginEntitlement(orgId, 'demo-cartridge');
if (!hasDemo) {
  throw new Error('Demo Cartridge plugin not enabled for this workspace');
}
```

## Migration Plan

1. **Lot0** (this PR): Foundation + demo plugin
2. **Lot1**: Stripe subscribe flow + webhooks
3. **Lot2**: Schema apply/teardown + cancel flow
4. **Lot3**: Full admin UI + billing lines
5. **Lot4**: Grace period + purge jobs
6. **Future**: Real ERP connectors

## Plugin Lifecycle

```
draft → published → (workspace install) → active → canceling → grace → purged
                                           ↑
                                      Lot0 scope
```

For Lot0, we only deal with `active` status (force-enabled via direct DB insert).
