"use client";

import {
  Boxes,
  ClipboardCheck,
  Columns3,
  CreditCard,
  Download,
  FileText,
  HelpCircle,
  Import,
  Key,
  MessageSquare,
  Plug,
  Settings2,
  Shield,
  Sparkles,
  Users,
  Webhook,
  ScrollText,
} from "lucide-react";
import { useTranslations } from "next-intl";
import type { LucideIcon } from "lucide-react";

import { SidebarCollapseButton } from "@/components/layout/collapsible-sidebar";
import { useHelpPanelOptional } from "@/components/help/help-panel-context";
import { WorkspaceAvatar } from "@/components/workspace/workspace-branding";
import { Link, usePathname } from "@/i18n/navigation";
import { useAppNavigationLocale } from "@/lib/i18n/use-app-navigation-locale";
import { cn } from "@/lib/utils";

type NavItem = {
  href:
    | "/dashboard/settings"
    | "/dashboard/billing"
    | "/dashboard/plugins"
    | "/dashboard/members"
    | "/dashboard/approvals"
    | "/dashboard/permissions"
    | "/dashboard/objects"
    | "/dashboard/fields"
    | "/dashboard/forms"
    | "/dashboard/import"
    | "/dashboard/export"
    | "/dashboard/ai-and-agents"
    | "/dashboard/integrations"
    | "/dashboard/api"
    | "/dashboard/webhooks"
    | "/dashboard/logs";
  labelKey:
    | "workspaceSettings"
    | "billing"
    | "plugins"
    | "members"
    | "approvals"
    | "permissions"
    | "objects"
    | "fields"
    | "forms"
    | "dataImport"
    | "dataExport"
    | "aiAndAgents"
    | "integrations"
    | "api"
    | "webhooks"
    | "logs";
  descKey:
    | "workspaceSettingsDesc"
    | "billingDesc"
    | "pluginsDesc"
    | "membersDesc"
    | "approvalsDesc"
    | "permissionsDesc"
    | "objectsDesc"
    | "fieldsDesc"
    | "formsDesc"
    | "dataImportDesc"
    | "dataExportDesc"
    | "aiAndAgentsDesc"
    | "integrationsDesc"
    | "apiDesc"
    | "webhooksDesc"
    | "logsDesc";
  icon: LucideIcon;
};

const NAV: NavItem[] = [
  {
    href: "/dashboard/settings",
    labelKey: "workspaceSettings",
    descKey: "workspaceSettingsDesc",
    icon: Settings2,
  },
  {
    href: "/dashboard/billing",
    labelKey: "billing",
    descKey: "billingDesc",
    icon: CreditCard,
  },
  {
    href: "/dashboard/plugins",
    labelKey: "plugins",
    descKey: "pluginsDesc",
    icon: Plug,
  },
  {
    href: "/dashboard/members",
    labelKey: "members",
    descKey: "membersDesc",
    icon: Users,
  },
  {
    href: "/dashboard/approvals",
    labelKey: "approvals",
    descKey: "approvalsDesc",
    icon: ClipboardCheck,
  },
  {
    href: "/dashboard/permissions",
    labelKey: "permissions",
    descKey: "permissionsDesc",
    icon: Shield,
  },
  {
    href: "/dashboard/objects",
    labelKey: "objects",
    descKey: "objectsDesc",
    icon: Boxes,
  },
  {
    href: "/dashboard/fields",
    labelKey: "fields",
    descKey: "fieldsDesc",
    icon: Columns3,
  },
  {
    href: "/dashboard/forms",
    labelKey: "forms",
    descKey: "formsDesc",
    icon: FileText,
  },
  {
    href: "/dashboard/import",
    labelKey: "dataImport",
    descKey: "dataImportDesc",
    icon: Import,
  },
  {
    href: "/dashboard/export",
    labelKey: "dataExport",
    descKey: "dataExportDesc",
    icon: Download,
  },
  {
    href: "/dashboard/ai-and-agents",
    labelKey: "aiAndAgents",
    descKey: "aiAndAgentsDesc",
    icon: Sparkles,
  },
  {
    href: "/dashboard/integrations",
    labelKey: "integrations",
    descKey: "integrationsDesc",
    icon: Plug,
  },
  {
    href: "/dashboard/api",
    labelKey: "api",
    descKey: "apiDesc",
    icon: Key,
  },
  {
    href: "/dashboard/webhooks",
    labelKey: "webhooks",
    descKey: "webhooksDesc",
    icon: Webhook,
  },
  {
    href: "/dashboard/logs",
    labelKey: "logs",
    descKey: "logsDesc",
    icon: ScrollText,
  },
];

type WorkspaceSettingsSidebarProps = {
  organizationName: string;
  avatarUrl?: string | null;
  roleLabel: string;
  pendingApprovalsCount?: number;
};

export function WorkspaceSettingsSidebar({
  organizationName,
  avatarUrl,
  roleLabel,
  pendingApprovalsCount = 0,
}: WorkspaceSettingsSidebarProps) {
  const pathname = usePathname();
  const appNavLocale = useAppNavigationLocale();
  const helpPanel = useHelpPanelOptional();
  const tDashboard = useTranslations("dashboard");
  const tNav = useTranslations("nav");

  return (
    <div className="platform-admin-sidebar-inner">
      <div className="platform-admin-sidebar-header">
        <div className="app-shell-sidebar-title-row">
          <p className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
            {tNav("setup")}
          </p>
          <SidebarCollapseButton label={tNav("hideMenu")} />
        </div>
        <div className="mt-[length:var(--space-2)] flex min-w-0 items-center gap-[length:var(--space-2)]">
          <WorkspaceAvatar name={organizationName} imageUrl={avatarUrl} size="sm" />
          <p className="truncate text-[length:var(--text-sm)] font-semibold tracking-[var(--tracking-snug)] text-[var(--fg-1)]">
            {organizationName}
          </p>
        </div>
        <span className="mt-[length:var(--space-2)] inline-flex rounded-[length:var(--radius-xs)] bg-[color-mix(in_oklch,var(--accent)_14%,transparent)] px-[length:var(--space-2)] py-px font-mono text-[length:var(--text-2xs)] font-semibold uppercase tracking-wide text-[var(--accent)]">
          {roleLabel}
        </span>
        <p className="mt-[length:var(--space-2)] max-w-[26ch] text-[length:var(--text-2xs)] leading-snug text-[var(--fg-3)]">
          {tDashboard("setupBlurb")}
        </p>
      </div>

      <nav className="platform-admin-sidebar-nav">
        {NAV.map(({ href, labelKey, descKey, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          const showBadge = href === "/dashboard/approvals" && pendingApprovalsCount > 0;
          return (
            <Link
              key={href}
              href={href}
              locale={appNavLocale}
              className={cn(
                "platform-admin-sidebar-nav-link motion-reduce:transition-none",
                active
                  ? "platform-admin-sidebar-nav-link--active"
                  : "platform-admin-sidebar-nav-link--idle",
              )}
            >
              <span className="platform-admin-sidebar-nav-link-row">
                <Icon
                  className={cn(
                    "platform-admin-sidebar-nav-link-icon",
                    active
                      ? "platform-admin-sidebar-nav-link-icon--active"
                      : "platform-admin-sidebar-nav-link-icon--idle",
                  )}
                  strokeWidth={1.5}
                  aria-hidden
                />
                <span className="platform-admin-sidebar-nav-link-body">
                  <span className="platform-admin-sidebar-nav-link-title-row">
                    <span className="platform-admin-sidebar-nav-link-title">
                      {tDashboard(labelKey)}
                    </span>
                    {showBadge ? (
                      <span className="inline-flex min-w-[1.25rem] items-center justify-center rounded-full bg-[var(--accent)] px-[length:var(--space-2)] py-0.5 text-[length:var(--text-2xs)] font-semibold leading-none text-[#111827]">
                        {pendingApprovalsCount}
                      </span>
                    ) : null}
                  </span>
                  <span className="platform-admin-sidebar-nav-link-desc">
                    {tDashboard(descKey)}
                  </span>
                </span>
              </span>
            </Link>
          );
        })}
      </nav>

      <div className="platform-admin-sidebar-footer flex flex-col gap-[length:var(--space-1)]">
        <button
          type="button"
          className="platform-admin-sidebar-nav-link platform-admin-sidebar-nav-link--idle flex w-full items-center gap-[length:var(--space-3)] motion-reduce:transition-none"
          onClick={() => helpPanel?.openSetupHelp()}
        >
          <HelpCircle className="size-[16px] shrink-0 text-[var(--fg-3)]" strokeWidth={1.5} aria-hidden />
          {tNav("helpForThisPage")}
        </button>
        <Link
          href="/dashboard/operations"
          locale={appNavLocale}
          className="platform-admin-sidebar-nav-link platform-admin-sidebar-nav-link--idle flex items-center gap-[length:var(--space-3)] motion-reduce:transition-none"
        >
          <MessageSquare className="size-[16px] shrink-0 text-[var(--fg-3)]" strokeWidth={1.5} aria-hidden />
          {tNav("backToOperations")}
        </Link>
      </div>
    </div>
  );
}
