import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { WebhookEventSource, WebhookRecordEvent } from "@/lib/workspace/webhook-types";

function newWebhookEventId(): string {
  return `evt_${globalThis.crypto.randomUUID()}`;
}

export type WebhookPayloadEnvelope = {
  id: string;
  type: string;
  created_at: string;
  workspace_id: string;
  data: {
    object: string;
    object_label: string;
    schema_id: string;
    record_id: string;
    record: {
      id: string;
      name: string;
      fields: Record<string, string>;
      createdAt: string | null;
      updatedAt: string | null;
    };
  };
  actor: { type: "user"; id: string } | { type: "system" };
  source: WebhookEventSource;
};

export function eventTypeForRecordAction(action: WebhookRecordEvent): string {
  return `record.${action}`;
}

export function buildRecordWebhookPayload(input: {
  organizationId: string;
  schema: CustomObjectSchemaListItem;
  recordId: string;
  record: {
    id: string;
    name: string;
    fields: Record<string, string>;
    createdAt: string | null;
    updatedAt: string | null;
  };
  action: WebhookRecordEvent;
  actorUserId: string | null;
  source: WebhookEventSource;
}): WebhookPayloadEnvelope {
  return {
    id: newWebhookEventId(),
    type: eventTypeForRecordAction(input.action),
    created_at: new Date().toISOString(),
    workspace_id: input.organizationId,
    data: {
      object: input.schema.name,
      object_label: input.schema.name,
      schema_id: input.schema.id,
      record_id: input.recordId,
      record: input.record,
    },
    actor: input.actorUserId
      ? { type: "user", id: input.actorUserId }
      : { type: "system" },
    source: input.source,
  };
}

export function buildTestWebhookPayload(organizationId: string): WebhookPayloadEnvelope {
  const now = new Date().toISOString();
  return {
    id: newWebhookEventId(),
    type: "webhook.test",
    created_at: now,
    workspace_id: organizationId,
    data: {
      object: "deals",
      object_label: "Deals",
      schema_id: "00000000-0000-0000-0000-000000000001",
      record_id: "00000000-0000-0000-0000-000000000002",
      record: {
        id: "00000000-0000-0000-0000-000000000002",
        name: "Example deal",
        fields: {
          stage: "qualified",
          amount: "10000",
        },
        createdAt: now,
        updatedAt: now,
      },
    },
    actor: { type: "system" },
    source: "test",
  };
}

export function truncateLogText(value: string, max = 4096): string {
  if (value.length <= max) {
    return value;
  }
  return `${value.slice(0, max)}…`;
}

export function truncateLogJson(value: unknown, max = 16384): unknown {
  const serialized = JSON.stringify(value);
  if (serialized.length <= max) {
    return value;
  }
  return { truncated: true, preview: serialized.slice(0, max) };
}
