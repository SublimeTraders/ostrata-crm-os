import { z } from "zod";

import { executeCreateRecordTool } from "@/lib/ai/execute-pilot-tools";
import { pilotGlobalCreateDenied } from "@/lib/ai/pilot-ui-messages";
import { mergeCreatedMetas } from "@/lib/ai/tool-registry/merge-created-meta";
import type { ToolExecuteResult, ToolRegistryContext } from "@/lib/ai/tool-registry/types";
import type { PilotRecordCreatedMeta } from "@/lib/operations/types";

/**
 * Cascade multi-object create: several linked records in one natural-language
 * turn ("create contact X at company Y and draft a quote for product Z").
 *
 * - Steps run in dependency order (parents first). Later steps reference
 *   earlier records with `{{temp_id}}` placeholders in field values — replaced
 *   with the created record's display name (lookup fields resolve by name).
 * - Per-object create permission is enforced by the underlying create call
 *   (workspace member capabilities), on top of the global canCreate gate.
 * - Partial failure is honest: created records stay created (no rollback in
 *   v1); the result lists exactly what succeeded and what failed. Steps that
 *   depend on a failed step are skipped with a dependency error.
 * - Companies may be created directly here without the interactive
 *   start_company_create card (cascade is the documented stop-condition
 *   exception — the turn continues after this tool).
 */
export const createRelatedRecordsInputSchema = z.object({
  steps: z
    .array(
      z.object({
        temp_id: z
          .string()
          .min(1)
          .describe("Short handle for this record (e.g. company1, contact1) that later steps can reference"),
        object_name: z.string().describe("Object type to create on (display or api name)"),
        fields: z
          .record(z.string())
          .describe(
            "Field values keyed by api name. Reference an earlier step's record with {{temp_id}} — it is replaced by that record's name (use for lookup/relation fields like company or contact).",
          ),
      }),
    )
    .min(2)
    .max(6)
    .describe("Records to create in dependency order — parents (companies) before children (contacts, quotes, quote items)"),
});

type StepOutcome =
  | {
      temp_id: string;
      object_name: string;
      ok: true;
      record_id: string;
      record_name: string;
      schema_name: string;
    }
  | { temp_id: string; object_name: string; ok: false; error: string };

const PLACEHOLDER = /\{\{\s*([a-zA-Z0-9_-]+)\s*\}\}/g;

function substitutePlaceholders(
  value: string,
  createdNames: Map<string, string>,
): { value: string; missing: string[] } {
  const missing: string[] = [];
  const substituted = value.replace(PLACEHOLDER, (whole, tempId: string) => {
    const name = createdNames.get(tempId);
    if (name == null) {
      missing.push(tempId);
      return whole;
    }
    return name;
  });
  return { value: substituted, missing };
}

function summarize(outcomes: StepOutcome[], locale: string): string {
  const created = outcomes.filter((o) => o.ok);
  const failed = outcomes.filter((o) => !o.ok);
  const fr = locale === "fr";

  const parts: string[] = [];
  if (created.length > 0) {
    const list = created
      .map((o) => (o.ok ? `${o.schema_name} « ${o.record_name} »` : ""))
      .filter(Boolean)
      .join(", ");
    parts.push(
      fr
        ? `${created.length} enregistrement${created.length > 1 ? "s" : ""} lié${created.length > 1 ? "s" : ""} créé${created.length > 1 ? "s" : ""} : ${list}.`
        : `Created ${created.length} linked record${created.length > 1 ? "s" : ""}: ${list}.`,
    );
  }
  for (const f of failed) {
    if (f.ok) continue;
    parts.push(
      fr
        ? `Échec pour ${f.object_name} (${f.temp_id}) : ${f.error}`
        : `Failed to create ${f.object_name} (${f.temp_id}): ${f.error}`,
    );
  }
  return parts.join(" ");
}

export async function executeCreateRelatedRecords(
  ctx: ToolRegistryContext,
  args: unknown,
): Promise<ToolExecuteResult> {
  const parsed = createRelatedRecordsInputSchema.safeParse(args);
  if (!parsed.success) {
    return {
      ok: false,
      result: { error: "Invalid arguments", issues: parsed.error.issues },
      error: "Invalid arguments for create_related_records",
    };
  }

  if (!ctx.canCreate) {
    const error = pilotGlobalCreateDenied(ctx.locale);
    if (ctx.runState) ctx.runState.writeSucceeded = false;
    return { ok: false, result: { error }, error };
  }

  // Duplicate temp_ids would make placeholder resolution ambiguous.
  const seen = new Set<string>();
  for (const step of parsed.data.steps) {
    if (seen.has(step.temp_id)) {
      const error = `Duplicate temp_id "${step.temp_id}" — each step needs a unique handle.`;
      return { ok: false, result: { error }, error };
    }
    seen.add(step.temp_id);
  }

  const createdNames = new Map<string, string>();
  const failedTempIds = new Set<string>();
  const outcomes: StepOutcome[] = [];
  const createdMetas: PilotRecordCreatedMeta[] = [];

  for (const step of parsed.data.steps) {
    // Resolve {{temp_id}} references; skip steps depending on failed creates.
    const fields: Record<string, string> = {};
    let dependencyError: string | null = null;
    for (const [key, raw] of Object.entries(step.fields)) {
      const { value, missing } = substitutePlaceholders(raw, createdNames);
      const failedDep = missing.find((id) => failedTempIds.has(id));
      const unknownDep = missing.find((id) => !failedTempIds.has(id));
      if (failedDep) {
        dependencyError = `Depends on "${failedDep}", which failed to create.`;
        break;
      }
      if (unknownDep) {
        dependencyError = `References unknown temp_id "${unknownDep}" — steps must be in dependency order.`;
        break;
      }
      if (value.trim()) fields[key] = value;
    }

    if (dependencyError) {
      failedTempIds.add(step.temp_id);
      outcomes.push({
        temp_id: step.temp_id,
        object_name: step.object_name,
        ok: false,
        error: dependencyError,
      });
      continue;
    }

    ctx.runState?.toolCalls.push({ name: "upsert_record", status: "done" });

    // Per-object canCreate is enforced inside (member capabilities per schema).
    const result = await executeCreateRecordTool(
      {
        object_name: step.object_name,
        fields,
        user_message: ctx.userMessage,
      },
      ctx.locale,
    );

    if (!result.ok) {
      failedTempIds.add(step.temp_id);
      outcomes.push({
        temp_id: step.temp_id,
        object_name: step.object_name,
        ok: false,
        error: result.error ?? "Create failed.",
      });
      continue;
    }

    createdNames.set(step.temp_id, result.record_name ?? "");
    outcomes.push({
      temp_id: step.temp_id,
      object_name: step.object_name,
      ok: true,
      record_id: result.record_id ?? "",
      record_name: result.record_name ?? "",
      schema_name: result.schema_name ?? step.object_name,
    });
    if (result.meta?.type === "record_created") {
      createdMetas.push(result.meta);
    }
  }

  const createdCount = outcomes.filter((o) => o.ok).length;
  const failedCount = outcomes.length - createdCount;
  const message = summarize(outcomes, ctx.locale);
  const meta = mergeCreatedMetas(createdMetas) ?? null;

  if (ctx.runState) {
    // Only fully successful cascades count as writeSucceeded — partial
    // failure is surfaced as writeSucceeded=false so the reply guard
    // prefers the honest tool summary over a hallucinated "all done".
    ctx.runState.writeSucceeded = createdCount > 0 && failedCount === 0;
    if (message) ctx.runState.writeResultMessage = message;
    if (meta) ctx.runState.meta = meta;
  }

  return {
    ok: createdCount > 0,
    result: {
      created: outcomes.filter((o) => o.ok),
      failed: outcomes.filter((o) => !o.ok),
      summary: message,
    },
    meta,
    userMessage: message,
    error:
      createdCount === 0
        ? failedCount > 0
          ? message || "All cascade creates failed."
          : "Nothing to create."
        : undefined,
  };
}
