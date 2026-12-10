# Lot0 Plugin System Testing Guide

This guide explains how to test the plugin framework foundation (Lot0).

## Prerequisites

1. **Database migrations applied**: The migration `20260907150000_plugins_framework_lot0.sql` must be run
2. **Environment variables**: Ensure `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are set
3. **Platform admin access**: You need platform admin permissions to view the admin page

## Testing Steps

### 1. Verify Catalog Seeding

The migration automatically seeds one demo plugin. Verify it exists:

```bash
cd ostrata
node scripts/list-plugins.mjs
```

Expected output:
```
Found 1 plugin(s):

🎭 Demo Cartridge
   ID:          demo-cartridge
   Status:      published
   Version:     v0.1.0
   Description: Minimal demo plugin for Lot0 testing. Includes stub schema pack and feature...

Total: 1
```

### 2. View Admin Plugin Catalog

1. Sign in as a platform admin
2. Navigate to `/admin/plugins`
3. You should see the "Demo Cartridge" plugin listed

Expected page elements:
- Plugin count: "1 plugin(s) in catalog"
- Demo Cartridge card with icon 🎭
- Status: published (green)
- Version: 0.1.0
- Lot0 status box showing implemented features

### 3. Force-Enable Plugin for Test Workspace

Get your workspace slug and user ID, then run:

```bash
cd ostrata
node scripts/force-enable-plugin.mjs <workspace-slug> demo-cartridge <user-uuid>
```

Example:
```bash
node scripts/force-enable-plugin.mjs abc-def demo-cartridge f47ac10b-58cc-4372-a567-0e02b2c3d479
```

Expected output:
```
🔍 Resolving workspace...
   Workspace ID: <uuid>
🔍 Checking plugin "demo-cartridge"...
   Plugin: Demo Cartridge (published)
🔍 Finding latest plugin version...
   Latest version: 0.1.0
🚀 Force-enabling demo-cartridge for workspace <uuid>...

✅ Plugin enabled successfully!

Details:
   Workspace ID: <uuid>
   Plugin:       Demo Cartridge (demo-cartridge)
   Version:      0.1.0
   Status:       active

⚠️  Lot0 Note: This is a force-enable for testing. In Lot1+, use Stripe subscription flow.
```

### 4. Verify Plugin Entitlement via API

Test the internal API endpoints:

#### List catalog (as platform admin):
```bash
curl -X GET "http://localhost:3000/api/plugins/catalog" \
  -H "Cookie: <your-session-cookie>"
```

#### List workspace plugins:
```bash
curl -X GET "http://localhost:3000/api/plugins/workspace?workspace_id=<workspace-uuid>" \
  -H "Cookie: <your-session-cookie>"
```

Expected: Array with the demo-cartridge plugin, status: "active"

### 5. Test Server-Side Entitlement Check

In your application code, test the entitlement functions:

```typescript
import { hasPluginEntitlement } from '@/lib/plugins/workspace-plugin-entitlement';

// In a Server Component or API route:
const hasDemo = await hasPluginEntitlement(orgId, 'demo-cartridge');
console.log('Has demo cartridge:', hasDemo); // Should be true
```

### 6. Run Unit Tests

```bash
cd ostrata
npm test -- lib/plugins/workspace-plugin-entitlement.test.ts
```

Expected: All 10 tests pass

## Database Verification

Query the database directly to verify the schema:

```sql
-- Check plugins table
SELECT id, name, status FROM plugins;

-- Check plugin_versions
SELECT plugin_id, version, is_latest FROM plugin_versions;

-- Check workspace_plugins (replace <workspace-id>)
SELECT plugin_id, version, status, subscribed_at 
FROM workspace_plugins 
WHERE workspace_id = '<workspace-id>';
```

## Troubleshooting

### Plugin not found
- Verify migration was applied: `npm run db:status`
- Check if plugin exists: `node scripts/list-plugins.mjs --all`

### Force-enable fails
- Verify workspace exists (check `organizations` table)
- Ensure plugin is published (status = 'published')
- Check plugin_versions has a row with is_latest = true

### Entitlement check returns false
- Query `workspace_plugins` table directly
- Verify status = 'active'
- Check RLS policies are correctly applied

## Expected Database State After Testing

**plugins table:**
- 1 row: `demo-cartridge` (published)

**plugin_versions table:**
- 1 row: `demo-cartridge` v0.1.0 (is_latest = true)

**workspace_plugins table (per test workspace):**
- 1 row: workspace_id + `demo-cartridge` (status = active)

## Lot0 Limitations

These features are NOT implemented in Lot0:

❌ Stripe subscription flow (Lot1)
❌ Schema apply/teardown (Lot2)
❌ Cancel/grace/purge lifecycle (Lot2/4)
❌ Full admin CRUD UI (Lot3)
❌ Real ERP connectors (Future)
❌ Billing line items (Lot3)
❌ Webhook handling (Lot1)

Use the force-enable script for testing. Real Stripe subscriptions will be added in Lot1.

## Next Steps (Post-Lot0)

After validating Lot0:

1. **Lot1**: Implement Stripe subscription flow + webhooks
2. **Lot2**: Add schema apply/teardown + cancel flow
3. **Lot3**: Build full admin CRUD UI + billing lines
4. **Lot4**: Implement grace period + purge jobs
5. **Future**: Add real ERP connectors

## Files Changed in Lot0

- `supabase/migrations/20260907150000_plugins_framework_lot0.sql`
- `lib/plugins/workspace-plugin-entitlement.ts`
- `lib/plugins/workspace-plugin-entitlement.test.ts`
- `app/api/plugins/catalog/route.ts`
- `app/api/plugins/workspace/route.ts`
- `app/[locale]/admin/plugins/page.tsx`
- `components/admin/platform-admin-sidebar.tsx`
- `scripts/force-enable-plugin.mjs`
- `scripts/list-plugins.mjs`
- `plugins/demo-cartridge/plugin.json`
- `plugins/demo-cartridge/README.md`
- `plugins/README.md`

## Contact

For questions about the plugin framework, ping @Architecte in Slack.

**VALIDÉ ready** after successful Lot0 testing before proceeding to Lot1.
