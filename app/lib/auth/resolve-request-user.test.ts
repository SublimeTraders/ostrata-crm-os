import { describe, expect, it, vi } from "vitest";

import {
  isAuthUserMissingError,
  resolveRequestUser,
} from "./resolve-request-user";

describe("isAuthUserMissingError", () => {
  it("detects deleted-user style errors", () => {
    expect(
      isAuthUserMissingError({
        message: "User from sub claim in JWT does not exist",
        name: "AuthApiError",
        status: 403,
      } as never),
    ).toBe(true);
    expect(
      isAuthUserMissingError({
        message: "Invalid JWT",
        name: "AuthApiError",
        status: 401,
        code: "user_not_found",
      } as never),
    ).toBe(true);
  });
});

describe("resolveRequestUser", () => {
  it("returns cookie session user on refresh-race getUser failure", async () => {
    const cookieUser = { id: "cookie-user" };

    const supabase = {
      auth: {
        getSession: vi.fn(async () => ({
          data: { session: { user: cookieUser } },
          error: null,
        })),
        getUser: vi.fn(async () => ({
          data: { user: null },
          error: { message: "refresh failed", name: "AuthError", status: 0 },
        })),
        signOut: vi.fn(async () => ({ error: null })),
      },
    };

    const user = await resolveRequestUser(supabase as never);
    expect(user).toEqual(cookieUser);
    expect(supabase.auth.getSession).toHaveBeenCalledOnce();
    expect(supabase.auth.signOut).not.toHaveBeenCalled();
  });

  it("signs out and returns null when Auth says the user is gone", async () => {
    const supabase = {
      auth: {
        getSession: vi.fn(async () => ({
          data: { session: { user: { id: "ghost" } } },
          error: null,
        })),
        getUser: vi.fn(async () => ({
          data: { user: null },
          error: {
            message: "User from sub claim in JWT does not exist",
            name: "AuthApiError",
            status: 403,
          },
        })),
        signOut: vi.fn(async () => ({ error: null })),
      },
    };

    const user = await resolveRequestUser(supabase as never);
    expect(user).toBeNull();
    expect(supabase.auth.signOut).toHaveBeenCalledOnce();
    expect(supabase.auth.getSession).not.toHaveBeenCalled();
  });

  it("prefers getUser when it succeeds", async () => {
    const verified = { id: "verified" };
    const supabase = {
      auth: {
        getSession: vi.fn(async () => ({
          data: { session: { user: { id: "stale" } } },
          error: null,
        })),
        getUser: vi.fn(async () => ({
          data: { user: verified },
          error: null,
        })),
        signOut: vi.fn(async () => ({ error: null })),
      },
    };

    const user = await resolveRequestUser(supabase as never);
    expect(user).toEqual(verified);
    expect(supabase.auth.getSession).not.toHaveBeenCalled();
  });
});
