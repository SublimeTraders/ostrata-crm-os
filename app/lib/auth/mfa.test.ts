import { describe, expect, it, vi } from "vitest";

import { getMfaAssuranceLevel } from "@/lib/auth/mfa";

describe("getMfaAssuranceLevel", () => {
  it("passes the access token so MFA AAL never reads session.user", async () => {
    const getAuthenticatorAssuranceLevel = vi.fn().mockResolvedValue({
      data: {
        currentLevel: "aal2",
        nextLevel: "aal2",
        currentAuthenticationMethods: [],
      },
      error: null,
    });
    const getSession = vi.fn().mockResolvedValue({
      data: {
        session: {
          access_token: "test-jwt",
          user: { id: "user-1", factors: [] },
        },
      },
      error: null,
    });

    const supabase = {
      auth: {
        getSession,
        mfa: { getAuthenticatorAssuranceLevel },
      },
    } as never;

    const data = await getMfaAssuranceLevel(supabase);

    expect(getSession).toHaveBeenCalledOnce();
    expect(getAuthenticatorAssuranceLevel).toHaveBeenCalledWith("test-jwt");
    expect(data?.currentLevel).toBe("aal2");
  });

  it("returns empty AAL when there is no session token", async () => {
    const getAuthenticatorAssuranceLevel = vi.fn();
    const supabase = {
      auth: {
        getSession: vi.fn().mockResolvedValue({
          data: { session: null },
          error: null,
        }),
        mfa: { getAuthenticatorAssuranceLevel },
      },
    } as never;

    const data = await getMfaAssuranceLevel(supabase);

    expect(getAuthenticatorAssuranceLevel).not.toHaveBeenCalled();
    expect(data).toEqual({
      currentLevel: null,
      nextLevel: null,
      currentAuthenticationMethods: [],
    });
  });
});
