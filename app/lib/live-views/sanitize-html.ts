/** Strip dangerous patterns from model-generated HTML before persistence. */

const BLOCKED_PATTERNS: RegExp[] = [
  /\beval\s*\(/gi,
  /new\s+Function\s*\(/gi,
  /document\.cookie/gi,
  /window\.top\b/gi,
  /window\.parent\.location/gi,
  /javascript:/gi,
];

/** Remove external script tags (runtime is injected by the host — never load src). */
export function stripExternalScriptTags(html: string): string {
  return html
    .replace(/<script\b[^>]*\ssrc\s*=[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<script\b[^>]*\ssrc\s*=[^>]*\/?>/gi, "");
}

/** Neutralize drag/drop handlers in stored scripts — runtime guard owns kanban drops. */
export function neutralizeStoredInlineScript(body: string): string | null {
  const normalized = body.trim();
  if (!normalized) return null;
  if (/\beval\s*\(/i.test(normalized) || /new\s+Function\s*\(/i.test(normalized)) {
    return null;
  }

  return normalized
    .replace(/\baddEventListener\s*\(\s*['"]drop['"]/gi, 'addEventListener("__ostrata_blocked_drop__"')
    .replace(/\baddEventListener\s*\(\s*['"]dragover['"]/gi, 'addEventListener("__ostrata_blocked_dragover__"')
    .replace(/\baddEventListener\s*\(\s*['"]dragstart['"]/gi, 'addEventListener("__ostrata_blocked_dragstart__"')
    .replace(/\baddEventListener\s*\(\s*['"]dragend['"]/gi, 'addEventListener("__ostrata_blocked_dragend__"')
    .replace(/\.ondrop\s*=/gi, ".__ostrata_blocked_ondrop =")
    .replace(/\.ondragover\s*=/gi, ".__ostrata_blocked_ondragover =");
}

/** Pull inline scripts out of stored HTML so injected runtime runs first. */
export function relocateStoredInlineScripts(html: string): {
  html: string;
  deferredScripts: string;
} {
  const deferredChunks: string[] = [];
  const cleaned = html.replace(
    /<script\b(?![^>]*\ssrc\s*=)([^>]*)>([\s\S]*?)<\/script>/gi,
    (_match, attrs: string, body: string) => {
      const prepared = neutralizeStoredInlineScript(body);
      if (!prepared) {
        return "";
      }
      deferredChunks.push(`<script${attrs}>${prepared}</script>`);
      return "";
    },
  );

  return {
    html: cleaned,
    deferredScripts: deferredChunks.join(""),
  };
}

export function sanitizeLiveViewHtml(html: string): string {
  let out = html.trim();
  if (!out) return "";

  out = stripExternalScriptTags(out);

  for (const pattern of BLOCKED_PATTERNS) {
    out = out.replace(pattern, "/* blocked */");
  }

  return out;
}

export function extractHtmlFromModelOutput(text: string): string {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:html)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) {
    return sanitizeLiveViewHtml(fenced[1].trim());
  }

  const docStart = trimmed.search(/<!DOCTYPE\s+html|<html[\s>]/i);
  if (docStart >= 0) {
    return sanitizeLiveViewHtml(trimmed.slice(docStart));
  }

  if (trimmed.includes("<body") || trimmed.includes("<div")) {
    return sanitizeLiveViewHtml(trimmed);
  }

  return sanitizeLiveViewHtml(
    `<!DOCTYPE html><html><head><meta charset="utf-8"><title>View</title></head><body>${trimmed}</body></html>`,
  );
}
