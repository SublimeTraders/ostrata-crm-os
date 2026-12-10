import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { resolveSearchFilters } from "@/lib/ai/augment-search-filters";
import { resolveObjectSchema } from "@/lib/operations/resolve-object-schema";
import {
  applyPilotPostFetchFilters,
  describePilotFilters,
  pilotFiltersNeedPostFetch,
} from "@/lib/operations/pilot-record-filters";
import { RECORD_LIST_LIMITS } from "@/lib/operations/pilot-search-config";
import { createClient } from "@/lib/supabase/server";
import { listPilotRecords } from "@/lib/workspace/pilot-records";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { AppLocale } from "@/i18n/config";
import { appendCountToRunState } from "@/lib/ai/aggregate-count-results";
import { detectReplyLanguageFromText } from "@/lib/ai/user-context/build-user-context";
import { formatObjectPlural } from "@/lib/operations/format-object-label";
import type { ToolExecuteResult, ToolRegistryContext } from "@/lib/ai/tool-registry/types";

const fieldFilterSchema = z.object({
  field: z.string(),
  operator: z
    .enum(["eq", "gt", "gte", "lt", "lte", "is_empty", "is_not_empty"])
    .optional(),
  value: z.string().optional(),
  values: z.array(z.string()).optional(),
});

/** Prefer message language (and optional replyLanguage) over UI locale for tool copy. */
function resolveCountReplyLocale(ctx: ToolRegistryContext): AppLocale {
  const preferred = ctx.replyLanguage?.trim().toLowerCase();
  if (preferred === "fr" || preferred === "en") {
    return preferred;
  }
  if (ctx.userMessage?.trim()) {
    const detected = detectReplyLanguageFromText(ctx.userMessage);
    if (detected === "fr" || detected === "en") {
      return detected;
    }
  }
  return ctx.locale;
}

export const countRecordsInputSchema = z.object({
  object_name: z
    .string()
    .describe(
      "Object display name or apiName (e.g. Contacts, contacts). Required for exact totals.",
    ),
  filters: z
    .object({
      created_date_range: z
        .enum(["today", "yesterday", "this_week", "last_week", "this_month", "last_month"])
        .optional(),
      updated_date_range: z
        .enum(["today", "yesterday", "this_week", "last_week", "this_month", "last_month"])
        .optional(),
      text_search: z.string().max(80).optional(),
      field_filters: z.array(fieldFilterSchema).optional(),
      has_related: z
        .object({
          child_object: z.string(),
          exists: z.boolean().optional(),
        })
        .optional(),
      has_attachments: z.boolean().optional(),
    })
    .optional()
    .describe(
      "Optional WHERE criteria for filtered totals (e.g. amount gt 1000). Same shape as search_records filters.",
    ),
});

/**
 * Exact COUNT for an object — uncapped for unfiltered totals; filtered totals
 * scan up to RECORD_LIST_LIMITS.maxScanRows with the same filter engine as search.
 * Use for "how many / combien" — never search_records for totals.
 * @param supabase Optional Supabase client (required for MCP/service contexts without cookies)
 */
export async function executeCountRecords(
  ctx: ToolRegistryContext,
  args: unknown,
  supabase?: SupabaseClient,
): Promise<ToolExecuteResult> {
  const parsed = countRecordsInputSchema.safeParse(args);
  if (!parsed.success) {
    return {
      ok: false,
      result: { error: "Invalid arguments", issues: parsed.error.issues },
      error: "Invalid arguments for count",
    };
  }

  const resolved = resolveObjectSchema(
    ctx.schemas,
    parsed.data.object_name,
    ctx.locale,
  );
  if ("error" in resolved) {
    return {
      ok: false,
      result: { error: resolved.error },
      error: resolved.error,
    };
  }

  const schema = resolved.schema;
  const filters = resolveSearchFilters(
    schema,
    parsed.data.filters,
    ctx.userMessage,
    { trustStructuredFilters: true, schemas: ctx.schemas },
  );
  const filterDescription = describePilotFilters(filters);
  const hasFilters =
    Boolean(filters.dateRange) ||
    filters.fields.length > 0 ||
    Boolean(filters.textSearch?.phrases.length) ||
    pilotFiltersNeedPostFetch(filters);

  let count: number | null;
  let truncated = false;

  const client = supabase ?? (await createClient());

  if (!hasFilters) {
    count = await countCustomRecordsForSchema(client, {
      organizationId: ctx.organizationId,
      schema,
    });
  } else {
    const counted = await countCustomRecordsWithFilters(client, {
      organizationId: ctx.organizationId,
      schema,
      filters,
      schemas: ctx.schemas,
    });
    count = counted.count;
    truncated = counted.truncated;
  }

  if (count === null) {
    return {
      ok: false,
      result: { error: "Failed to count records" },
      error: "Failed to count records",
    };
  }

  const replyLocale = resolveCountReplyLocale(ctx);
  const label = formatObjectPlural(schema.name, replyLocale);
  const filterPart = filterDescription ? ` (${filterDescription})` : "";
  const userMessage =
    replyLocale === "fr"
      ? hasFilters
        ? truncated
          ? `Vous avez **${count}+** ${label}${filterPart} (échantillon — total peut être plus élevé).`
          : `Vous avez **${count}** ${label}${filterPart}.`
        : `Vous avez **${count}** ${label} au total.`
      : hasFilters
        ? truncated
          ? `You have **${count}+** ${label}${filterPart} (sampled — total may be higher).`
          : `You have **${count}** ${label}${filterPart}.`
        : `You have **${count}** ${label} in total.`;

  if (ctx.runState) {
    if (!hasFilters) {
      appendCountToRunState(
        ctx.runState,
        { objectLabel: label, count, truncated },
        replyLocale,
      );
    } else {
      // Filtered counts stay single-shot (do not mix into workspace totals).
      ctx.runState.countResultMessage = userMessage;
      ctx.runState.countResults = [{ objectLabel: label, count, truncated }];
    }
    // Never attach a record_list meta for count — cards would show unfiltered rows.
    if (ctx.runState.meta?.type === "record_list") {
      delete ctx.runState.meta;
    }
  }

  return {
    ok: true,
    result: {
      object: schema.apiName,
      objectLabel: label,
      count,
      truncated,
      filter_summary: filterDescription,
    },
    userMessage,
  };
}

export async function countCustomRecordsForSchema(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    schema: Pick<CustomObjectSchemaListItem, "id">;
  },
): Promise<number | null> {
  const { count, error } = await supabase
    .from("custom_records")
    .select("id", { count: "exact", head: true })
    .eq("org_id", input.organizationId)
    .eq("schema_id", input.schema.id);

  if (error) {
    console.error("[tool-registry] count", error);
    return null;
  }

  return count ?? 0;
}

async function countCustomRecordsWithFilters(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    schema: CustomObjectSchemaListItem;
    filters: ReturnType<typeof resolveSearchFilters>;
    schemas: CustomObjectSchemaListItem[];
  },
): Promise<{ count: number | null; truncated: boolean }> {
  const scanLimit = RECORD_LIST_LIMITS.maxScanRows;
  const listResult = await listPilotRecords(supabase, {
    organizationId: input.organizationId,
    schema: input.schema,
    limit: scanLimit,
    filters: {
      dateRange: input.filters.dateRange,
      fieldFilters: input.filters.fields,
      textSearch: input.filters.textSearch,
    },
  });

  if (!listResult.ok) {
    console.error("[tool-registry] count filtered", listResult.error);
    return { count: null, truncated: false };
  }

  let records = listResult.records;
  if (pilotFiltersNeedPostFetch(input.filters)) {
    records = await applyPilotPostFetchFilters(supabase, {
      organizationId: input.organizationId,
      parentSchema: input.schema,
      records,
      filters: input.filters,
      schemas: input.schemas,
    });
  }

  return {
    count: records.length,
    truncated: Boolean(listResult.hasMore) || records.length >= scanLimit,
  };
}
