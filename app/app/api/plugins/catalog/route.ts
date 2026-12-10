/**
 * Internal API: Plugin catalog (Lot0).
 * Platform admin only.
 *
 * GET /api/plugins/catalog - List all plugins (or only published for non-admins)
 */

import { apiJson, apiInternal } from '@/lib/api/responses';
import { createClient } from '@/lib/supabase/server';
import { isCurrentUserPlatformAdmin } from '@/lib/admin/require-platform-admin';

export async function GET() {
  try {
    const supabase = await createClient();
    const isAdmin = await isCurrentUserPlatformAdmin();

    let query = supabase.from('plugins').select(`
      *,
      plugin_versions!inner(
        id,
        version,
        manifest,
        compat_core,
        is_latest,
        published_at
      )
    `);

    // Non-admins only see published plugins
    if (!isAdmin) {
      query = query.eq('status', 'published');
    }

    const { data: plugins, error } = await query.order('name', {
      ascending: true,
    });

    if (error) {
      console.error('[plugins-api] Failed to fetch catalog:', error);
      return apiInternal('Failed to fetch plugin catalog');
    }

    // Group versions with plugins
    const catalog = plugins.map((plugin) => ({
      id: plugin.id,
      name: plugin.name,
      description: plugin.description,
      icon: plugin.icon,
      status: plugin.status,
      stripe_product_id: plugin.stripe_product_id,
      created_at: plugin.created_at,
      updated_at: plugin.updated_at,
      versions: plugin.plugin_versions.map((v: {
        id: string;
        version: string;
        is_latest: boolean;
        compat_core: string | null;
        published_at: string;
        manifest: unknown;
      }) => ({
        id: v.id,
        version: v.version,
        is_latest: v.is_latest,
        compat_core: v.compat_core,
        published_at: v.published_at,
        manifest: v.manifest,
      })),
    }));

    return apiJson(catalog);
  } catch (err) {
    console.error('[plugins-api] Unexpected error:', err);
    return apiInternal('Internal server error');
  }
}
