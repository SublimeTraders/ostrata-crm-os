import { parsePermissionCapabilities } from "@/lib/workspace/permission-profiles";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { memberHasProSeat } from "@/lib/billing/plan-entitlements";

import { parseBearerToken } from "@/lib/mcp/authenticate-mcp-key";
import type { McpAuthContext } from "@/lib/mcp/context";
import { validateMcpOAuthAccessToken } from "@/lib/mcp/oauth/access-token";
import {
  isMcpKeySecret,
  isRestApiKeySecret,
  validateMcpKeySecret,
} from "@/lib/mcp/member-connections";

async function buildMcpAuthFromConnection(input: {
  connectionId: string;
  organizationId: string;
  userId: string;
  connectionName: string;
}): Promise<McpAuthContext | null> {
  const service = createServiceRoleClient();

  const hasProSeat = await memberHasProSeat(
    service,
    input.organizationId,
    input.userId,
  );
  if (!hasProSeat) {
    return null;
  }

  const { data: membership, error: membershipError } = await service
    .from("organization_members")
    .select("permission_profile_id")
    .eq("organization_id", input.organizationId)
    .eq("user_id", input.userId)
    .maybeSingle();

  if (membershipError || !membership?.permission_profile_id) {
    console.error("[mcp-auth] membership load", membershipError);
    return null;
  }

  const profileId = membership.permission_profile_id as string;

  const { data: profile, error: profileError } = await service
    .from("permission_profiles")
    .select("permissions")
    .eq("id", profileId)
    .maybeSingle();

  if (profileError || !profile) {
    console.error("[mcp-auth] profile load", profileError);
    return null;
  }

  const capabilities = parsePermissionCapabilities(profile.permissions);

  return {
    orgId: input.organizationId,
    userId: input.userId,
    connectionId: input.connectionId,
    profileId,
    connectionName: input.connectionName,
    capabilities,
  };
}

export async function authenticateMcpRequest(
  request: Request,
): Promise<McpAuthContext | null> {
  const token = parseBearerToken(request);
  if (!token) {
    return null;
  }

  if (isRestApiKeySecret(token)) {
    return null;
  }

  if (isMcpKeySecret(token)) {
    const validated = await validateMcpKeySecret(token);
    if (!validated) {
      return null;
    }
    return buildMcpAuthFromConnection(validated);
  }

  const oauthValidated = await validateMcpOAuthAccessToken(token);
  if (!oauthValidated) {
    return null;
  }

  return buildMcpAuthFromConnection(oauthValidated);
}
