export type ComposioPersonalToolkit = "gmail" | "googlecalendar" | "outlook";
export type ComposioToolkit = ComposioPersonalToolkit | "googledrive";

export const COMPOSIO_PERSONAL_TOOLKITS: ComposioPersonalToolkit[] = [
  "gmail",
  "googlecalendar",
  "outlook",
];

export const COMPOSIO_TOOLKITS: ComposioToolkit[] = [
  ...COMPOSIO_PERSONAL_TOOLKITS,
  "googledrive",
];

export function isComposioConfigured(): boolean {
  return Boolean(
    process.env.COMPOSIO_API_KEY?.trim() &&
      process.env.COMPOSIO_AUTH_CONFIG_GMAIL?.trim() &&
      process.env.COMPOSIO_AUTH_CONFIG_GOOGLECALENDAR?.trim() &&
      process.env.COMPOSIO_AUTH_CONFIG_OUTLOOK?.trim() &&
      process.env.COMPOSIO_AUTH_CONFIG_GOOGLEDRIVE?.trim(),
  );
}

export function getComposioApiKey(): string {
  const key = process.env.COMPOSIO_API_KEY?.trim();
  if (!key) {
    throw new Error("COMPOSIO_API_KEY is not configured.");
  }
  return key;
}

export function getComposioAuthConfigId(toolkit: ComposioToolkit): string {
  const envKey =
    toolkit === "gmail"
      ? "COMPOSIO_AUTH_CONFIG_GMAIL"
      : toolkit === "googlecalendar"
        ? "COMPOSIO_AUTH_CONFIG_GOOGLECALENDAR"
        : toolkit === "outlook"
          ? "COMPOSIO_AUTH_CONFIG_OUTLOOK"
          : "COMPOSIO_AUTH_CONFIG_GOOGLEDRIVE";
  const id = process.env[envKey]?.trim();
  if (!id) {
    throw new Error(`${envKey} is not configured.`);
  }
  return id;
}

export function isComposioPersonalToolkit(
  value: string,
): value is ComposioPersonalToolkit {
  return (
    value === "gmail" || value === "googlecalendar" || value === "outlook"
  );
}

export function isComposioToolkit(value: string): value is ComposioToolkit {
  return isComposioPersonalToolkit(value) || value === "googledrive";
}

export function composioUserIdForPersonal(userId: string): string {
  return userId;
}

export function composioUserIdForDrive(organizationId: string): string {
  return `ostrata_org_${organizationId}_drive`;
}

export function getComposioCallbackPath(): string {
  return "/api/integrations/composio/callback";
}
