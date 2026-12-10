import { getTranslations } from "next-intl/server";

import { AppearanceThemeSelector } from "@/components/theme/appearance-theme-selector";
import { PersonalSettingsForm } from "@/components/workspace/personal-settings-form";
import { PersonalSettingsPageShell } from "@/components/workspace/personal-settings-page-shell";
import { WorkspaceSettingsPageHeader } from "@/components/workspace/workspace-settings-page-header";
import {
  getAuthProvidersFromUser,
  userCanChangePassword,
} from "@/lib/admin/auth-user-providers";
import { createClient } from "@/lib/supabase/server";
import { getSavedUiLocaleFromCookie } from "@/lib/i18n/locale";
import {
  memberHasOAuthPicture,
  resolvePersonalProfileFields,
} from "@/lib/workspace/organization-member-profile";
import { requireWorkspaceMembership } from "@/lib/workspace/membership";

export const metadata = {
  title: "Settings — Personal space",
};

export const dynamic = "force-dynamic";

export default async function PersonalSettingsPage() {
  const [t, tEyebrow, tSeats, savedLocale] = await Promise.all([
    getTranslations("configure.pages.personalSettings"),
    getTranslations("configure.eyebrows"),
    getTranslations("configure.seats"),
    getSavedUiLocaleFromCookie(),
  ]);
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return null;
  }

  const { data: memberRow } = await supabase
    .from("organization_members")
    .select("first_name, last_name, username, phone, timezone, avatar_path, role")
    .eq("organization_id", membership.organizationId)
    .eq("user_id", membership.userId)
    .maybeSingle();

  const profile = resolvePersonalProfileFields({
    email: user.email,
    userMetadata: user.user_metadata,
    membership: memberRow,
  });

  const isGuest = membership.role === "guest" || memberRow?.role === "guest";

  return (
    <PersonalSettingsPageShell>
      <WorkspaceSettingsPageHeader
        eyebrow={tEyebrow("personalSpace")}
        title={t("title")}
        description={t("description")}
      />
      <AppearanceThemeSelector />
      {isGuest ? (
        <div
          className="flex flex-wrap items-center gap-[length:var(--space-3)] rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-2)] px-[length:var(--space-4)] py-[length:var(--space-3)]"
          role="status"
        >
          <span className="rounded-full bg-[var(--surface-3)] px-[length:var(--space-3)] py-1 text-[length:var(--text-xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-2)]">
            {tSeats("guestBadge")}
          </span>
          <p className="text-[length:var(--text-sm)] text-[var(--fg-3)]">{tSeats("guestBadgeHelp")}</p>
        </div>
      ) : null}
      <PersonalSettingsForm
        email={user.email ?? ""}
        savedLocale={savedLocale}
        displayName={[profile.firstName, profile.lastName].filter(Boolean).join(" ").trim() || "You"}
        firstName={profile.firstName}
        lastName={profile.lastName}
        phone={profile.phone}
        timezone={memberRow?.timezone?.trim() ?? ""}
        avatarUrl={profile.avatarUrl || null}
        hasOAuthPicture={memberHasOAuthPicture(user.user_metadata)}
        canChangePassword={userCanChangePassword(getAuthProvidersFromUser(user))}
      />
    </PersonalSettingsPageShell>
  );
}
