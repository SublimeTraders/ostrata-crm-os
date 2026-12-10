import "server-only";

import { createServiceRoleClient } from "@/lib/supabase/service-role";

import { getComposioClient } from "./client";
import { executeComposioTool } from "./execute";
import type { ComposioPersonalToolkit } from "./env";

function pickEmail(data: unknown): string | null {
  if (!data || typeof data !== "object") return null;
  const row = data as Record<string, unknown>;
  const user = row.user as Record<string, unknown> | undefined;
  const candidates = [
    row.emailAddress,
    row.email_address,
    row.email,
    row.user_email,
    row.account_email,
    user?.emailAddress,
    user?.email_address,
    user?.email,
    (row.data as Record<string, unknown> | undefined)?.emailAddress,
    (row.data as Record<string, unknown> | undefined)?.email,
    (row.response as Record<string, unknown> | undefined)?.emailAddress,
  ];
  for (const value of candidates) {
    if (typeof value === "string" && value.includes("@")) return value.trim();
  }
  return null;
}

async function emailFromComposioAccount(
  composioConnectedAccountId: string,
): Promise<string | null> {
  try {
    const composio = getComposioClient();
    const account = await composio.connectedAccounts.get(composioConnectedAccountId);
    const state = account.state as
      | { val?: Record<string, unknown> }
      | Record<string, unknown>
      | undefined;
    const val =
      state && typeof state === "object" && "val" in state
        ? (state.val as Record<string, unknown> | undefined)
        : undefined;
    const accountRecord = account as unknown as Record<string, unknown>;
    const emailField =
      typeof accountRecord.email === "string" && accountRecord.email.includes("@")
        ? accountRecord.email.trim()
        : null;
    return pickEmail(val) ?? pickEmail(accountRecord) ?? emailField;
  } catch {
    return null;
  }
}

const PROFILE_SLUGS: Record<ComposioPersonalToolkit, string[]> = {
  gmail: ["GMAIL_GET_PROFILE", "GMAIL_WHO_AM_I"],
  googlecalendar: ["GOOGLECALENDAR_GET_CURRENT_USER", "GOOGLECALENDAR_LIST_CALENDARS"],
  outlook: ["OUTLOOK_GET_PROFILE", "OUTLOOK_GET_ME"],
};

const DRIVE_PROFILE_SLUGS = [
  "GOOGLEDRIVE_GET_ABOUT",
  "GOOGLEDRIVE_ABOUT_GET",
  "GOOGLEDRIVE_GET_CURRENT_USER_INFO",
];

async function loadUserConnectionAccount(input: {
  connectionId: string;
  organizationId: string;
  userId: string;
  toolkit: ComposioPersonalToolkit;
}): Promise<{ composioConnectedAccountId: string; composioUserId: string } | null> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from("user_composio_connections")
    .select("composio_connected_account_id, composio_user_id")
    .eq("id", input.connectionId)
    .eq("organization_id", input.organizationId)
    .eq("user_id", input.userId)
    .eq("toolkit", input.toolkit)
    .maybeSingle();
  if (error || !data?.composio_connected_account_id || !data.composio_user_id) {
    return null;
  }
  return {
    composioConnectedAccountId: data.composio_connected_account_id,
    composioUserId: data.composio_user_id,
  };
}

async function loadWorkspaceDriveAccount(input: {
  connectionId: string;
  organizationId: string;
}): Promise<{ composioConnectedAccountId: string; composioUserId: string } | null> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from("workspace_composio_drive_connections")
    .select("composio_connected_account_id, composio_user_id")
    .eq("id", input.connectionId)
    .eq("organization_id", input.organizationId)
    .maybeSingle();
  if (error || !data?.composio_connected_account_id || !data.composio_user_id) {
    return null;
  }
  return {
    composioConnectedAccountId: data.composio_connected_account_id,
    composioUserId: data.composio_user_id,
  };
}

export async function enrichUserComposioAccountEmail(input: {
  connectionId: string;
  organizationId: string;
  userId: string;
  toolkit: ComposioPersonalToolkit;
  currentEmail?: string | null;
}): Promise<string | null> {
  if (input.currentEmail?.includes("@")) return input.currentEmail;

  const account = await loadUserConnectionAccount(input);
  if (!account) return null;

  const fromAccount = await emailFromComposioAccount(account.composioConnectedAccountId);
  if (fromAccount) {
    const supabase = createServiceRoleClient();
    await supabase
      .from("user_composio_connections")
      .update({ account_email: fromAccount, updated_at: new Date().toISOString() })
      .eq("id", input.connectionId)
      .eq("organization_id", input.organizationId)
      .eq("user_id", input.userId);
    return fromAccount;
  }

  for (const slug of PROFILE_SLUGS[input.toolkit]) {
    const result = await executeComposioTool({
      toolSlug: slug,
      userId: account.composioUserId,
      connectedAccountId: account.composioConnectedAccountId,
      arguments: {},
    });
    if (!result.ok) continue;
    const email = pickEmail(result.data);
    if (!email) continue;

    const supabase = createServiceRoleClient();
    await supabase
      .from("user_composio_connections")
      .update({ account_email: email, updated_at: new Date().toISOString() })
      .eq("id", input.connectionId)
      .eq("organization_id", input.organizationId)
      .eq("user_id", input.userId);
    return email;
  }

  return null;
}

export async function enrichWorkspaceDriveAccountEmail(input: {
  connectionId: string;
  organizationId: string;
  currentEmail?: string | null;
}): Promise<string | null> {
  if (input.currentEmail?.includes("@")) return input.currentEmail;

  const account = await loadWorkspaceDriveAccount(input);
  if (!account) return null;

  const fromAccount = await emailFromComposioAccount(account.composioConnectedAccountId);
  if (fromAccount) {
    const supabase = createServiceRoleClient();
    await supabase
      .from("workspace_composio_drive_connections")
      .update({ account_email: fromAccount, updated_at: new Date().toISOString() })
      .eq("id", input.connectionId)
      .eq("organization_id", input.organizationId);
    return fromAccount;
  }

  for (const slug of DRIVE_PROFILE_SLUGS) {
    const result = await executeComposioTool({
      toolSlug: slug,
      userId: account.composioUserId,
      connectedAccountId: account.composioConnectedAccountId,
      arguments: {},
    });
    if (!result.ok) continue;
    const email = pickEmail(result.data);
    if (!email) continue;

    const supabase = createServiceRoleClient();
    await supabase
      .from("workspace_composio_drive_connections")
      .update({ account_email: email, updated_at: new Date().toISOString() })
      .eq("id", input.connectionId)
      .eq("organization_id", input.organizationId);
    return email;
  }

  return null;
}
