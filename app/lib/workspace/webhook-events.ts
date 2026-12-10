import "server-only";

import { serializeApiRecord } from "@/lib/api/api-permissions";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import {
  loadActiveOutboundWebhooksForOrg,
  matchesOutboundWebhook,
  type OutboundRow,
} from "@/lib/workspace/outbound-webhooks";
import { FULL_PERMISSION_CAPABILITIES } from "@/lib/workspace/permission-profiles";
import { getPilotRecord } from "@/lib/workspace/pilot-records";
import {
  deliverOutboundWebhook,
  insertWebhookDeliveryLog,
  processPendingOutboundDeliveries,
} from "@/lib/workspace/webhook-delivery";
import {
  buildRecordWebhookPayload,
  buildTestWebhookPayload,
  eventTypeForRecordAction,
} from "@/lib/workspace/webhook-payload";
import type { WebhookEventSource, WebhookRecordEvent } from "@/lib/workspace/webhook-types";

export async function emitRecordWebhookEvent(input: {
  organizationId: string;
  schema: CustomObjectSchemaListItem;
  recordId: string;
  action: WebhookRecordEvent;
  actorUserId: string | null;
  source: WebhookEventSource;
}): Promise<void> {
  try {
    const service = createServiceRoleClient();
    const loaded = await getPilotRecord(service, {
      organizationId: input.organizationId,
      schema: input.schema,
      recordId: input.recordId,
    });

    if (!loaded.ok) {
      return;
    }

    const record = serializeApiRecord(
      loaded.record,
      input.schema,
      FULL_PERMISSION_CAPABILITIES,
    );

    const payload = buildRecordWebhookPayload({
      organizationId: input.organizationId,
      schema: input.schema,
      recordId: input.recordId,
      record,
      action: input.action,
      actorUserId: input.actorUserId,
      source: input.source,
    });

    await enqueueOutboundWebhookDeliveries({
      organizationId: input.organizationId,
      schemaId: input.schema.id,
      recordId: input.recordId,
      eventType: eventTypeForRecordAction(input.action),
      payload,
      source: input.source,
      action: input.action,
    });
  } catch (err) {
    console.error("[webhook-events] emit record", err);
  }
}

async function enqueueOutboundWebhookDeliveries(input: {
  organizationId: string;
  schemaId: string;
  recordId: string | null;
  eventType: string;
  payload: unknown;
  source: WebhookEventSource;
  action: WebhookRecordEvent;
}): Promise<void> {
  const webhooks = await loadActiveOutboundWebhooksForOrg(input.organizationId);

  for (const webhook of webhooks) {
    if (
      !matchesOutboundWebhook(webhook, {
        schemaId: input.schemaId,
        event: input.action,
        source: input.source,
      })
    ) {
      continue;
    }

    await insertWebhookDeliveryLog({
      organizationId: input.organizationId,
      direction: "outbound",
      webhookId: webhook.id,
      eventType: input.eventType,
      schemaId: input.schemaId,
      recordId: input.recordId,
      source: input.source,
      requestPayload: input.payload,
      status: "pending",
    });
  }

  await processPendingOutboundDeliveries(10);
}

export async function sendOutboundWebhookTest(input: {
  organizationId: string;
  webhookId: string;
  payload: unknown;
}): Promise<{ ok: true; logId: string } | { ok: false; error: string }> {
  const service = createServiceRoleClient();
  const { data: webhook, error } = await service
    .from("workspace_outbound_webhooks")
    .select("*")
    .eq("id", input.webhookId)
    .eq("organization_id", input.organizationId)
    .maybeSingle();

  if (error || !webhook) {
    return { ok: false, error: "Webhook not found." };
  }

  const logId = await insertWebhookDeliveryLog({
    organizationId: input.organizationId,
    direction: "outbound",
    webhookId: input.webhookId,
    eventType: "webhook.test",
    schemaId: null,
    recordId: null,
    source: "test",
    requestPayload: input.payload,
    status: "pending",
  });

  if (!logId) {
    return { ok: false, error: "Could not create delivery log." };
  }

  const result = await deliverOutboundWebhook({
    webhook: webhook as OutboundRow,
    payload: input.payload,
    eventType: "webhook.test",
    logId,
    organizationId: input.organizationId,
  });

  if (!result.ok) {
    return { ok: false, error: result.error ?? `HTTP ${result.status}` };
  }

  return { ok: true, logId };
}

export { buildTestWebhookPayload };
