import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  MfaRequiredError,
  requireWorkspaceMfaOrRedirect,
  requireWorkspaceMfaOrThrow,
  resolveWorkspaceMfaGate,
} from "@/lib/auth/mfa";

const getWorkspaceMfaRequiredMock = vi.fn();
const redirectMock = vi.fn((url: string) => {
  throw new Error(`REDIRECT:${url}`);
});

vi.mock("@/lib/workspace/workspace-settings", () => ({
  getWorkspaceMfaRequired: (...args: unknown[]) =>
    getWorkspaceMfaRequiredMock(...args),
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => redirectMock(url),
}));

function makeSupabase({
  currentLevel,
  factors,
}: {
  currentLevel: "aal1" | "aal2";
  factors: { status: string }[];
}) {
  return {
    auth: {
      getSession: vi.fn().mockResolvedValue({
        data: { session: { access_token: "test-jwt", user: { id: "user-1" } } },
        error: null,
      }),
      mfa: {
        getAuthenticatorAssuranceLevel: vi.fn().mockResolvedValue({
          data: {
            currentLevel,
            nextLevel: currentLevel,
            currentAuthenticationMethods: [],
          },
          error: null,
        }),
        listFactors: vi.fn().mockResolvedValue({
          data: { totp: factors },
          error: null,
        }),
      },
    },
  } as never;
}

beforeEach(() => {
  getWorkspaceMfaRequiredMock.mockReset();
  redirectMock.mockClear();
});

describe("resolveWorkspaceMfaGate", () => {
  it("returns ok for aal2 sessions without reading the workspace policy", async () => {
    const supabase = makeSupabase({ currentLevel: "aal2", factors: [] });

    await expect(resolveWorkspaceMfaGate(supabase, "org-1")).resolves.toBe("ok");
    expect(getWorkspaceMfaRequiredMock).not.toHaveBeenCalled();
  });

  it("returns verify at aal1 with a verified factor, even when MFA is not required", async () => {
    const supabase = makeSupabase({
      currentLevel: "aal1",
      factors: [{ status: "verified" }],
    });

    await expect(resolveWorkspaceMfaGate(supabase, "org-1")).resolves.toBe(
      "verify",
    );
    expect(getWorkspaceMfaRequiredMock).not.toHaveBeenCalled();
  });

  it("returns enroll at aal1 without factors when the workspace requires MFA", async () => {
    getWorkspaceMfaRequiredMock.mockResolvedValue(true);
    const supabase = makeSupabase({ currentLevel: "aal1", factors: [] });

    await expect(resolveWorkspaceMfaGate(supabase, "org-1")).resolves.toBe(
      "enroll",
    );
    expect(getWorkspaceMfaRequiredMock).toHaveBeenCalledWith(supabase, "org-1");
  });

  it("returns ok at aal1 without factors when the workspace does not require MFA", async () => {
    getWorkspaceMfaRequiredMock.mockResolvedValue(false);
    const supabase = makeSupabase({ currentLevel: "aal1", factors: [] });

    await expect(resolveWorkspaceMfaGate(supabase, "org-1")).resolves.toBe("ok");
  });

  it("ignores unverified factors when deciding between enroll and ok", async () => {
    getWorkspaceMfaRequiredMock.mockResolvedValue(true);
    const supabase = makeSupabase({
      currentLevel: "aal1",
      factors: [{ status: "unverified" }],
    });

    await expect(resolveWorkspaceMfaGate(supabase, "org-1")).resolves.toBe(
      "enroll",
    );
  });
});

describe("requireWorkspaceMfaOrRedirect", () => {
  it("does not redirect when the gate resolves ok", async () => {
    getWorkspaceMfaRequiredMock.mockResolvedValue(false);
    const supabase = makeSupabase({ currentLevel: "aal1", factors: [] });

    await expect(
      requireWorkspaceMfaOrRedirect(supabase, {
        organizationId: "org-1",
        returnTo: "/dashboard/settings",
      }),
    ).resolves.toBeUndefined();
    expect(redirectMock).not.toHaveBeenCalled();
  });

  it("redirects to enroll when the workspace requires MFA and no factor exists", async () => {
    getWorkspaceMfaRequiredMock.mockResolvedValue(true);
    const supabase = makeSupabase({ currentLevel: "aal1", factors: [] });

    await expect(
      requireWorkspaceMfaOrRedirect(supabase, {
        organizationId: "org-1",
        returnTo: "/dashboard/settings",
      }),
    ).rejects.toThrow(
      `REDIRECT:/account/mfa?mode=enroll&next=${encodeURIComponent("/dashboard/settings")}`,
    );
  });

  it("redirects to verify when a verified factor exists at aal1", async () => {
    const supabase = makeSupabase({
      currentLevel: "aal1",
      factors: [{ status: "verified" }],
    });

    await expect(
      requireWorkspaceMfaOrRedirect(supabase, {
        organizationId: "org-1",
        returnTo: "/dashboard/settings",
      }),
    ).rejects.toThrow(
      `REDIRECT:/account/mfa?mode=verify&next=${encodeURIComponent("/dashboard/settings")}`,
    );
  });
});

describe("requireWorkspaceMfaOrThrow", () => {
  it("resolves when the gate is ok", async () => {
    getWorkspaceMfaRequiredMock.mockResolvedValue(false);
    const supabase = makeSupabase({ currentLevel: "aal1", factors: [] });

    await expect(
      requireWorkspaceMfaOrThrow(supabase, "org-1"),
    ).resolves.toBeUndefined();
  });

  it("throws MfaRequiredError when an MFA step is due", async () => {
    getWorkspaceMfaRequiredMock.mockResolvedValue(true);
    const supabase = makeSupabase({ currentLevel: "aal1", factors: [] });

    await expect(requireWorkspaceMfaOrThrow(supabase, "org-1")).rejects.toThrow(
      MfaRequiredError,
    );
  });
});
