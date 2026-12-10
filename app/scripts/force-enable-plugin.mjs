#!/usr/bin/env node
/**
 * Force-enable a plugin for a test workspace (Lot0 only).
 * Usage: node scripts/force-enable-plugin.mjs <workspace-id> <plugin-id> <user-id>
 *
 * Example:
 *   node scripts/force-enable-plugin.mjs abc-def demo-cartridge user-uuid
 */

import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('❌ Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const args = process.argv.slice(2);
if (args.length < 3) {
  console.error('Usage: node scripts/force-enable-plugin.mjs <workspace-id> <plugin-id> <user-id>');
  console.error('');
  console.error('Example:');
  console.error('  node scripts/force-enable-plugin.mjs abc-def demo-cartridge user-uuid');
  process.exit(1);
}

const [workspaceIdOrSlug, pluginId, userId] = args;

const supabase = createClient(supabaseUrl, supabaseServiceKey);

async function main() {
  console.log('🔍 Resolving workspace...');

  // Resolve workspace by slug or UUID
  let workspaceId = workspaceIdOrSlug;
  if (!workspaceIdOrSlug.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
    const { data: workspace, error: wsError } = await supabase
      .from('organizations')
      .select('id')
      .eq('workspace_slug', workspaceIdOrSlug)
      .maybeSingle();

    if (wsError || !workspace) {
      console.error(`❌ Workspace not found: ${workspaceIdOrSlug}`);
      process.exit(1);
    }
    workspaceId = workspace.id;
  }

  console.log(`   Workspace ID: ${workspaceId}`);

  // Check plugin exists
  console.log(`🔍 Checking plugin "${pluginId}"...`);
  const { data: plugin, error: pluginError } = await supabase
    .from('plugins')
    .select('id, name, status')
    .eq('id', pluginId)
    .maybeSingle();

  if (pluginError || !plugin) {
    console.error(`❌ Plugin not found: ${pluginId}`);
    process.exit(1);
  }

  console.log(`   Plugin: ${plugin.name} (${plugin.status})`);

  // Get latest version
  console.log('🔍 Finding latest plugin version...');
  const { data: version, error: versionError } = await supabase
    .from('plugin_versions')
    .select('id, version, is_latest')
    .eq('plugin_id', pluginId)
    .eq('is_latest', true)
    .maybeSingle();

  if (versionError || !version) {
    console.error(`❌ No published version found for ${pluginId}`);
    process.exit(1);
  }

  console.log(`   Latest version: ${version.version}`);

  // Force-enable plugin
  console.log(`🚀 Force-enabling ${pluginId} for workspace ${workspaceId}...`);
  const { data: wp, error: wpError } = await supabase
    .from('workspace_plugins')
    .upsert({
      workspace_id: workspaceId,
      plugin_id: pluginId,
      version: version.version,
      status: 'active',
      installed_by: userId,
      config: {},
      subscribed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }, {
      onConflict: 'workspace_id,plugin_id',
    })
    .select()
    .single();

  if (wpError) {
    console.error('❌ Failed to enable plugin:', wpError.message);
    process.exit(1);
  }

  console.log('');
  console.log('✅ Plugin enabled successfully!');
  console.log('');
  console.log('Details:');
  console.log(`   Workspace ID: ${workspaceId}`);
  console.log(`   Plugin:       ${plugin.name} (${pluginId})`);
  console.log(`   Version:      ${version.version}`);
  console.log(`   Status:       ${wp.status}`);
  console.log('');
  console.log('⚠️  Lot0 Note: This is a force-enable for testing. In Lot1+, use Stripe subscription flow.');
}

main().catch((err) => {
  console.error('❌ Fatal error:', err);
  process.exit(1);
});
