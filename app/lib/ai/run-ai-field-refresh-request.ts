import "server-only";

import {
  buildRecordCardAfterAiRefresh,
  notifyPilotThreadAiFieldsReady,
} from "@/lib/ai/notify-ai-fields-thread";
import { refreshRecordAiFields } from "@/lib/ai/refresh-record-ai-fields";
import type { AppLocale } from "@/i18n/config";
import type { PilotRecordCard } from "@/lib/operations/types";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { SupabaseClient } from "@supabase/supabase-js";

export type ExecuteAiFieldRefreshInput = {
  supabase: SupabaseClient;
  organizationId: string;
  userId: string;
  schema: CustomObjectSchemaListItem;
  schemas: CustomObjectSchemaListItem[];
  recordId: string;
  locale: AppLocale;
  fieldApiNames?: string[];
  includeActorGmail?: boolean;
  threadId?: string | null;
};

export type ExecuteAiFieldRefreshResult =
  | { ok: true; record: PilotRecordCard; refreshOk: true }
  | { ok: true; record: PilotRecordCard; refreshOk: false; error: string }
  | { ok: false; error: string };

export async function executeAiFieldRefreshRequest(
  input: ExecuteAiFieldRefreshInput,
): Promise<ExecuteAiFieldRefreshResult> {
  const fieldApiNames = input.fieldApiNames?.filter(Boolean);
  const refreshResult = await refreshRecordAiFields({
    supabase: input.supabase,
    organizationId: input.organizationId,
    schema: input.schema,
    recordId: input.recordId,
    actorUserId: input.userId,
    schemas: input.schemas,
    locale: input.locale,
    fieldApiNames,
    includeActorGmail: input.includeActorGmail === true,
    webhookContext: { source: "operations", actorUserId: input.userId },
  });

  const service = createServiceRoleClient();
  const { data: recordRow, error: recordError } = await service
    .from("custom_records")
    .select("id, name, custom_data, created_at, updated_at, created_by, updated_by")
    .eq("id", input.recordId)
    .eq("org_id", input.organizationId)
    .eq("schema_id", input.schema.id)
    .maybeSingle();

  if (recordError || !recordRow) {
    return {
      ok: false,
      error: recordError?.message ?? "Record not found.",
    };
  }

  const recordCard = buildRecordCardAfterAiRefresh({
    schema: input.schema,
    record: recordRow,
  });

  const threadId = input.threadId?.trim();
  if (threadId) {
    const aiFields =
      fieldApiNames && fieldApiNames.length > 0
        ? fieldApiNames
        : input.schema.fields
            .filter((field) => field.type === "ai_long_text" || field.type === "ai_score")
            .map((field) => field.apiName);

    await notifyPilotThreadAiFieldsReady({
      organizationId: input.organizationId,
      threadId,
      locale: input.locale,
      schema: input.schema,
      recordCard,
      fieldApiNames: aiFields,
      success: refreshResult.ok,
      error: refreshResult.ok ? undefined : refreshResult.error,
    });
  }

  if (!refreshResult.ok) {
    return {
      ok: true,
      record: recordCard,
      refreshOk: false,
      error: refreshResult.error,
    };
  }

  return { ok: true, record: recordCard, refreshOk: true };
}
