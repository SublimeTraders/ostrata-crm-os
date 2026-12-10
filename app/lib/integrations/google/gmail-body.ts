import { decodeGmailText } from "@/lib/integrations/google/gmail-text";

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function pickString(...values: unknown[]): string {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

/** Gmail API uses URL-safe base64 without padding. */
export function decodeGmailBase64Url(data: string): string {
  const padded = data.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (padded.length % 4)) % 4;
  try {
    return Buffer.from(padded + "=".repeat(padLen), "base64").toString("utf8");
  } catch {
    return "";
  }
}

/** Strip HTML tags and decode common entities to plain text. */
export function stripHtmlToText(html: string): string {
  const withoutBlocks = html
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|tr|li|h[1-6])>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  return decodeGmailText(withoutBlocks).replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

type MimePartHit = {
  mimeType: string;
  text: string;
};

function mimeTypeOf(part: Record<string, unknown>): string {
  return pickString(part.mimeType, part.mime_type, part.contentType, part.content_type).toLowerCase();
}

function decodePartBodyData(part: Record<string, unknown>): string {
  const body = asRecord(part.body) ?? part;
  const data = pickString(
    asRecord(body)?.data,
    part.data,
    asRecord(part.body)?.data,
  );
  if (!data) {
    // Some Composio shapes expose decoded text directly on the part.
    return pickString(part.body, part.text, part.content);
  }
  // Heuristic: already-decoded plaintext rarely looks like base64url.
  if (/[\s<>]/.test(data) || data.length < 8) {
    return data;
  }
  return decodeGmailBase64Url(data);
}

function collectMimeParts(node: unknown, out: MimePartHit[]): void {
  const part = asRecord(node);
  if (!part) return;

  const mimeType = mimeTypeOf(part);
  const nestedParts = part.parts;
  if (Array.isArray(nestedParts) && nestedParts.length > 0) {
    for (const child of nestedParts) {
      collectMimeParts(child, out);
    }
    return;
  }

  const decoded = decodePartBodyData(part);
  if (!decoded.trim()) return;

  if (mimeType.includes("text/plain") || mimeType.includes("text/html") || !mimeType) {
    out.push({
      mimeType: mimeType || "text/plain",
      text: decoded,
    });
  }
}

function preferPlainOrHtml(hits: MimePartHit[]): string {
  const plain = hits.find((h) => h.mimeType.includes("text/plain"));
  if (plain?.text.trim()) {
    return decodeGmailText(plain.text).trim();
  }
  const html = hits.find((h) => h.mimeType.includes("text/html"));
  if (html?.text.trim()) {
    return stripHtmlToText(html.text);
  }
  const first = hits[0];
  if (!first?.text.trim()) return "";
  if (/<[a-z][\s\S]*>/i.test(first.text)) {
    return stripHtmlToText(first.text);
  }
  return decodeGmailText(first.text).trim();
}

/**
 * Extract readable body text from Gmail / Composio message shapes.
 * Prefers text/plain MIME parts; falls back to HTML strip, then flat fields, then snippet.
 */
export function extractGmailBodyText(raw: unknown): {
  bodyText: string;
  bodyIsPartial: boolean;
} {
  const root = asRecord(raw);
  if (!root) {
    return { bodyText: "", bodyIsPartial: false };
  }

  // Nested message / response wrappers used by some Composio toolkits.
  const nestedMessage =
    asRecord(root.message) ??
    asRecord(root.data) ??
    asRecord(root.response_data) ??
    asRecord(asRecord(root.response)?.data) ??
    null;
  const message = nestedMessage ?? root;

  const hits: MimePartHit[] = [];
  const payload = asRecord(message.payload) ?? asRecord(root.payload);
  if (payload) {
    collectMimeParts(payload, hits);
  }
  // Some responses flatten parts at the top level.
  if (Array.isArray(message.parts)) {
    for (const child of message.parts) {
      collectMimeParts(child, hits);
    }
  }

  const fromMime = preferPlainOrHtml(hits);
  if (fromMime) {
    return { bodyText: fromMime, bodyIsPartial: false };
  }

  // Top-level payload.body.data without mimeType (single-part messages).
  const payloadBody = asRecord(payload?.body);
  if (payloadBody) {
    const data = pickString(payloadBody.data);
    if (data) {
      const decoded = decodeGmailBase64Url(data);
      if (decoded.trim()) {
        const text = /<[a-z][\s\S]*>/i.test(decoded)
          ? stripHtmlToText(decoded)
          : decodeGmailText(decoded).trim();
        if (text) return { bodyText: text, bodyIsPartial: false };
      }
    }
  }

  const flat = pickString(
    message.bodyText,
    message.body_text,
    root.bodyText,
    root.body_text,
    message.text,
    root.text,
    message.body,
    root.body,
  );
  if (flat) {
    const text = /<[a-z][\s\S]*>/i.test(flat)
      ? stripHtmlToText(flat)
      : decodeGmailText(flat).trim();
    if (text) return { bodyText: text, bodyIsPartial: false };
  }

  const snippet = pickString(message.snippet, root.snippet, message.preview, root.preview, message.bodyPreview);
  if (snippet) {
    return { bodyText: decodeGmailText(snippet).trim(), bodyIsPartial: true };
  }

  return { bodyText: "", bodyIsPartial: false };
}
