/**
 * Ostrata CRM OS — require an explicit public site URL (no hosted-domain fallback).
 */
export function getSiteOrigin(): string {
  const site = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!site) {
    throw new Error(
      "NEXT_PUBLIC_SITE_URL is required in Ostrata CRM OS (self-hosted). Set it to your public origin, e.g. https://crm.example.com",
    );
  }

  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(site) ? site : `https://${site}`;
  try {
    return new URL(withScheme).origin;
  } catch {
    throw new Error(
      `NEXT_PUBLIC_SITE_URL is invalid: ${site}. Expected an absolute URL origin.`,
    );
  }
}

export function absoluteUrl(path: string): string {
  const origin = getSiteOrigin();
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${origin}${normalized}`;
}
