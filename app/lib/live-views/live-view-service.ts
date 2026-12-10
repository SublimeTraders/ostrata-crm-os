import { generateText } from "ai";

import {
  buildLiveViewDesignVerificationBlock,
  LIVE_VIEW_DESIGN_MODIFY_HINT,
} from "@/lib/ai/live-view-design-modification";
import { buildLiveViewInteractionVerificationBlock } from "@/lib/ai/live-view-interaction-verification";
import {
  getLiveViewGenerationPrompt,
  getLiveViewModifyPrompt,
} from "@/lib/ai/live-view-system-prompt";
import type { AppLocale } from "@/i18n/config";
import { getPathname } from "@/i18n/navigation";
import { pilotLiveViewCreatedMessage, pilotLiveViewPromptRequired } from "@/lib/ai/pilot-ui-messages";
import { resolveLiveViewModel } from "@/lib/ai/resolve-live-view-model";
import { hasPilotAiConfigured, resolvePilotLanguageModel } from "@/lib/ai/model-router";
import { isAiGatewayEnabled, resolveGatewayLanguageModel } from "@/lib/ai/gateway";
import { resolveLiveViewPresetSlug } from "@/lib/ai/quality-presets";
import { resolveOrganizationAiQualityPreset } from "@/lib/ai/resolve-quality-preset";
import type { LiveViewComplexityTier } from "@/lib/live-views/types";
import { formatDashScopeFetchError } from "@/lib/ai/qwen-client";
import {
  recordOrganizationAiUsage,
  usageFromAiSdkResult,
} from "@/lib/ai/record-ai-usage";
import { checkOrganizationAiCredits, debitOrganizationAiCredits } from "@/lib/ai/ai-credits";
import { pilotCreditsExhaustedMember } from "@/lib/ai/pilot-ui-messages";
import { getCountrySelectOptions, isCountryFieldType } from "@/lib/workspace/country-field";
import { filterSchemaFieldsForLayoutDisplay } from "@/lib/workspace/layout-field-visibility";
import type { CreateLiveViewInput } from "@/lib/live-views/schemas";
import { liveViewMcpResourceUri } from "@/lib/live-views/schemas";
import { finalizeLiveViewHtml, resolveRepairSchemaIds } from "@/lib/live-views/live-view-data-bindings";
import { finalizeLiveViewDesignHtml } from "@/lib/live-views/live-view-design-styles";
import {
  buildGenerationUserPrompt,
  buildModifyUserPrompt,
} from "@/lib/live-views/live-view-generation-prompt";
import { extractHtmlFromModelOutput } from "@/lib/live-views/sanitize-html";
import {
  getLiveViewById,
  insertLiveView,
  updateLiveViewHtml,
} from "@/lib/live-views/live-views-db";
import type { PilotDashboardDataSet } from "@/lib/operations/types";
import type {
  LiveViewContext,
  LiveViewMcpResource,
  LiveViewRuntimeSeed,
  LiveViewSchemaBundle,
  LiveViewSeedRecord,
} from "@/lib/live-views/types";
import {
  buildDashboardDataForSchemas,
  formatDashboardDataCatalog,
} from "@/lib/operations/pilot-dashboard-data";
import type { PilotSearchFiltersSpec } from "@/lib/operations/types";
import {
  augmentLiveViewListDatasets,
  liveViewSchemaKey,
  mapPilotDatasetsToLiveView,
} from "@/lib/live-views/live-view-datasets";
import { inferLiveViewFiltersFromPrompt } from "@/lib/live-views/live-view-prompt-filters";
import { resolveReportListFilters } from "@/lib/operations/pilot-report-filters";
import {
  buildLiveViewContextFromSchemas,
  resolveLiveViewSchemaScope,
  resolveSchemasForLiveView,
} from "@/lib/live-views/live-view-schema-scope";
import type { PilotLiveViewLinkMeta } from "@/lib/operations/types";
import { resolveLiveViewWriteAccess } from "@/lib/live-views/live-view-write-access";
import { getReverseLookupRelations } from "@/lib/workspace/related-records";
import { createClient } from "@/lib/supabase/server";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { listPilotRecords, loadPilotSchemas } from "@/lib/workspace/pilot-records";
import { getSchemaRecordPermissions } from "@/lib/workspace/permission-resolution";
import { getMemberPermissionCapabilities } from "@/lib/workspace/member-permissions";
import { requireWorkspaceMembership } from "@/lib/workspace/membership";
import { getWorkspaceDefaultCurrency } from "@/lib/workspace/workspace-settings";

const SEED_LIMIT_PER_SCHEMA = 100;

function formatDatasetKeysPerSchema(schemas: CustomObjectSchemaListItem[]): string {
  return schemas
    .map((schema) => {
      const prefix = liveViewSchemaKey(schema);
      const picklistKeys = schema.fields
        .filter((field) => field.selectOptions?.length)
        .slice(0, 6)
        .map((field) => `\`${prefix}_by_${field.apiName}\``);

      return [
        `### ${schema.name} (prefix: \`${prefix}\`, schema_id: \`${schema.id}\`)`,
        `- **Total count:** \`${prefix}_total\``,
        `- **Growth / timeline (line or area):** \`${prefix}_by_created_date\` or \`data-live-chart="created_date"\` + \`data-schema-id="${schema.id}"\``,
        `- **Full record table:** \`${prefix}_list\``,
        picklistKeys.length ? `- **Breakdown charts:** ${picklistKeys.join(", ")}` : null,
        `- **Any field from records:** \`OSTRATA.buildSeriesByField(schemaId, records, fieldApi)\` — works for every picklist/lookup/text field in the catalog`,
      ]
        .filter(Boolean)
        .join("\n");
    })
    .join("\n\n");
}

function formatMultiObjectViewGuidance(schemas: CustomObjectSchemaListItem[]): string | null {
  if (schemas.length < 2) return null;
  const blocks = schemas.map((schema) => {
    return [
      `- **${schema.name}** — schema_id: \`${schema.id}\` · api: \`${schema.apiName}\``,
      `  Edit button: \`<button type="button" data-edit-record data-record-id="{id}" data-schema-id="${schema.id}">Edit</button>\``,
      `  Or: \`OSTRATA.openRecordEditor({ recordId, schemaId: "${schema.id}" })\``,
      `  Records: \`OSTRATA.recordsForSchema("${schema.id}")\` · fields: see field catalog`,
    ].join("\n");
  });
  return [
    "### Multi-object views (critical)",
    "Each object has its **own** schema_id — never reuse another section's id.",
    "When adding a second list/table, **mirror** the first section's edit pattern with that object's schema_id.",
    "Prefer declarative buttons so runtime wires clicks even if handlers break:",
    blocks.join("\n"),
  ].join("\n");
}

function buildSchemaBundles(schemas: CustomObjectSchemaListItem[]): LiveViewSchemaBundle[] {
  return schemas.map((schema) => ({
    schemaId: schema.id,
    schemaName: schema.name,
    apiName: schema.apiName,
    reverseLookups: getReverseLookupRelations(schema, schemas).map((relation) => {
      const child = schemas.find((item) => item.id === relation.childSchemaId);
      return {
        childSchemaId: relation.childSchemaId,
        childSchemaName: relation.childSchemaName,
        childSchemaApiName: child?.apiName ?? relation.childSchemaName,
        fieldApiName: relation.fieldApiName,
        fieldLabel: relation.fieldLabel,
      };
    }),
    fields: filterSchemaFieldsForLayoutDisplay(schema.fields).map((field) => ({
      apiName: field.apiName,
      name: field.name,
      type: field.type,
      required: field.required === true,
      selectOptions: isCountryFieldType(field.type)
        ? getCountrySelectOptions()
        : field.selectOptions,
      ...(field.type === "lookup"
        ? {
            displayKey: `${field.apiName}__display`,
            lookupTargetSchemaId: field.lookup?.targetSchemaId,
          }
        : {}),
    })),
  }));
}

function formatLiveViewFieldCatalog(schemas: CustomObjectSchemaListItem[]): string {
  return schemas
    .map((schema) => {
      const fieldLines = filterSchemaFieldsForLayoutDisplay(schema.fields).slice(0, 24).map((field) => {
        let detail = `type: \`${field.type}\``;
        if (field.type === "lookup") {
          detail += ` · show via \`OSTRATA.displayValue(record, "${field.apiName}", schemaId)\` or \`customData.${field.apiName}__display\` (never the UUID in \`customData.${field.apiName}\`)`;
        }
        if (field.selectOptions?.length) {
          const opts = field.selectOptions
            .slice(0, 8)
            .map((opt) => `\`${opt.apiName}\` (${opt.label})`)
            .join(", ");
          detail += ` · options: ${opts}`;
        }
        return `  - **${field.name}** (\`${field.apiName}\`) — ${detail}`;
      });
      return [
        `### ${schema.name}`,
        `- schema_id: \`${schema.id}\` · api: \`${schema.apiName}\``,
        fieldLines.join("\n") || "  - (no fields)",
      ].join("\n");
    })
    .join("\n\n");
}

function filtersForSchemas(
  schemas: CustomObjectSchemaListItem[],
  userPrompt: string,
): Record<string, PilotSearchFiltersSpec | undefined> {
  const inferred = inferLiveViewFiltersFromPrompt(userPrompt);
  if (!inferred) {
    return {};
  }
  return Object.fromEntries(schemas.map((schema) => [schema.id, inferred]));
}

async function buildSeedData(
  organizationId: string,
  schemas: CustomObjectSchemaListItem[],
  userPrompt: string,
): Promise<LiveViewSeedRecord[]> {
  const supabase = await createClient();
  const records: LiveViewSeedRecord[] = [];
  const filtersBySchemaId = filtersForSchemas(schemas, userPrompt);

  for (const schema of schemas) {
    const { listFilters } = resolveReportListFilters(
      schema,
      filtersBySchemaId[schema.id],
      userPrompt,
    );

    const listed = await listPilotRecords(supabase, {
      organizationId,
      schema,
      limit: SEED_LIMIT_PER_SCHEMA,
      filters: listFilters,
    });
    if (!listed.ok) continue;

    for (const record of listed.records) {
      const customData: Record<string, string> = {};
      for (const [key, value] of Object.entries(record.customData)) {
        if (value == null) continue;
        customData[key] = String(value);
      }
      records.push({
        id: record.id,
        name: record.name,
        schemaId: schema.id,
        schemaName: schema.name,
        customData,
        createdAt: record.createdAt,
        updatedAt: record.updatedAt,
      });
    }
  }

  return records;
}

async function buildLiveViewRuntimeSeed(
  organizationId: string,
  schemas: CustomObjectSchemaListItem[],
  userPrompt: string,
): Promise<{
  seed: LiveViewRuntimeSeed;
  pilotDatasets: Record<string, PilotDashboardDataSet>;
}> {
  const filtersBySchemaId = filtersForSchemas(schemas, userPrompt);
  const records = await buildSeedData(organizationId, schemas, userPrompt);

  let pilotDatasets: Record<string, PilotDashboardDataSet> = {};
  try {
    const dashData = await buildDashboardDataForSchemas(schemas, filtersBySchemaId);
    pilotDatasets = dashData.datasets;
  } catch {
    pilotDatasets = {};
  }

  const supabase = await createClient();
  const workspaceDefaultCurrency = await getWorkspaceDefaultCurrency(
    supabase,
    organizationId,
  );

  let seed: LiveViewRuntimeSeed = {
    schemas: buildSchemaBundles(schemas),
    records,
    datasets: mapPilotDatasetsToLiveView(pilotDatasets),
  };
  seed = augmentLiveViewListDatasets(seed, schemas, workspaceDefaultCurrency);

  return {
    seed,
    pilotDatasets,
  };
}

function findStageLikeField(schema: CustomObjectSchemaListItem) {
  const preferred = ["stage", "status", "state", "phase", "type"];
  for (const api of preferred) {
    const field = schema.fields.find((f) => f.apiName === api);
    if (field?.selectOptions?.length) return field;
  }
  return schema.fields.find((f) => f.selectOptions?.length);
}

function formatLiveViewKanbanContext(schemas: CustomObjectSchemaListItem[]): string {
  return schemas
    .map((schema) => {
      const stageField = findStageLikeField(schema);
      if (!stageField) {
        return `- **${schema.name}** — no picklist column field; use any field or custom layout`;
      }
      const stages = (stageField.selectOptions ?? [])
        .map((opt) => `\`${opt.apiName}\` (${opt.label})`)
        .join(", ");
      return [
        `- **${schema.name}** — schema_id: \`${schema.id}\``,
        `  column field: \`${stageField.apiName}\` · picklist api names: ${stages || "(none)"}`,
        `  kanban suggestion: your HTML columns + draggable cards; on drop → \`OSTRATA.updateRecord({ values: { ${stageField.apiName}: "<api>" }, skipRefresh: true })\``,
      ].join("\n");
    })
    .join("\n");
}

function formatLiveViewRecordListContext(
  schemas: CustomObjectSchemaListItem[],
  seed: LiveViewRuntimeSeed,
): string {
  return schemas
    .map((schema) => {
      const prefix = liveViewSchemaKey(schema);
      const count = seed.records.filter((record) => record.schemaId === schema.id).length;
      const listKey = `${prefix}_list`;
      return [
        `- **${schema.name}** — schema_id: \`${schema.id}\`, api: \`${schema.apiName}\`, records: ${count}`,
        `  list dataset key: \`${listKey}\``,
      ].join("\n");
    })
    .join("\n");
}

function formatRelatedRecordsContext(schemas: CustomObjectSchemaListItem[]): string {
  const lines: string[] = [];
  for (const schema of schemas) {
    const relations = getReverseLookupRelations(schema, schemas);
    if (!relations.length) continue;
    const relationLines = relations.map(
      (rel) =>
        `  - **${rel.childSchemaName}** via \`${rel.fieldApiName}\` (child schema_id: \`${rel.childSchemaId}\`)`,
    );
    lines.push(`### ${schema.name} (\`${schema.apiName}\`)`, ...relationLines);
  }
  if (!lines.length) {
    return "- No lookup relationships detected between scoped objects.";
  }
  return [
    "### Related records (lookup relationships)",
    "When the user wants to see **related** / **child** records under a parent row, use the runtime pattern below — do **not** hand-roll broken expand/collapse.",
    "",
    lines.join("\n\n"),
  ].join("\n");
}

function buildLiveViewBindingInstructions(
  schemas: CustomObjectSchemaListItem[],
  seed: LiveViewRuntimeSeed,
): string {
  const exampleSchema = schemas[0];
  const examplePrefix = exampleSchema ? liveViewSchemaKey(exampleSchema) : "contacts";
  const exampleId = exampleSchema?.id ?? "SCHEMA_ID";

  return [
    "## Data catalog (bind to real workspace data)",
    "",
    "### Field reference (use displayValue for lookups and picklists)",
    formatLiveViewFieldCatalog(schemas),
    "",
    "### Records in seed",
    formatLiveViewRecordListContext(schemas, seed),
    "",
    `- Total records: ${seed.records.length}`,
    seed.records.length > 0
      ? `- Sample: ${JSON.stringify(seed.records[0]).slice(0, 500)}`
      : "- No records matched filters — show empty state in your UI.",
    "",
    "### How to render (you choose the UX)",
    "- **Custom table/list:** DOMContentLoaded → `OSTRATA.recordsForSchema(schemaId)` → build rows; use `OSTRATA.displayValue(record, fieldApi, schemaId)` for every column.",
    "- **Editable list (required when user wants to change records):** `data-edit-record` and/or `data-row-record` with `data-row-action=\"edit\"` (default) → `OSTRATA.openRecordEditor`. Opens the **runtime left sidebar** with all field types (including lookups).",
    "- **Read-only detail (only if user asks):** `data-row-action=\"detail\"` or `data-detail-record` → `OSTRATA.openRecordDetail`.",
    "- **Charts/metrics:** `OSTRATA.renderDataset(el, 'dataset_key')` — keys from catalog below.",
    `- Example dataset keys: \`${examplePrefix}_list\`, \`${examplePrefix}_by_type\`, \`${examplePrefix}_total\`, \`${examplePrefix}_by_created_date\``,
    "",
    "### Dataset keys per object (use exact prefix — singular api name)",
    formatDatasetKeysPerSchema(schemas),
    "",
    "### Date-filtered growth charts (from/to date pickers — required pattern)",
    "```html",
    `<input type="date" id="fromDate" />`,
    `<input type="date" id="toDate" />`,
    `<button type="button" class="ostrata-btn" data-live-chart-update="#growthChart">Update Chart</button>`,
    `<div id="growthChart" class="ostrata-chart" data-live-chart="created_date" data-chart="line" data-schema-id="${exampleId}" data-from-input="#fromDate" data-to-input="#toDate"></div>`,
    "```",
    "- **Do NOT** encode dates in `data-key`. Runtime filters `OSTRATA.recordsForSchema` client-side.",
    "- On Update click, `data-live-chart-update` re-renders the chart. Or call `OSTRATA.renderLiveChart(el)` in your JS.",
    `- Pre-built timeline dataset (no date filter): \`data-key="${examplePrefix}_by_created_date"\` + \`data-chart="line"\`.`,
    `- **Create record:** \`<button type="button" data-create-record data-schema-id="${exampleId}">New ${exampleSchema?.name ?? "record"}</button>\` → \`OSTRATA.openRecordCreator({ schemaId })\`.`,
    `- **Delete record:** \`<button type="button" data-delete-record data-record-id="{id}" data-schema-id="${exampleId}">Delete</button>\` → \`OSTRATA.deleteRecordWithConfirm({ recordId, schemaId, recordLabel })\`.`,
    "- **Permissions:** runtime shows in-view banner if user lacks Create/Edit/Delete — contact workspace admin.",
    "",
    formatRelatedRecordsContext(schemas),
    "",
    "### Kanban / column boards (suggestions — you implement)",
    formatLiveViewKanbanContext(schemas),
    "",
    "### Optional escape hatches (avoid unless user wants a generic widget)",
    `- \`data-record-list\` / empty \`data-kanban\` — runtime auto-builds basic UI and **replaces** empty containers only.`,
    `- \`data-key="${examplePrefix}_list"\` + \`OSTRATA.renderDataset\` — pre-built table dataset.`,
    "",
    "- Do NOT use skeleton loaders, Chart.js, or hardcoded fake rows.",
    "- Do NOT show lookup UUIDs — always `displayValue` or `__display` keys.",
    formatMultiObjectViewGuidance(schemas),
  ]
    .filter(Boolean)
    .join("\n");
}

function buildGenerationPrompt(input: {
  locale?: AppLocale;
  userPrompt: string;
  schemas: CustomObjectSchemaListItem[];
  seed: LiveViewRuntimeSeed;
  pilotDatasets: Record<string, PilotDashboardDataSet>;
}): string {
  const datasetCatalog = formatDashboardDataCatalog(input.pilotDatasets);

  return buildGenerationUserPrompt({
    locale: input.locale,
    userPrompt: input.userPrompt,
    datasetCatalog,
    bindingInstructions: buildLiveViewBindingInstructions(input.schemas, input.seed),
  });
}

/**
 * Live-view routing under quality presets: maps classified complexity onto
 * preset pools with a quality floor (never Cheapest pools; interactive →
 * Best complex). Flag off → legacy pinned/tiered model id unchanged.
 */
async function resolveLiveViewModelRouting(input: {
  organizationId: string;
  tier: LiveViewComplexityTier;
  legacyModelId: string;
}): Promise<{
  modelId: string;
  qualityPreset: string | null;
  taskTier: string | null;
}> {
  if (!isAiGatewayEnabled()) {
    return { modelId: input.legacyModelId, qualityPreset: null, taskTier: null };
  }
  const { preset } = await resolveOrganizationAiQualityPreset(input.organizationId);
  const mapped = resolveLiveViewPresetSlug(preset, input.tier);
  return {
    modelId: mapped.slug,
    qualityPreset: mapped.effectivePreset,
    taskTier: mapped.tier,
  };
}

async function generateLiveViewHtml(input: {
  organizationId: string;
  prompt: string;
  systemPrompt: string;
  userPrompt: string;
  modelId: string;
  callSite: "live_view_gen" | "live_view_modify";
  maxOutputTokens?: number;
  /** Gateway path metadata for usage transparency. */
  qualityPreset?: string | null;
  taskTier?: string | null;
  locale?: AppLocale;
}): Promise<{ ok: true; html: string } | { ok: false; error: string }> {
  if (!hasPilotAiConfigured()) {
    return { ok: false, error: "Pilot AI is not configured on the server." };
  }

  // Credit gate inside the executor — live views are also generated outside
  // the Pilot turn (dashboard actions, modify flows).
  const credits = await checkOrganizationAiCredits(input.organizationId);
  if (!credits.ok) {
    return { ok: false, error: pilotCreditsExhaustedMember(input.locale ?? "en") };
  }

  let model;
  try {
    // Gateway path: modelId is already a Gateway slug mapped from the org's
    // quality preset. Legacy path: pinned catalog id via provider keys.
    model = isAiGatewayEnabled()
      ? resolveGatewayLanguageModel(input.modelId)
      : resolvePilotLanguageModel(input.modelId);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not initialize AI model.";
    return { ok: false, error: message };
  }

  try {
    const result = await generateText({
      model,
      instructions: input.systemPrompt,
      prompt: input.userPrompt,
      maxOutputTokens: input.maxOutputTokens ?? 16000,
      maxRetries: 4,
    });

    await debitOrganizationAiCredits({
      organizationId: input.organizationId,
      callSite: input.callSite,
      modelId: input.modelId,
      qualityPreset: input.qualityPreset,
      usage: usageFromAiSdkResult(result),
      promptText: input.userPrompt,
      completionText: result.text,
    });

    const html = extractHtmlFromModelOutput(result.text);
    if (!html) {
      return { ok: false, error: "Model returned empty HTML." };
    }

    await recordOrganizationAiUsage({
      organizationId: input.organizationId,
      callSite: input.callSite,
      usage: usageFromAiSdkResult(result),
      promptText: input.userPrompt,
      completionText: result.text,
      modelId: input.modelId,
      qualityPreset: input.qualityPreset,
      taskTier: input.taskTier,
    });

    return { ok: true, html };
  } catch (err) {
    // A failed generation still burned input tokens — debit the estimate.
    await debitOrganizationAiCredits({
      organizationId: input.organizationId,
      callSite: input.callSite,
      modelId: input.modelId,
      qualityPreset: input.qualityPreset,
      promptText: input.userPrompt,
    });
    const message = formatDashScopeFetchError(err);
    return { ok: false, error: message };
  }
}

export function buildLiveViewUrl(viewId: string, locale: AppLocale = "en"): string {
  return getPathname({
    locale,
    href: { pathname: "/dashboard/views/[id]", params: { id: viewId } },
  });
}

export function buildLiveViewMcpResource(
  viewId: string,
  title: string,
  locale: AppLocale = "en",
): LiveViewMcpResource {
  return {
    uri: liveViewMcpResourceUri(viewId),
    url: buildLiveViewUrl(viewId, locale),
    title,
    viewId,
  };
}

export type CreateLiveViewResult =
  | {
      ok: true;
      meta: PilotLiveViewLinkMeta;
      message: string;
      viewId: string;
    }
  | { ok: false; error: string };

export async function createLiveView(input: {
  schemas: CustomObjectSchemaListItem[];
  toolInput: CreateLiveViewInput;
  userMessage: string;
  organizationId: string;
  userId: string;
  pilotModel: string | null;
  liveViewModel: string | null;
  liveViewModelMode: string | null;
  sourceThreadId?: string | null;
  locale?: AppLocale;
}): Promise<CreateLiveViewResult> {
  let prompt = (input.toolInput.prompt ?? input.userMessage).trim();
  const locale = input.locale ?? "en";
  if (!prompt) {
    return { ok: false, error: pilotLiveViewPromptRequired(locale) };
  }

  // The tool schema accepts structured filters; fold them into the prompt so
  // generation (and later regeneration) honors them instead of dropping them.
  const filters = input.toolInput.filters;
  if (filters && Object.keys(filters).length > 0) {
    prompt = `${prompt}\n\nApply these filters to the data shown: ${JSON.stringify(filters)}`;
  }

  const resolved = resolveSchemasForLiveView(input.schemas, input.toolInput, prompt, locale);
  if ("error" in resolved) {
    return { ok: false, error: resolved.error };
  }

  const legacyResolution = resolveLiveViewModel({
    prompt,
    objectCount: resolved.length,
    liveViewModel: input.liveViewModel,
    liveViewModelMode: input.liveViewModelMode,
    pilotModel: input.pilotModel,
  });
  const tier = legacyResolution.tier;

  // Gateway path maps live-view complexity onto the org preset pools
  // (interactive → complex cell with a quality floor). `live_view_model*`
  // columns are read-only legacy — only used when the flag is off.
  const routing = await resolveLiveViewModelRouting({
    organizationId: input.organizationId,
    tier,
    legacyModelId: legacyResolution.modelId,
  });
  const modelId = routing.modelId;

  const { seed, pilotDatasets } = await buildLiveViewRuntimeSeed(
    input.organizationId,
    resolved,
    prompt,
  );
  const seedRecords = seed.records;

  const gen = await generateLiveViewHtml({
    organizationId: input.organizationId,
    prompt,
    systemPrompt: getLiveViewGenerationPrompt(input.locale ?? "en"),
    userPrompt: buildGenerationPrompt({
      locale,
      userPrompt: prompt,
      schemas: resolved,
      seed,
      pilotDatasets,
    }),
    modelId,
    callSite: "live_view_gen",
    qualityPreset: routing.qualityPreset,
    taskTier: routing.taskTier,
    locale,
  });

  if (!gen.ok) {
    return { ok: false, error: gen.error };
  }

  const title =
    input.toolInput.title?.trim() ||
    prompt.slice(0, 80).replace(/\s+/g, " ").trim() ||
    "Live view";

  const context: LiveViewContext = {
    schemaIds: resolved.map((s) => s.id),
    schemaNames: resolved.map((s) => s.name),
    modelId,
    complexityTier: tier,
    seedRecordCount: seedRecords.length,
  };

  const writeAccess = await resolveLiveViewWriteAccess({
    organizationId: input.organizationId,
    userId: input.userId,
  });
  if (!writeAccess.ok) {
    return { ok: false, error: writeAccess.error };
  }

  const inserted = await insertLiveView(writeAccess.client, {
    organizationId: input.organizationId,
    ownerUserId: input.userId,
    title,
    prompt,
    html: finalizeLiveViewHtml(gen.html, resolved.map((schema) => schema.id)),
    context,
    sourceThreadId: input.sourceThreadId ?? null,
  });

  if (!inserted.ok) {
    return { ok: false, error: inserted.error };
  }

  const url = buildLiveViewUrl(inserted.view.id, input.locale ?? "en");
  const mcp = buildLiveViewMcpResource(inserted.view.id, title, input.locale ?? "en");

  const meta: PilotLiveViewLinkMeta = {
    type: "live_view_link",
    viewId: inserted.view.id,
    title,
    url,
    mcpUri: mcp.uri,
  };

  return {
    ok: true,
    viewId: inserted.view.id,
    meta,
    message: pilotLiveViewCreatedMessage(input.locale ?? "en", title, url),
  };
}

export type ModifyLiveViewResult =
  | { ok: true; viewId: string; htmlVersion: number; message: string }
  | { ok: false; error: string };

export async function modifyLiveView(input: {
  viewId: string;
  changeRequest: string;
  regenerateFromPrompt?: boolean;
  organizationId: string;
  userId: string;
  liveViewModel: string | null;
  liveViewModelMode: string | null;
  pilotModel: string | null;
  locale?: AppLocale;
}): Promise<ModifyLiveViewResult> {
  const supabase = await createClient();
  const loaded = await getLiveViewById(supabase, input.viewId, input.userId);
  if (!loaded.ok) {
    return { ok: false, error: loaded.error };
  }

  if (!loaded.view.isOwner) {
    return { ok: false, error: "Only the view owner can modify this view." };
  }

  const prompt = input.regenerateFromPrompt
    ? loaded.view.prompt
    : input.changeRequest.trim();
  if (!prompt) {
    return { ok: false, error: "Describe what to change." };
  }

  const schemaLoad = await loadPilotSchemas(supabase, input.organizationId);
  const allSchemas = schemaLoad.schemas ?? [];
  const targetSchemas = resolveLiveViewSchemaScope(allSchemas, {
    contextSchemaIds: loaded.view.context.schemaIds,
    originalPrompt: loaded.view.prompt,
    changeRequest: input.regenerateFromPrompt ? undefined : input.changeRequest,
    storedHtml: loaded.view.html,
  });

  const legacyResolution = resolveLiveViewModel({
    prompt,
    objectCount: targetSchemas.length,
    liveViewModel: input.liveViewModel,
    liveViewModelMode: input.liveViewModelMode,
    pilotModel: input.pilotModel,
  });
  const routing = await resolveLiveViewModelRouting({
    organizationId: input.organizationId,
    tier: legacyResolution.tier,
    legacyModelId: legacyResolution.modelId,
  });
  const modelId = routing.modelId;

  const { seed, pilotDatasets } = await buildLiveViewRuntimeSeed(
    input.organizationId,
    targetSchemas,
    `${loaded.view.prompt}\n${input.changeRequest}`,
  );

  const datasetCatalog = formatDashboardDataCatalog(pilotDatasets);

  const changeText = input.regenerateFromPrompt
    ? loaded.view.prompt
    : input.changeRequest;
  const interactionVerify = buildLiveViewInteractionVerificationBlock(changeText);
  const designVerify = buildLiveViewDesignVerificationBlock(changeText);

  const userPrompt = buildModifyUserPrompt({
    locale: input.locale,
    originalPrompt: loaded.view.prompt,
    changeRequest: input.changeRequest,
    regenerateFromPrompt: input.regenerateFromPrompt ?? false,
    designModifyHint: LIVE_VIEW_DESIGN_MODIFY_HINT,
    interactionVerify,
    designVerify,
    datasetCatalog,
    bindingInstructions: buildLiveViewBindingInstructions(targetSchemas, seed),
    currentHtml: loaded.view.html,
  });

  const gen = await generateLiveViewHtml({
    organizationId: input.organizationId,
    prompt,
    systemPrompt: getLiveViewModifyPrompt(input.locale ?? "en"),
    userPrompt,
    modelId,
    callSite: "live_view_modify",
    maxOutputTokens: loaded.view.html.length > 40_000 ? 32_000 : 24_000,
    qualityPreset: routing.qualityPreset,
    taskTier: routing.taskTier,
    locale: input.locale,
  });

  if (!gen.ok) {
    return { ok: false, error: gen.error };
  }

  const finalizedHtml = finalizeLiveViewHtml(
    finalizeLiveViewDesignHtml(
      loaded.view.html,
      gen.html,
      input.regenerateFromPrompt ? loaded.view.prompt : input.changeRequest,
    ),
    resolveRepairSchemaIds({
      contextSchemaIds: loaded.view.context.schemaIds,
      targetSchemaIds: targetSchemas.map((schema) => schema.id),
    }),
  );

  const writeAccess = await resolveLiveViewWriteAccess({
    organizationId: input.organizationId,
    userId: input.userId,
  });
  if (!writeAccess.ok) {
    return { ok: false, error: writeAccess.error };
  }

  const nextVersion = loaded.view.htmlVersion + 1;
  const nextContext = buildLiveViewContextFromSchemas(
    targetSchemas,
    loaded.view.context,
    seed.records.length,
  );
  const updated = await updateLiveViewHtml(writeAccess.client, input.viewId, {
    html: finalizedHtml,
    htmlVersion: nextVersion,
    context: nextContext,
  });

  if (!updated.ok) {
    return { ok: false, error: updated.error };
  }

  return {
    ok: true,
    viewId: input.viewId,
    htmlVersion: nextVersion,
    message: "View updated.",
  };
}

export async function loadLiveViewRuntimeSeed(
  viewId: string,
  schemas: CustomObjectSchemaListItem[],
): Promise<LiveViewRuntimeSeed | null> {
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const loaded = await getLiveViewById(supabase, viewId, membership.userId);
  if (!loaded.ok) {
    return null;
  }

  const targetSchemas = resolveLiveViewSchemaScope(schemas, {
    contextSchemaIds: loaded.view.context.schemaIds,
    originalPrompt: loaded.view.prompt,
    storedHtml: loaded.view.html,
  });

  const built = await buildLiveViewRuntimeSeed(
    membership.organizationId,
    targetSchemas,
    loaded.view.prompt,
  );

  const capabilities = await getMemberPermissionCapabilities(
    supabase,
    membership.organizationId,
    membership.userId,
  );
  const permissions = Object.fromEntries(
    targetSchemas.map((schema) => [
      schema.id,
      getSchemaRecordPermissions(capabilities, schema.id),
    ]),
  );

  return { ...built.seed, permissions };
}
