import { createServiceRoleClient } from "@/lib/supabase/service-role";
import {
  parsePermissionCapabilities,
} from "@/lib/workspace/permission-profiles";
import { memberHasProSeat } from "@/lib/billing/plan-entitlements";
import { validateApiKeySecret } from "@/lib/workspace/workspace-api-keys";
import { resolveWorkspaceActorUserId } from "@/lib/workspace/workspace-actor";

import type { PermissionCapabilities } from "@/lib/workspace/permission-profiles";

export type ApiAuthContext = {
  orgId: string;
  keyId: string;
  profileId: string;
  keyName: string;
  actorUserId: string | null;
  capabilities: PermissionCapabilities;
};

export function parseBearerToken(request: Request): string | null {
  const header = request.headers.get("authorization")?.trim();
  if (!header) {
    return null;
  }

  const match = /^Bearer\s+(.+)$/i.exec(header);
  return match?.[1]?.trim() ?? null;
}

export async function authenticateApiKeyRequest(
  request: Request,
): Promise<ApiAuthContext | null> {
  const token = parseBearerToken(request);
  if (!token) {
    return null;
  }

  const validated = await validateApiKeySecret(token);
  if (!validated) {
    return null;
  }

  const service = createServiceRoleClient();

  let actorUserId = validated.createdBy;
  if (!actorUserId) {
    actorUserId = await resolveWorkspaceActorUserId(service, validated.organizationId);
  }

  // REST API requires a paid/platform (pro) seat for the key owner.
  if (actorUserId) {
    const hasProSeat = await memberHasProSeat(
      service,
      validated.organizationId,
      actorUserId,
    );
    if (!hasProSeat) {
      return null;
    }
  } else {
    return null;
  }

  const { data: profile, error } = await service
    .from("permission_profiles")
    .select("permissions")
    .eq("id", validated.permissionProfileId)
    .maybeSingle();

  if (error || !profile) {
    console.error("[api-auth] profile load", error);
    return null;
  }

  const capabilities = parsePermissionCapabilities(profile.permissions);

  return {
    orgId: validated.organizationId,
    keyId: validated.keyId,
    profileId: validated.permissionProfileId,
    keyName: validated.keyName,
    actorUserId,
    capabilities,
  };
}
