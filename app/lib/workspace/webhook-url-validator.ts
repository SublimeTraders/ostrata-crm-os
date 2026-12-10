import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "127.0.0.1",
  "0.0.0.0",
  "::1",
  "metadata.google.internal",
  "host.docker.internal",
]);

function getIpVersion(host: string): 0 | 4 | 6 {
  const version = isIP(host);
  if (version === 4) return 4;
  if (version === 6) return 6;
  return 0;
}

function isPrivateIpv4(host: string): boolean {
  const parts = host.split(".").map((p) => parseInt(p, 10));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) {
    return false;
  }
  const [a, b] = parts;
  if (a === 10) return true;
  if (a === 127) return true;
  if (a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  return false;
}

function isPrivateIpv6(host: string): boolean {
  const normalized = host.toLowerCase().replace(/^\[|\]$/g, "");
  return (
    normalized === "::1" ||
    normalized.startsWith("fc") ||
    normalized.startsWith("fd") ||
    normalized.startsWith("fe80") ||
    normalized.startsWith("::ffff:")
  );
}

function hostLooksPrivate(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (BLOCKED_HOSTNAMES.has(host)) return true;
  const ipVersion = getIpVersion(host);
  if (ipVersion === 4 && isPrivateIpv4(host)) return true;
  if (ipVersion === 6 && isPrivateIpv6(host)) return true;
  return false;
}

export function validateOutboundWebhookUrl(
  rawUrl: string,
  options?: { requireHttps?: boolean },
): { ok: true; url: URL } | { ok: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: false, error: "URL is required." };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: "URL is invalid." };
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { ok: false, error: "URL must use HTTP or HTTPS." };
  }

  const requireHttps = options?.requireHttps ?? process.env.NODE_ENV === "production";
  if (requireHttps && parsed.protocol !== "https:") {
    return { ok: false, error: "URL must use HTTPS in production." };
  }

  if (hostLooksPrivate(parsed.hostname)) {
    return { ok: false, error: "URL hostname is not allowed." };
  }

  return { ok: true, url: parsed };
}

/** Resolve DNS and reject private/link-local answers (DNS rebinding defense). */
export async function assertPublicHostname(hostname: string): Promise<
  { ok: true } | { ok: false; error: string }
> {
  if (hostLooksPrivate(hostname)) {
    return { ok: false, error: "URL hostname is not allowed." };
  }
  try {
    const records = await lookup(hostname, { all: true });
    for (const record of records) {
      if (hostLooksPrivate(record.address)) {
        return { ok: false, error: "URL resolves to a private IP address." };
      }
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "URL hostname could not be resolved." };
  }
}
