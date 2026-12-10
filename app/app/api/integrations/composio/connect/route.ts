import { NextResponse } from "next/server";

import { getAuthRedirectOrigin } from "@/lib/auth/redirect-origin";
import {
  getComposioCallbackPath,
  isComposioConfigured,
  isComposioToolkit,
} from "@/lib/integrations/composio/env";
import { createComposioConnectLink } from "@/lib/integrations/composio/link";
import { insertComposioOAuthRequest } from "@/lib/integrations/composio/oauth-requests";
import {
  createComposioOAuthState,
  parseComposioOAuthState,
} from "@/lib/integrations/composio/oauth-state";
import { createClient } from "@/lib/supabase/server";
import {
  isWorkspaceAdminRole,
  requireWorkspaceMembership,
} from "@/lib/workspace/membership";

function redirectWithError(
  origin: string,
  path: string,
  code: string,
  proReason?: string,
): NextResponse {
  const url = new URL(path, origin);
  url.searchParams.set("composio_error", code);
  if (proReason) {
    url.searchParams.set("pro_reason", proReason);
  }
  return NextResponse.redirect(url);
}

export async function GET(request: Request) {
  const origin =
    (await getAuthRedirectOrigin()) ?? new URL(request.url).origin;
  const requestUrl = new URL(request.url);
  const toolkitParam = requestUrl.searchParams.get("toolkit") ?? "";
  const personalPath = "/dashboard/personal/connect";
  const workspacePath = "/dashboard/integrations/google";
  const fallbackPath =
    toolkitParam === "googledrive" ? workspacePath : personalPath;

  if (!isComposioConfigured()) {
    return redirectWithError(origin, fallbackPath, "not_configured");
  }

  if (!isComposioToolkit(toolkitParam)) {
    return redirectWithError(origin, personalPath, "invalid_toolkit");
  }

  let membership;
  try {
    membership = await requireWorkspaceMembership();
  } catch {
    return NextResponse.redirect(new URL("/login", origin));
  }

  if (toolkitParam === "googledrive" && !isWorkspaceAdminRole(membership.role)) {
    return redirectWithError(origin, workspacePath, "admin_required");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.redirect(new URL("/login", origin));
  }

  if (toolkitParam === "googledrive") {
    const { assertCanAddWorkspaceDrive } = await import(
      "@/lib/billing/connection-limits"
    );
    const driveOk = await assertCanAddWorkspaceDrive({
      organizationId: membership.organizationId,
    });
    if (!driveOk.ok) {
      return redirectWithError(
        origin,
        workspacePath,
        "needs_pro",
        driveOk.reason === "needs_pro" ? driveOk.code : "second_drive",
      );
    }
    const { listWorkspaceComposioDriveConnections, MAX_WORKSPACE_DRIVE_CONNECTIONS } =
      await import("@/lib/integrations/composio/workspace-drive-connections");
    const drives = await listWorkspaceComposioDriveConnections(
      membership.organizationId,
    );
    if (drives.length >= MAX_WORKSPACE_DRIVE_CONNECTIONS) {
      return redirectWithError(origin, workspacePath, "drive_limit_reached");
    }
  } else {
    const { assertCanAddPersonalComposioConnection } = await import(
      "@/lib/billing/connection-limits"
    );
    const { isComposioPersonalToolkit } = await import(
      "@/lib/integrations/composio/env"
    );
    if (isComposioPersonalToolkit(toolkitParam)) {
      const personalOk = await assertCanAddPersonalComposioConnection({
        organizationId: membership.organizationId,
        userId: user.id,
        toolkit: toolkitParam,
      });
      if (!personalOk.ok) {
        return redirectWithError(
          origin,
          personalPath,
          "needs_pro",
          personalOk.reason === "needs_pro" ? personalOk.code : undefined,
        );
      }
    }
  }

  const state = createComposioOAuthState({
    toolkit: toolkitParam,
    organizationId: membership.organizationId,
    userId: user.id,
  });
  const issued = parseComposioOAuthState(state);
  if (!issued) {
    return redirectWithError(origin, fallbackPath, "link_failed");
  }

  const callbackUrl = new URL(getComposioCallbackPath(), origin);
  callbackUrl.searchParams.set("state", state);

  try {
    const { redirectUrl, connectionRequestId } = await createComposioConnectLink({
      toolkit: toolkitParam,
      organizationId: membership.organizationId,
      userId: user.id,
      callbackUrl: callbackUrl.toString(),
    });
    await insertComposioOAuthRequest({
      nonce: issued.nonce,
      organizationId: issued.organizationId,
      userId: issued.userId,
      toolkit: issued.toolkit,
      connectionRequestId,
      expiresAt: new Date(issued.exp).toISOString(),
    });
    return NextResponse.redirect(redirectUrl);
  } catch (err) {
    console.error("[composio/connect]", err);
    return redirectWithError(origin, fallbackPath, "link_failed");
  }
}
