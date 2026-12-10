"use client";

import { useTranslations } from "next-intl";
import type { ComponentProps } from "react";

import { IntegrationCard } from "@/components/workspace/integration-card";
import { Link } from "@/i18n/navigation";
import type { IntegrationCardSnapshot, IntegrationId } from "@/lib/integrations/integration-registry";
import type { WorkspaceDriveKnowledgeSyncStatus } from "@/lib/pilot/knowledge/drive-sync-status";
import { formatSchemaDate } from "@/lib/workspace/format-schema-date";

type IntegrationsGridProps = {
  integrations: IntegrationCardSnapshot[];
};

function localizeStatusDetail(
  integration: IntegrationCardSnapshot,
  t: ReturnType<typeof useTranslations<"configure.integrationsGrid">>,
): string | undefined {
  if (!integration.statusDetail) return undefined;

  if (integration.id === "telegram") {
    if (integration.statusDetail === "Not enabled") {
      return t("telegram.notEnabled");
    }
    const match = integration.statusDetail.match(/^(\d+) members? linked$/);
    if (match) {
      return t("telegram.membersLinked", { count: Number(match[1]) });
    }
  }

  if (integration.id === "registry") {
    if (integration.statusDetail === "Enabled") {
      return t("registry.enabled");
    }
    if (integration.statusDetail === "Disabled") {
      return t("registry.disabled");
    }
  }

  return integration.statusDetail;
}

function formatDriveKnowledgeSummary(
  knowledge: WorkspaceDriveKnowledgeSyncStatus | undefined,
  t: ReturnType<typeof useTranslations<"configure.integrationsGrid">>,
): string | undefined {
  if (!knowledge) {
    return undefined;
  }

  if (knowledge.phase === "running") {
    return t("google.indexRunning");
  }

  if (knowledge.phase === "never") {
    return t("google.indexNever");
  }

  if (knowledge.phase === "error") {
    return t("google.indexError");
  }

  if (knowledge.lastIndexedAt) {
    return t("google.indexLastAt", {
      date: formatSchemaDate(knowledge.lastIndexedAt),
      count: knowledge.indexedDocumentCount,
    });
  }

  if (knowledge.indexedDocumentCount > 0) {
    return t("google.indexDocumentCount", {
      count: knowledge.indexedDocumentCount,
    });
  }

  return t("google.indexNever");
}

export function IntegrationsGrid({ integrations }: IntegrationsGridProps) {
  const t = useTranslations("configure.integrationsGrid");

  return (
    <div className="grid gap-[length:var(--space-4)] sm:grid-cols-2">
      {integrations.map((item) => {
        const id = item.id as IntegrationId;
        return (
          <IntegrationCard
            key={item.id}
            name={t(`${id}.name`)}
            description={t(`${id}.description`)}
            logoSrc={item.logoSrc}
            href={item.detailHref as ComponentProps<typeof Link>["href"]}
            status={item.status}
            statusDetail={localizeStatusDetail(item, t)}
            driveKnowledgeSummary={
              item.id === "google"
                ? formatDriveKnowledgeSummary(item.driveKnowledge, t)
                : undefined
            }
            configured={item.configured}
          />
        );
      })}
    </div>
  );
}
