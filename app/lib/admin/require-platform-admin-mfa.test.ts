import { beforeEach, describe, expect, it, vi } from "vitest";

const redirectMock = vi.fn((url: string) => {
  throw new Error(`REDIRECT:${url}`);
});
const requireAal2OrRedirectMock = vi.fn();
const requireAal2OrThrowMock = vi.fn();
const getRequestReturnPathMock = vi.fn().mockResolvedValue("/admin");

vi.mock("next/navigation", () => ({
  redirect: (url: string) => redirectMock(url),
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));

vi.mock("react", async () => {
  const actual = await vi.importActual<typeof import("react")>("react");
  return {
    ...actual,
    cache: <T extends (...args: never[]) => unknown>(fn: T) => fn,
  };
});

vi.mock("@/lib/auth/mfa", () => ({
  MFA_REQUIRED_MESSAGE: "MFA verification required",
  MfaRequiredError: class MfaRequiredError extends Error {
    constructor(message = "MFA verification required") {
      super(message);
      this.name = "MfaRequiredError";
    }
  },
  getRequestReturnPath: (...args: unknown[]) => getRequestReturnPathMock(...args),
  requireAal2OrRedirect: (...args: unknown[]) => requireAal2OrRedirectMock(...args),
  requireAal2OrThrow: (...args: unknown[]) => requireAal2OrThrowMock(...args),
}));

vi.mock("@/lib/platform-feedback/platform-feedback-service", () => ({
  countNewPlatformFeedbackTickets: vi.fn().mockResolvedValue(0),
}));

vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: vi.fn(),
}));

const getUserMock = vi.fn();
const fromMock = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: { getUser: getUserMock },
    from: fromMock,
  })),
}));

function mockPlatformAdminRow(mfaRequired: boolean) {
  fromMock.mockImplementation((table: string) => {
    if (table === "profiles") {
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: { status: "active" }, error: null }),
          }),
        }),
      };
    }
    if (table === "platform_admins") {
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: {
                user_id: "admin-1",
                permissions: { admins: true, organizations: true },
                mfa_required: mfaRequired,
              },
              error: null,
            }),
          }),
        }),
      };
    }
    throw new Error(`unexpected table ${table}`);
  });
}

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  getUserMock.mockResolvedValue({
    data: { user: { id: "admin-1", email: "admin@example.com" } },
  });
  getRequestReturnPathMock.mockResolvedValue("/admin");
  requireAal2OrRedirectMock.mockResolvedValue(undefined);
  requireAal2OrThrowMock.mockResolvedValue(undefined);
});

describe("requirePlatformAdmin MFA policy", () => {
  it("skips AAL2 when the admin's mfa_required flag is off", async () => {
    mockPlatformAdminRow(false);
    const { requirePlatformAdmin } = await import("@/lib/admin/require-platform-admin");
    const session = await requirePlatformAdmin();
    expect(session.mfaRequired).toBe(false);
    expect(requireAal2OrRedirectMock).not.toHaveBeenCalled();
  });

  it("requires AAL2 when the admin's mfa_required flag is on", async () => {
    mockPlatformAdminRow(true);
    const { requirePlatformAdmin } = await import("@/lib/admin/require-platform-admin");
    const session = await requirePlatformAdmin();
    expect(session.mfaRequired).toBe(true);
    expect(requireAal2OrRedirectMock).toHaveBeenCalledTimes(1);
  });
});

describe("assertPlatformAdminAction MFA policy", () => {
  it("does not throw MFA when the flag is off", async () => {
    mockPlatformAdminRow(false);
    const { assertPlatformAdminAction } = await import(
      "@/lib/admin/require-platform-admin"
    );
    await expect(assertPlatformAdminAction("admins")).resolves.toBeUndefined();
    expect(requireAal2OrThrowMock).not.toHaveBeenCalled();
  });

  it("enforces AAL2 when the flag is on", async () => {
    mockPlatformAdminRow(true);
    const { assertPlatformAdminAction } = await import(
      "@/lib/admin/require-platform-admin"
    );
    await assertPlatformAdminAction("admins");
    expect(requireAal2OrThrowMock).toHaveBeenCalledTimes(1);
  });
});
