const MIME_HEADER_SEGMENT_MAX = 75;

/** RFC 2047 encoded-word for non-ASCII MIME header values (Subject, etc.). */
export function encodeMimeHeaderValue(value: string): string {
  if (/^[\x20-\x7E]*$/.test(value)) {
    return value;
  }

  const prefix = "=?UTF-8?B?";
  const suffix = "?=";
  const maxBase64Length = MIME_HEADER_SEGMENT_MAX - prefix.length - suffix.length;
  const parts: string[] = [];
  let remaining = value;

  while (remaining.length > 0) {
    let chunk = remaining;
    let base64 = Buffer.from(chunk, "utf-8").toString("base64");

    while (base64.length > maxBase64Length && chunk.length > 1) {
      chunk = chunk.slice(0, -1);
      base64 = Buffer.from(chunk, "utf-8").toString("base64");
    }

    if (!chunk) {
      break;
    }

    parts.push(`${prefix}${base64}${suffix}`);
    remaining = remaining.slice(chunk.length);
  }

  return parts.join(" ");
}

/** Decode RFC 2047 encoded-words in a MIME header value. */
export function decodeMimeHeaderValue(value: string): string {
  const trimmed = value.trim();
  if (!trimmed.includes("=?")) {
    return trimmed;
  }

  const unfolded = trimmed.replace(/\r?\n[ \t]+/g, "");
  const collapsed = unfolded.replace(/(\?=)\s+(=\?)/g, "$1$2");

  return collapsed.replace(
    /=\?([^?]+)\?([BbQq])\?([^?]*)\?=/g,
    (_match, charset: string, encoding: string, encodedText: string) => {
      const normalizedCharset = charset.trim().toLowerCase().replace(/^utf8$/, "utf-8");

      if (encoding.toUpperCase() === "B") {
        return Buffer.from(encodedText, "base64").toString(
          normalizedCharset === "utf-8" ? "utf-8" : "latin1",
        );
      }

      const quoted = encodedText
        .replace(/_/g, " ")
        .replace(/=([0-9A-Fa-f]{2})/g, (_, hex: string) =>
          String.fromCharCode(Number.parseInt(hex, 16)),
        );

      return Buffer.from(quoted, "binary").toString(
        normalizedCharset === "utf-8" ? "utf-8" : "latin1",
      );
    },
  );
}

/** Undo UTF-8 misinterpreted as Latin-1 (single or double mojibake). */
export function repairUtf8Mojibake(text: string): string {
  if (!/[ÃÂƒ]/.test(text)) {
    return text;
  }

  let current = text;
  for (let pass = 0; pass < 4; pass++) {
    const candidate = Buffer.from(current, "latin1").toString("utf8");
    if (candidate === current) {
      break;
    }

    const before = (current.match(/Ã|Â|ƒ/g) ?? []).length;
    const after = (candidate.match(/Ã|Â|ƒ/g) ?? []).length;
    if (after >= before) {
      break;
    }

    current = candidate;
  }

  return current;
}

/** Decode MIME headers, repair mojibake, then HTML entities. */
export function decodeGmailHeaderText(text: string): string {
  return decodeGmailText(repairUtf8Mojibake(decodeMimeHeaderValue(text)));
}

/** Decode common HTML entities from Gmail snippets, subjects, and bodies. */
export function decodeGmailText(text: string): string {
  return text
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(Number.parseInt(hex, 16)))
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, " ");
}
