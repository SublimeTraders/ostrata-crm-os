import { describe, expect, it, vi } from "vitest";

import {
  isWorkspaceAdminRole,
  type WorkspaceMembership,
} from "@/lib/workspace/membership";
import { requireWorkspaceAdmin, requireWorkspaceAdminApi } from "@/lib/workspace/require-workspace-admin";

const notFoundMock = vi.fn(() => {
  throw new Error("NOT_FOUND");
});

const requireWorkspaceMembershipMock = vi.fn();
const getUserMock = vi.fn();
const maybeSingleMock = vi.fn();

vi.mock("next/navigation", () => ({
  notFound: () => notFoundMock(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      getUser: () => getUserMock(),
    },
    from: () => ({
      select: () => ({
        eq: () => ({
          limit: () => ({
            maybeSingle: () => maybeSingleMock(),
          }),
        }),
      }),
    }),
  }),
}));

vi.mock("@/lib/workspace/membership", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/workspace/membership")>();
  return {
    ...actual,
    requireWorkspaceMembership: () => requireWorkspaceMembershipMock(),
  };
});

vi.mock("@/lib/auth/mfa", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth/mfa")>();
  return {
    ...actual,
    getRequestReturnPath: vi.fn().mockResolvedValue("/dashboard/settings"),
    requireWorkspaceMfaOrRedirect: vi.fn().mockResolvedValue(undefined),
    requireWorkspaceMfaOrThrow: vi.fn().mockResolvedValue(undefined),
  };
});

const adminMembership: WorkspaceMembership = {
  userId: "user-1",
  email: "admin@example.com",
  organizationId: "org-1",
  organizationName: "Acme",
  role: "admin",
};

const memberMembership: WorkspaceMembership = {
  ...adminMembership,
  role: "member",
};

describe("requireWorkspaceAdmin", () => {
  it("allows owner and admin roles", () => {
    expect(isWorkspaceAdminRole("owner")).toBe(true);
    expect(isWorkspaceAdminRole("admin")).toBe(true);
    expect(isWorkspaceAdminRole("member")).toBe(false);
  });

  it("returns membership for workspace admins", async () => {
    requireWorkspaceMembershipMock.mockResolvedValue(adminMembership);

    await expect(requireWorkspaceAdmin()).resolves.toEqual(adminMembership);
    expect(notFoundMock).not.toHaveBeenCalled();
  });

  it("calls notFound for non-admin members", async () => {
    requireWorkspaceMembershipMock.mockResolvedValue(memberMembership);
    notFoundMock.mockClear();

    await expect(requireWorkspaceAdmin()).rejects.toThrow("NOT_FOUND");
    expect(notFoundMock).toHaveBeenCalledTimes(1);
  });
});

describe("requireWorkspaceAdminApi", () => {
  it("returns 401 when not signed in", async () => {
    getUserMock.mockResolvedValue({ data: { user: null } });

    await expect(requireWorkspaceAdminApi()).resolves.toEqual({
      ok: false,
      status: 401,
      error: "Unauthorized",
    });
  });

  it("returns 403 for non-admin members", async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: "user-1", email: "member@example.com" } } });
    maybeSingleMock.mockResolvedValue({
      data: { organization_id: "org-1", role: "member", organizations: { name: "Acme" } },
      error: null,
    });

    await expect(requireWorkspaceAdminApi()).resolves.toEqual({
      ok: false,
      status: 403,
      error: "Forbidden",
    });
  });

  it("returns 403 when MFA is required", async () => {
    const { requireWorkspaceMfaOrThrow, MfaRequiredError } = await import(
      "@/lib/auth/mfa"
    );
    vi.mocked(requireWorkspaceMfaOrThrow).mockRejectedValueOnce(new MfaRequiredError());

    getUserMock.mockResolvedValue({ data: { user: { id: "user-1", email: "admin@example.com" } } });
    maybeSingleMock.mockResolvedValue({
      data: { organization_id: "org-1", role: "admin", organizations: { name: "Acme" } },
      error: null,
    });

    await expect(requireWorkspaceAdminApi()).resolves.toEqual({
      ok: false,
      status: 403,
      error: "MFA verification required",
    });
  });

  it("returns membership for workspace admins", async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: "user-1", email: "admin@example.com" } } });
    maybeSingleMock.mockResolvedValue({
      data: { organization_id: "org-1", role: "admin", organizations: { name: "Acme" } },
      error: null,
    });

    await expect(requireWorkspaceAdminApi()).resolves.toEqual({
      ok: true,
      membership: adminMembership,
    });
  });
});
