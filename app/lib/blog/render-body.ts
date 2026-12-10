import type { BlogTipTapDoc } from "@/lib/blog/types";
import { EMPTY_TIPTAP_DOC } from "@/lib/blog/types";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function attrsToString(attrs: Record<string, unknown> | undefined): string {
  if (!attrs) return "";
  const parts: string[] = [];
  for (const [key, raw] of Object.entries(attrs)) {
    if (raw == null || raw === false) continue;
    if (key === "class") {
      parts.push(`class="${escapeHtml(String(raw))}"`);
      continue;
    }
    if (key === "href" || key === "src" || key === "alt" || key === "title" || key === "target" || key === "rel") {
      parts.push(`${key}="${escapeHtml(String(raw))}"`);
    }
  }
  return parts.length ? ` ${parts.join(" ")}` : "";
}

function renderMarks(text: string, marks: unknown[] | undefined): string {
  let out = escapeHtml(text);
  if (!Array.isArray(marks)) return out;
  for (const mark of marks) {
    if (!mark || typeof mark !== "object") continue;
    const m = mark as { type?: string; attrs?: Record<string, unknown> };
    switch (m.type) {
      case "bold":
        out = `<strong>${out}</strong>`;
        break;
      case "italic":
        out = `<em>${out}</em>`;
        break;
      case "code":
        out = `<code>${out}</code>`;
        break;
      case "link": {
        const href = typeof m.attrs?.href === "string" ? m.attrs.href : "#";
        const rel = 'rel="noopener noreferrer"';
        const target = m.attrs?.target ? ` target="${escapeHtml(String(m.attrs.target))}"` : "";
        out = `<a href="${escapeHtml(href)}" ${rel}${target}>${out}</a>`;
        break;
      }
      default:
        break;
    }
  }
  return out;
}

function renderNode(node: unknown): string {
  if (!node || typeof node !== "object") return "";
  const n = node as {
    type?: string;
    text?: string;
    marks?: unknown[];
    attrs?: Record<string, unknown>;
    content?: unknown[];
  };

  if (n.type === "text") {
    return renderMarks(n.text ?? "", n.marks);
  }

  const children = Array.isArray(n.content) ? n.content.map(renderNode).join("") : "";

  switch (n.type) {
    case "doc":
      return children;
    case "paragraph":
      return `<p>${children || "<br />"}</p>`;
    case "heading": {
      const level = Math.min(3, Math.max(1, Number(n.attrs?.level) || 2));
      return `<h${level}>${children}</h${level}>`;
    }
    case "bulletList":
      return `<ul>${children}</ul>`;
    case "orderedList":
      return `<ol>${children}</ol>`;
    case "listItem":
      return `<li>${children}</li>`;
    case "blockquote":
      return `<blockquote>${children}</blockquote>`;
    case "codeBlock":
      return `<pre><code>${children}</code></pre>`;
    case "horizontalRule":
      return "<hr />";
    case "hardBreak":
      return "<br />";
    case "image": {
      const src = typeof n.attrs?.src === "string" ? n.attrs.src : "";
      if (!src) return "";
      const alt = typeof n.attrs?.alt === "string" ? n.attrs.alt : "";
      const title = typeof n.attrs?.title === "string" ? n.attrs.title : "";
      const layout =
        typeof n.attrs?.layout === "string" && n.attrs.layout
          ? String(n.attrs.layout)
          : "full";
      const align =
        typeof n.attrs?.align === "string" && n.attrs.align
          ? String(n.attrs.align)
          : "center";
      return `<figure class="blog-inline-image blog-inline-image--${escapeHtml(layout)} blog-inline-image--align-${escapeHtml(align)}" data-layout="${escapeHtml(layout)}" data-align="${escapeHtml(align)}"><img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}"${title ? ` title="${escapeHtml(title)}"` : ""} loading="lazy" /></figure>`;
    }
    case "imagePlaceholder":
      // Draft-only editor node — never publish empty placeholders.
      return "";
    case "columns": {
      const layout =
        typeof n.attrs?.layout === "string" && n.attrs.layout
          ? String(n.attrs.layout)
          : "equal";
      return `<div class="blog-columns blog-columns--${escapeHtml(layout)}" data-type="columns" data-layout="${escapeHtml(layout)}">${children}</div>`;
    }
    case "column":
      return `<div class="blog-column" data-type="column">${children}</div>`;
    default:
      return children;
  }
}

export function tipTapJsonToHtml(doc: BlogTipTapDoc | null | undefined): string {
  if (!doc || doc.type !== "doc") {
    return "";
  }
  // Clone first: TipTap docs from client actions can carry temporary client refs
  // (e.g. heading attrs.level) that throw if dotted into on the server.
  const repaired = repairMarkdownLeaksInTipTapDoc(clonePlainJson(doc));
  return renderNode(repaired).trim();
}

export function clonePlainJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function parseTipTapDoc(value: unknown): BlogTipTapDoc {
  let plain: unknown = value;
  try {
    plain = value == null ? value : JSON.parse(JSON.stringify(value));
  } catch {
    return { ...EMPTY_TIPTAP_DOC };
  }

  if (
    plain &&
    typeof plain === "object" &&
    !Array.isArray(plain) &&
    (plain as { type?: string }).type === "doc"
  ) {
    return plain as BlogTipTapDoc;
  }
  return { ...EMPTY_TIPTAP_DOC };
}

type TipTapInlineNode = {
  type: "text";
  text: string;
  marks?: Array<{ type: string; attrs?: Record<string, unknown> }>;
};

function pushText(
  out: TipTapInlineNode[],
  text: string,
  marks?: TipTapInlineNode["marks"],
) {
  if (!text) return;
  out.push(marks?.length ? { type: "text", text, marks } : { type: "text", text });
}

/** Parse a limited Markdown inline subset into TipTap text nodes. */
export function markdownInlineToTipTap(text: string): TipTapInlineNode[] {
  const out: TipTapInlineNode[] = [];
  // Order matters: bold before italic so ** wins over *
  const pattern =
    /(\*\*[^*]+\*\*|__[^_]+__|\*[^*\n]+\*|_[^_\n]+_|`[^`\n]+`|\[[^\]]+\]\([^)\s]+\))/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) {
      pushText(out, text.slice(last, match.index));
    }
    const token = match[0];
    if (
      (token.startsWith("**") && token.endsWith("**")) ||
      (token.startsWith("__") && token.endsWith("__"))
    ) {
      pushText(out, token.slice(2, -2), [{ type: "bold" }]);
    } else if (
      (token.startsWith("*") && token.endsWith("*")) ||
      (token.startsWith("_") && token.endsWith("_"))
    ) {
      pushText(out, token.slice(1, -1), [{ type: "italic" }]);
    } else if (token.startsWith("`") && token.endsWith("`")) {
      pushText(out, token.slice(1, -1), [{ type: "code" }]);
    } else if (token.startsWith("[")) {
      const linkMatch = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(token);
      if (linkMatch) {
        pushText(out, linkMatch[1]!, [
          { type: "link", attrs: { href: linkMatch[2]! } },
        ]);
      } else {
        pushText(out, token);
      }
    } else {
      pushText(out, token);
    }
    last = match.index + token.length;
  }
  if (last < text.length) {
    pushText(out, text.slice(last));
  }
  return out.length > 0 ? out : [{ type: "text", text: "" }];
}

function headingLevelFromMarkdown(line: string): { level: number; text: string } | null {
  const match = /^(#{1,6})\s+(.+)$/.exec(line.trim());
  if (!match) return null;
  const hashes = match[1]!.length;
  // Editor supports H2/H3 publicly; collapse deeper headings to H3.
  const level = hashes <= 1 ? 2 : hashes === 2 ? 2 : 3;
  return { level, text: match[2]!.trim() };
}

function stripMarkdownFences(markdown: string): string {
  let text = markdown.replace(/\r\n/g, "\n").trim();
  // Unescape common over-escaped newlines from JSON model output.
  if (text.includes("\\n") && !text.includes("\n")) {
    text = text.replace(/\\n/g, "\n");
  }
  if (text.startsWith("```")) {
    text = text.replace(/^```(?:markdown|md)?\s*\n?/i, "").replace(/\n?```\s*$/i, "");
  }
  text = text.replace(/\u00a0/g, " ");
  // Models sometimes return one long line with embedded Markdown markers.
  if (
    !text.includes("\n") &&
    (/(?:^|\s)#{1,6}\s+\S/.test(text) ||
      /\s[-*•]\s+\S/.test(text) ||
      /\s(?:-{3,}|\*{3,}|_{3,})\s/.test(text))
  ) {
    text = text
      .replace(/\s+(#{1,6}\s+)/g, "\n\n$1")
      .replace(/\s+(?:-{3,}|\*{3,}|_{3,})(?=\s|$)/g, "\n\n---\n\n")
      .replace(/\s+([-*•]\s+)/g, "\n$1")
      // Avoid splitting "#### 1. Title" — only break numbered lists not after heading hashes.
      .replace(/(?<!#)\s+(\d+\.\s+)/g, "\n$1");
  }
  return text;
}

function isBulletLine(line: string): boolean {
  return /^[-*•]\s+/.test(line.trim());
}

function isOrderedLine(line: string): boolean {
  return /^\d+\.\s+/.test(line.trim());
}

function isHorizontalRuleLine(line: string): boolean {
  return /^(?:-{3,}|\*{3,}|_{3,})$/.test(line.trim());
}

function bulletItemText(line: string): string {
  return line.trim().replace(/^[-*•]\s+/, "");
}

function orderedItemText(line: string): string {
  return line.trim().replace(/^\d+\.\s+/, "");
}

export function markdownishToTipTap(markdown: string): BlogTipTapDoc {
  const lines = stripMarkdownFences(markdown).split("\n");
  const content: Array<Record<string, unknown>> = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i] ?? "";
    if (!line.trim()) {
      i += 1;
      continue;
    }

    const heading = headingLevelFromMarkdown(line);
    if (heading) {
      content.push({
        type: "heading",
        attrs: { level: heading.level },
        content: markdownInlineToTipTap(heading.text),
      });
      i += 1;
      continue;
    }

    if (isBulletLine(line)) {
      const items: Array<Record<string, unknown>> = [];
      while (i < lines.length && isBulletLine(lines[i] ?? "")) {
        items.push({
          type: "listItem",
          content: [
            {
              type: "paragraph",
              content: markdownInlineToTipTap(bulletItemText(lines[i] ?? "")),
            },
          ],
        });
        i += 1;
      }
      content.push({ type: "bulletList", content: items });
      continue;
    }

    if (isOrderedLine(line)) {
      const items: Array<Record<string, unknown>> = [];
      while (i < lines.length && isOrderedLine(lines[i] ?? "")) {
        items.push({
          type: "listItem",
          content: [
            {
              type: "paragraph",
              content: markdownInlineToTipTap(orderedItemText(lines[i] ?? "")),
            },
          ],
        });
        i += 1;
      }
      content.push({ type: "orderedList", content: items });
      continue;
    }

    if (isHorizontalRuleLine(line)) {
      content.push({ type: "horizontalRule" });
      i += 1;
      continue;
    }

    if (line.trim().startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && (lines[i] ?? "").trim().startsWith(">")) {
        quoteLines.push((lines[i] ?? "").trim().replace(/^>\s?/, ""));
        i += 1;
      }
      content.push({
        type: "blockquote",
        content: [
          {
            type: "paragraph",
            content: markdownInlineToTipTap(quoteLines.join(" ")),
          },
        ],
      });
      continue;
    }

    // Merge consecutive non-blank plain lines into one paragraph.
    const paraParts: string[] = [line.trim()];
    i += 1;
    while (
      i < lines.length &&
      (lines[i] ?? "").trim() &&
      !headingLevelFromMarkdown(lines[i] ?? "") &&
      !isBulletLine(lines[i] ?? "") &&
      !isOrderedLine(lines[i] ?? "") &&
      !(lines[i] ?? "").trim().startsWith(">") &&
      !isHorizontalRuleLine(lines[i] ?? "")
    ) {
      paraParts.push((lines[i] ?? "").trim());
      i += 1;
    }
    content.push({
      type: "paragraph",
      content: markdownInlineToTipTap(paraParts.join(" ")),
    });
  }

  if (content.length === 0) {
    return { ...EMPTY_TIPTAP_DOC };
  }

  return { type: "doc", content };
}

function collectText(node: unknown): string {
  if (!node || typeof node !== "object") return "";
  const n = node as { type?: string; text?: string; content?: unknown[] };
  if (n.type === "text") return n.text ?? "";
  if (n.type === "hardBreak") return "\n";
  if (!Array.isArray(n.content)) return "";
  return n.content.map(collectText).join("");
}

function marksToMarkdown(
  text: string,
  marks: Array<{ type?: string }> | undefined,
): string {
  let out = text;
  if (!Array.isArray(marks)) return out;
  const types = new Set(marks.map((m) => m.type));
  if (types.has("code")) out = `\`${out}\``;
  if (types.has("bold")) out = `**${out}**`;
  if (types.has("italic")) out = `*${out}*`;
  return out;
}

function inlineToMarkdown(node: unknown): string {
  if (!node || typeof node !== "object") return "";
  const n = node as {
    type?: string;
    text?: string;
    marks?: Array<{ type?: string; attrs?: Record<string, unknown> }>;
    content?: unknown[];
  };
  if (n.type === "hardBreak") return "\n";
  if (n.type === "text") {
    const link = n.marks?.find((m) => m.type === "link");
    const href = typeof link?.attrs?.href === "string" ? link.attrs.href : null;
    const marked = marksToMarkdown(n.text ?? "", n.marks?.filter((m) => m.type !== "link"));
    return href ? `[${marked}](${href})` : marked;
  }
  if (!Array.isArray(n.content)) return "";
  return n.content.map(inlineToMarkdown).join("");
}

/** Serialize a TipTap doc to Markdown for AI translate/rewrite pipelines. */
export function tipTapToMarkdown(doc: BlogTipTapDoc | null | undefined): string {
  if (!doc?.content?.length) return "";
  const blocks: string[] = [];

  for (const raw of doc.content) {
    if (!raw || typeof raw !== "object") continue;
    const node = raw as {
      type?: string;
      attrs?: Record<string, unknown>;
      content?: unknown[];
    };
    switch (node.type) {
      case "heading": {
        const level = Math.min(3, Math.max(2, Number(node.attrs?.level) || 2));
        blocks.push(`${"#".repeat(level)} ${inlineToMarkdown(node).trim()}`);
        break;
      }
      case "paragraph":
        blocks.push(inlineToMarkdown(node).trim());
        break;
      case "bulletList":
        for (const item of node.content ?? []) {
          const text = inlineToMarkdown(item).trim();
          if (text) blocks.push(`- ${text}`);
        }
        break;
      case "orderedList": {
        let index = 1;
        for (const item of node.content ?? []) {
          const text = inlineToMarkdown(item).trim();
          if (text) {
            blocks.push(`${index}. ${text}`);
            index += 1;
          }
        }
        break;
      }
      case "blockquote":
        blocks.push(
          inlineToMarkdown(node)
            .trim()
            .split("\n")
            .map((line) => `> ${line}`)
            .join("\n"),
        );
        break;
      case "horizontalRule":
        blocks.push("---");
        break;
      case "codeBlock":
        blocks.push(`\`\`\`\n${collectText(node)}\n\`\`\``);
        break;
      default:
        break;
    }
  }

  return blocks.filter(Boolean).join("\n\n");
}

function textLooksLikeRawMarkdown(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  // Headings, rules, or list markers leaked as plain text (often after AI translate).
  if (/^(#{1,6})\s+\S/m.test(trimmed)) return true;
  if (/(?:^|\n)\s*(?:-{3,}|\*{3,}|_{3,})\s*(?:\n|$)/.test(trimmed)) return true;
  if (/(?:^|\n)\s*[-*•]\s+\S/m.test(trimmed)) return true;
  if (/(?:^|\n)\s*\d+\.\s+\S/m.test(trimmed)) return true;
  // Bold markers spanning multi-line blobs that were never parsed.
  if (/(\*\*[^*]+\*\*|__[^_]+__)/.test(trimmed) && trimmed.includes("\n")) return true;
  return false;
}

/**
 * Re-parse TipTap docs where Markdown leaked into plain paragraph text
 * (common after AI translate when body_markdown was stored as literal text).
 */
export function repairMarkdownLeaksInTipTapDoc(doc: BlogTipTapDoc): BlogTipTapDoc {
  if (!doc?.content?.length) return doc;

  const leaked = doc.content.some((raw) => {
    if (!raw || typeof raw !== "object") return false;
    const node = raw as { type?: string };
    if (node.type !== "paragraph") return false;
    return textLooksLikeRawMarkdown(collectText(node));
  });
  if (!leaked) return doc;

  // Rebuild a markdown string from top-level blocks (paragraphs keep their raw markers).
  const lines: string[] = [];
  for (const raw of doc.content) {
    if (!raw || typeof raw !== "object") continue;
    const node = raw as { type?: string; attrs?: Record<string, unknown>; content?: unknown[] };
    if (node.type === "paragraph" || node.type === "heading") {
      const text = collectText(node);
      if (!text.trim()) continue;
      if (node.type === "heading") {
        const level = Math.min(3, Math.max(2, Number(node.attrs?.level) || 2));
        // If heading text itself still has hashes, keep as-is for reparsing.
        lines.push(textLooksLikeRawMarkdown(text) ? text : `${"#".repeat(level)} ${text}`);
      } else {
        lines.push(text);
      }
      continue;
    }
    if (node.type === "horizontalRule") {
      lines.push("---");
      continue;
    }
    if (node.type === "bulletList" || node.type === "orderedList") {
      // Already structured — serialize then continue; mixed docs still benefit.
      lines.push(tipTapToMarkdown({ type: "doc", content: [raw as Record<string, unknown>] }));
    }
  }

  return markdownishToTipTap(lines.join("\n\n"));
}

export function insertImagesIntoDoc(
  doc: BlogTipTapDoc,
  images: Array<{ src: string; alt: string }>,
): BlogTipTapDoc {
  if (images.length === 0) return doc;
  const content = [...(doc.content ?? [])];
  const step = Math.max(1, Math.floor(content.length / (images.length + 1)));
  let offset = 0;
  images.forEach((image, index) => {
    const insertAt = Math.min(content.length, step * (index + 1) + offset);
    const next = content[insertAt] as { type?: string } | undefined;
    // Alternate full-bleed images with image + text columns for less wall-of-text layout.
    if (index % 2 === 1 && next?.type === "paragraph") {
      const paragraph = content[insertAt];
      const mediaLeft = index % 4 === 1;
      const imageColumn = {
        type: "column",
        content: [
          {
            type: "image",
            attrs: { src: image.src, alt: image.alt, layout: "full", align: "center" },
          },
        ],
      };
      const textColumn = { type: "column", content: [paragraph] };
      content.splice(insertAt, 1, {
        type: "columns",
        attrs: { layout: mediaLeft ? "media-left" : "media-right" },
        content: mediaLeft ? [imageColumn, textColumn] : [textColumn, imageColumn],
      });
      return;
    }
    content.splice(insertAt, 0, {
      type: "image",
      attrs: {
        src: image.src,
        alt: image.alt,
        layout: index === 0 ? "wide" : "full",
        align: "center",
      },
    });
    offset += 1;
  });
  return { type: "doc", content };
}
