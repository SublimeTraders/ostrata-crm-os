import { NextResponse } from "next/server";

import { getAuthRedirectOrigin } from "@/lib/auth/redirect-origin";
import {
  composioUserIdForDrive,
  composioUserIdForPersonal,
} from "@/lib/integrations/composio/env";
import { waitForComposioConnection } from "@/lib/integrations/composio/link";
import { consumeComposioOAuthRequest } from "@/lib/integrations/composio/oauth-requests";
import { parseComposioOAuthState } from "@/lib/integrations/composio/oauth-state";
import { saveUserComposioConnection } from "@/lib/integrations/composio/user-connections";
import { saveWorkspaceComposioDriveConnection } from "@/lib/integrations/composio/workspace-drive-connections";
import { createClient } from "@/lib/supabase/server";
import { isWorkspaceAdminRole } from "@/lib/workspace/membership";

function redirectResult(
  origin: string,
  path: string,
  params: Record<string, string>,
): NextResponse {
  const url = new URL(path, origin);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  return NextResponse.redirect(url);
}

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const origin = (await getAuthRedirectOrigin()) ?? requestUrl.origin;
  const personalPath = "/dashboard/personal/connect";
  const workspacePath = "/dashboard/integrations/google";

  const status = requestUrl.searchParams.get("status");
  const state = parseComposioOAuthState(requestUrl.searchParams.get("state"));

  const errorReturnPath =
    state?.toolkit === "googledrive" ? workspacePath : personalPath;

  if (status === "failed") {
    return redirectResult(origin, errorReturnPath, {
      composio_error: "oauth_denied",
    });
  }

  if (!state) {
    return redirectResult(origin, personalPath, {
      composio_error: "invalid_callback",
    });
  }

  const returnPath =
    state.toolkit === "googledrive" ? workspacePath : personalPath;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || user.id !== state.userId) {
    return redirectResult(origin, "/login", { composio_error: "session_mismatch" });
  }

  const { data: memberRow, error: memberError } = await supabase
    .from("organization_members")
    .select("role")
    .eq("user_id", user.id)
    .eq("organization_id", state.organizationId)
    .maybeSingle();

  if (memberError || !memberRow) {
    return redirectResult(origin, "/login", { composio_error: "session_mismatch" });
  }

  if (state.toolkit === "googledrive" && !isWorkspaceAdminRole(memberRow.role)) {
    return redirectResult(origin, returnPath, { composio_error: "admin_required" });
  }

  let consumed;
  try {
    consumed = await consumeComposioOAuthRequest({
      nonce: state.nonce,
      organizationId: state.organizationId,
      userId: state.userId,
      toolkit: state.toolkit,
    });
  } catch (err) {
    console.error("[composio/callback]", err);
    return redirectResult(origin, returnPath, {
      composio_error: "exchange_failed",
    });
  }

  if (!consumed) {
    return redirectResult(origin, returnPath, {
      composio_error: "invalid_callback",
    });
  }

  try {
    const waited = await waitForComposioConnection(consumed.connectionRequestId);
    const accountId = waited.id;
    const accountEmail = waited.accountEmail;
    if (!accountId) {
      return redirectResult(origin, returnPath, {
        composio_error: "invalid_callback",
      });
    }

    if (state.toolkit === "googledrive") {
      try {
        const savedDrive = await saveWorkspaceComposioDriveConnection({
          organizationId: state.organizationId,
          connectedBy: user.id,
          composioConnectedAccountId: accountId,
          composioUserId: composioUserIdForDrive(state.organizationId),
          accountEmail,
        });
        if (!savedDrive.accountEmail) {
          const { enrichWorkspaceDriveAccountEmail } = await import(
            "@/lib/integrations/composio/enrich-account-email"
          );
          await enrichWorkspaceDriveAccountEmail({
            connectionId: savedDrive.id,
            organizationId: state.organizationId,
            currentEmail: savedDrive.accountEmail,
          });
        }
      } catch (err) {
        if (err instanceof Error && err.message === "DRIVE_LIMIT_REACHED") {
          return redirectResult(origin, returnPath, {
            composio_error: "drive_limit_reached",
          });
        }
        throw err;
      }
      const { triggerDriveKnowledgeSyncInBackground } = await import(
        "@/lib/cron/trigger-drive-knowledge-sync"
      );
      triggerDriveKnowledgeSyncInBackground(request, state.organizationId);
      return redirectResult(origin, returnPath, {
        composio_connected: "googledrive",
      });
    }

    const saved = await saveUserComposioConnection({
      organizationId: state.organizationId,
      userId: user.id,
      toolkit: state.toolkit,
      composioConnectedAccountId: accountId,
      composioUserId: composioUserIdForPersonal(user.id),
      accountEmail,
    });

    if (!saved.accountEmail) {
      const { enrichUserComposioAccountEmail } = await import(
        "@/lib/integrations/composio/enrich-account-email"
      );
      await enrichUserComposioAccountEmail({
        connectionId: saved.id,
        organizationId: state.organizationId,
        userId: user.id,
        toolkit: saved.toolkit,
        currentEmail: saved.accountEmail,
      });
    }

    return redirectResult(origin, returnPath, {
      composio_connected: state.toolkit,
    });
  } catch (err) {
    console.error("[composio/callback]", err);
    return redirectResult(origin, returnPath, {
      composio_error: "exchange_failed",
    });
  }
}
