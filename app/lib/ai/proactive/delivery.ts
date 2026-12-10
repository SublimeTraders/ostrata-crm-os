import { createWorkspaceNotification } from "@/lib/notifications/workspace-notifications";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Extends workspace notification types for Pilot proactive nudges. */
export const PILOT_PROACTIVE_NOTIFICATION_TYPE = "pilot_proactive" as const;

export type ProactiveDeliveryChannel = "in_app" | "email" | "telegram" | "pilot_thread";

export type ProactiveDeliveryInput = {
  organizationId: string;
  userId: string;
  title: string;
  body: string;
  /** Dedup key components */
  ruleId: string;
  subjectRecordId?: string | null;
  channels?: ProactiveDeliveryChannel[];
  metadata?: Record<string, unknown>;
};

/**
 * Delivery adapter for proactive AgentRunner output.
 * v1: in-app workspace_notifications. Email/Telegram/thread = next phase hooks.
 */
export async function deliverProactiveNudge(
  supabase: SupabaseClient,
  input: ProactiveDeliveryInput,
): Promise<{ ok: boolean }> {
  const channels = input.channels ?? ["in_app"];

  if (channels.includes("in_app")) {
    await createWorkspaceNotification(supabase, {
      organizationId: input.organizationId,
      userId: input.userId,
      type: PILOT_PROACTIVE_NOTIFICATION_TYPE,
      title: input.title,
      body: input.body,
      metadata: {
        ...input.metadata,
        ruleId: input.ruleId,
        subjectRecordId: input.subjectRecordId ?? null,
        kind: "pilot_proactive",
      },
    });
  }

  // email / telegram / pilot_thread — intentionally no-op stubs for next phase
  return { ok: true };
}

export type ProactiveRule = {
  id: string;
  skillHint: string;
  /** Cron-ish description for docs */
  schedule: string;
};

/** Scaffold — concrete rules (e.g. stale contacts) land in the next phase. */
export const PROACTIVE_RULE_STUBS: readonly ProactiveRule[] = [
  {
    id: "stale_contact_followup",
    skillHint: "proactive-outreach",
    schedule: "daily",
  },
] as const;
