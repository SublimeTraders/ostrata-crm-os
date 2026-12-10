import type { SupabaseClient } from "@supabase/supabase-js";

import type { AppLocale } from "@/i18n/config";
import { pilotPermissionDeniedView } from "@/lib/ai/pilot-ui-messages";
import { getMemberPermissionCapabilities } from "@/lib/workspace/member-permissions";
import { canViewSchema } from "@/lib/workspace/permission-resolution";
import {
  isMemberAssignmentFieldApiName,
  isUsersSchema,
} from "@/lib/workspace/users-schema";

const USERS_TARGET_TTL_MS = 60_000;
const usersTargetCache = new Map<string, { isUsers: boolean; at: number }>();

/** Cached (60s): is the lookup target the Users virtual object? */
export async function targetIsUsersLookup(
  supabase: SupabaseClient,
  organizationId: string,
  targetSchemaId: string,
): Promise<boolean> {
  const key = `${organizationId}:${targetSchemaId}`;
  const cached = usersTargetCache.get(key);
  if (cached && Date.now() - cached.at < USERS_TARGET_TTL_MS) {
    return cached.isUsers;
  }

  const { data } = await supabase
    .from("custom_object_schemas")
    .select("name, api_name")
    .eq("id", targetSchemaId)
    .eq("org_id", organizationId)
    .maybeSingle();
  const isUsers = data
    ? isUsersSchema({
        name: typeof data.name === "string" ? data.name : null,
        apiName: typeof data.api_name === "string" ? data.api_name : null,
      })
    : false;
  usersTargetCache.set(key, { isUsers, at: Date.now() });
  return isUsers;
}

/**
 * View-permission gate for lookup search endpoints.
 *
 * Owner / Assignee fields and the hidden Users virtual object resolve from
 * organization members, so picking a user never requires object view
 * permission. Every other target requires `canViewSchema`, otherwise any
 * member could enumerate records of arbitrary objects via lookup search.
 *
 * Returns an error message when denied, `null` when allowed. Callers can run
 * this in parallel with the search itself (results must only be returned to
 * the client when this resolves to `null`).
 */
export async function assertCanViewLookupTarget(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    userId: string;
    targetSchemaId: string;
    fieldApiName?: string;
    locale?: AppLocale;
  },
): Promise<string | null> {
  // Owner / Assignee lookups always search members, never CRM records.
  if (isMemberAssignmentFieldApiName(input.fieldApiName)) {
    return null;
  }

  const [usersLookup, capabilities] = await Promise.all([
    targetIsUsersLookup(supabase, input.organizationId, input.targetSchemaId),
    getMemberPermissionCapabilities(supabase, input.organizationId, input.userId),
  ]);

  if (usersLookup) {
    return null;
  }

  return canViewSchema(capabilities, input.targetSchemaId)
    ? null
    : pilotPermissionDeniedView(input.locale ?? "en");
}
