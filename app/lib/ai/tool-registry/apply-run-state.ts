import { appendCountToRunState } from "@/lib/ai/aggregate-count-results";
import { accumulateCreatedMeta } from "@/lib/ai/tool-registry/merge-created-meta";
import type { ToolExecuteResult, ToolRegistryContext } from "@/lib/ai/tool-registry/types";

/** Mirror tool results into the shared turn runState bag used by runPilotAiTurn. */
export function applySideEffectsToRunState(
  ctx: ToolRegistryContext,
  toolName: string,
  result: ToolExecuteResult,
) {
  const state = ctx.runState;
  if (!state) return;

  if (result.meta) {
    // Created-record cards accumulate across the turn (cascade / sequential
    // creates) instead of last-write-wins; everything else replaces.
    state.meta =
      result.meta.type === "record_created"
        ? accumulateCreatedMeta(state.meta, result.meta)
        : result.meta;
  }

  // A focused single-record answer supersedes earlier broad search cards —
  // don't render a leftover record list under a briefing about one record.
  if (
    result.ok &&
    (toolName === "get_record" || toolName === "get_record_briefing") &&
    state.meta?.type === "record_list"
  ) {
    state.meta = result.meta ?? undefined;
  }

  if (!result.userMessage) return;

  if (toolName === "count_records") {
    // Executor already appends via appendCountToRunState — do not last-write-wins.
    if ((state.countResults?.length ?? 0) > 0) {
      return;
    }
    const payload = result.result as
      | { objectLabel?: string; count?: number; truncated?: boolean }
      | undefined;
    if (payload && typeof payload.count === "number") {
      appendCountToRunState(
        state,
        {
          objectLabel: payload.objectLabel ?? "records",
          count: payload.count,
          truncated: payload.truncated,
        },
        ctx.locale,
      );
      return;
    }
    state.countResultMessage = result.userMessage;
    return;
  }

  if (toolName === "search_records") {
    state.searchResultMessage ??= result.userMessage;
    return;
  }

  if (toolName === "group_by_records") {
    state.reportResultMessage = result.userMessage;
    return;
  }

  if (
    toolName === "create_record" ||
    toolName === "create_related_records" ||
    toolName === "start_company_create" ||
    toolName === "prepare_followup_batch" ||
    toolName === "update_record" ||
    toolName === "delete_record"
  ) {
    if (result.ok) {
      const payload = result.result as
        | {
            pending_proposal?: boolean;
            awaiting_user_choice?: boolean;
            failed?: unknown[];
          }
        | undefined;
      // Interactive proposals / mode pickers did not insert a row.
      if (payload?.pending_proposal === true || payload?.awaiting_user_choice === true) {
        state.writeResultMessage = result.userMessage;
        return;
      }
      // Partial cascade: any failed step means the write is not fully successful.
      if (
        toolName === "create_related_records" &&
        Array.isArray(payload?.failed) &&
        payload.failed.length > 0
      ) {
        state.writeSucceeded = false;
        state.writeResultMessage = result.userMessage;
        return;
      }
      state.writeSucceeded = true;
      state.writeResultMessage = result.userMessage;
    } else {
      state.writeSucceeded = false;
      state.writeResultMessage =
        result.userMessage || result.error || state.writeResultMessage;
    }
    return;
  }

  if (toolName.includes("gmail")) {
    state.gmailResultMessage = result.userMessage;
    return;
  }

  if (toolName.includes("drive")) {
    state.driveResultMessage = result.userMessage;
    return;
  }

  if (
    toolName.includes("registry") ||
    toolName === "enrich_company" ||
    toolName.includes("bodacc") ||
    toolName.includes("dirigeant")
  ) {
    state.registryResultMessage = result.userMessage;
  }
}
