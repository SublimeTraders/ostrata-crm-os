import type { SupabaseClient } from "@supabase/supabase-js";

import {
  lookupDisplayKey,
  lookupSchemaIdKey,
} from "@/lib/operations/record-display";
import { tryCreateServiceRoleClient } from "@/lib/supabase/try-service-role-client";
import {
  ASSIGNEE_FIELD_API_NAME,
  findUsersSchemaId,
  OWNER_FIELD_API_NAME,
} from "@/lib/workspace/users-schema";

function displayNameFromMemberRow(row: {
  first_name: string | null;
  last_name: string | null;
  username: string | null;
}): string {
  const full = [row.first_name, row.last_name].filter(Boolean).join(" ").trim();
  if (full) return full;
  if (row.username?.trim()) return row.username.trim();
  return "User";
}

/**
 * Resolve a workspace member display name for user-lookup custom_data keys.
 */
export async function resolveWorkspaceUserDisplayName(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
): Promise<string> {
  const { data } = await supabase
    .from("organization_members")
    .select("first_name, last_name, username")
    .eq("organization_id", organizationId)
    .eq("user_id", userId)
    .maybeSingle();

  if (!data) {
    return "User";
  }
  return displayNameFromMemberRow(data);
}

export async function resolveWorkspaceOwnerUserId(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<string | null> {
  const { data } = await supabase
    .from("organization_members")
    .select("user_id")
    .eq("organization_id", organizationId)
    .eq("role", "owner")
    .limit(1)
    .maybeSingle();
  return (data?.user_id as string | undefined) ?? null;
}

export function applyUserLookupValues(
  customData: Record<string, unknown>,
  fieldApiName: string,
  userId: string,
  displayName: string,
  usersSchemaId: string,
): Record<string, unknown> {
  return {
    ...customData,
    [fieldApiName]: userId,
    [lookupDisplayKey(fieldApiName)]: displayName,
    [lookupSchemaIdKey(fieldApiName)]: usersSchemaId,
  };
}

/**
 * Seed Owner (and Task Assignee) on records missing those user lookups.
 * Idempotent — safe to run on schema ensure.
 */
export async function backfillRecordOwnersAndAssignees(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<{ ok: true; updated: number } | { ok: false; error: string }> {
  const { data: schemas, error: schemaError } = await supabase
    .from("custom_object_schemas")
    .select("id, name, api_name")
    .eq("org_id", organizationId);

  if (schemaError) {
    return { ok: false, error: schemaError.message };
  }

  const schemaList = (schemas ?? []).map((row) => ({
    id: row.id as string,
    name: row.name as string,
    apiName: typeof row.api_name === "string" ? row.api_name : undefined,
  }));
  const usersSchemaId = findUsersSchemaId(schemaList);
  if (!usersSchemaId) {
    return { ok: true, updated: 0 };
  }

  const fallbackOwnerId = await resolveWorkspaceOwnerUserId(supabase, organizationId);
  const displayCache = new Map<string, string>();

  async function displayFor(userId: string): Promise<string> {
    const cached = displayCache.get(userId);
    if (cached) return cached;
    const name = await resolveWorkspaceUserDisplayName(supabase, organizationId, userId);
    displayCache.set(userId, name);
    return name;
  }

  const { data: records, error: recordsError } = await supabase
    .from("custom_records")
    .select("id, schema_id, created_by, custom_data, name")
    .eq("org_id", organizationId)
    .is("deleted_at", null);

  if (recordsError) {
    return { ok: false, error: recordsError.message };
  }

  const tasksSchemaIds = new Set(
    schemaList
      .filter((schema) => schema.apiName === "tasks" || schema.name === "Tasks")
      .map((schema) => schema.id),
  );

  let updated = 0;

  for (const row of records ?? []) {
    if (row.schema_id === usersSchemaId) {
      continue;
    }

    const customData =
      row.custom_data && typeof row.custom_data === "object" && !Array.isArray(row.custom_data)
        ? { ...(row.custom_data as Record<string, unknown>) }
        : {};

    let changed = false;
    const createdBy = typeof row.created_by === "string" ? row.created_by : null;
    const ownerCandidate = createdBy ?? fallbackOwnerId;

    if (ownerCandidate && !String(customData[OWNER_FIELD_API_NAME] ?? "").trim()) {
      const display = await displayFor(ownerCandidate);
      Object.assign(
        customData,
        applyUserLookupValues(
          customData,
          OWNER_FIELD_API_NAME,
          ownerCandidate,
          display,
          usersSchemaId,
        ),
      );
      changed = true;
    }

    if (tasksSchemaIds.has(row.schema_id as string)) {
      if (ownerCandidate && !String(customData[ASSIGNEE_FIELD_API_NAME] ?? "").trim()) {
        const display = await displayFor(ownerCandidate);
        Object.assign(
          customData,
          applyUserLookupValues(
            customData,
            ASSIGNEE_FIELD_API_NAME,
            ownerCandidate,
            display,
            usersSchemaId,
          ),
        );
        changed = true;
      }

      const dueRaw = customData.due_date;
      if (typeof dueRaw === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dueRaw.trim())) {
        customData.due_date = `${dueRaw.trim()}T09:00:00.000Z`;
        changed = true;
      }
    }

    if (!changed) {
      continue;
    }

    const { error: updateError } = await supabase
      .from("custom_records")
      .update({ custom_data: customData })
      .eq("id", row.id)
      .eq("org_id", organizationId);

    if (updateError) {
      console.error("[backfill-record-owners] update", updateError);
      continue;
    }
    updated += 1;
  }

  return { ok: true, updated };
}

export async function searchWorkspaceUserLookupOptions(
  organizationId: string,
  query?: string,
  limit = 1000,
  offset = 0,
): Promise<{ id: string; name: string }[]> {
  const serviceResult = tryCreateServiceRoleClient();
  if (!serviceResult.ok) {
    return [];
  }

  const capped = Math.min(Math.max(limit, 1), 5000);
  const start = Math.max(0, offset);
  const trimmed = query?.trim().toLowerCase() ?? "";

  const { data, error } = await serviceResult.client
    .from("organization_members")
    .select("user_id, first_name, last_name, username")
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: true })
    .limit(trimmed ? 5000 : start + capped + 1);

  if (error) {
    console.error("[user-lookup] member options", error);
    return [];
  }

  const rows = (data ?? []).map((row) => ({
    id: row.user_id as string,
    name: displayNameFromMemberRow(row),
    username: typeof row.username === "string" ? row.username : "",
  }));

  const filtered = trimmed
    ? rows.filter((row) => `${row.name} ${row.username}`.toLowerCase().includes(trimmed))
    : rows;

  return filtered.slice(start, start + capped).map((row) => ({ id: row.id, name: row.name }));
}

export async function assertWorkspaceMemberUserId(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
): Promise<boolean> {
  const { data } = await supabase
    .from("organization_members")
    .select("user_id")
    .eq("organization_id", organizationId)
    .eq("user_id", userId)
    .maybeSingle();
  return Boolean(data?.user_id);
}
