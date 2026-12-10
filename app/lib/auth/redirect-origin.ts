/**
 * Ostrata CRM OS — do not trust Host when no explicit origins are configured.
 * Localhost is allowed only in development; otherwise require NEXT_PUBLIC_SITE_URL
 * or AUTH_ALLOWED_ORIGINS.
 */
import { headers } from "next/headers";

function normalizeOrigin(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  try {
    return new URL(withScheme).origin;
  } catch {
    return null;
  }
}

/**
 * Origins the operator explicitly configured for auth redirects:
 * NEXT_PUBLIC_SITE_URL plus AUTH_ALLOWED_ORIGINS (comma-separated).
 */
function explicitOrigins(): string[] {
  const origins: string[] = [];

  const site = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (site) {
    const normalized = normalizeOrigin(site);
    if (normalized) origins.push(normalized);
  }

  const extra = process.env.AUTH_ALLOWED_ORIGINS?.split(",") ?? [];
  for (const entry of extra) {
    const normalized = normalizeOrigin(entry);
    if (normalized) origins.push(normalized);
  }

  return origins;
}

function isLocalhostHost(host: string): boolean {
  const bare = host.split(":")[0]?.toLowerCase() ?? "";
  return bare === "localhost" || bare === "127.0.0.1" || bare === "::1";
}

function originFromHeaders(host: string, proto: string | null): string | null {
  const firstHost = host.split(",")[0]?.trim();
  if (!firstHost) {
    return null;
  }
  const scheme = proto ?? (isLocalhostHost(firstHost) ? "http" : "https");
  return normalizeOrigin(`${scheme}://${firstHost}`);
}

/** Origin used for Supabase auth redirects (must be allowlisted in the Supabase dashboard). */
export async function getAuthRedirectOrigin(): Promise<string | null> {
  const headerList = await headers();
  const host = headerList.get("x-forwarded-host") ?? headerList.get("host");
  const explicit = explicitOrigins();

  if (host) {
    const headerOrigin = originFromHeaders(host, headerList.get("x-forwarded-proto"));
    if (headerOrigin) {
      const headerHost = new URL(headerOrigin).host;
      // Host headers are attacker-controllable. Never trust them when the
      // operator has not configured origins — except localhost in development.
      if (
        isLocalhostHost(headerHost) &&
        process.env.NODE_ENV === "development"
      ) {
        return headerOrigin;
      }
      if (explicit.includes(headerOrigin)) {
        return headerOrigin;
      }
    }
  }

  if (explicit.length > 0) {
    return explicit[0] ?? null;
  }

  return null;
}
