import { beforeEach, describe, expect, it, vi } from "vitest";

import { createComposioOAuthState, parseComposioOAuthState } from "./oauth-state";

type Row = Record<string, unknown>;

const state = vi.hoisted(() => ({
  userId: "",
  role: "owner",
  rows: [] as Row[],
  waitFor: vi.fn(),
  saveUser: vi.fn(),
  saveDrive: vi.fn(),
  createLink: vi.fn(),
  requireMembership: vi.fn(),
}));

type Filter =
  | { op: "eq"; col: string; val: unknown }
  | { op: "is"; col: string; val: unknown }
  | { op: "gt"; col: string; val: unknown };

vi.mock("@/lib/auth/redirect-origin", () => ({
  getAuthRedirectOrigin: async () => "https://app.example",
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      getUser: async () => ({
        data: { user: state.userId ? { id: state.userId } : null },
      }),
    },
    from: () => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: { role: state.role },
              error: null,
            }),
          }),
        }),
      }),
    }),
  }),
}));

vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => ({
    from: (table: string) => {
      if (table === "organization_seats") {
        const seatsBuilder: Record<string, unknown> = {};
        const chain = () => seatsBuilder;
        seatsBuilder.select = chain;
        seatsBuilder.eq = chain;
        seatsBuilder.in = chain;
        seatsBuilder.limit = () => seatsBuilder;
        seatsBuilder.maybeSingle = async () => ({ data: null, error: null });
        seatsBuilder.then = (
          onFulfilled?: (value: { data: Row[]; error: null }) => unknown,
          onRejected?: (reason: unknown) => unknown,
        ) =>
          Promise.resolve({ data: [] as Row[], error: null }).then(
            onFulfilled,
            onRejected,
          );
        return seatsBuilder;
      }
      if (table !== "composio_oauth_requests") {
        throw new Error(`unexpected table ${table}`);
      }
      const filters: Filter[] = [];
      let patch: Row | null = null;
      const builder = {
        insert(payload: Row) {
          state.rows.push({ ...payload, consumed_at: payload.consumed_at ?? null });
          const result = { error: null };
          return {
            then: (
              onFulfilled?: (value: { error: null }) => unknown,
              onRejected?: (reason: unknown) => unknown,
            ) => Promise.resolve(result).then(onFulfilled, onRejected),
          };
        },
        update(next: Row) {
          patch = next;
          return builder;
        },
        eq(col: string, val: unknown) {
          filters.push({ op: "eq", col, val });
          return builder;
        },
        is(col: string, val: unknown) {
          filters.push({ op: "is", col, val });
          return builder;
        },
        gt(col: string, val: unknown) {
          filters.push({ op: "gt", col, val });
          return builder;
        },
        select() {
          return builder;
        },
        maybeSingle: async () => {
          const matched = state.rows.filter((row) =>
            filters.every((filter) => {
              const value = row[filter.col];
              if (filter.op === "eq" || filter.op === "is") return value === filter.val;
              return String(value) > String(filter.val);
            }),
          );
          if (matched.length !== 1 || !patch) return { data: null, error: null };
          Object.assign(matched[0], patch);
          return {
            data: { connection_request_id: matched[0].connection_request_id },
            error: null,
          };
        },
      };
      return builder;
    },
  }),
}));

vi.mock("@/lib/integrations/composio/link", () => ({
  waitForComposioConnection: state.waitFor,
  createComposioConnectLink: state.createLink,
}));

vi.mock("@/lib/integrations/composio/user-connections", () => ({
  saveUserComposioConnection: state.saveUser,
  listUserComposioConnections: async () => [],
}));

vi.mock("@/lib/integrations/composio/workspace-drive-connections", () => ({
  saveWorkspaceComposioDriveConnection: state.saveDrive,
}));

vi.mock("@/lib/workspace/membership", () => ({
  isWorkspaceAdminRole: (role: string) => role === "owner" || role === "admin",
  requireWorkspaceMembership: state.requireMembership,
}));

import { GET as callbackGet } from "@/app/api/integrations/composio/callback/route";
import { GET as connectGet } from "@/app/api/integrations/composio/connect/route";

const ORG = "11111111-1111-4111-8111-111111111111";
const OTHER_ORG = "22222222-2222-4222-8222-222222222222";
const USER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OTHER_USER = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function locationOf(response: Response): string {
  return response.headers.get("location") ?? "";
}

function seedRequest(input: {
  nonce: string;
  organizationId?: string;
  userId?: string;
  toolkit?: string;
  expiresAt?: string;
  consumedAt?: string | null;
}) {
  state.rows.push({
    nonce: input.nonce,
    organization_id: input.organizationId ?? ORG,
    user_id: input.userId ?? USER,
    toolkit: input.toolkit ?? "gmail",
    connection_request_id: "stored-req",
    expires_at: input.expiresAt ?? new Date(Date.now() + 60_000).toISOString(),
    consumed_at: input.consumedAt ?? null,
  });
}

async function callback(stateToken: string, extra = ""): Promise<Response> {
  return callbackGet(
    new Request(
      `https://app.example/api/integrations/composio/callback?state=${encodeURIComponent(stateToken)}${extra}`,
    ),
  );
}

describe("Composio OAuth callback binding", () => {
  beforeEach(() => {
    process.env.INTEGRATION_TOKEN_ENCRYPTION_KEY = "ab".repeat(32);
    process.env.COMPOSIO_API_KEY = "test-key";
    process.env.COMPOSIO_AUTH_CONFIG_GMAIL = "gmail-config";
    process.env.COMPOSIO_AUTH_CONFIG_GOOGLECALENDAR = "calendar-config";
    process.env.COMPOSIO_AUTH_CONFIG_OUTLOOK = "outlook-config";
    process.env.COMPOSIO_AUTH_CONFIG_GOOGLEDRIVE = "drive-config";
    state.userId = USER;
    state.role = "owner";
    state.rows = [];
    state.waitFor.mockReset();
    state.saveUser.mockReset();
    state.saveDrive.mockReset();
    state.createLink.mockReset();
    state.requireMembership.mockReset();
    state.waitFor.mockResolvedValue({
      id: "real-account",
      status: "ACTIVE",
      accountEmail: "a@example.com",
    });
    state.saveUser.mockResolvedValue({
      id: "saved",
      toolkit: "gmail",
      accountEmail: "a@example.com",
      composioConnectedAccountId: "real-account",
      composioUserId: USER,
    });
  });

  it("stores the connect request id under the state nonce", async () => {
    state.requireMembership.mockResolvedValue({
      organizationId: ORG,
      userId: USER,
      role: "member",
      email: "a@example.com",
      organizationName: "Acme",
    });
    state.createLink.mockResolvedValue({
      redirectUrl: "https://composio.example/connect",
      connectionRequestId: "req-from-composio",
    });

    const response = await connectGet(
      new Request("https://app.example/api/integrations/composio/connect?toolkit=gmail"),
    );
    expect(response.headers.get("location")).toBe("https://composio.example/connect");
    const callbackUrl = String(state.createLink.mock.calls[0]?.[0]?.callbackUrl ?? "");
    const issued = parseComposioOAuthState(new URL(callbackUrl).searchParams.get("state"));
    expect(issued?.nonce).toBeTruthy();
    expect(state.rows).toEqual([
      expect.objectContaining({
        nonce: issued?.nonce,
        organization_id: ORG,
        user_id: USER,
        toolkit: "gmail",
        connection_request_id: "req-from-composio",
      }),
    ]);
  });

  it("ignores a forged connected account id in the callback query", async () => {
    const token = createComposioOAuthState({
      toolkit: "gmail",
      organizationId: ORG,
      userId: USER,
    });
    seedRequest({ nonce: parseComposioOAuthState(token)!.nonce });

    const response = await callback(
      token,
      "&connected_account_id=forged-account&connectionRequestId=forged-req&status=success",
    );

    expect(locationOf(response)).toContain("composio_connected=gmail");
    expect(locationOf(response)).not.toContain("forged");
    expect(state.waitFor).toHaveBeenCalledTimes(1);
    expect(state.waitFor).toHaveBeenCalledWith("stored-req");
    expect(state.saveUser).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: ORG,
        userId: USER,
        composioConnectedAccountId: "real-account",
      }),
    );
  });

  it("rejects an unknown nonce", async () => {
    const token = createComposioOAuthState({
      toolkit: "gmail",
      organizationId: ORG,
      userId: USER,
    });
    const response = await callback(token);
    expect(locationOf(response)).toContain("composio_error=invalid_callback");
    expect(state.waitFor).not.toHaveBeenCalled();
  });

  it("rejects a replayed nonce", async () => {
    const token = createComposioOAuthState({
      toolkit: "gmail",
      organizationId: ORG,
      userId: USER,
    });
    seedRequest({ nonce: parseComposioOAuthState(token)!.nonce });

    const first = await callback(token);
    const second = await callback(token);
    expect(locationOf(first)).toContain("composio_connected=gmail");
    expect(locationOf(second)).toContain("composio_error=invalid_callback");
    expect(state.waitFor).toHaveBeenCalledTimes(1);
    expect(state.rows[0]?.consumed_at).toEqual(expect.any(String));
  });

  it("rejects a nonce issued for a different organization", async () => {
    const token = createComposioOAuthState({
      toolkit: "gmail",
      organizationId: ORG,
      userId: USER,
    });
    seedRequest({
      nonce: parseComposioOAuthState(token)!.nonce,
      organizationId: OTHER_ORG,
    });
    const response = await callback(token);
    expect(locationOf(response)).toContain("composio_error=invalid_callback");
    expect(state.waitFor).not.toHaveBeenCalled();
    expect(state.rows[0]?.consumed_at).toBeNull();
  });

  it("rejects a signed-in user that does not match the state", async () => {
    const token = createComposioOAuthState({
      toolkit: "gmail",
      organizationId: ORG,
      userId: USER,
    });
    seedRequest({ nonce: parseComposioOAuthState(token)!.nonce });
    state.userId = OTHER_USER;
    const response = await callback(token);
    expect(locationOf(response)).toContain("composio_error=session_mismatch");
    expect(state.waitFor).not.toHaveBeenCalled();
    expect(state.rows[0]?.consumed_at).toBeNull();
  });

  it("rejects a nonce stored for a different user", async () => {
    const token = createComposioOAuthState({
      toolkit: "gmail",
      organizationId: ORG,
      userId: USER,
    });
    seedRequest({
      nonce: parseComposioOAuthState(token)!.nonce,
      userId: OTHER_USER,
    });
    const response = await callback(token);
    expect(locationOf(response)).toContain("composio_error=invalid_callback");
    expect(state.waitFor).not.toHaveBeenCalled();
    expect(state.rows[0]?.consumed_at).toBeNull();
  });

  it("rejects an expired stored request", async () => {
    const token = createComposioOAuthState({
      toolkit: "gmail",
      organizationId: ORG,
      userId: USER,
    });
    seedRequest({
      nonce: parseComposioOAuthState(token)!.nonce,
      expiresAt: new Date(Date.now() - 1000).toISOString(),
    });
    const response = await callback(token);
    expect(locationOf(response)).toContain("composio_error=invalid_callback");
    expect(state.waitFor).not.toHaveBeenCalled();
  });
});
