/**
 * User design layer — survives chart/metric re-renders.
 * Base OSTRATA styles inject first; `#live-view-user-styles` injects last and wins.
 */

import { liveViewRequestNeedsDesignVerification } from "@/lib/ai/live-view-design-modification";
import type { LiveViewSelectedElement } from "@/lib/live-views/live-view-element-picker";
import { extractLiveViewUserStyles } from "@/lib/live-views/live-view-user-styles";

export const LIVE_VIEW_USER_STYLE_ID = "live-view-user-styles";

const DEFAULT_CHART_RADIAL_PX = 180;
const DEFAULT_CHART_MIN_HEIGHT_PX = 240;

type SizeIntent = {
  radialPx: number;
  minHeightPx: number;
};

function mergeCssContent(existing: string, incoming: string): string {
  const blocks = `${existing}\n${incoming}`.trim();
  if (!blocks) return "";
  return blocks;
}

function injectUserStyles(html: string, cssContent: string): string {
  const trimmed = cssContent.trim();
  if (!trimmed) return html;

  const block = `<style id="${LIVE_VIEW_USER_STYLE_ID}">\n${trimmed}\n</style>`;
  const { html: without } = extractLiveViewUserStyles(html);

  if (without.includes("</head>")) {
    return without.replace("</head>", `${block}\n</head>`);
  }
  if (without.includes("<body")) {
    return without.replace(/<body([^>]*)>/i, `${block}\n<body$1>`);
  }
  return `${block}\n${without}`;
}

/** Preserve prior user design rules when the model omits or replaces them. */
export function mergeLiveViewUserStyles(existingHtml: string, generatedHtml: string): string {
  const { userStyles: preservedBlock } = extractLiveViewUserStyles(existingHtml);
  const { html: cleaned, userStyles: generatedBlock } = extractLiveViewUserStyles(generatedHtml);

  const preservedCss = preservedBlock.replace(/^<style[^>]*>|<\/style>$/gi, "").trim();
  const generatedCss = generatedBlock.replace(/^<style[^>]*>|<\/style>$/gi, "").trim();
  const mergedCss = mergeCssContent(preservedCss, generatedCss);

  if (!mergedCss) return cleaned;
  return injectUserStyles(cleaned, mergedCss);
}

function parseSelectedElementBlock(text: string): LiveViewSelectedElement | null {
  const marker = text.lastIndexOf("[Selected element]");
  if (marker < 0) return null;

  const block = text.slice(marker);
  const read = (key: string): string | null => {
    const match = new RegExp(`^- ${key}:\\s*(.+)$`, "im").exec(block);
    return match?.[1]?.trim() ?? null;
  };

  const tag = read("tag");
  if (!tag) return null;

  return {
    tag,
    id: read("id"),
    classes: read("classes") ?? "",
    dataKey: read("data-key"),
    widgetHostId: read("widget host id")?.replace(/\s*\(.+\)\s*$/, "") ?? null,
    text: read("text") ?? "",
    path: read("css path") ?? "",
  };
}

function parseSizeIntent(text: string): SizeIntent | null {
  const normalized = text.toLowerCase();
  const isSmaller = /\b(smaller|shrink|reduce|compact|tiny)\b/.test(normalized);
  const isMuchBigger = /\b(much\s+(?:bigger|larger)|huge|massive|giant|extra\s+large)\b/.test(
    normalized,
  );
  const isBigger =
    isMuchBigger ||
    /\b(bigger|larger|increase|expand|taller|wider|grow|enlarge)\b/.test(normalized);

  if (!isBigger && !isSmaller) return null;

  if (isMuchBigger) {
    return { radialPx: 400, minHeightPx: 420 };
  }
  if (isBigger) {
    return { radialPx: 320, minHeightPx: 360 };
  }
  return { radialPx: 140, minHeightPx: 200 };
}

function idFromCssPath(path: string): string | null {
  const match = /#([a-zA-Z][\w-]*)/.exec(path);
  return match?.[1] ?? null;
}

function readNumericAttr(html: string, hostId: string, attr: string): number | null {
  const pattern = new RegExp(
    `<[^>]*\\bid=["']${hostId}["'][^>]*\\b${attr}=["'](\\d+)["']`,
    "i",
  );
  const match = pattern.exec(html);
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) ? value : null;
}

function resolveChartHostId(html: string, selected: LiveViewSelectedElement): string | null {
  if (selected.widgetHostId) return selected.widgetHostId;

  const pathId = idFromCssPath(selected.path);
  if (pathId) return pathId;

  if (selected.id) return selected.id;

  if (selected.dataKey) {
    const pattern = new RegExp(
      `<([a-zA-Z][\\w]*)\\b[^>]*\\bdata-key=["']${escapeRegExp(selected.dataKey)}["'][^>]*\\bid=["']([^"']+)["']`,
      "i",
    );
    const withIdFirst = new RegExp(
      `<([a-zA-Z][\\w]*)\\b[^>]*\\bid=["']([^"']+)["'][^>]*\\bdata-key=["']${escapeRegExp(selected.dataKey)}["']`,
      "i",
    );
    const match = pattern.exec(html) ?? withIdFirst.exec(html);
    if (match) return match[2] ?? match[match.length - 1] ?? null;
  }

  return null;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isChartSelection(selected: LiveViewSelectedElement): boolean {
  if (selected.dataKey) return true;
  const haystack = `${selected.tag} ${selected.classes} ${selected.path}`.toLowerCase();
  return /chart|svg|radial|donut|pie|gauge|ostrata-chart/.test(haystack);
}

function isMetricSelection(selected: LiveViewSelectedElement): boolean {
  const haystack = `${selected.tag} ${selected.classes} ${selected.path}`.toLowerCase();
  return /metric|ostrata-metric|kpi/.test(haystack) || selected.tag === "metric";
}

function upsertUserStyleRule(
  html: string,
  selector: string,
  declarations: Record<string, string>,
): string {
  const { html: cleaned, userStyles: existingBlock } = extractLiveViewUserStyles(html);
  let css = existingBlock.replace(/^<style[^>]*>|<\/style>$/gi, "").trim();

  const body = Object.entries(declarations)
    .map(([prop, value]) => `  ${prop}: ${value};`)
    .join("\n");
  const rule = `${selector} {\n${body}\n}`;
  const escapedSelector = escapeRegExp(selector);
  const rulePattern = new RegExp(`${escapedSelector}\\s*\\{[^}]*\\}`, "g");

  if (rulePattern.test(css)) {
    css = css.replace(rulePattern, rule);
  } else {
    css = css ? `${css}\n\n${rule}` : rule;
  }

  return injectUserStyles(cleaned, css);
}

function upsertElementAttributes(
  html: string,
  hostId: string,
  attrs: Record<string, string>,
): string {
  const tagPattern = new RegExp(`(<[a-zA-Z][\\w]*\\b[^>]*\\bid=["']${escapeRegExp(hostId)}["'])([^>]*)(>)`, "i");
  return html.replace(tagPattern, (full, open: string, middle: string, close: string) => {
    let next = middle;
    for (const [attr, value] of Object.entries(attrs)) {
      const attrPattern = new RegExp(`\\s${escapeRegExp(attr)}=["'][^"']*["']`, "i");
      if (attrPattern.test(next)) {
        next = next.replace(attrPattern, ` ${attr}="${value}"`);
      } else {
        next = `${next} ${attr}="${value}"`;
      }
    }
    return `${open}${next}${close}`;
  });
}

function scaleSizeIntent(previousHtml: string, hostId: string, intent: SizeIntent): SizeIntent {
  const prevRadial =
    readNumericAttr(previousHtml, hostId, "data-chart-radial-size") ?? DEFAULT_CHART_RADIAL_PX;
  const prevHeight =
    readNumericAttr(previousHtml, hostId, "data-chart-height") ?? DEFAULT_CHART_MIN_HEIGHT_PX;

  if (intent.radialPx === 320 && intent.minHeightPx === 360) {
    return {
      radialPx: Math.min(480, Math.round(prevRadial * 1.55)),
      minHeightPx: Math.min(520, Math.round(prevHeight * 1.35)),
    };
  }
  if (intent.radialPx === 400) {
    return { radialPx: 400, minHeightPx: Math.max(420, Math.round(prevHeight * 1.5)) };
  }
  if (intent.radialPx === 140) {
    return {
      radialPx: Math.max(120, Math.round(prevRadial * 0.75)),
      minHeightPx: Math.max(160, Math.round(prevHeight * 0.85)),
    };
  }
  return intent;
}

function applyChartSizeChange(
  html: string,
  hostId: string,
  intent: SizeIntent,
  previousHtml: string,
): string {
  const sized = scaleSizeIntent(previousHtml, hostId, intent);

  let next = upsertUserStyleRule(html, `#${hostId}`, {
    "--lv-chart-radial-size": `${sized.radialPx}px`,
    "--lv-chart-min-height": `${sized.minHeightPx}px`,
  });

  next = upsertElementAttributes(next, hostId, {
    "data-chart-radial-size": String(sized.radialPx),
    "data-chart-height": String(sized.minHeightPx),
  });

  return next;
}

function applyMetricSizeChange(html: string, hostId: string, intent: SizeIntent): string {
  const metricSize =
    intent.radialPx >= 400 ? "display" : intent.radialPx >= 320 ? "xl" : intent.radialPx <= 140 ? "sm" : "lg";

  let next = upsertUserStyleRule(html, `#${hostId} .ostrata-metric__value`, {
    "font-size": "var(--text-5xl) !important",
  });

  next = upsertElementAttributes(next, hostId, {
    "data-metric-size": metricSize,
  });

  return next;
}

/**
 * Deterministic design persistence when the model skips CSS/attributes.
 * Complements AI output — does not replace prompts.
 */
export function enforceLiveViewDesignChanges(
  html: string,
  changeRequest: string,
  previousHtml = "",
): string {
  if (!liveViewRequestNeedsDesignVerification(changeRequest)) {
    return html;
  }

  const selected = parseSelectedElementBlock(changeRequest);
  const sizeIntent = parseSizeIntent(changeRequest);
  if (!selected || !sizeIntent) {
    return html;
  }

  if (isChartSelection(selected)) {
    const hostId = resolveChartHostId(html, selected) ?? resolveChartHostId(previousHtml, selected);
    if (hostId) {
      return applyChartSizeChange(html, hostId, sizeIntent, previousHtml || html);
    }
  }

  if (isMetricSelection(selected)) {
    const hostId =
      selected.id ??
      idFromCssPath(selected.path) ??
      (selected.dataKey ? resolveChartHostId(html, selected) : null);
    if (hostId) {
      return applyMetricSizeChange(html, hostId, sizeIntent);
    }
  }

  return html;
}

/** Full post-modify pipeline: merge prior user styles, then enforce selected-element sizing. */
export function finalizeLiveViewDesignHtml(
  previousHtml: string,
  generatedHtml: string,
  changeRequest: string,
): string {
  const merged = mergeLiveViewUserStyles(previousHtml, generatedHtml);
  return enforceLiveViewDesignChanges(merged, changeRequest, previousHtml);
}
