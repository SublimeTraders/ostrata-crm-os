#!/usr/bin/env node
/**
 * List all plugins in the catalog (Lot0 admin utility).
 * Usage: node scripts/list-plugins.mjs [--all]
 *
 * By default shows only published plugins.
 * Use --all to include draft and disabled plugins.
 */

import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('❌ Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const args = process.argv.slice(2);
const showAll = args.includes('--all');

const supabase = createClient(supabaseUrl, supabaseServiceKey);

async function main() {
  console.log('🔍 Fetching plugins...');
  console.log('');

  let query = supabase
    .from('plugins')
    .select(`
      *,
      plugin_versions!inner(
        id,
        version,
        is_latest,
        published_at
      )
    `)
    .order('name', { ascending: true });

  if (!showAll) {
    query = query.eq('status', 'published');
  }

  const { data: plugins, error } = await query;

  if (error) {
    console.error('❌ Failed to fetch plugins:', error.message);
    process.exit(1);
  }

  if (!plugins || plugins.length === 0) {
    console.log('No plugins found.');
    return;
  }

  console.log(`Found ${plugins.length} plugin(s):\n`);

  for (const plugin of plugins) {
    const latestVersion = plugin.plugin_versions.find((v) => v.is_latest);
    const versionStr = latestVersion ? `v${latestVersion.version}` : '(no versions)';

    console.log(`${plugin.icon || '📦'} ${plugin.name}`);
    console.log(`   ID:          ${plugin.id}`);
    console.log(`   Status:      ${plugin.status}`);
    console.log(`   Version:     ${versionStr}`);
    console.log(`   Description: ${plugin.description.substring(0, 80)}${plugin.description.length > 80 ? '...' : ''}`);
    if (plugin.stripe_product_id) {
      console.log(`   Stripe:      ${plugin.stripe_product_id}`);
    }
    console.log('');
  }

  console.log(`Total: ${plugins.length}`);
}

main().catch((err) => {
  console.error('❌ Fatal error:', err);
  process.exit(1);
});
