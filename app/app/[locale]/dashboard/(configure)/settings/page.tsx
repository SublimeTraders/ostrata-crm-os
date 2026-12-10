import { getLocale, getTranslations } from "next-intl/server";

import { WorkspaceBrandingForm } from "@/components/workspace/workspace-branding";
import { WorkspaceJoinCodePanel } from "@/components/workspace/workspace-join-code-panel";
import { WorkspaceDefaultCurrencyForm } from "@/components/workspace/currency-code-select";
import { WorkspaceMfaRequiredSwitch } from "@/components/workspace/workspace-mfa-required-switch";
import { WorkspaceSettingsPageHeader } from "@/components/workspace/workspace-settings-page-header";
import { WorkspaceSettingsPageShell } from "@/components/workspace/workspace-settings-page-shell";
import { Link } from "@/i18n/navigation";
import { hasVerifiedTotpFactor, listTotpFactors } from "@/lib/auth/mfa";
import { createClient } from "@/lib/supabase/server";
import { getWorkspaceRoleLabelKey } from "@/lib/workspace/role-label";
import { requireWorkspaceAdmin } from "@/lib/workspace/require-workspace-admin";
import { getWorkspaceBranding } from "@/lib/workspace/workspace-branding";
import { getWorkspaceDefaultCurrency, getWorkspaceDefaultLocale } from "@/lib/workspace/workspace-settings";
import { getWorkspaceSeatSummary } from "@/lib/workspace/seats";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { cn } from "@/lib/utils";

export const metadata = {
  title: "Settings — Setup",
};

export const dynamic = "force-dynamic";

export default async function WorkspaceSettingsPage() {
  const [t, tEyebrow, tDetails, tRoles, tSeats, tBilling, tSecurity, locale] =
    await Promise.all([
      getTranslations("configure.pages.settings"),
      getTranslations("configure.eyebrows"),
      getTranslations("configure.settingsForm.details"),
      getTranslations("configure.roles"),
      getTranslations("configure.seats"),
      getTranslations("billing"),
      getTranslations("configure.settingsForm.security"),
      getLocale(),
    ]);
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  const branding = await getWorkspaceBranding(supabase, membership.organizationId);

  const { data: org, error } = await supabase
    .from("organizations")
    .select("is_active, created_at, workspace_slug, mfa_required")
    .eq("id", membership.organizationId)
    .maybeSingle();

  if (error) {
    console.error("[dashboard/settings] organizations", error);
  }

  const { count: memberCount } = await supabase
    .from("organization_members")
    .select("*", { count: "exact", head: true })
    .eq("organization_id", membership.organizationId);

  const [defaultCurrency, defaultLocale, seatSummary, totpFactors] = await Promise.all([
    getWorkspaceDefaultCurrency(supabase, membership.organizationId),
    getWorkspaceDefaultLocale(supabase, membership.organizationId),
    getWorkspaceSeatSummary(createServiceRoleClient(), membership.organizationId),
    listTotpFactors(supabase),
  ]);

  // The switch reflects "MFA is in effect for me": either the workspace policy
  // is on, or this admin has a verified TOTP factor (which the gate always
  // challenges). Turning it off then requires the current code and unenrolls.
  const hasVerifiedTotp = hasVerifiedTotpFactor(totpFactors);
  const mfaEffective = org?.mfa_required === true || hasVerifiedTotp;

  return (
    <WorkspaceSettingsPageShell>
      <div className="flex flex-col gap-[length:var(--space-8)] lg:flex-row lg:items-start lg:justify-between lg:gap-[length:var(--space-10)]">
        <WorkspaceSettingsPageHeader
          eyebrow={tEyebrow("workspace")}
          title={t("title")}
          description={t("description")}
        />
        {org?.workspace_slug ? (
          <WorkspaceJoinCodePanel workspaceCode={org.workspace_slug} />
        ) : null}
      </div>

      <WorkspaceBrandingForm
        initialWorkspaceName={branding.workspaceName}
        initialPilotName={branding.pilotName}
        initialAvatarUrl={branding.avatarUrl}
        seatsUsage={{
          consumed: seatSummary.consumed,
          total: seatSummary.total,
          label: tSeats("title"),
          consumedLabel: tSeats("consumed"),
          availableLabel: tSeats("available"),
        }}
      />

      <div className="grid w-full gap-[length:var(--space-8)] lg:grid-cols-2 lg:gap-[length:var(--space-10)]">
        <section className="platform-admin-section" aria-labelledby="workspace-details-heading">
          <h2
            id="workspace-details-heading"
            className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
          >
            {tDetails("heading")}
          </h2>
          <dl className="mt-[length:var(--space-6)] grid gap-[length:var(--space-6)] sm:grid-cols-2">
            <DetailItem
              label={tDetails("yourRole")}
              value={tRoles(getWorkspaceRoleLabelKey(membership.role))}
            />
            <DetailItem
              label={tDetails("status")}
              value={org?.is_active === false ? tDetails("inactive") : tDetails("active")}
            />
            <DetailItem
              label={tDetails("members")}
              value={memberCount != null ? String(memberCount) : "—"}
            />
            <DetailItem
              label={tDetails("created")}
              value={
                org?.created_at
                  ? new Date(org.created_at).toLocaleDateString(locale, {
                      dateStyle: "medium",
                    })
                  : "—"
              }
            />
          </dl>
        </section>

        <WorkspaceDefaultCurrencyForm
          initialCurrencyCode={defaultCurrency}
          initialLocale={defaultLocale}
          compact
        />
      </div>

      <section
        className="platform-admin-section"
        aria-labelledby="workspace-security-heading"
      >
        <h2
          id="workspace-security-heading"
          className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
        >
          {tSecurity("heading")}
        </h2>
        <div className="mt-[length:var(--space-6)]">
          <WorkspaceMfaRequiredSwitch
            initialChecked={mfaEffective}
            requiresCode={hasVerifiedTotp}
            label={tSecurity("mfaLabel")}
            description={tSecurity("mfaDescription")}
            errorMessage={tSecurity("mfaError")}
            invalidCodeMessage={tSecurity("mfaInvalidCode")}
            disableCodeLabel={tSecurity("mfaDisableCodeLabel")}
            disableCodePlaceholder={tSecurity("mfaDisableCodePlaceholder")}
            disableConfirmLabel={tSecurity("mfaDisableConfirm")}
            disableCancelLabel={tSecurity("mfaDisableCancel")}
          />
        </div>
        <Link
          href="/account/mfa"
          className="mt-[length:var(--space-4)] inline-flex text-[length:var(--text-sm)] font-medium text-[var(--accent)] underline-offset-2 hover:underline"
        >
          {tSecurity("mfaLink")} →
        </Link>
      </section>

      <section className="platform-admin-section">
        <h2 className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
          {tBilling("title")}
        </h2>
        <p className="mt-[length:var(--space-3)] text-[length:var(--text-sm)] text-[var(--fg-2)]">
          {tBilling("description")}
        </p>
        <Link
          href="/dashboard/billing"
          className="mt-[length:var(--space-4)] inline-flex text-[length:var(--text-sm)] font-medium text-[var(--accent)] underline-offset-2 hover:underline"
        >
          {tBilling("title")} →
        </Link>
      </section>
    </WorkspaceSettingsPageShell>
  );
}

function DetailItem({
  label,
  value,
  mono,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div>
      <dt className="text-[length:var(--text-xs)] font-medium text-[var(--fg-3)]">{label}</dt>
      <dd
        className={cn(
          "mt-[length:var(--space-2)] text-[length:var(--text-md)] text-[var(--fg-1)]",
          mono && "font-mono text-[length:var(--text-sm)]",
        )}
      >
        {value}
      </dd>
    </div>
  );
}
