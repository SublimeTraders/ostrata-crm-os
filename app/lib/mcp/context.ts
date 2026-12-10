import { AsyncLocalStorage } from "node:async_hooks";

import type { SupabaseClient } from "@supabase/supabase-js";

import { createServiceRoleClient } from "@/lib/supabase/service-role";
import type { PermissionCapabilities } from "@/lib/workspace/permission-profiles";

export type McpAuthContext = {
  orgId: string;
  userId: string;
  connectionId: string;
  profileId: string;
  connectionName: string;
  capabilities: PermissionCapabilities;
};

export type McpExecutorContext = McpAuthContext & {
  supabase: SupabaseClient;
};

export const mcpAuthStorage = new AsyncLocalStorage<McpAuthContext>();

export function getMcpAuth(): McpAuthContext {
  const auth = mcpAuthStorage.getStore();
  if (!auth) {
    throw new Error("MCP auth context is missing.");
  }
  return auth;
}

export function getMcpExecutorContext(): McpExecutorContext {
  const auth = getMcpAuth();
  return {
    ...auth,
    supabase: createServiceRoleClient(),
  };
}
