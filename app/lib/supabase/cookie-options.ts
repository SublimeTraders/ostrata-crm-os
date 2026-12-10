import type { CookieOptions } from "@supabase/ssr";

/**
 * Ensure auth cookies meet CASA session requirements on HTTPS production:
 * Secure + HttpOnly (Supabase SSR options alone can omit Secure on Server Actions).
 */
export function hardenAuthCookieOptions(options: CookieOptions = {}): CookieOptions {
  const isProd = process.env.NODE_ENV === "production";
  return {
    ...options,
    path: options.path ?? "/",
    sameSite: options.sameSite ?? "lax",
    httpOnly: options.httpOnly ?? true,
    secure: isProd ? true : (options.secure ?? false),
  };
}
