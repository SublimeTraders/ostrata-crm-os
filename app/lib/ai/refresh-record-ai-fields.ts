import { generateText, Output } from "ai";
import { after } from "next/server";
import { z } from "zod";

import {
  buildAiLongTextSystemPrompt,
  buildAiLongTextUserPrompt,
} from "@/lib/ai/ai-field-prompts";
import { buildRecordAiContext, type RecordAiContext } from "@/lib/ai/build-record-ai-context";
import { computeDeterministicAiScore } from "@/lib/ai/compute-ai-score";
import { hasPilotAiConfigured } from "@/lib/ai/model-router";
import { resolvePresetLanguageModel } from "@/lib/ai/resolve-preset-model";
import { recordOrganizationAiUsage, usageFromAiSdkResult } from "@/lib/ai/record-ai-usage";
import { checkOrganizationAiCredits, debitOrganizationAiCredits } from "@/lib/ai/ai-credits";
import { pilotCreditsExhaustedMember } from "@/lib/ai/pilot-ui-messages";
import type { AppLocale } from "@/i18n/config";
import {
  buildAiFieldErrorPatch,
  buildAiFieldGeneratingPatch,
  buildAiLongTextReadyPatch,
  buildAiScoreReadyPatch,
  isAiLongTextFieldType,
  isAiScoreFieldType,
  listAiFields,
  schemaHasAiFields,
} from "@/lib/workspace/ai-field";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import {
  getPilotRecord,
  loadPilotSchemas,
  type PilotRecordWebhookContext,
} from "@/lib/workspace/pilot-records";
import {
  FALLBACK_WORKSPACE_LOCALE,
  normalizeWorkspaceLocale,
} from "@/lib/workspace/workspace-settings";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import type { SupabaseClient } from "@supabase/supabase-js";

const aiLongTextSchema = z.object({
  summary: z.string().min(1),
  nextAction: z.string().min(1),
});

async function loadOrgAiSettings(organizationId: string): Promise<{
  aiModel: string | null;
  locale: AppLocale;
}> {
  const service = createServiceRoleClient();
  const { data, error } = await service
    .from("organizations")
    .select("ai_model, default_locale")
    .eq("id", organizationId)
    .maybeSingle();
  if (error) {
    console.error("[ai-fields] load org ai settings", error);
    return { aiModel: null, locale: FALLBACK_WORKSPACE_LOCALE };
  }
  return {
    aiModel: data?.ai_model ?? null,
    locale: normalizeWorkspaceLocale(data?.default_locale),
  };
}

async function applyAiFieldPatch(input: {
  organizationId: string;
  schema: CustomObjectSchemaListItem;
  recordId: string;
  userId: string | null;
  patch: Record<string, string>;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const service = createServiceRoleClient();
  const loaded = await getPilotRecord(service, {
    organizationId: input.organizationId,
    schema: input.schema,
    recordId: input.recordId,
  });
  if (!loaded.ok) {
    return { ok: false, error: loaded.error };
  }

  const custom_data: Record<string, string> = {};
  for (const [key, value] of Object.entries(loaded.record.customData)) {
    if (value != null) custom_data[key] = String(value);
  }
  Object.assign(custom_data, input.patch);

  const now = new Date().toISOString();
  const { error } = await service
    .from("custom_records")
    .update({
      custom_data,
      updated_at: now,
      updated_by:
        input.userId ?? loaded.record.updatedBy ?? loaded.record.createdBy ?? null,
    })
    .eq("id", input.recordId)
    .eq("org_id", input.organizationId)
    .eq("schema_id", input.schema.id);

  if (error) {
    console.error("[ai-fields] patch update", error);
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

async function generateAiLongTextField(input: {
  organizationId: string;
  pilotModel: string | null;
  locale: AppLocale;
  schema: CustomObjectSchemaListItem;
  fieldApiName: string;
  context: RecordAiContext;
}): Promise<{ ok: true; summary: string; nextAction: string } | { ok: false; error: string }> {
  let qualityPreset: string | null = null;
  try {
    const resolved = await resolvePresetLanguageModel({
      organizationId: input.organizationId,
      tier: "standard",
      legacyModelId: input.pilotModel,
    });
    qualityPreset = resolved.preset;
    const model = resolved.model;
    const system = buildAiLongTextSystemPrompt({
      locale: input.locale,
      schemaName: input.schema.name,
      recordName: input.context.recordName,
    });
    const prompt = buildAiLongTextUserPrompt(input.context);
    const generated = await generateText({
      model,
      output: Output.object({ schema: aiLongTextSchema }),
      instructions: system,
      prompt,
    });
    const result = { object: generated.output, usage: generated.usage };

    await debitOrganizationAiCredits({
      organizationId: input.organizationId,
      callSite: "ai_field_refresh",
      modelId: resolved.modelId,
      qualityPreset: resolved.preset,
      usage: usageFromAiSdkResult(result),
      promptText: `${system}\n\n${prompt}`,
      completionText: JSON.stringify(result.object),
    });

    void recordOrganizationAiUsage({
      organizationId: input.organizationId,
      callSite: "ai_field_refresh",
      usage: usageFromAiSdkResult(result),
      promptText: `${system}\n\n${prompt}`,
      completionText: JSON.stringify(result.object),
      modelId: resolved.modelId,
      qualityPreset: resolved.preset,
      taskTier: resolved.tier,
    });

    return {
      ok: true,
      summary: result.object.summary.trim(),
      nextAction: result.object.nextAction.trim(),
    };
  } catch (error) {
    // A failed generation still burned input tokens — debit the estimate.
    await debitOrganizationAiCredits({
      organizationId: input.organizationId,
      callSite: "ai_field_refresh",
      modelId: null,
      qualityPreset,
      promptText: buildAiLongTextUserPrompt(input.context),
    });
    const message = error instanceof Error ? error.message : "AI generation failed.";
    return { ok: false, error: message };
  }
}

export async function refreshRecordAiFields(input: {
  supabase: SupabaseClient;
  organizationId: string;
  schema: CustomObjectSchemaListItem;
  recordId: string;
  actorUserId: string | null;
  schemas: CustomObjectSchemaListItem[];
  /** Unused for generation — AI Insights use `organizations.default_locale`. */
  locale?: AppLocale;
  fieldApiNames?: string[];
  includeActorGmail?: boolean;
  webhookContext?: PilotRecordWebhookContext;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    return await refreshRecordAiFieldsInner(input);
  } catch (error) {
    console.error("[ai-fields] refresh failed", error);
    return {
      ok: false,
      error: error instanceof Error ? error.message : "AI field refresh failed.",
    };
  }
}

async function refreshRecordAiFieldsInner(input: {
  supabase: SupabaseClient;
  organizationId: string;
  schema: CustomObjectSchemaListItem;
  recordId: string;
  actorUserId: string | null;
  schemas: CustomObjectSchemaListItem[];
  /** Unused for generation — AI Insights use `organizations.default_locale`. */
  locale?: AppLocale;
  fieldApiNames?: string[];
  includeActorGmail?: boolean;
  webhookContext?: PilotRecordWebhookContext;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  if (input.webhookContext?.skipAiFields) {
    return { ok: true };
  }
  if (input.webhookContext?.source === "import") {
    return { ok: true };
  }
  if (!schemaHasAiFields(input.schema.fields)) {
    return { ok: true };
  }
  if (!hasPilotAiConfigured()) {
    return { ok: false, error: "AI is not configured for this workspace." };
  }

  const loadedSchemas =
    input.schemas.length > 0
      ? input.schemas
      : (await loadPilotSchemas(input.supabase, input.organizationId)).schemas;

  const service = createServiceRoleClient();
  const { aiModel: pilotModel, locale } = await loadOrgAiSettings(input.organizationId);

  // Credit gate — AI field refreshes run on record webhooks and batch jobs,
  // far away from any chat gate.
  const credits = await checkOrganizationAiCredits(input.organizationId);
  if (!credits.ok) {
    return { ok: false, error: pilotCreditsExhaustedMember(locale) };
  }

  const aiFields = listAiFields(input.schema.fields).filter((field) =>
    input.fieldApiNames?.length ? input.fieldApiNames.includes(field.apiName) : true,
  );
  if (aiFields.length === 0) {
    return { ok: true };
  }

  for (const field of aiFields) {
    await applyAiFieldPatch({
      organizationId: input.organizationId,
      schema: input.schema,
      recordId: input.recordId,
      userId: input.actorUserId,
      patch: buildAiFieldGeneratingPatch(field.apiName, field.type),
    });
  }

  const contextResult = await buildRecordAiContext({
    supabase: service,
    organizationId: input.organizationId,
    actorUserId: input.actorUserId,
    schema: input.schema,
    recordId: input.recordId,
    schemas: loadedSchemas,
    locale,
    includeActorGmail: input.includeActorGmail === true,
  });
  if (!contextResult.ok) {
    for (const field of aiFields) {
      await applyAiFieldPatch({
        organizationId: input.organizationId,
        schema: input.schema,
        recordId: input.recordId,
        userId: input.actorUserId,
        patch: buildAiFieldErrorPatch(field.apiName, field.type, contextResult.error),
      });
    }
    return contextResult;
  }

  const recordLoaded = await getPilotRecord(service, {
    organizationId: input.organizationId,
    schema: input.schema,
    recordId: input.recordId,
  });
  if (!recordLoaded.ok) {
    return { ok: false, error: recordLoaded.error };
  }

  const patchInput = {
    organizationId: input.organizationId,
    schema: input.schema,
    recordId: input.recordId,
    userId: input.actorUserId,
  };

  await Promise.all(
    aiFields.map(async (field) => {
      if (isAiLongTextFieldType(field.type)) {
        const generated = await generateAiLongTextField({
          organizationId: input.organizationId,
          pilotModel,
          locale,
          schema: input.schema,
          fieldApiName: field.apiName,
          context: contextResult.context,
        });
        const patch = generated.ok
          ? buildAiLongTextReadyPatch({
              apiName: field.apiName,
              summary: generated.summary,
              nextAction: generated.nextAction,
            })
          : buildAiFieldErrorPatch(field.apiName, field.type, generated.error);
        await applyAiFieldPatch({ ...patchInput, patch });
        return;
      }

      if (isAiScoreFieldType(field.type)) {
        const score = computeDeterministicAiScore({
          schema: input.schema,
          record: recordLoaded.record,
          context: contextResult.context,
        });
        await applyAiFieldPatch({
          ...patchInput,
          patch: buildAiScoreReadyPatch({ apiName: field.apiName, score }),
        });
      }
    }),
  );

  return { ok: true };
}

export function maybeRefreshRecordAiFields(input: {
  supabase: SupabaseClient;
  organizationId: string;
  schema: CustomObjectSchemaListItem;
  recordId: string;
  actorUserId: string | null;
  schemas: CustomObjectSchemaListItem[];
  /** Unused for generation — AI Insights use `organizations.default_locale`. */
  locale?: AppLocale;
  webhookContext?: PilotRecordWebhookContext;
}): void {
  if (input.webhookContext?.skipAiFields) {
    return;
  }
  if (input.webhookContext?.source === "import") {
    return;
  }
  if (!schemaHasAiFields(input.schema.fields)) {
    return;
  }
  if (!hasPilotAiConfigured()) {
    return;
  }

  after(async () => {
    try {
      await refreshRecordAiFields({
        supabase: input.supabase,
        organizationId: input.organizationId,
        schema: input.schema,
        recordId: input.recordId,
        actorUserId: input.actorUserId,
        schemas: input.schemas,
        locale: input.locale,
        webhookContext: input.webhookContext,
        includeActorGmail: false,
      });
    } catch (error) {
      console.error("[ai-fields] refresh failed", error);
    }
  });
}
