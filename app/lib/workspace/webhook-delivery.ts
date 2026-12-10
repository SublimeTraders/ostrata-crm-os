import type { SupabaseClient } from "@supabase/supabase-js";

import { createServiceRoleClient } from "@/lib/supabase/service-role";
import {
  buildBasicAuthHeader,
  signWebhookPayloadHmac,
} from "@/lib/workspace/webhook-crypto";
import type { OutboundRow } from "@/lib/workspace/outbound-webhooks";
import { truncateLogJson, truncateLogText } from "@/lib/workspace/webhook-payload";
import type {
  InboundActionResult,
  WebhookDeliveryDirection,
  WebhookDeliveryStatus,
  WebhookEventSource,
} from "@/lib/workspace/webhook-types";
import { WEBHOOK_USER_AGENT } from "@/lib/workspace/webhook-types";

const DELIVERY_TIMEOUT_MS = 15_000;
const MAX_ATTEMPTS = 3;

type DeliveryLogRow = {
  id: string;
  organization_id: string;
  direction: WebhookDeliveryDirection;
  webhook_id: string | null;
  event_type: string;
  schema_id: string | null;
  record_id: string | null;
  inbound_action: InboundActionResult | null;
  mapped_fields: Record<string, string> | null;
  source: string | null;
  request_payload: unknown;
  response_status: number | null;
  response_body: string | null;
  error: string | null;
  attempt: number;
  status: WebhookDeliveryStatus;
  created_at: string;
};

export type InsertWebhookLogInput = {
  organizationId: string;
  direction: WebhookDeliveryDirection;
  webhookId?: string | null;
  eventType: string;
  schemaId?: string | null;
  recordId?: string | null;
  inboundAction?: InboundActionResult | null;
  mappedFields?: Record<string, string> | null;
  source?: WebhookEventSource | null;
  requestPayload?: unknown;
  responseStatus?: number | null;
  responseBody?: string | null;
  error?: string | null;
  status?: WebhookDeliveryStatus;
  attempt?: number;
};

export async function insertWebhookDeliveryLog(
  input: InsertWebhookLogInput,
): Promise<string | null> {
  const service = createServiceRoleClient();
  const { data, error } = await service
    .from("workspace_webhook_delivery_logs")
    .insert({
      organization_id: input.organizationId,
      direction: input.direction,
      webhook_id: input.webhookId ?? null,
      event_type: input.eventType,
      schema_id: input.schemaId ?? null,
      record_id: input.recordId ?? null,
      inbound_action: input.inboundAction ?? null,
      mapped_fields: input.mappedFields ?? null,
      source: input.source ?? null,
      request_payload: input.requestPayload
        ? truncateLogJson(input.requestPayload)
        : null,
      response_status: input.responseStatus ?? null,
      response_body: input.responseBody ? truncateLogText(input.responseBody) : null,
      error: input.error ?? null,
      attempt: input.attempt ?? 1,
      status: input.status ?? "pending",
    })
    .select("id")
    .single();

  if (error) {
    console.error("[webhook-delivery] insert log", error);
    return null;
  }

  return data.id as string;
}

export async function updateWebhookDeliveryLog(
  logId: string,
  patch: {
    status: WebhookDeliveryStatus;
    responseStatus?: number | null;
    responseBody?: string | null;
    error?: string | null;
    attempt?: number;
    recordId?: string | null;
    inboundAction?: InboundActionResult | null;
    mappedFields?: Record<string, string> | null;
  },
): Promise<void> {
  const service = createServiceRoleClient();
  const { error } = await service
    .from("workspace_webhook_delivery_logs")
    .update({
      status: patch.status,
      response_status: patch.responseStatus ?? null,
      response_body: patch.responseBody ? truncateLogText(patch.responseBody) : null,
      error: patch.error ?? null,
      attempt: patch.attempt,
      record_id: patch.recordId,
      inbound_action: patch.inboundAction,
      mapped_fields: patch.mappedFields,
    })
    .eq("id", logId);

  if (error) {
    console.error("[webhook-delivery] update log", error);
  }
}

export function buildOutboundAuthHeaders(
  webhook: OutboundRow,
  rawBody: string,
  eventType: string,
  deliveryId: string,
): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "User-Agent": WEBHOOK_USER_AGENT,
    "X-OSTRATA-Event": eventType,
    "X-OSTRATA-Delivery": deliveryId,
  };

  if (webhook.auth_mode === "header" && webhook.auth_header_value) {
    headers[webhook.auth_header_name || "X-OSTRATA-Webhook-Key"] =
      webhook.auth_header_value;
  } else if (
    webhook.auth_mode === "basic" &&
    webhook.auth_basic_username &&
    webhook.auth_basic_password
  ) {
    headers.Authorization = buildBasicAuthHeader(
      webhook.auth_basic_username,
      webhook.auth_basic_password,
    );
  } else if (webhook.auth_mode === "hmac" && webhook.signing_secret) {
    const signature = signWebhookPayloadHmac(webhook.signing_secret, rawBody);
    headers["X-OSTRATA-Signature"] = `sha256=${signature}`;
  }

  return headers;
}

export async function deliverOutboundWebhook(input: {
  webhook: OutboundRow;
  payload: unknown;
  eventType: string;
  logId: string;
  organizationId: string;
  schemaId?: string | null;
  recordId?: string | null;
  source?: WebhookEventSource;
}): Promise<{ ok: boolean; status: number; body: string; error?: string }> {
  const rawBody = JSON.stringify(input.payload);
  const headers = buildOutboundAuthHeaders(
    input.webhook,
    rawBody,
    input.eventType,
    input.logId,
  );

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), DELIVERY_TIMEOUT_MS);

  try {
    const response = await fetch(input.webhook.url, {
      method: "POST",
      headers,
      body: rawBody,
      signal: controller.signal,
      redirect: "error",
    });

    const body = await response.text();
    const ok = response.ok;

    await updateWebhookDeliveryLog(input.logId, {
      status: ok ? "success" : "failed",
      responseStatus: response.status,
      responseBody: body,
      error: ok ? undefined : `HTTP ${response.status}`,
    });

    return { ok, status: response.status, body };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Delivery failed.";
    await updateWebhookDeliveryLog(input.logId, {
      status: "failed",
      responseStatus: null,
      responseBody: null,
      error: message,
    });
    return { ok: false, status: 0, body: "", error: message };
  } finally {
    clearTimeout(timeout);
  }
}

export async function purgeOldWebhookDeliveryLogs(): Promise<void> {
  const service = createServiceRoleClient();
  const { error } = await service.rpc("purge_webhook_delivery_logs_older_than", {
    cutoff: "14 days",
  });
  if (error) {
    console.error("[webhook-delivery] purge", error);
  }
}

export async function processPendingOutboundDeliveries(limit = 20): Promise<void> {
  await purgeOldWebhookDeliveryLogs();

  const maxPasses = MAX_ATTEMPTS + 1;
  for (let pass = 0; pass < maxPasses; pass += 1) {
    const service = createServiceRoleClient();
    const { data, error } = await service
      .from("workspace_webhook_delivery_logs")
      .select("*")
      .eq("direction", "outbound")
      .eq("status", "pending")
      .order("created_at", { ascending: true })
      .limit(limit);

    if (error || !data?.length) {
      return;
    }

    let queuedRetry = false;

    for (const log of data as DeliveryLogRow[]) {
      if (!log.webhook_id) {
        await updateWebhookDeliveryLog(log.id, {
          status: "failed",
          error: "Missing webhook reference.",
        });
        continue;
      }

      const { data: webhook, error: webhookError } = await service
        .from("workspace_outbound_webhooks")
        .select("*")
        .eq("id", log.webhook_id)
        .maybeSingle();

      if (webhookError || !webhook) {
        await updateWebhookDeliveryLog(log.id, {
          status: "failed",
          error: "Webhook configuration not found.",
        });
        continue;
      }

      const result = await deliverOutboundWebhook({
        webhook: webhook as OutboundRow,
        payload: log.request_payload,
        eventType: log.event_type,
        logId: log.id,
        organizationId: log.organization_id,
        schemaId: log.schema_id,
        recordId: log.record_id,
        source: (log.source as WebhookEventSource) ?? undefined,
      });

      if (!result.ok && log.attempt < MAX_ATTEMPTS) {
        queuedRetry = true;
        await insertWebhookDeliveryLog({
          organizationId: log.organization_id,
          direction: "outbound",
          webhookId: log.webhook_id,
          eventType: log.event_type,
          schemaId: log.schema_id,
          recordId: log.record_id,
          source: (log.source as WebhookEventSource) ?? undefined,
          requestPayload: log.request_payload,
          status: "pending",
          attempt: log.attempt + 1,
        });
      }
    }

    if (!queuedRetry) {
      return;
    }
  }
}

export async function retryOutboundDeliveryLog(
  supabase: SupabaseClient,
  organizationId: string,
  logId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data: log, error } = await supabase
    .from("workspace_webhook_delivery_logs")
    .select("*")
    .eq("id", logId)
    .eq("organization_id", organizationId)
    .eq("direction", "outbound")
    .maybeSingle();

  if (error || !log) {
    return { ok: false, error: "Log entry not found." };
  }

  const newLogId = await insertWebhookDeliveryLog({
    organizationId,
    direction: "outbound",
    webhookId: log.webhook_id as string | null,
    eventType: log.event_type as string,
    schemaId: log.schema_id as string | null,
    recordId: log.record_id as string | null,
    source: log.source as WebhookEventSource,
    requestPayload: log.request_payload,
    status: "pending",
    attempt: ((log.attempt as number) ?? 1) + 1,
  });

  if (!newLogId) {
    return { ok: false, error: "Could not queue retry." };
  }

  await processPendingOutboundDeliveries(1);
  return { ok: true };
}

export type { DeliveryLogRow };
