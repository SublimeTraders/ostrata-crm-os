export const HELP_PUBLIC_PATH = "/help";

export const API_DOCS_PUBLIC_PATH = "/docs/api";

/** Claude Settings → Connectors → Add custom connector (used in MCP help). */
export const HELP_CLAUDE_CUSTOM_CONNECTOR_IMAGE = "/help/claude-custom-connector.jpg";

/** Dashboard builder grid with chart, view, and iframe widgets. */
export const HELP_DASHBOARDS_BUILDER_GRID_IMAGE = "/help/dashboards-builder-grid.jpg";

/** Chart widget settings sidebar (source, axes, filters). */
export const HELP_DASHBOARDS_CHART_SETTINGS_IMAGE = "/help/dashboards-chart-settings.jpg";

/** Marketing mirrors of the same product screenshots. */
export const MARKETING_DASHBOARDS_BUILDER_GRID_IMAGE =
  "/marketing/dashboards-builder-grid.jpg";
export const MARKETING_DASHBOARDS_CHART_SETTINGS_IMAGE =
  "/marketing/dashboards-chart-settings.jpg";

/** Absolute URL when origin known; otherwise relative `/help` (correct for in-app links). */
export function helpPublicUrl(origin?: string): string {
  const base = origin?.trim()?.replace(/\/$/, "");
  if (base) {
    return `${base}${HELP_PUBLIC_PATH}`;
  }
  return HELP_PUBLIC_PATH;
}

export function helpSectionUrl(sectionId: string, origin?: string): string {
  const base = helpPublicUrl(origin);
  if (base.startsWith("/")) {
    return `${base}#${sectionId}`;
  }
  return `${base}#${sectionId}`;
}

/** Markdown link line for Pilot chat (relative path — always matches current host). */
export function helpDocumentationLinkMarkdown(locale: "en" | "fr" = "en"): string {
  if (locale === "fr") {
    return `**Documentation complète :** [Centre d'aide](${HELP_PUBLIC_PATH})`;
  }
  return `**Full documentation:** [Help center](${HELP_PUBLIC_PATH})`;
}
