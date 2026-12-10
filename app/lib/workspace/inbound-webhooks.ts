import type { SupabaseClient } from "@supabase/supabase-js";

import { createServiceRoleClient } from "@/lib/supabase/service-role";
import {
  generateWebhookSecret,
  hashWebhookToken,
  webhookTokenDisplayPrefix,
} from "@/lib/workspace/webhook-crypto";
import type { InboundWebhookAction, WebhookFieldMapping } from "@/lib/workspace/webhook-types";

const TOKEN_PREFIX = "whk_";
const TOKEN_RANDOM_BYTES = 24;

export type InboundWebhookListItem = {
  id: string;
  name: string;
  tokenPrefix: string;
  targetSchemaId: string;
  targetSchemaName: string;
  targetSchemaLabel: string;
  action: InboundWebhookAction;
  matchFieldApiName: string | null;
  fieldMapping: WebhookFieldMapping;
  permissionProfileId: string;
  permissionProfileName: string;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
};

type InboundRow = {
  id: string;
  organization_id: string;
  name: string;
  token_hash: string;
  token_prefix: string;
  target_schema_id: string;
  action: InboundWebhookAction;
  match_field_api_name: string | null;
  field_mapping: WebhookFieldMapping | null;
  permission_profile_id: string;
  enabled: boolean;
  created_at: string;
  updated_at: string;
  custom_object_schemas?: { name: string } | { name: string }[] | null;
  permission_profiles?: { name: string } | { name: string }[] | null;
};

function joinName<T extends { name: string }>(
  join: T | T[] | null | undefined,
  fallback = "—",
): string {
  if (!join) return fallback;
  if (Array.isArray(join)) return join[0]?.name ?? fallback;
  return join.name;
}

function joinSchemaName(
  join: { name: string } | { name: string }[] | null | undefined,
): string {
  if (!join) return "—";
  if (Array.isArray(join)) return join[0]?.name ?? "—";
  return join.name;
}

function mapInboundListItem(row: InboundRow): InboundWebhookListItem {
  const schemaName = joinSchemaName(row.custom_object_schemas);
  return {
    id: row.id,
    name: row.name,
    tokenPrefix: `${row.token_prefix}…`,
    targetSchemaId: row.target_schema_id,
    targetSchemaName: schemaName,
    targetSchemaLabel: schemaName,
    action: row.action,
    matchFieldApiName: row.match_field_api_name,
    fieldMapping: row.field_mapping ?? {},
    permissionProfileId: row.permission_profile_id,
    permissionProfileName: joinName(row.permission_profiles),
    enabled: row.enabled,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function generateInboundWebhookToken(): string {
  return `${TOKEN_PREFIX}${generateWebhookSecret(TOKEN_RANDOM_BYTES)}`;
}

export async function listInboundWebhooksForOrg(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<{ ok: true; rows: InboundWebhookListItem[] } | { ok: false; error: string }> {
  const { data, error } = await supabase
    .from("workspace_inbound_webhooks")
    .select(
      "id, name, token_prefix, target_schema_id, action, match_field_api_name, field_mapping, permission_profile_id, enabled, created_at, updated_at, custom_object_schemas ( name ), permission_profiles ( name )",
    )
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("[inbound-webhooks] list", error);
    return { ok: false, error: error.message };
  }

  return {
    ok: true,
    rows: ((data ?? []) as InboundRow[]).map(mapInboundListItem),
  };
}

export type CreateInboundWebhookInput = {
  organizationId: string;
  name: string;
  targetSchemaId: string;
  action: InboundWebhookAction;
  matchFieldApiName?: string | null;
  fieldMapping: WebhookFieldMapping;
  permissionProfileId: string;
  enabled: boolean;
  createdBy: string;
};

export type CreateInboundWebhookResult =
  | { ok: true; id: string; token: string; tokenPrefix: string }
  | { ok: false; error: string };

export async function createInboundWebhook(
  input: CreateInboundWebhookInput,
): Promise<CreateInboundWebhookResult> {
  const trimmedName = input.name.trim();
  if (!trimmedName || trimmedName.length > 120) {
    return { ok: false, error: "Name must be 1–120 characters." };
  }

  if (
    (input.action === "update" || input.action === "upsert") &&
    !input.matchFieldApiName?.trim()
  ) {
    return { ok: false, error: "Match field is required for update and upsert." };
  }

  if (!Object.keys(input.fieldMapping).length) {
    return { ok: false, error: "Add at least one field mapping." };
  }

  const service = createServiceRoleClient();

  const { data: schema, error: schemaError } = await service
    .from("custom_object_schemas")
    .select("id")
    .eq("id", input.targetSchemaId)
    .eq("org_id", input.organizationId)
    .maybeSingle();

  if (schemaError) {
    console.error("[inbound-webhooks] create schema lookup", schemaError);
    return { ok: false, error: "Target object not found." };
  }

  if (!schema) {
    return { ok: false, error: "Target object not found." };
  }

  const { data: profile, error: profileError } = await service
    .from("permission_profiles")
    .select("id, organization_id")
    .eq("id", input.permissionProfileId)
    .maybeSingle();

  if (profileError || !profile) {
    return { ok: false, error: "Permission profile not found." };
  }

  const profileOrgId = profile.organization_id as string | null;
  if (profileOrgId !== null && profileOrgId !== input.organizationId) {
    return { ok: false, error: "Permission profile not found." };
  }

  const token = generateInboundWebhookToken();
  const tokenPrefix = webhookTokenDisplayPrefix(token);
  const tokenHash = hashWebhookToken(token);
  const now = new Date().toISOString();

  const { data, error } = await service
    .from("workspace_inbound_webhooks")
    .insert({
      organization_id: input.organizationId,
      name: trimmedName,
      token_hash: tokenHash,
      token_prefix: tokenPrefix,
      target_schema_id: input.targetSchemaId,
      action: input.action,
      match_field_api_name: input.matchFieldApiName?.trim() || null,
      field_mapping: input.fieldMapping,
      permission_profile_id: input.permissionProfileId,
      enabled: input.enabled,
      created_by: input.createdBy,
      created_at: now,
      updated_at: now,
    })
    .select("id")
    .single();

  if (error) {
    console.error("[inbound-webhooks] create", error);
    return { ok: false, error: error.message };
  }

  return {
    ok: true,
    id: data.id as string,
    token,
    tokenPrefix,
  };
}

export type UpdateInboundWebhookInput = {
  organizationId: string;
  webhookId: string;
  name: string;
  targetSchemaId: string;
  action: InboundWebhookAction;
  matchFieldApiName?: string | null;
  fieldMapping: WebhookFieldMapping;
  permissionProfileId: string;
  enabled: boolean;
};

export async function updateInboundWebhook(
  supabase: SupabaseClient,
  input: UpdateInboundWebhookInput,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const trimmedName = input.name.trim();
  if (!trimmedName || trimmedName.length > 120) {
    return { ok: false, error: "Name must be 1–120 characters." };
  }

  if (
    (input.action === "update" || input.action === "upsert") &&
    !input.matchFieldApiName?.trim()
  ) {
    return { ok: false, error: "Match field is required for update and upsert." };
  }

  if (!Object.keys(input.fieldMapping).length) {
    return { ok: false, error: "Add at least one field mapping." };
  }

  const { error } = await supabase
    .from("workspace_inbound_webhooks")
    .update({
      name: trimmedName,
      target_schema_id: input.targetSchemaId,
      action: input.action,
      match_field_api_name: input.matchFieldApiName?.trim() || null,
      field_mapping: input.fieldMapping,
      permission_profile_id: input.permissionProfileId,
      enabled: input.enabled,
      updated_at: new Date().toISOString(),
    })
    .eq("id", input.webhookId)
    .eq("organization_id", input.organizationId);

  if (error) {
    console.error("[inbound-webhooks] update", error);
    return { ok: false, error: error.message };
  }

  return { ok: true };
}

export async function deleteInboundWebhook(
  supabase: SupabaseClient,
  organizationId: string,
  webhookId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { error } = await supabase
    .from("workspace_inbound_webhooks")
    .delete()
    .eq("id", webhookId)
    .eq("organization_id", organizationId);

  if (error) {
    console.error("[inbound-webhooks] delete", error);
    return { ok: false, error: error.message };
  }

  return { ok: true };
}

export type ValidatedInboundWebhook = {
  id: string;
  organizationId: string;
  name: string;
  targetSchemaId: string;
  action: InboundWebhookAction;
  matchFieldApiName: string | null;
  fieldMapping: WebhookFieldMapping;
  permissionProfileId: string;
};

export async function validateInboundWebhookToken(
  webhookId: string,
  token: string,
): Promise<ValidatedInboundWebhook | null> {
  if (!token.startsWith(TOKEN_PREFIX) || token.length < 16) {
    return null;
  }

  const tokenPrefix = webhookTokenDisplayPrefix(token);
  const tokenHash = hashWebhookToken(token);
  const service = createServiceRoleClient();

  const { data, error } = await service
    .from("workspace_inbound_webhooks")
    .select(
      "id, organization_id, name, token_hash, target_schema_id, action, match_field_api_name, field_mapping, permission_profile_id, enabled",
    )
    .eq("id", webhookId)
    .eq("token_prefix", tokenPrefix)
    .eq("enabled", true)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  if (data.token_hash !== tokenHash) {
    return null;
  }

  return {
    id: data.id as string,
    organizationId: data.organization_id as string,
    name: data.name as string,
    targetSchemaId: data.target_schema_id as string,
    action: data.action as InboundWebhookAction,
    matchFieldApiName: data.match_field_api_name as string | null,
    fieldMapping: (data.field_mapping as WebhookFieldMapping) ?? {},
    permissionProfileId: data.permission_profile_id as string,
  };
}

export type { InboundRow };
