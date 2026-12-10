import type { IntegrationConnectionState } from "@/components/workspace/integration-connection-status";
import { isComposioConfigured } from "@/lib/integrations/composio/env";
import { getWorkspaceGoogleConnectionStatus } from "@/lib/integrations/google/workspace-google-connection";
import { getWorkspaceRegistrySettings } from "@/lib/integrations/registry/workspace-settings";
import {
  getWorkspaceDriveKnowledgeSyncStatus,
  type WorkspaceDriveKnowledgeSyncStatus,
} from "@/lib/pilot/knowledge/drive-sync-status";
import {
  getOrganizationTelegramSettings,
  countActiveTelegramLinks,
} from "@/lib/integrations/telegram/organization-telegram-settings";
import { isTelegramIntegrationConfigured } from "@/lib/integrations/telegram/env";

export type IntegrationId = "google" | "telegram" | "registry";

type IntegrationDetailHref =
  | "/dashboard/integrations/google"
  | "/dashboard/integrations/telegram"
  | "/dashboard/integrations/registry";

export type IntegrationDefinition = {
  id: IntegrationId;
  name: string;
  description: string;
  logoSrc: string;
  detailHref: IntegrationDetailHref;
  configured: boolean;
};

export type IntegrationCardSnapshot = IntegrationDefinition & {
  status: IntegrationConnectionState;
  statusDetail?: string;
  driveKnowledge?: WorkspaceDriveKnowledgeSyncStatus;
};

export const INTEGRATION_DEFINITIONS: IntegrationDefinition[] = [
  {
    id: "google",
    name: "Google",
    description:
      "Drive for workspace context; Calendar and Gmail per member for Pilot scheduling and email.",
    logoSrc: "/integrations/google.svg",
    detailHref: "/dashboard/integrations/google",
    configured: isComposioConfigured(),
  },
  {
    id: "telegram",
    name: "Telegram",
    description:
      "Chat with Pilot from Telegram. Members link their account; admins enable the workspace.",
    logoSrc: "/integrations/telegram.svg",
    detailHref: "/dashboard/integrations/telegram",
    configured: isTelegramIntegrationConfigured(),
  },
  {
    id: "registry",
    name: "French registry",
    description:
      "On-demand enrichment from recherche-entreprises and BODACC for Companies records.",
    logoSrc: "/integrations/registry.svg",
    detailHref: "/dashboard/integrations/registry",
    configured: true,
  },
];

export async function loadIntegrationCardSnapshots(
  organizationId: string,
): Promise<IntegrationCardSnapshot[]> {
  const [drive, driveKnowledge, telegramSettings, telegramLinkCount, registrySettings] =
    await Promise.all([
      getWorkspaceGoogleConnectionStatus(organizationId),
      getWorkspaceDriveKnowledgeSyncStatus(organizationId),
      getOrganizationTelegramSettings(organizationId),
      countActiveTelegramLinks(organizationId),
      getWorkspaceRegistrySettings(organizationId),
    ]);

  return INTEGRATION_DEFINITIONS.map((def) => {
    if (def.id === "google") {
      const status: IntegrationConnectionState =
        drive.status === "connected"
          ? "connected"
          : drive.status === "error"
            ? "error"
            : "disconnected";
      return {
        ...def,
        status,
        statusDetail:
          drive.status === "connected" && drive.googleAccountEmail
            ? drive.googleAccountEmail
            : undefined,
        driveKnowledge:
          drive.status === "connected" ? driveKnowledge : undefined,
      };
    }

    if (def.id === "registry") {
      const status: IntegrationConnectionState = registrySettings.enabled
        ? "connected"
        : "disconnected";
      return {
        ...def,
        status,
        statusDetail: registrySettings.enabled ? "Enabled" : "Disabled",
      };
    }

    const status: IntegrationConnectionState = telegramSettings.enabled
      ? "connected"
      : "disconnected";
    const linkLabel =
      telegramLinkCount === 1
        ? "1 member linked"
        : `${telegramLinkCount} members linked`;
    return {
      ...def,
      status,
      statusDetail: telegramSettings.enabled ? linkLabel : "Not enabled",
    };
  });
}
