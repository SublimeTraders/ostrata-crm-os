import type { AppLocale } from "@/i18n/config";
import { APP_PATH_LOCALE_MAP } from "@/lib/i18n/marketing-slugs";

export function playwrightApiOrigin(): string {
  return process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";
}

export function personalConnectPath(locale: AppLocale): string {
  return APP_PATH_LOCALE_MAP["/dashboard/personal/connect"]![locale];
}

export function personalMcpPath(locale: AppLocale): string {
  return APP_PATH_LOCALE_MAP["/dashboard/personal/mcp"]![locale];
}

export function adminApiKeysPath(locale: AppLocale): string {
  return APP_PATH_LOCALE_MAP["/dashboard/api"]![locale];
}

export function mcpFeaturePath(locale: AppLocale): string {
  return locale === "fr" ? "/fonctionnalites/mcp" : "/features/mcp";
}

/** MCP HTTP path (also served at /api/mcp/mcp for legacy transport routing). */
export const MCP_API_PATH = "/api/mcp" as const;

export const MCP_API_CANDIDATE_PATHS = [MCP_API_PATH, "/api/mcp/mcp"] as const;

export async function resolveMcpApiPath(
  fetch: (
    url: string,
    init?: { method?: string; headers?: Record<string, string> },
  ) => Promise<{ status: () => number }>,
): Promise<string> {
  const origin = playwrightApiOrigin();
  for (const path of MCP_API_CANDIDATE_PATHS) {
    const response = await fetch(`${origin}${path}`, { method: "GET" });
    if (response.status() !== 404) {
      return path;
    }
  }
  return MCP_API_CANDIDATE_PATHS[0];
}
