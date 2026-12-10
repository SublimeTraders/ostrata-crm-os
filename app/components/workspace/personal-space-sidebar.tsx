"use client";

import { Bot, HelpCircle, MessageSquare, Plug, Settings2, Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";

import { SidebarCollapseButton } from "@/components/layout/collapsible-sidebar";
import { useHelpPanelOptional } from "@/components/help/help-panel-context";
import { WorkspaceAvatar } from "@/components/workspace/workspace-branding";
import { Link, usePathname } from "@/i18n/navigation";
import { useAppNavigationLocale } from "@/lib/i18n/use-app-navigation-locale";
import { cn } from "@/lib/utils";

const NAV = [
  {
    href: "/dashboard/personal/settings" as const,
    labelKey: "settings" as const,
    descKey: "settingsDesc" as const,
    icon: Settings2,
  },
  {
    href: "/dashboard/personal/ai" as const,
    labelKey: "ai" as const,
    descKey: "aiDesc" as const,
    icon: Sparkles,
  },
  {
    href: "/dashboard/personal/connect" as const,
    labelKey: "connect" as const,
    descKey: "connectDesc" as const,
    icon: Plug,
  },
  {
    href: "/dashboard/personal/mcp" as const,
    labelKey: "mcp" as const,
    descKey: "mcpDesc" as const,
    icon: Bot,
  },
] as const;

type PersonalSpaceSidebarProps = {
  displayName: string;
  email?: string | null;
  avatarUrl?: string | null;
};

export function PersonalSpaceSidebar({
  displayName,
  email,
  avatarUrl,
}: PersonalSpaceSidebarProps) {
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
            {tDashboard("personalSpace")}
          </p>
          <SidebarCollapseButton label={tNav("hideMenu")} />
        </div>
        <div className="mt-[length:var(--space-3)] flex min-w-0 items-center gap-[length:var(--space-3)]">
          <WorkspaceAvatar name={displayName} imageUrl={avatarUrl} size="sm" />
          <div className="min-w-0">
            <p className="truncate text-[length:var(--text-md)] font-semibold tracking-[var(--tracking-snug)] text-[var(--fg-1)]">
              {displayName}
            </p>
            {email ? (
              <p className="truncate text-[length:var(--text-2xs)] text-[var(--fg-3)]">{email}</p>
            ) : null}
          </div>
        </div>
        <p className="mt-[length:var(--space-3)] max-w-[28ch] text-[length:var(--text-2xs)] leading-snug text-[var(--fg-3)]">
          {tDashboard("personalSpaceDesc")}
        </p>
      </div>

      <nav className="platform-admin-sidebar-nav">
        {NAV.map(({ href, labelKey, descKey, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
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
                  <span className="platform-admin-sidebar-nav-link-title">
                    {tDashboard(labelKey)}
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
