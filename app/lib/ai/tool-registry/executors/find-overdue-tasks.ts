import { z } from "zod";

import { compactSearchHitsForModel } from "@/lib/ai/serialize-record-for-model";
import { formatIsoDateLocal } from "@/lib/dates/format-iso-date";
import { getAppLocale } from "@/lib/i18n/locale";
import type { ToolExecuteResult, ToolRegistryContext } from "@/lib/ai/tool-registry/types";
import {
  applyFieldFilters,
  buildDateFieldFilter,
  buildFieldFilter,
  type FieldFilter,
} from "@/lib/operations/pilot-record-filters";
import { PILOT_SEARCH_LIMITS } from "@/lib/operations/pilot-search-config";
import { buildTextSearchFilter } from "@/lib/operations/pilot-text-search";
import { buildRecordListMeta } from "@/lib/operations/record-display";
import { resolveObjectSchema } from "@/lib/operations/resolve-object-schema";
import { createClient } from "@/lib/supabase/server";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { requireWorkspaceMembership } from "@/lib/workspace/membership";
import {
  listPilotRecords,
  type PilotRecordListItem,
} from "@/lib/workspace/pilot-records";
import { resolveWorkspaceUserDisplayName } from "@/lib/workspace/user-lookup";
import { ASSIGNEE_FIELD_API_NAME } from "@/lib/workspace/users-schema";
import { getWorkspaceDefaultCurrency } from "@/lib/workspace/workspace-settings";

export const findOverdueTasksInputSchema = z.object({
  limit: z.number().int().min(1).max(50).optional(),
  offset: z.number().int().min(0).max(10_000).optional(),
  /**
   * Set true when the user only wants the number (how many / combien / juste le chiffre).
   * The model decides this — the server does not parse the user message.
   */
  count_only: z.boolean().optional(),
  /**
   * When true, filter Tasks.assignee to the current user's display name.
   * Resolved server-side from the session profile.
   */
  assigned_to_me: z.boolean().optional(),
  /** Optional text filter (investor name, title fragment). */
  text_search: z.string().max(80).optional(),
});

function resolveTasksSchema(
  schemas: CustomObjectSchemaListItem[],
): CustomObjectSchemaListItem | null {
  for (const hint of ["Tasks", "tasks", "Taches", "taches"]) {
    const resolved = resolveObjectSchema(schemas, hint, "en");
    if (!("error" in resolved)) return resolved.schema;
  }
  return (
    schemas.find((s) => s.apiName?.toLowerCase() === "tasks") ??
    schemas.find((s) => s.name.toLowerCase() === "tasks") ??
    schemas.find((s) => s.name.toLowerCase() === "taches") ??
    null
  );
}

function isDoneStatus(row: PilotRecordListItem): boolean {
  const raw = String(row.customData?.status ?? "")
    .trim()
    .toLowerCase()
    .replace(/_/g, " ");
  return (
    raw === "done" ||
    raw === "completed" ||
    raw === "closed" ||
    raw === "finished" ||
    raw === "complete" ||
    raw === "terminé" ||
    raw === "terminee" ||
    raw === "terminée"
  );
}

/**
 * Deterministic overdue Tasks search: due_date before today and status not done
 * (blank status counts as open). Builds FieldFilters directly.
 */
export async function executeFindOverdueTasks(
  ctx: ToolRegistryContext,
  args: unknown,
): Promise<ToolExecuteResult> {
  const parsed = findOverdueTasksInputSchema.safeParse(args ?? {});
  if (!parsed.success) {
    return {
      ok: false,
      result: { error: "Invalid arguments", issues: parsed.error.issues },
      error: "Invalid arguments for find_overdue_tasks",
    };
  }

  const schema = resolveTasksSchema(ctx.schemas);
  if (!schema) {
    return {
      ok: false,
      result: { error: "Tasks object not found in this workspace" },
      error: "Tasks object not found in this workspace",
    };
  }

  const today = formatIsoDateLocal(new Date());
  const dueFilter = buildDateFieldFilter(schema, "due_date", "lt", today);
  if (!dueFilter) {
    return {
      ok: false,
      result: {
        error: "Tasks.due_date is missing or not a date/datetime field",
      },
      error: "Tasks.due_date is missing or not a date/datetime field",
    };
  }

  const fieldFilters: FieldFilter[] = [dueFilter];

  if (parsed.data.assigned_to_me) {
    try {
      const membership = await requireWorkspaceMembership();
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        const display = await resolveWorkspaceUserDisplayName(
          supabase,
          membership.organizationId,
          user.id,
        );
        if (display?.trim()) {
          const assignee = buildFieldFilter(
            schema,
            ASSIGNEE_FIELD_API_NAME,
            display.trim(),
          );
          if (assignee) fieldFilters.push(assignee);
        }
      }
    } catch {
      // Fall through without assignee filter if session resolve fails.
    }
  }

  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const locale = await getAppLocale();

  const countOnly = parsed.data.count_only === true;

  const displayLimit = countOnly
    ? PILOT_SEARCH_LIMITS.perSchemaFilteredFetch
    : Math.min(
        parsed.data.limit && parsed.data.limit > 0
          ? Math.floor(parsed.data.limit)
          : PILOT_SEARCH_LIMITS.globalDisplayLimit,
        PILOT_SEARCH_LIMITS.globalDisplayLimit,
      );
  const offset =
    typeof parsed.data.offset === "number" && Number.isFinite(parsed.data.offset)
      ? Math.max(0, Math.floor(parsed.data.offset))
      : 0;

  const textSearch = parsed.data.text_search?.trim()
    ? buildTextSearchFilter(parsed.data.text_search.trim(), "matching", "record_name")
    : null;

  const listResult = await listPilotRecords(supabase, {
    organizationId: membership.organizationId,
    schema,
    limit: PILOT_SEARCH_LIMITS.perSchemaFilteredFetch,
    offset: 0,
    orderBy: { column: "updated_at", ascending: true },
    filters: {
      fieldFilters,
      textSearch: textSearch ?? undefined,
    },
  });

  if (!listResult.ok) {
    return {
      ok: false,
      result: { error: listResult.error },
      error: listResult.error,
    };
  }

  let records = applyFieldFilters(schema, listResult.records, [dueFilter]);
  records = records.filter((row) => !isDoneStatus(row));

  const totalOverdue = records.length;
  const hasMore = !countOnly && totalOverdue > offset + displayLimit;
  const page = countOnly
    ? []
    : records.slice(offset, offset + displayLimit);

  const workspaceDefaultCurrency = await getWorkspaceDefaultCurrency(
    supabase,
    membership.organizationId,
  );
  const truncated = Boolean(listResult.truncated);

  const message =
    locale === "fr"
      ? totalOverdue === 0
        ? "Aucune tâche en retard."
        : countOnly
          ? String(totalOverdue)
          : `${totalOverdue} tâche${totalOverdue > 1 ? "s" : ""} en retard.`
      : totalOverdue === 0
        ? "No overdue tasks."
        : countOnly
          ? String(totalOverdue)
          : `Found ${totalOverdue} overdue task${totalOverdue === 1 ? "" : "s"}.`;

  const meta =
    countOnly || page.length === 0
      ? null
      : buildRecordListMeta(schema, page, {
          limit: displayLimit,
          workspaceDefaultCurrency,
          hasMore,
          truncated,
          totalCount: totalOverdue,
        });

  if (ctx.runState) {
    ctx.runState.bestSearchCount = totalOverdue;
    // Prefer count message so reply guard surfaces the number.
    ctx.runState.countResultMessage = countOnly
      ? message
      : undefined;
    ctx.runState.searchResultMessage = message;
    if (meta) {
      ctx.runState.meta = meta;
    } else if (countOnly) {
      // Do not leave a prior record_list card on a count-only ask.
      delete ctx.runState.meta;
    }
  }

  const compact =
    !countOnly && meta && page.length > 0
      ? compactSearchHitsForModel(meta.records, ctx.schemas)
      : [];

  return {
    ok: true,
    result: {
      schema_name: schema.name,
      count: totalOverdue,
      has_more: hasMore,
      count_only: countOnly,
      ...(truncated
        ? {
            truncated: true,
            warning:
              "Scan hit the row cap — more overdue tasks may exist. Page with offset or refine filters.",
          }
        : {}),
      as_of: today,
      filter: "due_date < today AND status not done (blank status included)",
      message,
      ...(compact.length > 0 ? { records: compact } : {}),
      offset,
      limit: displayLimit,
      ...(countOnly
        ? {
            hint: "Count-only request — reply with this exact count and do not list tasks.",
          }
        : hasMore
          ? {
              hint_pagination: `More overdue tasks remain. Call find_overdue_tasks again with offset=${offset + displayLimit} (same limit) until has_more is false, then continue the follow-up flow with the full set.`,
              hint: "Page all overdue tasks first (see hint_pagination). Then for each contact call get_contact_email_history and prepare_followup_batch — never claim email was sent.",
            }
          : {
              hint: "For each task contact, call get_contact_email_history before drafting a follow-up. Use prepare_followup_batch to queue drafts for user approval — never claim email was sent.",
            }),
    },
    meta,
    userMessage: message,
  };
}
