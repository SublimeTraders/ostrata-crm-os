import { z } from "zod";

import { resolveDatetimeSnapshot } from "@/lib/operations/resolve-relative-date";
import { createClient } from "@/lib/supabase/server";
import {
  getResolvedMemberTimezone,
  isValidIanaTimezone,
} from "@/lib/workspace/member-timezone";
import type { ToolExecuteResult, ToolRegistryContext } from "@/lib/ai/tool-registry/types";

export const resolveDatetimeInputSchema = z.object({
  phrase: z
    .string()
    .optional()
    .describe(
      "Relative date/time in the user's words (tomorrow, demain, next Friday 1pm, dans 3 jours). Omit for now.",
    ),
  timezone: z
    .string()
    .optional()
    .describe("IANA timezone from TODAY context (e.g. Europe/Paris). Optional."),
});

async function resolveToolTimezone(
  ctx: ToolRegistryContext,
  requested?: string,
): Promise<string> {
  const trimmed = requested?.trim();
  if (trimmed && isValidIanaTimezone(trimmed)) {
    return trimmed;
  }

  try {
    const supabase = await createClient();
    return await getResolvedMemberTimezone(supabase, ctx.organizationId, ctx.userId);
  } catch {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  }
}

/**
 * Authoritative calendar clock for the model — never invent years.
 */
export async function executeResolveDatetime(
  ctx: ToolRegistryContext,
  args: unknown,
): Promise<ToolExecuteResult> {
  const parsed = resolveDatetimeInputSchema.safeParse(args ?? {});
  if (!parsed.success) {
    return {
      ok: false,
      result: { error: "Invalid arguments", issues: parsed.error.issues },
      error: "Invalid arguments for resolve_datetime",
    };
  }

  const timezone = await resolveToolTimezone(ctx, parsed.data.timezone);
  const snapshot = resolveDatetimeSnapshot({
    phrase: parsed.data.phrase,
    timezone,
  });

  return {
    ok: true,
    result: snapshot,
  };
}
