/**
 * Internal API: Workspace plugins (Lot0).
 * Workspace member can view their workspace plugins.
 * Access control enforced by RLS on workspace_plugins table.
 *
 * GET /api/plugins/workspace?workspace_id=<uuid> - List workspace plugins
 */

import { NextRequest } from 'next/server';
import { apiJson, apiBadRequest, apiInternal } from '@/lib/api/responses';
import { getWorkspacePlugins } from '@/lib/plugins/workspace-plugin-entitlement';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const workspaceId = searchParams.get('workspace_id');

    if (!workspaceId) {
      return apiBadRequest('Missing workspace_id parameter');
    }

    // RLS on workspace_plugins table checks is_workspace_member(workspace_id)
    // If user is not a member, query returns empty array
    const plugins = await getWorkspacePlugins(workspaceId);

    return apiJson(plugins);
  } catch (err) {
    console.error('[plugins-api] Unexpected error:', err);
    return apiInternal('Internal server error');
  }
}
