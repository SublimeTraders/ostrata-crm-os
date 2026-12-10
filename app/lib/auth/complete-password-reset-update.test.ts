import { beforeEach, describe, expect, it, vi } from "vitest";

const validatePasswordResetGrantCookieValue = vi.fn();

vi.mock("@/lib/auth/password-reset-grant", () => ({
  validatePasswordResetGrantCookieValue: (...args: unknown[]) =>
    validatePasswordResetGrantCookieValue(...args),
}));

vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: vi.fn(),
}));

describe("completePasswordResetUpdate", () => {
  beforeEach(() => {
    validatePasswordResetGrantCookieValue.mockReset();
  });

  it("rejects a reset when the httpOnly grant cookie is missing, even if a form grant is present", async () => {
    validatePasswordResetGrantCookieValue.mockResolvedValue(null);
    const { completePasswordResetUpdate } = await import(
      "@/lib/auth/complete-password-reset-update"
    );

    const result = await completePasswordResetUpdate({
      password: "Abcdef1!",
      passwordConfirm: "Abcdef1!",
      cookieRaw: undefined,
    });

    expect(validatePasswordResetGrantCookieValue).toHaveBeenCalledWith(undefined);
    expect(result).toEqual({ ok: false, path: "/forgot-password?error=session_expired" });
  });
});
