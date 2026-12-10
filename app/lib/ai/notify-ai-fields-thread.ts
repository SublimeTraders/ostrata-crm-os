import "server-only";

import { randomUUID } from "node:crypto";

import { formatAiFieldsReadyMessage } from "@/lib/ai/pilot-ui-messages";
import type { AppLocale } from "@/i18n/config";
import { patchRecordByIdInThreadMessages } from "@/lib/operations/patch-thread-record";
import { parsePilotMessages } from "@/lib/operations/pilot-threads-db";
import { serializeRecordForMeta } from "@/lib/operations/record-display";
import type { PilotMessage, PilotRecordCard } from "@/lib/operations/types";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

export async function notifyPilotThreadAiFieldsReady(input: {
  organizationId: string;
  threadId: string;
  locale: AppLocale;
  schema: CustomObjectSchemaListItem;
  recordCard: PilotRecordCard;
  fieldApiNames: string[];
  success: boolean;
  error?: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const service = createServiceRoleClient();
  const { data: row, error: fetchError } = await service
    .from("pilot_threads")
    .select("id, messages, title, title_manually_set, create_draft")
    .eq("id", input.threadId)
    .eq("organization_id", input.organizationId)
    .maybeSingle();

  if (fetchError) {
    console.error("[ai-fields] notify thread fetch", fetchError);
    return { ok: false, error: fetchError.message };
  }
  if (!row?.id) {
    return { ok: false, error: "Thread not found." };
  }

  let messages = parsePilotMessages(row.messages);
  messages = patchRecordByIdInThreadMessages(
    messages,
    input.recordCard.id,
    (record) => ({
      ...record,
      ...input.recordCard,
    }),
  );

  const content = input.success
    ? formatAiFieldsReadyMessage(
        input.locale,
        input.schema.name,
        input.recordCard.name,
        input.fieldApiNames,
      )
    : input.error?.trim() ||
      (input.locale === "fr"
        ? "La génération des champs IA a échoué."
        : "AI field generation failed.");

  const notification: PilotMessage = {
    id: randomUUID(),
    role: "assistant",
    content,
    createdAt: Date.now(),
    meta: {
      type: "ai_fields_refreshed",
      schemaId: input.schema.id,
      schemaName: input.schema.name,
      recordId: input.recordCard.id,
      recordName: input.recordCard.name,
      fieldApiNames: input.fieldApiNames,
      success: input.success,
    },
  };

  messages = [...messages, notification];
  const now = new Date().toISOString();

  const { error: updateError } = await service
    .from("pilot_threads")
    .update({
      messages,
      updated_at: now,
    })
    .eq("id", input.threadId)
    .eq("organization_id", input.organizationId);

  if (updateError) {
    console.error("[ai-fields] notify thread update", updateError);
    return { ok: false, error: updateError.message };
  }

  return { ok: true };
}

export function buildRecordCardAfterAiRefresh(input: {
  schema: CustomObjectSchemaListItem;
  record: {
    id: string;
    name: string;
    custom_data: Record<string, unknown> | null;
    created_at: string | null;
    updated_at: string | null;
    created_by: string | null;
    updated_by: string | null;
  };
  workspaceDefaultCurrency?: string;
}): PilotRecordCard {
  const customData: Record<string, string> = {};
  if (input.record.custom_data && typeof input.record.custom_data === "object") {
    for (const [key, value] of Object.entries(input.record.custom_data)) {
      if (value != null) customData[key] = String(value);
    }
  }

  return serializeRecordForMeta(
    input.schema,
    {
      id: input.record.id,
      name: input.record.name,
      customData,
      createdAt: input.record.created_at,
      updatedAt: input.record.updated_at,
      createdBy: input.record.created_by,
      updatedBy: input.record.updated_by,
    },
    input.workspaceDefaultCurrency,
  );
}
