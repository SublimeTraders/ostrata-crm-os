"use client";

import { Link } from "@/i18n/navigation";
import { useLocale, useTranslations } from "next-intl";

import {
  ADMIN_TABLE_FRAME,
  ADMIN_TOOLBAR_ACTION_BUTTON,
} from "@/components/admin/admin-table-styles";
import { useSetupGuide } from "@/components/setup-guide/setup-guide-provider";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { canDeleteProfile, type PermissionProfileListItem } from "@/lib/workspace/permission-profile-service";
import {
  isPermissionProfileLocked,
  isWorkspaceAdminProfile,
} from "@/lib/workspace/permission-profiles";
import { localizePermissionProfileDisplay } from "@/lib/workspace/permission-profile-locale";
import type { AppLocale } from "@/i18n/config";

type PermissionProfilesSectionProps = {
  profiles: PermissionProfileListItem[];
};

export function PermissionProfilesSection({ profiles }: PermissionProfilesSectionProps) {
  const locale = useLocale() as AppLocale;
  const t = useTranslations("configure.permissionProfilesSection");
  const { tourActive, activeStep } = useSetupGuide();
  const guidePermissions = tourActive && activeStep?.id === "permissions";
  const heading =
    profiles.length === 0
      ? t("noProfilesYet")
      : t("profileCount", { count: profiles.length });

  return (
    <section
      className="platform-admin-section"
      aria-labelledby="permissions-list-heading"
    >
      <div className="flex flex-wrap items-center justify-between gap-[length:var(--space-4)]">
        <h2
          id="permissions-list-heading"
          className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
        >
          {heading}
        </h2>
        <Button asChild className={ADMIN_TOOLBAR_ACTION_BUTTON}>
          <Link
            href={
              guidePermissions
                ? {
                    pathname: "/dashboard/permissions/new",
                    query: { guide: "permissions" },
                  }
                : "/dashboard/permissions/new"
            }
            data-setup-guide={guidePermissions ? "permissions--list" : undefined}
          >
            {t("newProfile")}
          </Link>
        </Button>
      </div>

      <div className={ADMIN_TABLE_FRAME}>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("columns.name")}</TableHead>
              <TableHead>{t("columns.type")}</TableHead>
              <TableHead>{t("columns.members")}</TableHead>
              <TableHead>{t("columns.pendingInvites")}</TableHead>
              <TableHead className="text-right">{t("columns.actions")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {profiles.map((profile) => {
              const locked = isPermissionProfileLocked(profile);
              const fullAccess = isWorkspaceAdminProfile(profile);
              const usage = profile.memberCount + profile.pendingInviteCount;
              const display = localizePermissionProfileDisplay(profile, locale);
              return (
                <TableRow key={profile.id}>
                  <TableCell>
                    <div className="flex flex-col gap-[length:var(--space-1)]">
                      <span className="font-medium text-[var(--fg-1)]">{display.name}</span>
                      {display.description ? (
                        <span className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
                          {display.description}
                        </span>
                      ) : null}
                    </div>
                  </TableCell>
                  <TableCell>
                    {fullAccess ? (
                      <span className="font-mono text-[length:var(--text-2xs)] uppercase text-[var(--accent)]">
                        {t("type.fullAccess")}
                      </span>
                    ) : profile.isSystem ? (
                      <span className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
                        {t("type.system")}
                      </span>
                    ) : (
                      <span className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
                        {t("type.custom")}
                      </span>
                    )}
                  </TableCell>
                  <TableCell>{profile.memberCount}</TableCell>
                  <TableCell>{profile.pendingInviteCount}</TableCell>
                  <TableCell className="text-right">
                    <Button asChild variant="ghost" size="sm">
                      <Link
                        href={{
                          pathname: "/dashboard/permissions/[profileId]",
                          params: { profileId: profile.id },
                          ...(guidePermissions
                            ? { query: { guide: "permissions" } }
                            : {}),
                        }}
                      >
                        {locked ? t("view") : t("edit")}
                      </Link>
                    </Button>
                    {canDeleteProfile(profile) ? (
                      <span className="ml-2 text-[length:var(--text-xs)] text-[var(--fg-4)]">
                        {usage > 0 ? t("inUse") : ""}
                      </span>
                    ) : null}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}
