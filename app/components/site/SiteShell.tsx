"use client";

import { useLocale } from "next-intl";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";

import { SiteFooter } from "@/components/site/site-footer";
import { SiteNav } from "@/components/site/site-nav";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { CrossShellServerActionRegistry } from "@/components/workspace/cross-shell-server-action-registry";
import {
  SetupGuideCoachmark,
} from "@/components/setup-guide/setup-guide-coachmark";
import { SetupGuideModal } from "@/components/setup-guide/setup-guide-modal";
import {
  SetupGuideProvider,
  type SetupGuideInitialState,
} from "@/components/setup-guide/setup-guide-provider";
import { PwaInstallBanner } from "@/components/pwa/pwa-install-banner";
import { PwaInstallProvider } from "@/components/pwa/pwa-install-provider";
import type { AppLocale } from "@/i18n/config";
import { createClient } from "@/lib/supabase/client";
import {
  RequestAccessProvider,
  useRequestAccess,
} from "@/components/landing/request-access-context";
import {
  getAuthProvidersFromUser,
  userCanChangePassword,
} from "@/lib/admin/auth-user-providers";
import { resolvePersonalProfileFields } from "@/lib/workspace/organization-member-profile";
import {
  canAccessDashboardFeature,
  parsePermissionCapabilities,
} from "@/lib/workspace/permission-profiles";
import { HelpPanelProvider, useHelpPanel } from "@/components/help/help-panel-context";
import { SetupHelpDrawer } from "@/components/help/setup-help-drawer";
import { getHelpPublicPath } from "@/lib/help/help-locale";
import {
  isSetupHelpRoute,
  resolveHelpCenterHash,
} from "@/lib/help/resolve-help-section-from-path";
import { toLogicalPathname } from "@/lib/i18n/auth-paths";

export type SiteShellUser = {
  id: string;
  email?: string;
  firstName?: string;
  lastName?: string;
  username?: string;
  phone?: string;
  timezone?: string;
  avatarUrl?: string;
  canChangePassword?: boolean;
};

type Props = {
  children: ReactNode;
  initialUser: SiteShellUser | null;
  initialIsPlatformAdmin: boolean;
  initialIsWorkspaceAdmin: boolean;
  initialCanAccessDashboards: boolean;
  initialSignupEnabled: boolean;
  initialFreeSeatPoolSize: number;
  initialSetupGuide: SetupGuideInitialState;
};

export default function SiteShell(props: Props) {
  return (
    <ThemeProvider>
      <RequestAccessProvider>
        <HelpPanelProvider freeSeatPoolSize={props.initialFreeSeatPoolSize}>
          <PwaInstallProvider>
            <SetupGuideProvider initial={props.initialSetupGuide}>
              <SiteShellInner {...props} />
              <SetupGuideModal />
              <SetupGuideCoachmark />
              <SetupHelpDrawer />
              <PwaInstallBanner />
            </SetupGuideProvider>
          </PwaInstallProvider>
        </HelpPanelProvider>
      </RequestAccessProvider>
    </ThemeProvider>
  );
}

function SiteShellInner({
  children,
  initialUser,
  initialIsPlatformAdmin,
  initialIsWorkspaceAdmin,
  initialCanAccessDashboards,
  initialSignupEnabled,
}: Props) {
  const pathname = usePathname();
  const locale = useLocale() as AppLocale;
  const logicalPathname = toLogicalPathname(pathname);
  const router = useRouter();
  const { openRequestAccess } = useRequestAccess();
  const { toggleSetupHelp, setupDrawerOpen } = useHelpPanel();
  const [user, setUser] = useState<SiteShellUser | null>(initialUser);
  const [isPlatformAdmin, setIsPlatformAdmin] = useState(initialIsPlatformAdmin);
  const [isWorkspaceAdmin, setIsWorkspaceAdmin] = useState(initialIsWorkspaceAdmin);
  const [canAccessDashboards, setCanAccessDashboards] = useState(
    initialCanAccessDashboards,
  );
  const signupEnabled = initialSignupEnabled;
  const [prevInitialUser, setPrevInitialUser] = useState(initialUser);
  const [prevInitialPlatformAdmin, setPrevInitialPlatformAdmin] =
    useState(initialIsPlatformAdmin);
  const [prevInitialWorkspaceAdmin, setPrevInitialWorkspaceAdmin] =
    useState(initialIsWorkspaceAdmin);
  const [prevInitialCanAccessDashboards, setPrevInitialCanAccessDashboards] =
    useState(initialCanAccessDashboards);
  if (prevInitialUser !== initialUser) {
    setPrevInitialUser(initialUser);
    if (user !== initialUser) setUser(initialUser);
  }
  if (prevInitialPlatformAdmin !== initialIsPlatformAdmin) {
    setPrevInitialPlatformAdmin(initialIsPlatformAdmin);
    if (isPlatformAdmin !== initialIsPlatformAdmin) {
      setIsPlatformAdmin(initialIsPlatformAdmin);
    }
  }
  if (prevInitialWorkspaceAdmin !== initialIsWorkspaceAdmin) {
    setPrevInitialWorkspaceAdmin(initialIsWorkspaceAdmin);
    if (isWorkspaceAdmin !== initialIsWorkspaceAdmin) {
      setIsWorkspaceAdmin(initialIsWorkspaceAdmin);
    }
  }
  if (prevInitialCanAccessDashboards !== initialCanAccessDashboards) {
    setPrevInitialCanAccessDashboards(initialCanAccessDashboards);
    if (canAccessDashboards !== initialCanAccessDashboards) {
      setCanAccessDashboards(initialCanAccessDashboards);
    }
  }

  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      // Defer network auth calls — calling getUser() inside the callback can deadlock
      // the GoTrueClient lock. Also avoid trusting session.user from storage.
      setTimeout(async () => {
        if (cancelled) return;

        if (!session) {
          setUser(null);
          setIsPlatformAdmin(false);
          setIsWorkspaceAdmin(false);
          setCanAccessDashboards(true);
          return;
        }

        const {
          data: { user: authUser },
          error: authError,
        } = await supabase.auth.getUser();

        if (cancelled) return;

        if (authError || !authUser) {
          setUser(null);
          setIsPlatformAdmin(false);
          setIsWorkspaceAdmin(false);
          setCanAccessDashboards(true);
          return;
        }

        const metadata = authUser.user_metadata ?? {};
        const [{ data: platformRow }, { data: membership }] = await Promise.all([
          supabase
            .from("platform_admins")
            .select("user_id")
            .eq("user_id", authUser.id)
            .maybeSingle(),
          supabase
            .from("organization_members")
            .select(
              "role, first_name, last_name, username, phone, timezone, organization_id, permission_profiles ( permissions )",
            )
            .eq("user_id", authUser.id)
            .maybeSingle(),
        ]);
        if (cancelled) return;
        const profile = resolvePersonalProfileFields({
          email: authUser.email,
          userMetadata: metadata,
          membership,
        });
        setUser({
          id: authUser.id,
          email: profile.email || undefined,
          firstName: profile.firstName || undefined,
          lastName: profile.lastName || undefined,
          username:
            membership?.username?.trim() ||
            (typeof metadata.username === "string" ? metadata.username.trim() : undefined) ||
            undefined,
          phone: profile.phone || undefined,
          timezone: membership?.timezone?.trim() || undefined,
          avatarUrl: profile.avatarUrl || undefined,
          canChangePassword: userCanChangePassword(
            getAuthProvidersFromUser(authUser),
          ),
        });
        setIsPlatformAdmin(!!platformRow);
        const role = membership?.role;
        setIsWorkspaceAdmin(role === "owner" || role === "admin");
        if (!membership || role === "guest") {
          setCanAccessDashboards(false);
        } else if (role === "owner" || role === "admin") {
          setCanAccessDashboards(true);
        } else {
          const profileJoin = membership.permission_profiles as
            | { permissions?: unknown }
            | { permissions?: unknown }[]
            | null
            | undefined;
          const joined =
            profileJoin && Array.isArray(profileJoin) ? profileJoin[0] : profileJoin;
          const caps = parsePermissionCapabilities(joined?.permissions);
          setCanAccessDashboards(canAccessDashboardFeature(caps, "read"));
        }
      }, 0);
    });

    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, []);

  function handleRequestAccessClick() {
    openRequestAccess();
  }

  function handleHelpClick() {
    if (isSetupHelpRoute(logicalPathname)) {
      toggleSetupHelp();
      return;
    }
    const hash = resolveHelpCenterHash(logicalPathname);
    const helpPath = getHelpPublicPath(locale);
    router.push(hash ? `${helpPath}#${hash}` : helpPath);
  }

  const userFullName = useMemo(() => {
    const full = [user?.firstName, user?.lastName].filter(Boolean).join(" ").trim();
    if (full) return full;
    if (user?.username) return user.username;
    return "User";
  }, [user?.firstName, user?.lastName, user?.username]);

  const isTelegramMiniApp = logicalPathname.startsWith("/telegram");
  if (isTelegramMiniApp) {
    return <>{children}</>;
  }

  const loggedIn = !!user;
  const isAppShell =
    logicalPathname.startsWith("/dashboard") || logicalPathname.startsWith("/admin");

  const operationsActive = logicalPathname.startsWith("/dashboard/operations");
  const viewsActive = logicalPathname.startsWith("/dashboard/views");
  const setupActive =
    logicalPathname.startsWith("/dashboard/settings") ||
    logicalPathname.startsWith("/dashboard/billing") ||
    logicalPathname.startsWith("/dashboard/plugins") ||
    logicalPathname.startsWith("/dashboard/approvals") ||
    logicalPathname.startsWith("/dashboard/members") ||
    logicalPathname.startsWith("/dashboard/objects") ||
    logicalPathname.startsWith("/dashboard/fields") ||
    logicalPathname.startsWith("/dashboard/forms") ||
    logicalPathname.startsWith("/dashboard/import") ||
    logicalPathname.startsWith("/dashboard/export") ||
    logicalPathname.startsWith("/dashboard/ai-and-agents") ||
    logicalPathname.startsWith("/dashboard/permissions") ||
    logicalPathname.startsWith("/dashboard/integrations") ||
    logicalPathname.startsWith("/dashboard/api") ||
    logicalPathname.startsWith("/dashboard/webhooks") ||
    logicalPathname.startsWith("/dashboard/logs");
  const platformActive = logicalPathname.startsWith("/admin");

  return (
    <>
      {loggedIn ? <CrossShellServerActionRegistry /> : null}
      <SiteNav
        loggedIn={loggedIn}
        signupEnabled={signupEnabled}
        isWorkspaceAdmin={isWorkspaceAdmin}
        isPlatformAdmin={isPlatformAdmin}
        canAccessDashboards={canAccessDashboards}
        operationsActive={operationsActive}
        viewsActive={viewsActive}
        setupActive={setupActive}
        platformActive={platformActive}
        pathname={pathname}
        setupDrawerOpen={setupDrawerOpen}
        isSetupHelpRoute={isSetupHelpRoute(logicalPathname)}
        user={user}
        userFullName={userFullName}
        onRequestAccess={handleRequestAccessClick}
        onHelpClick={handleHelpClick}
      />

      <main className="site-main">{children}</main>

      {isAppShell || logicalPathname === "/" ? null : <SiteFooter />}
    </>
  );
}
