// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-nocheck -- OSS stub: site nav references stubbed landing content with incomplete types
"use client";

import {
  BookOpen,
  ChevronDown,
  Download,
  Menu,
  UserRound,
  X,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { LocaleSwitcher } from "@/components/site/locale-switcher";
import { SignOutButton } from "@/components/site/SignOutButton";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { SetupGuideNavChip } from "@/components/setup-guide/setup-guide-nav-chip";
import { WorkspaceNotificationBell } from "@/components/workspace/workspace-notification-bell";
import { useOptionalPwaInstall } from "@/components/pwa/pwa-install-provider";
import { Link } from "@/i18n/navigation";
import { toLogicalPathname } from "@/lib/i18n/auth-paths";
import {
  SiteNavMegaPanel,
  SiteNavMobileMegaSection,
} from "@/components/site/site-nav-mega-panel";
import { useMediaQuery } from "@/lib/hooks/use-media-query";
import { getLandingCopy } from "@/components/landing/landing-content-locale";
import { localizeMegaMenu } from "@/lib/site/localize-mega-menu";
import { useAppNavigationLocale } from "@/lib/i18n/use-app-navigation-locale";
import type { AppLocale } from "@/i18n/config";
import { localizeMarketingHref } from "@/lib/i18n/nav-hrefs";
import {
  getSiteNavMegaMenus,
  SETUP_MENU,
  VIEWS_MENU,
  type NavMegaMenu,
} from "@/lib/site/nav-config";
import { cn } from "@/lib/utils";

import type { SiteShellUser } from "./SiteShell";

type Props = {
  loggedIn: boolean;
  signupEnabled: boolean;
  isWorkspaceAdmin: boolean;
  isPlatformAdmin: boolean;
  canAccessDashboards: boolean;
  operationsActive: boolean;
  viewsActive: boolean;
  setupActive: boolean;
  platformActive: boolean;
  pathname: string;
  setupDrawerOpen: boolean;
  isSetupHelpRoute: boolean;
  user: SiteShellUser | null;
  userFullName: string;
  onRequestAccess: () => void;
  onHelpClick: () => void;
};

function NavMegaTrigger({
  menu,
  menuOpen,
  sectionActive = false,
  onToggle,
}: {
  menu: NavMegaMenu;
  /** Dropdown is open — drives chevron + aria-expanded. */
  menuOpen: boolean;
  /** Current route is in this section — highlight only, not chevron. */
  sectionActive?: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      data-mega-trigger={menu.id}
      className={cn(
        "nav-mega-trigger",
        (menuOpen || sectionActive) && "nav-mega-trigger--active",
      )}
      aria-expanded={menuOpen}
      aria-haspopup="true"
      onClick={onToggle}
    >
      {menu.label}
      <ChevronDown
        width={14}
        height={14}
        strokeWidth={2}
        className={cn("nav-mega-chevron", menuOpen && "nav-mega-chevron--open")}
        aria-hidden
      />
    </button>
  );
}

export function SiteNav({
  loggedIn,
  signupEnabled,
  isWorkspaceAdmin,
  isPlatformAdmin,
  canAccessDashboards,
  operationsActive,
  viewsActive,
  setupActive,
  platformActive,
  pathname,
  setupDrawerOpen,
  isSetupHelpRoute,
  user,
  userFullName,
  onRequestAccess,
  onHelpClick,
}: Props) {
  const locale = useLocale() as AppLocale;
  const appNavLocale = useAppNavigationLocale();
  const t = useTranslations("nav");
  const tSetupMenu = useTranslations("navMenus.setup");
  const tViewsMenu = useTranslations("navMenus.views");
  const tFeaturesMenu = useTranslations("navMenus.features");
  const tUseCasesMenu = useTranslations("navMenus.use-cases");
  const tResourcesMenu = useTranslations("navMenus.resources");
  const pwaInstall = useOptionalPwaInstall();
  const navPanelId = useId();
  const userMenuRef = useRef<HTMLDivElement | null>(null);
  const navRef = useRef<HTMLElement | null>(null);
  const [narrowPanelLeft, setNarrowPanelLeft] = useState<number | null>(null);

  const [navOpen, setNavOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [openMegaId, setOpenMegaId] = useState<string | null>(null);
  const [mobileMegaId, setMobileMegaId] = useState<string | null>(null);

  const isMobileNav = useMediaQuery("(max-width: 767px)");
  const logicalPathname = toLogicalPathname(pathname);
  const isAppShell =
    logicalPathname.startsWith("/dashboard") || logicalPathname.startsWith("/admin");
  const showAppNav = loggedIn;
  const showLocaleSwitcher = !isAppShell;
  const closeNav = useCallback(() => setNavOpen(false), []);
  const closeMega = useCallback(() => setOpenMegaId(null), []);

  function toggleMegaMenu(menuId: string) {
    setOpenMegaId((current) => (current === menuId ? null : menuId));
  }

  function translateMegaMenu(menu: NavMegaMenu): NavMegaMenu {
    const landingCapabilities =
      menu.id === "features" ? getLandingCopy(locale).capabilities : null;

    const translators = {
      setup: {
        section: (key: string) => tSetupMenu(`sections.${key}`),
        itemTitle: (id: string) => tSetupMenu(`items.${id}.title`),
        itemDescription: (id: string) => tSetupMenu(`items.${id}.description`),
      },
      views: {
        section: (key: string) => tViewsMenu(`sections.${key}`),
        itemTitle: (id: string) => tViewsMenu(`items.${id}.title`),
        itemDescription: (id: string) => tViewsMenu(`items.${id}.description`),
      },
      features: {
        section: (key: string) => tFeaturesMenu(`sections.${key}`),
        itemTitle: (id: string) => {
          const fromLanding = landingCapabilities?.find((cap) => cap.id === id);
          return fromLanding?.kicker ?? tFeaturesMenu(`items.${id}.title`);
        },
        itemDescription: (id: string) => {
          const fromLanding = landingCapabilities?.find((cap) => cap.id === id);
          if (fromLanding?.body) return fromLanding.body;
          const description = tFeaturesMenu(`items.${id}.description`);
          return description || undefined;
        },
      },
      "use-cases": {
        section: (key: string) => tUseCasesMenu(`sections.${key}`),
        itemTitle: (id: string) => tUseCasesMenu(`items.${id}.title`),
        itemDescription: (id: string) => tUseCasesMenu(`items.${id}.description`),
      },
      resources: {
        section: (key: string) => tResourcesMenu(`sections.${key}`),
        itemTitle: (id: string) => tResourcesMenu(`items.${id}.title`),
        itemDescription: (id: string) => tResourcesMenu(`items.${id}.description`),
      },
    } as const;

    const translator = translators[menu.id as keyof typeof translators];
    if (!translator) {
      return menu;
    }

    return localizeMegaMenu(
      menu,
      (key) => t(key),
      translator,
      (href) => (showAppNav ? href : localizeMarketingHref(href, locale)),
      menu.id === "features"
        ? (titleKey) => tFeaturesMenu(titleKey)
        : undefined,
    );
  }

  const rawMegaMenus: NavMegaMenu[] = getSiteNavMegaMenus({
    loggedIn: showAppNav,
    isWorkspaceAdmin,
  });

  const openMegaMenus = rawMegaMenus.map((menu) => {
    const translated = translateMegaMenu(menu);
    if (menu.id !== "views" || canAccessDashboards) {
      return translated;
    }
    return {
      ...translated,
      sections: translated.sections.map((section) => ({
        ...section,
        items: section.items.map((item) =>
          item.id === "dashboards"
            ? {
                ...item,
                disabled: true,
                disabledReason: tViewsMenu("items.dashboards.disabledReason"),
              }
            : item,
        ),
      })),
    };
  });

  function resolveViewsMenu(): NavMegaMenu {
    return (
      openMegaMenus.find((menu) => menu.id === VIEWS_MENU.id) ??
      openMegaMenus[0] ??
      translateMegaMenu(VIEWS_MENU)
    );
  }

  const activeMegaMenu =
    openMegaMenus.find((menu) => menu.id === openMegaId) ?? null;
  const activeMegaIsNarrow = Boolean(
    activeMegaMenu && activeMegaMenu.sections.length === 1,
  );

  useEffect(() => {
    if (!openMegaId || !activeMegaIsNarrow) {
      setNarrowPanelLeft(null);
      return;
    }

    function updatePosition() {
      const nav = navRef.current;
      const trigger = nav?.querySelector<HTMLElement>(
        `[data-mega-trigger="${openMegaId}"]`,
      );
      if (!nav || !trigger) return;
      const navRect = nav.getBoundingClientRect();
      const triggerRect = trigger.getBoundingClientRect();
      const gutter = 8;
      const maxWidth = Math.min(window.innerWidth - gutter * 2, 26 * 16);
      const rawLeft = triggerRect.left - navRect.left;
      const maxLeft = Math.max(gutter, navRect.width - maxWidth - gutter);
      setNarrowPanelLeft(Math.min(Math.max(gutter, rawLeft), maxLeft));
    }

    updatePosition();
    window.addEventListener("resize", updatePosition);
    return () => window.removeEventListener("resize", updatePosition);
  }, [openMegaId, activeMegaIsNarrow]);

  const [prevPathname, setPrevPathname] = useState(pathname);
  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    if (navOpen) closeNav();
    if (userMenuOpen) setUserMenuOpen(false);
    if (openMegaId) closeMega();
    if (mobileMegaId) setMobileMegaId(null);
  }

  const [prevIsMobileNav, setPrevIsMobileNav] = useState(isMobileNav);
  if (prevIsMobileNav !== isMobileNav) {
    setPrevIsMobileNav(isMobileNav);
    if (!isMobileNav) {
      if (navOpen) setNavOpen(false);
      if (userMenuOpen) setUserMenuOpen(false);
      if (mobileMegaId) setMobileMegaId(null);
    }
  }

  useEffect(() => {
    if (!navOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeNav();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [navOpen, closeNav]);

  useEffect(() => {
    document.body.classList.toggle("nav-mobile-open", navOpen);
    return () => document.body.classList.remove("nav-mobile-open");
  }, [navOpen]);

  useEffect(() => {
    if (!userMenuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!userMenuRef.current?.contains(event.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setUserMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [userMenuOpen]);

  useEffect(() => {
    if (!openMegaId) return;

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeMega();
    };

    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [openMegaId, closeMega]);

  function handleNavigate() {
    closeNav();
    closeMega();
    setUserMenuOpen(false);
  }

  const centerNav = showAppNav ? (
    <>
      <Link
        href="/dashboard/operations"
        locale={appNavLocale}
        className={cn("nav-link", operationsActive && "nav-link--active")}
      >
        {t("operations")}
      </Link>
      <NavMegaTrigger
        menu={resolveViewsMenu()}
        menuOpen={openMegaId === VIEWS_MENU.id}
        sectionActive={viewsActive}
        onToggle={() => toggleMegaMenu(VIEWS_MENU.id)}
      />
      {isWorkspaceAdmin ? (
        <NavMegaTrigger
          menu={openMegaMenus.find((menu) => menu.id === SETUP_MENU.id) ?? SETUP_MENU}
          menuOpen={openMegaId === SETUP_MENU.id}
          sectionActive={setupActive}
          onToggle={() => toggleMegaMenu(SETUP_MENU.id)}
        />
      ) : null}
      {isPlatformAdmin ? (
        <Link
          href="/admin"
          locale={appNavLocale}
          className={cn("nav-link", platformActive && "nav-link--active")}
          title={t("platformAdminTitle")}
        >
          {t("platform")}
        </Link>
      ) : null}
    </>
  ) : (
    <>
      {openMegaMenus.map((menu) => (
        <NavMegaTrigger
          key={menu.id}
          menu={menu}
          menuOpen={openMegaId === menu.id}
          onToggle={() => toggleMegaMenu(menu.id)}
        />
      ))}
      <Link href="/plans" className="nav-link nav-desktop-only">
        {t("pricing")}
      </Link>
    </>
  );

  const mobileNavLinks: ReactNode = showAppNav ? (
    <>
      {isAppShell ? (
        <div className="px-[length:var(--space-4)] py-[length:var(--space-2)]">
          <SetupGuideNavChip compact />
        </div>
      ) : null}
      <Link
        href="/dashboard/operations"
        locale={appNavLocale}
        className={cn(
          "nav-mobile-link",
          operationsActive && "nav-mobile-link--active",
        )}
        onClick={handleNavigate}
      >
        {t("operations")}
      </Link>
      <SiteNavMobileMegaSection
        menu={resolveViewsMenu()}
        expanded={mobileMegaId === VIEWS_MENU.id}
        onToggle={() =>
          setMobileMegaId((id) => (id === VIEWS_MENU.id ? null : VIEWS_MENU.id))
        }
        onNavigate={handleNavigate}
        linkLocale={appNavLocale}
      />
      {isWorkspaceAdmin ? (
        <SiteNavMobileMegaSection
          menu={openMegaMenus.find((menu) => menu.id === SETUP_MENU.id) ?? SETUP_MENU}
          expanded={mobileMegaId === SETUP_MENU.id}
          onToggle={() =>
            setMobileMegaId((id) => (id === SETUP_MENU.id ? null : SETUP_MENU.id))
          }
          onNavigate={handleNavigate}
          linkLocale={appNavLocale}
        />
      ) : null}
      {isPlatformAdmin ? (
        <Link
          href="/admin"
          locale={appNavLocale}
          className={cn("nav-mobile-link", platformActive && "nav-mobile-link--active")}
          onClick={handleNavigate}
        >
          {t("platform")}
        </Link>
      ) : null}
      <SignOutButton className="nav-mobile-link nav-mobile-link--sign-out" />
    </>
  ) : (
    <>
      {openMegaMenus.map((menu) => (
        <SiteNavMobileMegaSection
          key={menu.id}
          menu={menu}
          expanded={mobileMegaId === menu.id}
          onToggle={() =>
            setMobileMegaId((id) => (id === menu.id ? null : menu.id))
          }
          onNavigate={handleNavigate}
        />
      ))}
      <Link href="/plans" className="nav-mobile-link" onClick={handleNavigate}>
        {t("pricing")}
      </Link>
      <Link href="/login" className="nav-mobile-link" onClick={handleNavigate}>
        {t("signIn")}
      </Link>
      {signupEnabled ? (
        <Link href="/register" className="nav-mobile-cta" onClick={handleNavigate}>
          {t("getStarted")}
        </Link>
      ) : (
        <button
          type="button"
          className="nav-mobile-cta"
          onClick={() => {
            handleNavigate();
            onRequestAccess();
          }}
        >
          {t("requestAccess")}
        </button>
      )}
    </>
  );

  return (
    <>
      <button
        type="button"
        className={cn("nav-mobile-backdrop", navOpen && "nav-mobile-backdrop--visible")}
        aria-label={t("closeMenu")}
        tabIndex={navOpen ? 0 : -1}
        onClick={closeNav}
      />

      <nav
        ref={navRef}
        className={cn("nav", activeMegaMenu && "nav--mega-open")}
        role="navigation"
        aria-label={t("siteNavigation")}
      >
        <div className="nav-bar">
          <Link
            href={showAppNav ? "/dashboard/operations" : "/"}
            locale={showAppNav ? appNavLocale : undefined}
            className="nav-logo"
            onClick={handleNavigate}
          >
            OSTRATA
            <span className="nav-logo-dot" aria-hidden="true" />
          </Link>

          <div className="nav-center nav-desktop-only">{centerNav}</div>

          <div className="nav-right">
            {!loggedIn ? (
              <>
                <Link href="/login" className="nav-text-action nav-desktop-only">
                  {t("signIn")}
                </Link>
                {signupEnabled ? (
                  <Link href="/register" className="btn-nav-cta nav-desktop-only">
                    {t("getStarted")}
                  </Link>
                ) : (
                  <button
                    type="button"
                    className="btn-nav-cta nav-desktop-only"
                    onClick={onRequestAccess}
                  >
                    {t("requestAccess")}
                  </button>
                )}
              </>
            ) : null}

            {loggedIn ? (
              <>
                {isAppShell ? <SetupGuideNavChip /> : null}
                {isAppShell ? (
                  <button
                    type="button"
                    className={cn(
                      "nav-help-trigger",
                      isSetupHelpRoute && setupDrawerOpen && "nav-help-trigger--active",
                    )}
                    aria-label={t("openHelp")}
                    aria-pressed={isSetupHelpRoute ? setupDrawerOpen : undefined}
                    onClick={onHelpClick}
                  >
                    <span className="nav-help-trigger-icon" aria-hidden>
                      <BookOpen width={14} height={14} strokeWidth={2.25} />
                    </span>
                  </button>
                ) : null}
                {isAppShell ? <WorkspaceNotificationBell /> : null}
                <div className="nav-user-menu" ref={userMenuRef}>
                  <button
                    type="button"
                    className="btn-icon nav-user-trigger"
                    aria-haspopup="menu"
                    aria-expanded={userMenuOpen}
                    aria-label={t("openUserMenu")}
                    onClick={() => setUserMenuOpen((value) => !value)}
                  >
                    {user?.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={user.avatarUrl}
                        alt={`${userFullName} avatar`}
                        className="h-[18px] w-[18px] rounded-full object-cover"
                      />
                    ) : (
                      <UserRound width={14} height={14} strokeWidth={1.5} aria-hidden />
                    )}
                    <ChevronDown width={12} height={12} strokeWidth={1.5} aria-hidden />
                  </button>

                  {userMenuOpen ? (
                    <div className="nav-user-dropdown" role="menu" aria-label={t("userMenu")}>
                      <div className="nav-user-meta" role="presentation">
                        <p className="nav-user-name">{userFullName}</p>
                        <p className="nav-user-email">{user?.email ?? t("noEmail")}</p>
                        <p className="nav-user-username">@{user?.username ?? "not-set"}</p>
                      </div>
                      <Link
                        href="/dashboard/personal/settings"
                        locale={appNavLocale}
                        className="nav-user-menu-item"
                        role="menuitem"
                        onClick={() => setUserMenuOpen(false)}
                      >
                        {t("personalSpace")}
                      </Link>
                      {pwaInstall?.showMenuInstall ? (
                        <button
                          type="button"
                          className="nav-user-menu-item"
                          role="menuitem"
                          onClick={() => {
                            setUserMenuOpen(false);
                            pwaInstall.openInstall();
                          }}
                        >
                          <span className="nav-user-theme-label">
                            <Download
                              width={12}
                              height={12}
                              strokeWidth={1.75}
                              aria-hidden
                            />
                            {t("installApp")}
                          </span>
                        </button>
                      ) : null}
                      <ThemeToggle variant="nav" />
                      <SignOutButton className="nav-user-menu-item nav-user-menu-signout" />
                    </div>
                  ) : null}
                </div>
              </>
            ) : null}

            {isMobileNav ? (
              <button
                type="button"
                className="btn-icon nav-menu-btn"
                aria-expanded={navOpen}
                aria-controls={navPanelId}
                onClick={() => setNavOpen((value) => !value)}
              >
                {navOpen ? (
                  <X width={16} height={16} strokeWidth={1.5} aria-hidden />
                ) : (
                  <Menu width={16} height={16} strokeWidth={1.5} aria-hidden />
                )}
                <span className="sr-only">{navOpen ? t("closeMenu") : t("openMenu")}</span>
              </button>
            ) : null}
          </div>
        </div>

        {showLocaleSwitcher && !isMobileNav && !activeMegaMenu ? (
          <div className="nav-locale-rail nav-desktop-only">
            <LocaleSwitcher className="nav-locale" />
          </div>
        ) : null}

        {activeMegaMenu ? (
          <>
            <button
              type="button"
              className="nav-mega-dismiss-layer"
              aria-label={t("closeMenu")}
              tabIndex={-1}
              onClick={closeMega}
            />
            <SiteNavMegaPanel
              menu={activeMegaMenu}
              onNavigate={handleNavigate}
              alignLeft={activeMegaIsNarrow ? narrowPanelLeft : null}
              linkLocale={showAppNav ? appNavLocale : undefined}
            />
          </>
        ) : null}

        <div
          id={navPanelId}
          className={cn("nav-mobile-panel", navOpen && "nav-mobile-panel--open")}
        >
          {mobileNavLinks}
          {showLocaleSwitcher ? (
            <div className="nav-mobile-locale">
              <LocaleSwitcher className="nav-locale" />
            </div>
          ) : null}
        </div>
      </nav>
    </>
  );
}
