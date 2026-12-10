import { z } from "zod";

import { resolveObjectSchema } from "@/lib/operations/resolve-object-schema";
import { createClient } from "@/lib/supabase/server";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { ToolExecuteResult, ToolRegistryContext } from "@/lib/ai/tool-registry/types";

export const groupByRecordsInputSchema = z.object({
  object_name: z
    .string()
    .describe("Object display name or apiName (e.g. Deals, deals)."),
  field: z
    .string()
    .describe(
      "Field apiName (or label) to group by — a categorical field works best (picklist, text, or checkbox), e.g. stage, status, industry.",
    ),
  limit: z
    .number()
    .int()
    .min(1)
    .max(100)
    .optional()
    .describe("Max distinct groups to return, ordered by count descending. Default 25."),
});

export type GroupByRecordsResult = { value: string; count: number };

/**
 * Exact SQL GROUP BY COUNT(*) for one field on one object — see
 * group_by_custom_records() migration for the aggregation itself.
 * Use for "by/per/breakdown" questions instead of pulling every record.
 */
export async function executeGroupByRecords(
  ctx: ToolRegistryContext,
  args: unknown,
): Promise<ToolExecuteResult> {
  const parsed = groupByRecordsInputSchema.safeParse(args);
  if (!parsed.success) {
    return {
      ok: false,
      result: { error: "Invalid arguments", issues: parsed.error.issues },
      error: "Invalid arguments for group_by",
    };
  }

  const resolved = resolveObjectSchema(ctx.schemas, parsed.data.object_name, ctx.locale);
  if ("error" in resolved) {
    return { ok: false, result: { error: resolved.error }, error: resolved.error };
  }

  const schema = resolved.schema;
  const field = schema.fields.find(
    (f) => f.apiName === parsed.data.field || f.name === parsed.data.field,
  );
  if (!field) {
    const error =
      ctx.locale === "fr"
        ? `Champ "${parsed.data.field}" introuvable sur ${schema.name}.`
        : `Field "${parsed.data.field}" not found on ${schema.name}.`;
    return { ok: false, result: { error }, error };
  }

  const groups = await groupByCustomRecordsForSchema({
    organizationId: ctx.organizationId,
    schema,
    field: field.apiName,
    limit: parsed.data.limit ?? 25,
  });

  if (groups === null) {
    const error = "Failed to group records";
    return { ok: false, result: { error }, error };
  }

  const summary = groups.map((g) => `${g.value} (${g.count})`).join(", ") || "—";
  const userMessage =
    ctx.locale === "fr"
      ? `Répartition de **${schema.name}** par **${field.name}** : ${summary}`
      : `**${schema.name}** grouped by **${field.name}**: ${summary}`;

  if (ctx.runState) {
    ctx.runState.reportResultMessage = userMessage;
  }

  return {
    ok: true,
    result: {
      object: schema.apiName,
      objectLabel: schema.name,
      field: field.apiName,
      fieldLabel: field.name,
      groups,
    },
    userMessage,
  };
}

export async function groupByCustomRecordsForSchema(input: {
  organizationId: string;
  schema: Pick<CustomObjectSchemaListItem, "id">;
  field: string;
  limit: number;
}): Promise<GroupByRecordsResult[] | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("group_by_custom_records", {
    p_org_id: input.organizationId,
    p_schema_id: input.schema.id,
    p_field: input.field,
    p_limit: input.limit,
  });

  if (error) {
    console.error("[tool-registry] group_by", error);
    return null;
  }

  return ((data ?? []) as { value: string | null; count: number | string }[]).map((row) => ({
    value: row.value ?? "(empty)",
    count: Number(row.count),
  }));
}
