import "server-only";

import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { WebhookEventSource } from "@/lib/workspace/webhook-types";

export async function emitRecordWebhook(input: {
  organizationId: string;
  schema: CustomObjectSchemaListItem;
  recordId: string;
  action: "created" | "updated" | "deleted";
  actorUserId: string | null;
  source: WebhookEventSource;
}): Promise<void> {
  const { emitRecordWebhookEvent } = await import("@/lib/workspace/webhook-events");
  await emitRecordWebhookEvent(input);
}
