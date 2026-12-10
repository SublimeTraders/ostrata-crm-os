"use client";

import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  LayoutDashboard,
  MessageSquare,
  Plug,
  Rocket,
  Shield,
} from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";

import { HelpBackToTop } from "@/components/help/help-back-to-top";
import { HelpCenterHero } from "@/components/help/help-center-hero";
import { HelpGuideContent } from "@/components/help/help-guide-content";
import { Link } from "@/i18n/navigation";
import { API_DOCS_PUBLIC_PATH } from "@/lib/help/constants";
import { getHelpQuickSearchTarget } from "@/lib/help/popular-topics";
import {
  collectHelpSectionSearchTerms,
  filterHelpNavGroups,
  matchesHelpQuery,
  normalizeHelpQuery,
  rankHelpSectionsByQuery,
} from "@/lib/help/search-utils";
import type { HelpGuideSection, HelpNavGroup, HelpSearchHit } from "@/lib/help/types";
import { useMediaQuery } from "@/lib/hooks/use-media-query";
import { cn } from "@/lib/utils";

const TOPIC_ICONS: Record<string, React.ComponentType<{ className?: string; strokeWidth?: number }>> = {
  "getting-started": Rocket,
  "crm-objects-and-records": BookOpen,
  "operations-overview": MessageSquare,
  "views-overview": LayoutDashboard,
  "setup-permissions": Shield,
  "integrations-google": Plug,
  "operations-guide-command": BookOpen,
};

const NAV_GROUP_DEFS = [
  { prefix: "getting-started", titleKey: "gettingStarted" },
  { prefix: "crm", titleKey: "crm" },
  { prefix: "operations", titleKey: "operations" },
  { prefix: "views", titleKey: "views" },
  { prefix: "setup", titleKey: "setup" },
  { prefix: "integrations", titleKey: "integrations" },
  { prefix: "personal", titleKey: "personal" },
] as const;

const POPULAR_TOPIC_DEFS = [
  { id: "getting-started", key: "gettingStarted" },
  { id: "crm-objects-and-records", key: "crmObjectsAndRecords" },
  { id: "crm-fields-and-types", key: "crmFieldsAndTypes" },
  { id: "operations-overview", key: "operationsOverview" },
  { id: "views-overview", key: "viewsOverview" },
  { id: "setup-permissions", key: "setupPermissions" },
  { id: "setup-ai-and-agents", key: "setupAiAndAgents" },
  { id: "integrations-google", key: "integrationsGoogle" },
  { id: "integrations-registry", key: "integrationsRegistry" },
  { id: "operations-guide-command", key: "operationsGuideCommand" },
  { id: "personal-mcp", key: "personalMcp" },
] as const;

const QUICK_SEARCH_KEYS = [
  { key: "fieldTypes", target: "crm-fields-and-types" },
  { key: "permissions", target: "setup-permissions" },
  { key: "liveViews", target: "views-overview" },
  { key: "googleCalendar", target: "integrations-google" },
  { key: "frenchRegistry", target: "integrations-registry" },
  { key: "slashCommands", target: "operations-commands" },
  { key: "inviteMembers", target: "setup-members" },
  { key: "apiKeys", target: "setup-api" },
  { key: "webhooks", target: "setup-webhooks" },
  { key: "workspaceLogs", target: "setup-logs" },
] as const;

function resolveQuickSearchTarget(
  term: string,
  t: ReturnType<typeof useTranslations<"help.center">>,
): string | undefined {
  const normalized = term.trim().toLowerCase();
  for (const entry of QUICK_SEARCH_KEYS) {
    if (t(`quickSearches.${entry.key}`).toLowerCase() === normalized) {
      return entry.target;
    }
  }
  return getHelpQuickSearchTarget(term);
}

function HelpArticle({
  section,
  relatedLabel,
}: {
  section: HelpGuideSection;
  relatedLabel: string;
}) {
  return (
    <article id={section.id} className="help-article">
      <h2 className="help-article-title">{section.title}</h2>
      <HelpGuideContent section={section} variant="help-center" />
      {section.codeBlocks?.map((block) => (
        <div key={block.label ?? block.code.slice(0, 24)} className="help-code-block">
          <pre>{block.code}</pre>
        </div>
      ))}
      {section.relatedLinks?.length ? (
        <div className="help-related-links">
          <p className="text-[length:var(--text-sm)] font-medium text-[var(--fg-2)]">{relatedLabel}</p>
          <ul>
            {section.relatedLinks.map((link) => (
              <li key={link.href}>
                {link.href.startsWith("#") ||
                (link.href.startsWith("/") && !link.href.startsWith("/docs")) ? (
                  <a href={link.href}>{link.label}</a>
                ) : (
                  <Link href={link.href as "/docs/api"}>{link.label}</Link>
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </article>
  );
}

function buildNavFromSections(
  sections: HelpGuideSection[],
  searchIndex: HelpSearchHit[],
  t: ReturnType<typeof useTranslations<"help.center">>,
): HelpNavGroup[] {
  const groups: HelpNavGroup[] = NAV_GROUP_DEFS.map(({ prefix, titleKey }) => ({
    title: t(`navGroups.${titleKey}`),
    items: sections
      .filter((s) => s.id.startsWith(prefix))
      .map((s) => ({
        id: s.id,
        label: s.title,
        keywords: s.keywords,
      })),
  }));

  const apiHits = searchIndex.filter((h) => h.category === "api");
  groups.push({
    title: t("navGroups.restApi"),
    items: apiHits.slice(0, 8).map((hit) => ({
      id: hit.id,
      label: hit.title,
      keywords: hit.keywords,
      href: hit.href,
      external: true,
    })),
  });

  return groups;
}

type HelpCenterPageProps = {
  sections: HelpGuideSection[];
  searchIndex: HelpSearchHit[];
  helpPublicPath: string;
};

export function HelpCenterPage({ sections, searchIndex, helpPublicPath }: HelpCenterPageProps) {
  const t = useTranslations("help.center");
  const [searchQuery, setSearchQuery] = React.useState("");
  const navReadyRef = React.useRef(false);
  const [navReady, setNavReady] = React.useState(false);
  const [activeId, setActiveId] = React.useState("getting-started");
  const [pendingQuickSearchTarget, setPendingQuickSearchTarget] = React.useState<string | null>(
    null,
  );
  const isCompactNav = useMediaQuery("(max-width: 959px)");
  const [sidebarOpen, setSidebarOpen] = React.useState(true);
  const [prevIsCompactNav, setPrevIsCompactNav] = React.useState(isCompactNav);
  if (isCompactNav !== prevIsCompactNav) {
    setPrevIsCompactNav(isCompactNav);
    const nextOpen = !isCompactNav;
    if (sidebarOpen !== nextOpen) setSidebarOpen(nextOpen);
  }

  const navGroups = React.useMemo(
    () => buildNavFromSections(sections, searchIndex, t),
    [sections, searchIndex, t],
  );
  const normalizedQuery = normalizeHelpQuery(searchQuery);
  const isSearching = normalizedQuery.length > 0;
  if (isSearching && isCompactNav && !sidebarOpen) {
    setSidebarOpen(true);
  }

  const filteredNav = React.useMemo(
    () => filterHelpNavGroups(navGroups, normalizedQuery),
    [navGroups, normalizedQuery],
  );

  const sectionSearchTerms = React.useMemo(() => {
    const map = new Map<string, string[]>();
    for (const section of sections) {
      map.set(section.id, collectHelpSectionSearchTerms(section));
    }
    return map;
  }, [sections]);

  const filteredSections = React.useMemo(() => {
    if (!normalizedQuery) return sections;
    const matched = sections.filter((section) =>
      matchesHelpQuery(sectionSearchTerms.get(section.id) ?? [], normalizedQuery),
    );
    const primaryId =
      pendingQuickSearchTarget ?? resolveQuickSearchTarget(searchQuery.trim(), t);
    return rankHelpSectionsByQuery(matched, sectionSearchTerms, normalizedQuery, primaryId);
  }, [sections, normalizedQuery, sectionSearchTerms, pendingQuickSearchTarget, searchQuery, t]);

  const apiSearchHits = React.useMemo(() => {
    if (!normalizedQuery) return [];
    return searchIndex
      .filter((hit) => hit.category === "api" && matchesHelpQuery(hit.keywords, normalizedQuery))
      .slice(0, 8);
  }, [normalizedQuery, searchIndex]);

  const resultCount = filteredSections.length + apiSearchHits.length;

  React.useEffect(() => {
    const hash = window.location.hash.replace(/^#/, "");
    const target = hash ? document.getElementById(hash) : null;
    if (hash && target) {
      setActiveId(hash);
      window.setTimeout(() => {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 100);
    }
    navReadyRef.current = true;
    setNavReady(true);
  }, []);

  React.useEffect(() => {
    if (isSearching) return;

    const ids = sections.map((section) => section.id);
    const observer = new IntersectionObserver(
      (entries) => {
        if (!navReadyRef.current) return;
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]?.target?.id) {
          setActiveId(visible[0].target.id);
        }
      },
      { rootMargin: "-15% 0px -60% 0px", threshold: [0, 0.25, 0.5, 1] },
    );

    for (const id of ids) {
      const element = document.getElementById(id);
      if (element) observer.observe(element);
    }

    return () => observer.disconnect();
  }, [sections, isSearching]);

  React.useEffect(() => {
    if (!pendingQuickSearchTarget || !isSearching) return;

    const targetId = pendingQuickSearchTarget;
    const el = document.getElementById(targetId);
    if (!el) return;

    const timer = window.setTimeout(() => {
      setActiveId(targetId);
      el.scrollIntoView({ behavior: "smooth", block: "start" });
      window.history.replaceState(null, "", `${helpPublicPath}#${targetId}`);
      setPendingQuickSearchTarget(null);
    }, 120);

    return () => window.clearTimeout(timer);
  }, [pendingQuickSearchTarget, isSearching, filteredSections, helpPublicPath]);

  const scrollToTopic = (id: string) => {
    setActiveId(id);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
      window.history.replaceState(null, "", `${helpPublicPath}#${id}`);
    }
    if (isCompactNav) {
      setSidebarOpen(false);
    }
  };

  return (
    <div className="help-page">
      <HelpCenterHero
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onQuickSearch={(term) => {
          const targetId = resolveQuickSearchTarget(term, t);
          setSearchQuery(term);
          if (targetId) {
            setPendingQuickSearchTarget(targetId);
            setActiveId(targetId);
          }
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
      />

      <div className="help-shell">
        <aside className="help-sidebar" aria-label={t("browseTopics")}>
          {isCompactNav ? (
            <button
              type="button"
              className="help-sidebar-mobile-toggle"
              aria-expanded={sidebarOpen}
              aria-controls="help-sidebar-panel"
              onClick={() => setSidebarOpen((open) => !open)}
            >
              <span>{t("browseTopics")}</span>
              <ChevronDown
                className={cn("help-sidebar-mobile-toggle-icon", sidebarOpen && "help-sidebar-mobile-toggle-icon--open")}
                aria-hidden
              />
            </button>
          ) : (
            <p className="help-sidebar-title">{t("browseTopics")}</p>
          )}

          <div
            id="help-sidebar-panel"
            className={cn("help-sidebar-panel", isCompactNav && !sidebarOpen && "help-sidebar-panel--collapsed")}
          >
            <nav>
              {filteredNav.length === 0 ? (
                <p className="text-[length:var(--text-sm)] text-[var(--fg-3)]">{t("noMatchingTopics")}</p>
              ) : (
                filteredNav.map((group) => (
                  <div key={group.title} className="help-nav-group">
                    <p className="help-nav-group-label">{group.title}</p>
                    <div className="help-nav-list">
                      {group.items.map((item) => {
                        const href = item.href ?? `#${item.id}`;
                        const external = item.external ?? false;
                        return (
                          <a
                            key={item.id}
                            href={href}
                            className={cn(
                              "help-nav-link",
                              !external && navReady && activeId === item.id && "help-nav-link--active",
                            )}
                            onClick={(event) => {
                              if (!external && href.startsWith("#")) {
                                event.preventDefault();
                                scrollToTopic(item.id);
                              }
                            }}
                            {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                          >
                            <span className="min-w-0 truncate">{item.label}</span>
                            {external ? (
                              <ExternalLink className="size-3 shrink-0" aria-hidden />
                            ) : (
                              <ChevronRight className="size-3 shrink-0 opacity-0" aria-hidden />
                            )}
                          </a>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </nav>
            <div className="help-sidebar-footer">
              <Link href={API_DOCS_PUBLIC_PATH} className="help-sidebar-footer-link">
                {t("restApiReference")}
              </Link>
              <Link href="/dashboard/operations" className="help-sidebar-footer-link">
                {t("openOperations")}
              </Link>
            </div>
          </div>
        </aside>

        <div className="help-main">
          {!isSearching ? (
            <section className="help-popular" aria-labelledby="help-popular-title">
              <h2 id="help-popular-title" className="help-popular-title">
                {t("popularTopicsTitle")}
              </h2>
              <div className="help-topic-grid">
                {POPULAR_TOPIC_DEFS.map(({ id, key }) => {
                  const Icon = TOPIC_ICONS[id] ?? BookOpen;
                  return (
                    <button
                      key={id}
                      type="button"
                      className="help-topic-card"
                      onClick={() => scrollToTopic(id)}
                    >
                      <span className="help-topic-card-icon-wrap" aria-hidden>
                        <Icon className="help-topic-card-icon" strokeWidth={2} />
                      </span>
                      <span className="help-topic-card-title">{t(`popularTopics.${key}.title`)}</span>
                      <span className="help-topic-card-desc">{t(`popularTopics.${key}.description`)}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          ) : (
            <div className="help-search-banner" role="status">
              <div className="help-search-banner-inner">
                {resultCount > 0 ? (
                  t("resultsCount", { count: resultCount, query: searchQuery.trim() })
                ) : (
                  <>
                    {t("noResults", { query: searchQuery.trim() })}{" "}
                    <code>/guide</code> {t("noResultsAfter")}
                  </>
                )}
              </div>
            </div>
          )}

          <main className="help-content">
          {filteredSections.length > 0 ? (
            filteredSections.map((section) => (
              <HelpArticle key={section.id} section={section} relatedLabel={t("related")} />
            ))
          ) : isSearching ? null : (
            <p className="help-empty">{t("selectTopic")}</p>
          )}

          {apiSearchHits.length > 0 ? (
            <article id="api-search-results" className="help-article">
              <h2 className="help-article-title">{t("apiDocumentation")}</h2>
              <ul>
                {apiSearchHits.map((hit) => (
                  <li key={hit.id}>
                    <a
                      href={hit.href}
                      className="inline-flex items-center gap-1 font-medium text-[var(--accent)] hover:underline"
                    >
                      {hit.title}
                      <ExternalLink className="size-3 opacity-60" aria-hidden />
                    </a>
                    {hit.excerpt ? (
                      <span className="mt-1 block text-[length:var(--text-sm)] text-[var(--fg-3)]">
                        {hit.excerpt}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            </article>
          ) : null}

          {isSearching && filteredSections.length === 0 && apiSearchHits.length === 0 ? (
            <p className="help-empty">
              {t("nothingMatched")} <code>/guide</code> {t("nothingMatchedAfter")}
            </p>
          ) : null}
          </main>
        </div>
      </div>
      <HelpBackToTop />
    </div>
  );
}
