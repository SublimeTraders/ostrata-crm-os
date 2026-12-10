import { toLogicalPathname } from "@/lib/i18n/auth-paths";

/** Routes where the contextual guide drawer is available (Setup, Personal, Standard views). */
export function isSetupHelpRoute(pathname: string): boolean {
  const logical = toLogicalPathname(pathname);
  return (
    logical.startsWith("/dashboard/settings") ||
    logical.startsWith("/dashboard/billing") ||
    logical.startsWith("/dashboard/approvals") ||
    logical.startsWith("/dashboard/members") ||
    logical.startsWith("/dashboard/objects") ||
    logical.startsWith("/dashboard/fields") ||
    logical.startsWith("/dashboard/forms") ||
    logical.startsWith("/dashboard/import") ||
    logical.startsWith("/dashboard/export") ||
    logical.startsWith("/dashboard/ai-and-agents") ||
    logical.startsWith("/dashboard/permissions") ||
    logical.startsWith("/dashboard/integrations") ||
    logical.startsWith("/dashboard/api") ||
    logical.startsWith("/dashboard/webhooks") ||
    logical.startsWith("/dashboard/logs") ||
    logical.startsWith("/dashboard/personal") ||
    logical.startsWith("/dashboard/views/standard") ||
    logical.startsWith("/dashboard/views/dashboards")
  );
}

/** Map a setup, personal, or Standard views route to its help section id for the contextual drawer. */
export function resolveHelpSectionFromPath(pathname: string): string {
  const logical = toLogicalPathname(pathname);
  if (logical.startsWith("/dashboard/views/dashboards")) return "views-dashboards-overview";
  if (logical.startsWith("/dashboard/views/standard")) return "views-standard-overview";
  if (logical.startsWith("/dashboard/personal/settings")) return "personal-settings";
  if (logical.startsWith("/dashboard/personal/ai")) return "personal-settings";
  if (logical.startsWith("/dashboard/personal/mcp")) return "personal-mcp";
  if (logical.startsWith("/dashboard/personal/connect")) return "personal-connect";
  if (logical.startsWith("/dashboard/integrations/google")) return "integrations-google";
  if (logical.startsWith("/dashboard/integrations/telegram")) return "integrations-telegram";
  if (logical.startsWith("/dashboard/integrations/registry")) return "integrations-registry";
  if (logical.startsWith("/dashboard/integrations")) return "integrations-overview";
  if (logical.startsWith("/dashboard/api")) return "setup-api";
  if (logical.startsWith("/dashboard/webhooks")) return "setup-webhooks";
  if (logical.startsWith("/dashboard/logs")) return "setup-logs";
  if (logical.startsWith("/dashboard/import/history")) return "setup-import-history";
  if (logical.startsWith("/dashboard/import")) return "setup-import";
  if (logical.startsWith("/dashboard/export")) return "setup-export";
  if (logical.startsWith("/dashboard/ai-and-agents")) return "setup-ai-and-agents";
  if (logical.startsWith("/dashboard/settings")) return "setup-settings";
  if (logical.startsWith("/dashboard/billing")) return "setup-billing";
  if (logical.startsWith("/dashboard/approvals")) return "setup-approvals";
  if (logical.startsWith("/dashboard/members")) return "setup-members";
  if (logical.startsWith("/dashboard/permissions/new")) return "setup-permissions-new";
  if (/^\/dashboard\/permissions\/[^/]+$/.test(logical)) return "setup-permissions-edit";
  if (logical.startsWith("/dashboard/permissions")) return "setup-permissions";
  if (/^\/dashboard\/objects\/[^/]+$/.test(logical)) return "setup-objects-detail";
  if (logical.startsWith("/dashboard/objects")) return "setup-objects";
  if (/^\/dashboard\/fields\/[^/]+\/[^/]+$/.test(logical)) return "setup-fields-detail";
  if (logical.startsWith("/dashboard/fields")) return "setup-fields";
  if (logical.startsWith("/dashboard/forms/new")) return "setup-forms-new";
  if (/^\/dashboard\/forms\/[^/]+/.test(logical)) return "setup-forms-edit";
  if (logical.startsWith("/dashboard/forms")) return "setup-forms";
  return "setup-overview";
}

/** Optional hash when navigating to the full help center from in-app routes. */
export function resolveHelpCenterHash(pathname: string): string | null {
  const logical = toLogicalPathname(pathname);
  if (logical.startsWith("/dashboard/operations")) return "operations-overview";
  if (logical.startsWith("/dashboard/views/dashboards")) return "views-dashboards-overview";
  if (logical.startsWith("/dashboard/views/standard")) return "views-standard-overview";
  if (logical.startsWith("/dashboard/views")) return "views-overview";
  return null;
}
