/**
 * Ostrata CRM OS stub — personal / Drive connection caps are disabled.
 */
import "server-only";

import type { ComposioPersonalToolkit } from "@/lib/integrations/composio/env";

export type ConnectionLimitResult =
  | { ok: true }
  | { ok: false; reason: "needs_pro"; code: "second_email" | "second_calendar" | "second_drive" };

export async function assertCanAddPersonalComposioConnection(_input: {
  organizationId: string;
  userId: string;
  toolkit: ComposioPersonalToolkit;
}): Promise<ConnectionLimitResult> {
  return { ok: true };
}

export async function assertCanAddWorkspaceDrive(_input: {
  organizationId: string;
}): Promise<ConnectionLimitResult> {
  return { ok: true };
}
