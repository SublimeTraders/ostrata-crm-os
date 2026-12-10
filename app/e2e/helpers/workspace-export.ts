export const WORKSPACE_EXPORT_HEADING = {
  en: "Data export",
  fr: "Export de données",
} as const;

export function workspaceExportPath(locale: "en" | "fr"): string {
  return locale === "fr" ? "/fr/tableau-de-bord/export" : "/en/dashboard/export";
}
