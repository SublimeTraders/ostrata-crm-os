import { getTranslations } from "next-intl/server";

import {
  resetPersonalAiPreferencesAction,
  savePersonalAiPreferencesAction,
} from "@/app/[locale]/dashboard/personal/ai/actions";
import { PersonalAiPreferencesForm } from "@/components/workspace/personal-ai-preferences-form";
import { PersonalSettingsPageShell } from "@/components/workspace/personal-settings-page-shell";
import { WorkspaceSettingsPageHeader } from "@/components/workspace/workspace-settings-page-header";
import { loadMemberAiPreferences } from "@/lib/ai/user-context/member-ai-preferences";
import { requireWorkspaceMembership } from "@/lib/workspace/membership";

export const dynamic = "force-dynamic";

export default async function PersonalAiPage() {
  const membership = await requireWorkspaceMembership();
  const t = await getTranslations("personalSettings.aiPreferences");
  const prefs = await loadMemberAiPreferences({
    organizationId: membership.organizationId,
    userId: membership.userId,
  });

  return (
    <PersonalSettingsPageShell>
      <WorkspaceSettingsPageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        description={t("description")}
      />
      <PersonalAiPreferencesForm
        initial={
          prefs ?? {
            jobRole: null,
            addressAs: null,
            tone: null,
            preferredReplyLanguage: "auto",
            extraContext: null,
            proactiveEnabled: false,
          }
        }
        saveAction={savePersonalAiPreferencesAction}
        resetAction={resetPersonalAiPreferencesAction}
      />
    </PersonalSettingsPageShell>
  );
}
