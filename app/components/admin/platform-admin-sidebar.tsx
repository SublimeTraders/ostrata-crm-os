"use client";

import { Bell, Building2, CreditCard, Mail, MessageSquareWarning, Newspaper, Percent, Puzzle, Search, Shield, Sparkles, UsersRound } from "lucide-react";
import { useTranslations } from "next-intl";

import { SidebarCollapseButton } from "@/components/layout/collapsible-sidebar";
import {
  hasPlatformAdminPermission,
  type PlatformAdminPermissions,
} from "@/lib/admin/platform-admin-permissions";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

const NAV = [
  {
    href: "/admin/organizations" as const,
    permissionKey: "organizations" as const,
    labelKey: "organizations" as const,
    descKey: "organizationsDesc" as const,
    icon: Building2,
  },
  {
    href: "/admin/accounts" as const,
    permissionKey: "accounts" as const,
    labelKey: "accounts" as const,
    descKey: "accountsDesc" as const,
    icon: UsersRound,
  },
  {
    href: "/admin/billing" as const,
    permissionKey: "pricing" as const,
    labelKey: "pricing" as const,
    descKey: "pricingDesc" as const,
    icon: CreditCard,
  },
  {
    href: "/admin/plugins" as const,
    permissionKey: "organizations" as const,
    labelKey: "plugins" as const,
    descKey: "pluginsDesc" as const,
    icon: Puzzle,
  },
  {
    href: "/admin/discount-codes" as const,
    permissionKey: "discountCodes" as const,
    labelKey: "discountCodes" as const,
    descKey: "discountCodesDesc" as const,
    icon: Percent,
  },
  {
    href: "/admin/feedback" as const,
    permissionKey: "feedback" as const,
    labelKey: "feedbackAndBugs" as const,
    descKey: "feedbackDesc" as const,
    icon: MessageSquareWarning,
  },
  {
    href: "/admin/seo" as const,
    permissionKey: "seo" as const,
    labelKey: "siteSeo" as const,
    descKey: "siteSeoDesc" as const,
    icon: Search,
  },
  {
    href: "/admin/blog" as const,
    permissionKey: "blog" as const,
    labelKey: "blog" as const,
    descKey: "blogDesc" as const,
    icon: Newspaper,
  },
  {
    href: "/admin/ai-prompts" as const,
    permissionKey: "aiPrompts" as const,
    labelKey: "aiPrompts" as const,
    descKey: "aiPromptsDesc" as const,
    icon: Sparkles,
  },
  {
    href: "/admin/communications" as const,
    permissionKey: "communications" as const,
    labelKey: "communications" as const,
    descKey: "communicationsDesc" as const,
    icon: Mail,
  },
  {
    href: "/admin/notifications" as const,
    permissionKey: "communications" as const,
    labelKey: "notifications" as const,
    descKey: "notificationsDesc" as const,
    icon: Bell,
  },
  {
    href: "/admin/admins" as const,
    permissionKey: "admins" as const,
    labelKey: "platformAdmins" as const,
    descKey: "platformAdminsDesc" as const,
    icon: Shield,
  },
] as const;

type PlatformAdminSidebarProps = {
  newFeedbackCount?: number;
  permissions: PlatformAdminPermissions;
};

export function PlatformAdminSidebar({
  newFeedbackCount = 0,
  permissions,
}: PlatformAdminSidebarProps) {
  const pathname = usePathname();
  const t = useTranslations("admin");
  const tNav = useTranslations("nav");

  const visibleNav = NAV.filter((item) =>
    hasPlatformAdminPermission(permissions, item.permissionKey),
  );

  return (
    <div className="platform-admin-sidebar-inner">
      <div className="platform-admin-sidebar-header">
        <div className="app-shell-sidebar-title-row">
          <p className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
            {t("platformControl")}
          </p>
          <SidebarCollapseButton label={tNav("hideMenu")} />
        </div>
        <p className="mt-[length:var(--space-3)] text-[length:var(--text-md)] font-semibold tracking-[var(--tracking-snug)] text-[var(--fg-1)]">
          OSTRATA
        </p>
        <span className="mt-[length:var(--space-3)] inline-flex rounded-[length:var(--radius-xs)] bg-[color-mix(in_oklch,var(--accent)_14%,transparent)] px-[length:var(--space-3)] py-[length:var(--space-1)] font-mono text-[length:var(--text-2xs)] font-semibold uppercase tracking-wide text-[var(--accent)]">
          {t("platformAdmin")}
        </span>
        <p className="mt-[length:var(--space-3)] max-w-[26ch] text-[length:var(--text-2xs)] leading-snug text-[var(--fg-3)]">
          {t("platformTeamNote")}
        </p>
      </div>

      <nav className="platform-admin-sidebar-nav">
        {visibleNav.map(({ href, labelKey, descKey, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          const showBadge = href === "/admin/feedback" && newFeedbackCount > 0;
          return (
            <Link
              key={href}
              href={href}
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
                    <span className="platform-admin-sidebar-nav-link-title">{t(labelKey)}</span>
                    {showBadge ? (
                      <span
                        className="inline-flex min-w-[1.25rem] items-center justify-center rounded-full bg-[var(--accent)] px-[length:var(--space-2)] py-0.5 text-[length:var(--text-2xs)] font-semibold leading-none text-[#111827]"
                        aria-label={
                          newFeedbackCount === 1
                            ? t("newIssue", { count: newFeedbackCount })
                            : t("newIssues", { count: newFeedbackCount })
                        }
                      >
                        {newFeedbackCount}
                      </span>
                    ) : null}
                  </span>
                  <span className="platform-admin-sidebar-nav-link-desc">{t(descKey)}</span>
                </span>
              </span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
