import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { generateWebhookSecret, webhookTokenDisplayPrefix } from "@/lib/workspace/webhook-crypto";
import type {
  WebhookAuthMode,
  WebhookFieldMapping,
  WebhookRecordEvent,
} from "@/lib/workspace/webhook-types";
import { DEFAULT_WEBHOOK_HEADER_NAME } from "@/lib/workspace/webhook-types";
import { validateOutboundWebhookUrl } from "@/lib/workspace/webhook-url-validator";

export type OutboundWebhookListItem = {
  id: string;
  name: string;
  url: string;
  schemaIds: string[];
  events: WebhookRecordEvent[];
  includeImportEvents: boolean;
  enabled: boolean;
  authMode: WebhookAuthMode;
  authHeaderName: string;
  createdAt: string;
  updatedAt: string;
};

export type OutboundWebhookDetail = OutboundWebhookListItem & {
  hasAuthHeaderValue: boolean;
  hasBasicPassword: boolean;
  hasSigningSecret: boolean;
};

type OutboundRow = {
  id: string;
  organization_id: string;
  name: string;
  url: string;
  schema_ids: string[] | null;
  events: string[] | null;
  include_import_events: boolean;
  enabled: boolean;
  auth_mode: WebhookAuthMode;
  auth_header_name: string;
  auth_header_value: string | null;
  auth_basic_username: string | null;
  auth_basic_password: string | null;
  signing_secret: string | null;
  created_at: string;
  updated_at: string;
};

function mapOutboundListItem(row: OutboundRow): OutboundWebhookListItem {
  return {
    id: row.id,
    name: row.name,
    url: row.url,
    schemaIds: row.schema_ids ?? [],
    events: (row.events ?? []) as WebhookRecordEvent[],
    includeImportEvents: row.include_import_events,
    enabled: row.enabled,
    authMode: row.auth_mode,
    authHeaderName: row.auth_header_name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listOutboundWebhooksForOrg(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<{ ok: true; rows: OutboundWebhookListItem[] } | { ok: false; error: string }> {
  const { data, error } = await supabase
    .from("workspace_outbound_webhooks")
    .select(
      "id, name, url, schema_ids, events, include_import_events, enabled, auth_mode, auth_header_name, created_at, updated_at",
    )
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("[outbound-webhooks] list", error);
    return { ok: false, error: error.message };
  }

  return {
    ok: true,
    rows: ((data ?? []) as OutboundRow[]).map(mapOutboundListItem),
  };
}

export async function getOutboundWebhookById(
  supabase: SupabaseClient,
  organizationId: string,
  webhookId: string,
): Promise<{ ok: true; row: OutboundWebhookDetail } | { ok: false; error: string }> {
  const { data, error } = await supabase
    .from("workspace_outbound_webhooks")
    .select("*")
    .eq("id", webhookId)
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (error) {
    console.error("[outbound-webhooks] get", error);
    return { ok: false, error: error.message };
  }

  if (!data) {
    return { ok: false, error: "Webhook not found." };
  }

  const row = data as OutboundRow;
  return {
    ok: true,
    row: {
      ...mapOutboundListItem(row),
      hasAuthHeaderValue: Boolean(row.auth_header_value),
      hasBasicPassword: Boolean(row.auth_basic_password),
      hasSigningSecret: Boolean(row.signing_secret),
    },
  };
}

export type CreateOutboundWebhookInput = {
  organizationId: string;
  name: string;
  url: string;
  schemaIds: string[];
  events: WebhookRecordEvent[];
  includeImportEvents: boolean;
  enabled: boolean;
  authMode: WebhookAuthMode;
  authHeaderName?: string;
  createdBy: string;
};

export type CreateOutboundWebhookResult =
  | {
      ok: true;
      id: string;
      revealedSecret?: string;
      revealedBasicPassword?: string;
      authHeaderName?: string;
      authBasicUsername?: string;
    }
  | { ok: false; error: string };

export type OutboundWebhookCredentials = {
  revealedSecret?: string;
  revealedBasicPassword?: string;
  authBasicUsername?: string;
  authPatch: Record<string, unknown>;
};

function buildOutboundAuthCredentials(authMode: WebhookAuthMode): OutboundWebhookCredentials {
  const authPatch: Record<string, unknown> = {
    auth_header_value: null,
    auth_basic_username: null,
    auth_basic_password: null,
    signing_secret: null,
  };

  if (authMode === "header") {
    const revealedSecret = generateWebhookSecret();
    authPatch.auth_header_value = revealedSecret;
    return { revealedSecret, authPatch };
  }

  if (authMode === "basic") {
    const authBasicUsername = `wh_${webhookTokenDisplayPrefix(generateWebhookSecret(8), 8)}`;
    const revealedBasicPassword = generateWebhookSecret();
    authPatch.auth_basic_username = authBasicUsername;
    authPatch.auth_basic_password = revealedBasicPassword;
    return { revealedBasicPassword, authBasicUsername, authPatch };
  }

  const revealedSecret = generateWebhookSecret();
  authPatch.signing_secret = revealedSecret;
  return { revealedSecret, authPatch };
}

export async function createOutboundWebhook(
  input: CreateOutboundWebhookInput,
): Promise<CreateOutboundWebhookResult> {
  const trimmedName = input.name.trim();
  if (!trimmedName || trimmedName.length > 120) {
    return { ok: false, error: "Name must be 1–120 characters." };
  }

  const urlCheck = validateOutboundWebhookUrl(input.url);
  if (!urlCheck.ok) {
    return { ok: false, error: urlCheck.error };
  }

  if (!input.schemaIds.length) {
    return { ok: false, error: "Select at least one object." };
  }

  if (!input.events.length) {
    return { ok: false, error: "Select at least one event." };
  }

  const now = new Date().toISOString();
  const authHeaderName = (input.authHeaderName?.trim() || DEFAULT_WEBHOOK_HEADER_NAME).slice(
    0,
    120,
  );

  const credentials = buildOutboundAuthCredentials(input.authMode);
  const insertRow: Record<string, unknown> = {
    organization_id: input.organizationId,
    name: trimmedName,
    url: urlCheck.url.toString(),
    schema_ids: input.schemaIds,
    events: input.events,
    include_import_events: input.includeImportEvents,
    enabled: input.enabled,
    auth_mode: input.authMode,
    auth_header_name: authHeaderName,
    created_by: input.createdBy,
    created_at: now,
    updated_at: now,
    ...credentials.authPatch,
  };

  const service = createServiceRoleClient();
  const { data, error } = await service
    .from("workspace_outbound_webhooks")
    .insert(insertRow)
    .select("id")
    .single();

  if (error) {
    console.error("[outbound-webhooks] create", error);
    return { ok: false, error: error.message };
  }

  return {
    ok: true,
    id: data.id as string,
    revealedSecret: credentials.revealedSecret,
    revealedBasicPassword: credentials.revealedBasicPassword,
    authHeaderName,
    authBasicUsername: credentials.authBasicUsername,
  };
}

export type UpdateOutboundWebhookInput = {
  organizationId: string;
  webhookId: string;
  name: string;
  url: string;
  schemaIds: string[];
  events: WebhookRecordEvent[];
  includeImportEvents: boolean;
  enabled: boolean;
  authMode: WebhookAuthMode;
  authHeaderName?: string;
};

export type UpdateOutboundWebhookResult =
  | {
      ok: true;
      credentialsRotated: boolean;
      revealedSecret?: string;
      revealedBasicPassword?: string;
      authHeaderName?: string;
      authBasicUsername?: string;
    }
  | { ok: false; error: string };

export async function updateOutboundWebhook(
  supabase: SupabaseClient,
  input: UpdateOutboundWebhookInput,
): Promise<UpdateOutboundWebhookResult> {
  const trimmedName = input.name.trim();
  if (!trimmedName || trimmedName.length > 120) {
    return { ok: false, error: "Name must be 1–120 characters." };
  }

  const urlCheck = validateOutboundWebhookUrl(input.url);
  if (!urlCheck.ok) {
    return { ok: false, error: urlCheck.error };
  }

  if (!input.schemaIds.length || !input.events.length) {
    return { ok: false, error: "Select at least one object and event." };
  }

  const { data: current, error: currentError } = await supabase
    .from("workspace_outbound_webhooks")
    .select("auth_mode")
    .eq("id", input.webhookId)
    .eq("organization_id", input.organizationId)
    .maybeSingle();

  if (currentError) {
    console.error("[outbound-webhooks] update load", currentError);
    return { ok: false, error: currentError.message };
  }

  if (!current) {
    return { ok: false, error: "Webhook not found." };
  }

  const authHeaderName = (input.authHeaderName?.trim() || DEFAULT_WEBHOOK_HEADER_NAME).slice(0, 120);
  const authModeChanged = (current.auth_mode as WebhookAuthMode) !== input.authMode;
  const credentials = authModeChanged ? buildOutboundAuthCredentials(input.authMode) : null;

  const updateRow: Record<string, unknown> = {
    name: trimmedName,
    url: urlCheck.url.toString(),
    schema_ids: input.schemaIds,
    events: input.events,
    include_import_events: input.includeImportEvents,
    enabled: input.enabled,
    auth_mode: input.authMode,
    auth_header_name: authHeaderName,
    updated_at: new Date().toISOString(),
    ...(credentials?.authPatch ?? {}),
  };

  const { error } = await supabase
    .from("workspace_outbound_webhooks")
    .update(updateRow)
    .eq("id", input.webhookId)
    .eq("organization_id", input.organizationId);

  if (error) {
    console.error("[outbound-webhooks] update", error);
    return { ok: false, error: error.message };
  }

  return {
    ok: true,
    credentialsRotated: authModeChanged,
    revealedSecret: credentials?.revealedSecret,
    revealedBasicPassword: credentials?.revealedBasicPassword,
    authHeaderName: authModeChanged ? authHeaderName : undefined,
    authBasicUsername: credentials?.authBasicUsername,
  };
}

export async function deleteOutboundWebhook(
  supabase: SupabaseClient,
  organizationId: string,
  webhookId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { error } = await supabase
    .from("workspace_outbound_webhooks")
    .delete()
    .eq("id", webhookId)
    .eq("organization_id", organizationId);

  if (error) {
    console.error("[outbound-webhooks] delete", error);
    return { ok: false, error: error.message };
  }

  return { ok: true };
}

export async function loadActiveOutboundWebhooksForOrg(
  organizationId: string,
): Promise<OutboundRow[]> {
  const service = createServiceRoleClient();
  const { data, error } = await service
    .from("workspace_outbound_webhooks")
    .select("*")
    .eq("organization_id", organizationId)
    .eq("enabled", true);

  if (error) {
    console.error("[outbound-webhooks] load active", error);
    return [];
  }

  return (data ?? []) as OutboundRow[];
}

export type { OutboundRow };

export function matchesOutboundWebhook(
  row: OutboundRow,
  input: {
    schemaId: string;
    event: WebhookRecordEvent;
    source: string;
  },
): boolean {
  if (!row.enabled) {
    return false;
  }

  const schemaIds = row.schema_ids ?? [];
  if (!schemaIds.includes(input.schemaId)) {
    return false;
  }

  const events = row.events ?? [];
  if (!events.includes(input.event)) {
    return false;
  }

  if (input.source === "import" && !row.include_import_events) {
    return false;
  }

  return true;
}

// Re-export for inbound - not used here but keeps types cohesive
export type { WebhookFieldMapping };
