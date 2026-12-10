import "server-only";

import { createServiceRoleClient } from "@/lib/supabase/service-role";

import type { ComposioToolkit } from "./env";

export async function insertComposioOAuthRequest(input: {
  nonce: string;
  organizationId: string;
  userId: string;
  toolkit: ComposioToolkit;
  connectionRequestId: string;
  expiresAt: string;
}): Promise<void> {
  const supabase = createServiceRoleClient();
  const { error } = await supabase.from("composio_oauth_requests").insert({
    nonce: input.nonce,
    organization_id: input.organizationId,
    user_id: input.userId,
    toolkit: input.toolkit,
    connection_request_id: input.connectionRequestId,
    expires_at: input.expiresAt,
  });
  if (error) {
    throw new Error(`Failed to store Composio OAuth request: ${error.message}`);
  }
}

/**
 * Atomically consume a connect nonce. Returns null when the nonce is unknown,
 * already used, expired, or was issued for a different org, user, or toolkit.
 */
export async function consumeComposioOAuthRequest(input: {
  nonce: string;
  organizationId: string;
  userId: string;
  toolkit: ComposioToolkit;
}): Promise<{ connectionRequestId: string } | null> {
  const supabase = createServiceRoleClient();
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("composio_oauth_requests")
    .update({ consumed_at: now })
    .eq("nonce", input.nonce)
    .is("consumed_at", null)
    .eq("organization_id", input.organizationId)
    .eq("user_id", input.userId)
    .eq("toolkit", input.toolkit)
    .gt("expires_at", now)
    .select("connection_request_id")
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to consume Composio OAuth request: ${error.message}`);
  }
  const connectionRequestId = data?.connection_request_id;
  if (typeof connectionRequestId !== "string" || !connectionRequestId) {
    return null;
  }
  return { connectionRequestId };
}
