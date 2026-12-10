import type { SupabaseClient } from "@supabase/supabase-js";

import { getUserGoogleCalendarConnectionStatus } from "@/lib/integrations/google/user-calendar-connection";
import { getWorkspaceGoogleConnectionStatus } from "@/lib/integrations/google/workspace-google-connection";
import { getWorkspaceRegistrySettings } from "@/lib/integrations/registry/workspace-settings";
import { getOrganizationTelegramSettings } from "@/lib/integrations/telegram/organization-telegram-settings";
import { getUserTelegramLinkForUser } from "@/lib/integrations/telegram/user-telegram-link";
import { listMemberMcpConnectionsForUser } from "@/lib/mcp/member-connections";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { toApiName } from "@/lib/workspace/api-name";
import { isStandardSchemaApiName } from "@/lib/workspace/schema-label-locale";
import { DEFAULT_PILOT_NAME } from "@/lib/workspace/workspace-branding";

import {
  emptyLiveFacts,
  type SetupGuideLiveFacts,
  type SetupGuideTrack,
} from "./steps";

export type MemberSetupProgressRow = {
  organizationId: string;
  userId: string;
  introSeenAt: string | null;
  adminIntroSeenAt: string | null;
  memberIntroSeenAt: string | null;
  markedStepIds: string[];
  activeTrack: SetupGuideTrack | null;
  activeStepId: string | null;
  tourActive: boolean;
};

export type SetupGuideSnapshot = {
  progress: MemberSetupProgressRow | null;
  liveFacts: SetupGuideLiveFacts;
  organizationId: string;
  userId: string;
  isWorkspaceAdmin: boolean;
};

type ProgressDbRow = {
  organization_id: string;
  user_id: string;
  intro_seen_at: string | null;
  admin_intro_seen_at: string | null;
  member_intro_seen_at: string | null;
  marked_step_ids: string[] | null;
  active_track: string | null;
  active_step_id: string | null;
  tour_active: boolean | null;
};

function mapProgressRow(row: ProgressDbRow): MemberSetupProgressRow {
  const track =
    row.active_track === "admin" || row.active_track === "member"
      ? row.active_track
      : null;
  return {
    organizationId: row.organization_id,
    userId: row.user_id,
    introSeenAt: row.intro_seen_at,
    adminIntroSeenAt: row.admin_intro_seen_at,
    memberIntroSeenAt: row.member_intro_seen_at,
    markedStepIds: Array.isArray(row.marked_step_ids) ? row.marked_step_ids : [],
    activeTrack: track,
    activeStepId: row.active_step_id,
    tourActive: Boolean(row.tour_active),
  };
}

export async function loadMemberSetupProgress(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
): Promise<MemberSetupProgressRow | null> {
  const { data, error } = await supabase
    .from("member_setup_progress")
    .select(
      "organization_id, user_id, intro_seen_at, admin_intro_seen_at, member_intro_seen_at, marked_step_ids, active_track, active_step_id, tour_active",
    )
    .eq("organization_id", organizationId)
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    // Table missing / schema lag — treat as no progress.
    if (error.code === "PGRST205" || error.code === "42P01") {
      return null;
    }
    console.error("[setup-guide] load progress", error);
    return null;
  }

  if (!data) {
    return null;
  }

  return mapProgressRow(data as ProgressDbRow);
}

export async function loadSetupGuideLiveFacts(input: {
  organizationId: string;
  userId: string;
}): Promise<SetupGuideLiveFacts> {
  const facts = emptyLiveFacts();
  const service = createServiceRoleClient();

  const [
    orgResult,
    driveStatus,
    telegramSettings,
    registrySettings,
    calendarStatus,
    telegramLink,
    mcpList,
    aiPrefs,
    schemaRows,
    profileRows,
  ] = await Promise.all([
    service
      .from("organizations")
      .select("pilot_name, workspace_ai_instructions")
      .eq("id", input.organizationId)
      .maybeSingle(),
    getWorkspaceGoogleConnectionStatus(input.organizationId),
    getOrganizationTelegramSettings(input.organizationId),
    getWorkspaceRegistrySettings(input.organizationId),
    getUserGoogleCalendarConnectionStatus(input.organizationId, input.userId),
    getUserTelegramLinkForUser(input.organizationId, input.userId),
    listMemberMcpConnectionsForUser(service, input.organizationId, input.userId),
    service
      .from("member_ai_preferences")
      .select("job_role, address_as, tone, extra_context")
      .eq("organization_id", input.organizationId)
      .eq("user_id", input.userId)
      .maybeSingle(),
    service
      .from("custom_object_schemas")
      .select("api_name, name, schema_definition")
      .eq("org_id", input.organizationId),
    service
      .from("permission_profiles")
      .select("id, is_system")
      .eq("organization_id", input.organizationId),
  ]);

  const pilotName = (orgResult.data?.pilot_name as string | null | undefined)?.trim() ?? "";
  facts.pilotNameSet = pilotName.length > 0 && pilotName !== DEFAULT_PILOT_NAME;

  const instructions =
    (orgResult.data?.workspace_ai_instructions as string | null | undefined)?.trim() ?? "";
  facts.workspaceAiSet = instructions.length > 0;

  facts.driveConnected =
    driveStatus.status === "connected" || driveStatus.status === "error";
  facts.telegramWorkspaceEnabled = telegramSettings.enabled;
  facts.registryEnabled = registrySettings.enabled;

  if (!schemaRows.error && Array.isArray(schemaRows.data)) {
    facts.hasCustomObject = schemaRows.data.some((row) => {
      const api =
        (typeof row.api_name === "string" && row.api_name.trim()) ||
        (typeof row.name === "string" ? toApiName(row.name) : "");
      return api.length > 0 && !isStandardSchemaApiName(api);
    });

    facts.hasCustomField = schemaRows.data.some((row) => {
      const def = row.schema_definition;
      const fields = Array.isArray(def)
        ? def
        : def && typeof def === "object" && Array.isArray((def as { fields?: unknown }).fields)
          ? (def as { fields: unknown[] }).fields
          : [];
      return fields.some((field) => {
        if (!field || typeof field !== "object") return false;
        const createdBy = (field as { createdBy?: unknown; created_by?: unknown }).createdBy
          ?? (field as { created_by?: unknown }).created_by;
        return typeof createdBy === "string" && createdBy !== "system" && createdBy.trim().length > 0;
      });
    });
  }

  if (!profileRows.error && Array.isArray(profileRows.data)) {
    facts.hasCustomPermissionProfile = profileRows.data.some((row) => row.is_system !== true);
  }

  facts.calendarConnected =
    calendarStatus.status === "connected" || calendarStatus.status === "error";

  facts.telegramPersonalLinked = telegramLink != null;

  if (mcpList.ok) {
    facts.mcpConnected = mcpList.rows.some((row) => !row.revokedAt);
  }

  const prefs = aiPrefs.data;
  if (prefs) {
    const hasAny = [prefs.job_role, prefs.address_as, prefs.tone, prefs.extra_context].some(
      (value) => typeof value === "string" && value.trim().length > 0,
    );
    facts.personalAiSet = hasAny;
  }

  return facts;
}

export async function loadSetupGuideSnapshot(input: {
  supabase: SupabaseClient;
  organizationId: string;
  userId: string;
  isWorkspaceAdmin: boolean;
}): Promise<SetupGuideSnapshot> {
  const [progress, liveFacts] = await Promise.all([
    loadMemberSetupProgress(input.supabase, input.organizationId, input.userId),
    loadSetupGuideLiveFacts({
      organizationId: input.organizationId,
      userId: input.userId,
    }),
  ]);

  return {
    progress,
    liveFacts,
    organizationId: input.organizationId,
    userId: input.userId,
    isWorkspaceAdmin: input.isWorkspaceAdmin,
  };
}

export type UpsertSetupProgressPatch = {
  introSeenAt?: string | null;
  adminIntroSeenAt?: string | null;
  memberIntroSeenAt?: string | null;
  markedStepIds?: string[];
  activeTrack?: SetupGuideTrack | null;
  activeStepId?: string | null;
  tourActive?: boolean;
};

export async function upsertMemberSetupProgress(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
  patch: UpsertSetupProgressPatch,
): Promise<MemberSetupProgressRow | null> {
  const now = new Date().toISOString();
  const existing = await loadMemberSetupProgress(supabase, organizationId, userId);

  const next = {
    organization_id: organizationId,
    user_id: userId,
    intro_seen_at:
      patch.introSeenAt !== undefined
        ? patch.introSeenAt
        : (existing?.introSeenAt ?? null),
    admin_intro_seen_at:
      patch.adminIntroSeenAt !== undefined
        ? patch.adminIntroSeenAt
        : (existing?.adminIntroSeenAt ?? null),
    member_intro_seen_at:
      patch.memberIntroSeenAt !== undefined
        ? patch.memberIntroSeenAt
        : (existing?.memberIntroSeenAt ?? null),
    marked_step_ids:
      patch.markedStepIds !== undefined
        ? patch.markedStepIds
        : (existing?.markedStepIds ?? []),
    active_track:
      patch.activeTrack !== undefined
        ? patch.activeTrack
        : (existing?.activeTrack ?? null),
    active_step_id:
      patch.activeStepId !== undefined
        ? patch.activeStepId
        : (existing?.activeStepId ?? null),
    tour_active:
      patch.tourActive !== undefined
        ? patch.tourActive
        : (existing?.tourActive ?? false),
    updated_at: now,
  };

  const { data, error } = await supabase
    .from("member_setup_progress")
    .upsert(next, { onConflict: "organization_id,user_id" })
    .select(
      "organization_id, user_id, intro_seen_at, admin_intro_seen_at, member_intro_seen_at, marked_step_ids, active_track, active_step_id, tour_active",
    )
    .single();

  if (error) {
    console.error("[setup-guide] upsert progress", error);
    return null;
  }

  return mapProgressRow(data as ProgressDbRow);
}
