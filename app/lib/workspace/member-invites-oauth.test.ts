import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  emailsMatchForInvite,
  resolveAuthUserEmail,
} from "@/lib/auth/resolve-auth-user-email";
import * as memberInvites from "@/lib/workspace/member-invites";
import { allocateUniqueUsername } from "@/lib/workspace/workspace-users";

vi.mock("@/lib/auth/resolve-auth-user-email", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth/resolve-auth-user-email")>();
  return {
    ...actual,
    resolveAuthUserEmail: vi.fn(),
  };
});

vi.mock("@/lib/workspace/workspace-users", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/workspace/workspace-users")>();
  return {
    ...actual,
    allocateUniqueUsername: vi.fn(),
  };
});

vi.mock("@/lib/admin/auth-users", () => ({
  findAuthUserByEmail: vi.fn().mockResolvedValue(null),
  listAllAuthUsers: vi.fn().mockResolvedValue([]),
}));

const baseInvite = {
  id: "invite-1",
  organizationId: "org-1",
  email: "john.doe@gmail.com",
  permissionProfileId: "profile-1",
  permissionProfileName: "Member",
  permissionProfileApiName: "member",
  invitedByUserId: "admin-1",
  invitedByLabel: "Admin",
  token: "invite-token",
  status: "pending" as const,
  effectiveStatus: "pending" as const,
  expiresAt: new Date(Date.now() + 60_000).toISOString(),
  createdAt: new Date().toISOString(),
  organizationName: "Acme",
};

function inviteRowFromBase(overrides?: { assign_seat?: boolean }) {
  return {
    id: baseInvite.id,
    organization_id: baseInvite.organizationId,
    email: baseInvite.email,
    permission_profile_id: baseInvite.permissionProfileId,
    invited_by: baseInvite.invitedByUserId,
    token: baseInvite.token,
    status: baseInvite.status,
    expires_at: baseInvite.expiresAt,
    created_at: baseInvite.createdAt,
    assign_seat: overrides?.assign_seat ?? false,
    permission_profiles: {
      name: baseInvite.permissionProfileName,
      api_name: baseInvite.permissionProfileApiName,
    },
    organizations: { name: baseInvite.organizationName },
  };
}

function createServiceMock(options?: {
  existingMembership?: { organization_id: string } | null;
  insertMemberError?: boolean;
  assignSeat?: boolean;
}) {
  const upsert = vi.fn().mockResolvedValue({ error: null });
  const update = vi.fn().mockReturnValue({
    eq: vi.fn().mockResolvedValue({ error: null }),
  });
  const insert = vi.fn().mockResolvedValue({
    error: options?.insertMemberError ? { message: "insert failed" } : null,
  });

  const seatsUpdateEq = vi.fn().mockReturnValue({
    eq: vi.fn().mockResolvedValue({ error: null }),
    is: vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        maybeSingle: vi.fn().mockResolvedValue({ data: { id: "seat-1" }, error: null }),
      }),
    }),
  });

  const from = vi.fn((table: string) => {
    if (table === "organization_members") {
      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockImplementation((_column: string, value: string) => {
            if (value === baseInvite.invitedByUserId) {
              return {
                limit: vi.fn().mockReturnValue({
                  maybeSingle: vi.fn().mockResolvedValue({
                    data: { first_name: "Admin", last_name: "User" },
                    error: null,
                  }),
                }),
              };
            }
            return {
              maybeSingle: vi.fn().mockResolvedValue({
                data: options?.existingMembership ?? null,
                error: null,
              }),
            };
          }),
        }),
        insert,
      };
    }
    if (table === "profiles") {
      return { upsert };
    }
    if (table === "organization_seats") {
      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            not: vi.fn().mockReturnValue({
              lte: vi.fn().mockReturnValue({
                not: vi.fn().mockResolvedValue({ data: [], error: null }),
              }),
            }),
            eq: vi.fn().mockReturnValue({
              limit: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
              }),
            }),
          }),
          not: vi.fn().mockReturnValue({
            lte: vi.fn().mockReturnValue({
              not: vi.fn().mockResolvedValue({ data: [], error: null }),
            }),
          }),
        }),
        update: vi.fn().mockReturnValue({
          eq: seatsUpdateEq,
        }),
      };
    }
    if (table === "workspace_member_invites") {
      const inviteSelectChain = {
        eq: vi.fn(function (column: string, _value?: string): unknown {
          if (column === "token") {
            return {
              maybeSingle: vi.fn().mockResolvedValue({
                data: inviteRowFromBase({ assign_seat: options?.assignSeat }),
                error: null,
              }),
            };
          }
          if (column === "email") {
            return {
              eq: vi.fn().mockReturnValue({
                neq: vi.fn().mockReturnValue({
                  maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
                }),
              }),
            };
          }
          return inviteSelectChain;
        }),
      };
      return {
        select: vi.fn().mockReturnValue(inviteSelectChain),
        update,
      };
    }
    return {
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          neq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
          }),
          maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
        }),
      }),
    };
  });

  return { from, insert, upsert, update };
}

describe("emailsMatchForInvite", () => {
  it("treats Gmail dot-aliases as equivalent", () => {
    expect(emailsMatchForInvite("john.doe@gmail.com", "johndoe@gmail.com")).toBe(true);
    expect(emailsMatchForInvite("john.doe@googlemail.com", "johndoe@gmail.com")).toBe(true);
  });

  it("rejects different emails", () => {
    expect(emailsMatchForInvite("john@gmail.com", "jane@gmail.com")).toBe(false);
  });
});

describe("acceptWorkspaceMemberInviteWithOAuthUser", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(allocateUniqueUsername).mockResolvedValue("john.doe@acme");
  });

  it("returns email_mismatch when Google email does not match invite", async () => {
    vi.mocked(resolveAuthUserEmail).mockResolvedValue("other@gmail.com");
    const service = createServiceMock();

    const result = await memberInvites.acceptWorkspaceMemberInviteWithOAuthUser(service as never, {
      token: "invite-token",
      userId: "user-1",
      firstName: "John",
      lastName: "Doe",
    });

    expect(result).toEqual({ ok: false, error: "email_mismatch" });
  });

  it("returns other_workspace when user already has membership", async () => {
    vi.mocked(resolveAuthUserEmail).mockResolvedValue("johndoe@gmail.com");
    const service = createServiceMock({
      existingMembership: { organization_id: "other-org" },
    });

    const result = await memberInvites.acceptWorkspaceMemberInviteWithOAuthUser(service as never, {
      token: "invite-token",
      userId: "user-1",
      firstName: "John",
      lastName: "Doe",
    });

    expect(result).toEqual({ ok: false, error: "other_workspace" });
  });

  it("accepts invite and provisions workspace membership", async () => {
    vi.mocked(resolveAuthUserEmail).mockResolvedValue("johndoe@gmail.com");
    const service = createServiceMock();

    const result = await memberInvites.acceptWorkspaceMemberInviteWithOAuthUser(service as never, {
      token: "invite-token",
      userId: "user-1",
      firstName: "John",
      lastName: "Doe",
    });

    expect(result).toEqual({ ok: true, userId: "user-1", organizationId: "org-1" });
    expect(service.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: "user-1",
        organization_id: "org-1",
        first_name: "John",
        last_name: "Doe",
        phone: null,
        username: "john.doe@acme",
        role: "guest",
        permission_profile_id: "00000000-0000-4000-a000-000000000003",
      }),
    );
    expect(service.upsert).toHaveBeenCalled();
    expect(service.update).toHaveBeenCalled();
  });
});
