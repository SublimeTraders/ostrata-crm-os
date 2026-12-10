import "server-only";

import { getComposioClient } from "./client";
import type { ComposioToolkit } from "./env";

export type ComposioCatalogTool = {
  slug: string;
  name: string;
  description: string;
  toolkit: ComposioToolkit;
  inputParameters: Record<string, unknown> | null;
};

const TOOLKIT_SLUGS: ComposioToolkit[] = [
  "gmail",
  "googlecalendar",
  "outlook",
  "googledrive",
];

let catalogCache: { at: number; tools: ComposioCatalogTool[] } | null = null;
const CACHE_TTL_MS = 10 * 60 * 1000;

function normalizeToolkitSlug(value: unknown): ComposioToolkit | null {
  const slug = typeof value === "string" ? value.toLowerCase() : "";
  if (
    slug === "gmail" ||
    slug === "googlecalendar" ||
    slug === "outlook" ||
    slug === "googledrive"
  ) {
    return slug;
  }
  return null;
}

export async function listComposioCatalogTools(options?: {
  forceRefresh?: boolean;
}): Promise<ComposioCatalogTool[]> {
  if (
    !options?.forceRefresh &&
    catalogCache &&
    Date.now() - catalogCache.at < CACHE_TTL_MS
  ) {
    return catalogCache.tools;
  }

  const composio = getComposioClient();
  const tools: ComposioCatalogTool[] = [];

  for (const toolkit of TOOLKIT_SLUGS) {
    try {
      const page = await composio.tools.getRawComposioTools({
        toolkits: [toolkit],
        limit: 1000,
      });
      const items = Array.isArray(page)
        ? page
        : Array.isArray((page as { items?: unknown[] })?.items)
          ? ((page as { items: unknown[] }).items)
          : [];

      for (const raw of items) {
        const item = raw as Record<string, unknown>;
        const slug =
          (typeof item.slug === "string" && item.slug) ||
          (typeof item.name === "string" && item.name) ||
          null;
        if (!slug) continue;
        const toolkitSlug =
          normalizeToolkitSlug(
            (item.toolkit as { slug?: string } | undefined)?.slug ??
              item.toolkit_slug ??
              toolkit,
          ) ?? toolkit;
        tools.push({
          slug,
          name:
            (typeof item.displayName === "string" && item.displayName) ||
            (typeof item.display_name === "string" && item.display_name) ||
            slug,
          description:
            (typeof item.description === "string" && item.description) ||
            `${toolkitSlug} tool ${slug}`,
          toolkit: toolkitSlug,
          inputParameters:
            (item.inputParameters as Record<string, unknown> | null) ??
            (item.input_parameters as Record<string, unknown> | null) ??
            null,
        });
      }
    } catch (err) {
      console.error("[composio/tools-catalog] list failed for", toolkit, err);
    }
  }

  catalogCache = { at: Date.now(), tools };
  return tools;
}

export async function listComposioCatalogToolsForToolkits(
  toolkits: ComposioToolkit[],
): Promise<ComposioCatalogTool[]> {
  const all = await listComposioCatalogTools();
  const set = new Set(toolkits);
  return all.filter((t) => set.has(t.toolkit));
}
