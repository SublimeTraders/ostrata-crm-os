"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import {
  createInboundWebhook,
  deleteInboundWebhook,
  updateInboundWebhook,
  type CreateInboundWebhookResult,
} from "@/lib/workspace/inbound-webhooks";
import {
  createOutboundWebhook,
  deleteOutboundWebhook,
  updateOutboundWebhook,
  type CreateOutboundWebhookResult,
  type UpdateOutboundWebhookResult,
} from "@/lib/workspace/outbound-webhooks";
import { requireWorkspaceAdmin } from "@/lib/workspace/require-workspace-admin";
import { retryOutboundDeliveryLog } from "@/lib/workspace/webhook-delivery";
import { listWebhookDeliveryLogs, type WebhookLogFilters } from "@/lib/workspace/webhook-logs";
import { sendOutboundWebhookTest } from "@/lib/workspace/webhook-events";
import type {
  InboundWebhookAction,
  WebhookAuthMode,
  WebhookFieldMapping,
  WebhookRecordEvent,
} from "@/lib/workspace/webhook-types";

const WEBHOOKS_CONFIGURE_PATHS = ["/dashboard/webhooks"] as const;

function revalidateWebhooksConfigure() {
  for (const path of WEBHOOKS_CONFIGURE_PATHS) {
    revalidatePath(path);
  }
}

export type CreateOutboundWebhookActionResult =
  | CreateOutboundWebhookResult
  | { ok: false; error: string };

export type CreateInboundWebhookActionResult =
  | CreateInboundWebhookResult
  | { ok: false; error: string };

export async function createOutboundWebhookAction(input: {
  name: string;
  url: string;
  schemaIds: string[];
  events: WebhookRecordEvent[];
  includeImportEvents: boolean;
  enabled: boolean;
  authMode: WebhookAuthMode;
  authHeaderName?: string;
}): Promise<CreateOutboundWebhookActionResult> {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: "unauthorized" };
  }

  const { requireWorkspacePro } = await import("@/lib/billing/plan-entitlements");
  if (!(await requireWorkspacePro(membership.organizationId))) {
    return { ok: false, error: "needs_pro" };
  }

  const result = await createOutboundWebhook({
    organizationId: membership.organizationId,
    name: input.name,
    url: input.url,
    schemaIds: input.schemaIds,
    events: input.events,
    includeImportEvents: input.includeImportEvents,
    enabled: input.enabled,
    authMode: input.authMode,
    authHeaderName: input.authHeaderName,
    createdBy: user.id,
  });

  if (result.ok) {
    revalidateWebhooksConfigure();
  }

  return result;
}

export type UpdateOutboundWebhookActionResult =
  | UpdateOutboundWebhookResult
  | { ok: false; error: string };

export async function updateOutboundWebhookAction(input: {
  webhookId: string;
  name: string;
  url: string;
  schemaIds: string[];
  events: WebhookRecordEvent[];
  includeImportEvents: boolean;
  enabled: boolean;
  authMode: WebhookAuthMode;
  authHeaderName?: string;
}) {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  const result = await updateOutboundWebhook(supabase, {
    organizationId: membership.organizationId,
    webhookId: input.webhookId,
    name: input.name,
    url: input.url,
    schemaIds: input.schemaIds,
    events: input.events,
    includeImportEvents: input.includeImportEvents,
    enabled: input.enabled,
    authMode: input.authMode,
    authHeaderName: input.authHeaderName,
  });

  if (result.ok) {
    revalidateWebhooksConfigure();
  }

  return result;
}

export async function deleteOutboundWebhookAction(webhookId: string) {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();
  const result = await deleteOutboundWebhook(
    supabase,
    membership.organizationId,
    webhookId,
  );
  if (result.ok) {
    revalidateWebhooksConfigure();
  }
  return result;
}

export async function testOutboundWebhookAction(input: {
  webhookId: string;
  payloadJson: string;
}) {
  const membership = await requireWorkspaceAdmin();

  let payload: unknown;
  try {
    payload = JSON.parse(input.payloadJson);
  } catch {
    return { ok: false as const, error: "Invalid JSON payload." };
  }

  const result = await sendOutboundWebhookTest({
    organizationId: membership.organizationId,
    webhookId: input.webhookId,
    payload,
  });

  if (result.ok) {
    revalidateWebhooksConfigure();
  }

  return result;
}

export async function createInboundWebhookAction(input: {
  name: string;
  targetSchemaId: string;
  action: InboundWebhookAction;
  matchFieldApiName?: string | null;
  fieldMapping: WebhookFieldMapping;
  permissionProfileId: string;
  enabled: boolean;
}): Promise<CreateInboundWebhookActionResult> {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: "unauthorized" };
  }

  const { requireWorkspacePro } = await import("@/lib/billing/plan-entitlements");
  if (!(await requireWorkspacePro(membership.organizationId))) {
    return { ok: false, error: "needs_pro" };
  }

  const result = await createInboundWebhook({
    organizationId: membership.organizationId,
    name: input.name,
    targetSchemaId: input.targetSchemaId,
    action: input.action,
    matchFieldApiName: input.matchFieldApiName,
    fieldMapping: input.fieldMapping,
    permissionProfileId: input.permissionProfileId,
    enabled: input.enabled,
    createdBy: user.id,
  });

  if (result.ok) {
    revalidateWebhooksConfigure();
  }

  return result;
}

export async function updateInboundWebhookAction(input: {
  webhookId: string;
  name: string;
  targetSchemaId: string;
  action: InboundWebhookAction;
  matchFieldApiName?: string | null;
  fieldMapping: WebhookFieldMapping;
  permissionProfileId: string;
  enabled: boolean;
}) {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  const result = await updateInboundWebhook(supabase, {
    organizationId: membership.organizationId,
    webhookId: input.webhookId,
    name: input.name,
    targetSchemaId: input.targetSchemaId,
    action: input.action,
    matchFieldApiName: input.matchFieldApiName,
    fieldMapping: input.fieldMapping,
    permissionProfileId: input.permissionProfileId,
    enabled: input.enabled,
  });

  if (result.ok) {
    revalidateWebhooksConfigure();
  }

  return result;
}

export async function deleteInboundWebhookAction(webhookId: string) {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();
  const result = await deleteInboundWebhook(
    supabase,
    membership.organizationId,
    webhookId,
  );
  if (result.ok) {
    revalidateWebhooksConfigure();
  }
  return result;
}

export async function listWebhookLogsAction(filters: WebhookLogFilters = {}) {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();
  return listWebhookDeliveryLogs(supabase, membership.organizationId, filters);
}

export async function retryWebhookLogAction(logId: string) {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();
  const result = await retryOutboundDeliveryLog(
    supabase,
    membership.organizationId,
    logId,
  );
  if (result.ok) {
    revalidateWebhooksConfigure();
  }
  return result;
}
