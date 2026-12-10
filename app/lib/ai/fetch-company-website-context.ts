import {
  assertPublicHostname,
  validateOutboundWebhookUrl,
} from "@/lib/workspace/webhook-url-validator";

const FETCH_TIMEOUT_MS = 8_000;
const MAX_RESPONSE_BYTES = 512_000;
const MAX_BODY_TEXT_CHARS = 3_500;
const MAX_REDIRECTS = 3;

export function normalizeWebsiteUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }

  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }

  return `https://${trimmed}`;
}

export function extractHtmlTitle(html: string): string | null {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (!match?.[1]) {
    return null;
  }
  return decodeHtmlEntities(match[1].replace(/\s+/g, " ").trim()) || null;
}

export function extractMetaDescription(html: string): string | null {
  const match =
    html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i) ??
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i) ??
    html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i) ??
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:description["']/i);
  if (!match?.[1]) {
    return null;
  }
  return decodeHtmlEntities(match[1].replace(/\s+/g, " ").trim()) || null;
}

function decodeHtmlEntities(value: string): string {
  return value
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

export function htmlToPlainText(html: string): string {
  let text = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ");

  text = text.replace(/<\/(p|div|h[1-6]|li|br|tr|td|th|section|article|header|footer|main)>/gi, " ");
  text = text.replace(/<br\s*\/?>/gi, " ");
  text = text.replace(/<[^>]+>/g, " ");
  text = decodeHtmlEntities(text);
  return text.replace(/\s+/g, " ").trim();
}

export type CompanyWebsiteContextResult =
  | { ok: true; url: string; prompt: string }
  | { ok: false };

async function fetchWithValidatedRedirects(
  startUrl: URL,
  signal: AbortSignal,
): Promise<Response | null> {
  let current = startUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const dns = await assertPublicHostname(current.hostname);
    if (!dns.ok) {
      return null;
    }

    const response = await fetch(current.toString(), {
      method: "GET",
      redirect: "manual",
      signal,
      headers: {
        Accept: "text/html,text/plain;q=0.9,*/*;q=0.8",
        "User-Agent": "Ostrata-CRM-OS/1.0 (company website context)",
      },
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) {
        return null;
      }
      let next: URL;
      try {
        next = new URL(location, current);
      } catch {
        return null;
      }
      const validated = validateOutboundWebhookUrl(next.toString(), {
        requireHttps: false,
      });
      if (!validated.ok) {
        return null;
      }
      current = validated.url;
      continue;
    }

    return response;
  }

  return null;
}

export async function fetchCompanyWebsiteContext(
  rawWebsite: string,
): Promise<CompanyWebsiteContextResult> {
  const normalized = normalizeWebsiteUrl(rawWebsite);
  if (!normalized) {
    return { ok: false };
  }

  const validated = validateOutboundWebhookUrl(normalized, { requireHttps: false });
  if (!validated.ok) {
    return { ok: false };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const response = await fetchWithValidatedRedirects(
      validated.url,
      controller.signal,
    );

    if (!response || !response.ok) {
      return { ok: false };
    }

    const contentType = response.headers.get("content-type") ?? "";
    if (
      !contentType.includes("text/html") &&
      !contentType.includes("text/plain") &&
      contentType.length > 0
    ) {
      return { ok: false };
    }

    const buffer = await response.arrayBuffer();
    const html = new TextDecoder("utf-8", { fatal: false }).decode(
      buffer.byteLength > MAX_RESPONSE_BYTES ? buffer.slice(0, MAX_RESPONSE_BYTES) : buffer,
    );

    const title = extractHtmlTitle(html);
    const description = extractMetaDescription(html);
    const bodyText = htmlToPlainText(html).slice(0, MAX_BODY_TEXT_CHARS);

    const parts: string[] = [`Source URL: ${validated.url.toString()}`];
    if (title) {
      parts.push(`Page title: ${title}`);
    }
    if (description) {
      parts.push(`Meta description: ${description}`);
    }
    if (bodyText) {
      parts.push(`Page content excerpt:\n${bodyText}`);
    }

    if (parts.length <= 1) {
      return { ok: false };
    }

    return {
      ok: true,
      url: validated.url.toString(),
      prompt: parts.join("\n"),
    };
  } catch (error) {
    console.error("[ai-context] website fetch failed", error);
    return { ok: false };
  } finally {
    clearTimeout(timeout);
  }
}
