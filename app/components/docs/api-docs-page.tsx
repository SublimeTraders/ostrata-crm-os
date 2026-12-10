"use client";

import Link from "next/link";
import { Search } from "lucide-react";
import { useLocale } from "next-intl";
import * as React from "react";

import type { AppLocale } from "@/i18n/config";
import { API_V1_BASE_PATH, substituteCatalogExampleUrl } from "@/lib/api/v1/catalog";
import {
  API_DOCS_PUBLIC_PATH,
  apiDocsVersionLabel,
  buildApiDocsNavForLocale,
  getApiDocsGuideSectionsForLocale,
  getApiDocsUiStrings,
  getDocumentedEndpointsForLocale,
  methodBadgeClass,
  type ApiDocsEndpointDoc,
  type ApiDocsGuideSection,
  type ApiDocsNavGroup,
  type ApiDocsUiStrings,
} from "@/lib/api/v1/docs-content";
import { getMcpDocsGuideSectionsForLocale } from "@/lib/mcp/docs-content-locale";
import { cn } from "@/lib/utils";

type ApiDocsPageProps = {
  baseUrl: string;
};

function normalizeQuery(value: string): string {
  return value.trim().toLowerCase();
}

function matchesQuery(keywords: string[], query: string): boolean {
  if (!query) return true;
  return keywords.some((keyword) => keyword.toLowerCase().includes(query));
}

function JsonBlock({ label, value }: { label: string; value: Record<string, unknown> }) {
  return (
    <div className="api-docs-code-block">
      <div className="api-docs-code-label">{label}</div>
      <pre>{JSON.stringify(value, null, 2)}</pre>
    </div>
  );
}

function GuideSectionBlock({ section }: { section: ApiDocsGuideSection }) {
  return (
    <section id={section.id} className="api-docs-section">
      <h2 className="api-docs-section-title">{section.title}</h2>
      {section.paragraphs.map((paragraph) => (
        <p key={paragraph}>{paragraph}</p>
      ))}
      {section.listItems ? (
        <ul className="api-docs-list">
          {section.listItems.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      ) : null}
      {section.image ? (
        <figure className="api-docs-figure">
          <img
            src={section.image.src}
            alt={section.image.alt}
            className="api-docs-image"
            loading="lazy"
          />
        </figure>
      ) : null}
      {section.codeBlocks?.map((block) => (
        <div key={block.label ?? block.code.slice(0, 24)} className="api-docs-code-block">
          {block.label ? <div className="api-docs-code-label">{block.label}</div> : null}
          <pre>{block.code}</pre>
        </div>
      ))}
    </section>
  );
}

function ParamsTable({
  title,
  rows,
  ui,
}: {
  title: string;
  rows: { name: string; description: string; required?: boolean }[];
  ui: ApiDocsUiStrings;
}) {
  return (
    <>
      <h3 className="mt-[length:var(--space-6)] text-[length:var(--text-sm)] font-semibold text-[var(--fg-1)]">
        {title}
      </h3>
      <table className="api-docs-table">
        <thead>
          <tr>
            <th>{ui.tableName}</th>
            <th>{ui.tableDescription}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.name}>
              <td>
                <code>{row.name}</code>
                {row.required ? (
                  <span className="ml-[length:var(--space-2)] text-[var(--fg-3)]">
                    {ui.required}
                  </span>
                ) : null}
              </td>
              <td>{row.description}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function EndpointSection({
  entry,
  baseUrl,
  ui,
}: {
  entry: ApiDocsEndpointDoc;
  baseUrl: string;
  ui: ApiDocsUiStrings;
}) {
  const displayPath = entry.path.replace("/api/v1", API_V1_BASE_PATH);

  return (
    <section id={entry.docId} className="api-docs-section">
      <div className="api-docs-endpoint-header">
        <span className={cn("api-docs-method", methodBadgeClass(entry.method))}>
          {entry.method}
        </span>
        <code className="api-docs-path">{displayPath}</code>
      </div>
      <p>{entry.description}</p>
      <div className="api-docs-meta">
        <span>
          {ui.permission}: {entry.permission}
        </span>
        <span>
          {ui.since} {entry.since}
        </span>
        {entry.deprecated ? <span>{ui.deprecated}</span> : null}
      </div>

      {entry.pathParams?.length ? (
        <ParamsTable title={ui.pathParameters} rows={entry.pathParams} ui={ui} />
      ) : null}
      {entry.queryParams?.length ? (
        <ParamsTable title={ui.queryParameters} rows={entry.queryParams} ui={ui} />
      ) : null}
      {entry.requestBodyExample ? (
        <JsonBlock label={ui.requestBodyExample} value={entry.requestBodyExample} />
      ) : null}
      {entry.responseBodyExample ? (
        <JsonBlock label={ui.responseExample} value={entry.responseBodyExample} />
      ) : null}
      {entry.exampleCurl ? (
        <div className="api-docs-code-block">
          <div className="api-docs-code-label">{ui.example}</div>
          <pre>{substituteCatalogExampleUrl(entry.exampleCurl, baseUrl)}</pre>
        </div>
      ) : null}
    </section>
  );
}

function filterNavGroups(groups: ApiDocsNavGroup[], query: string): ApiDocsNavGroup[] {
  return groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => matchesQuery(item.keywords, query)),
    }))
    .filter((group) => group.items.length > 0);
}

function HeroLeadSecondary({ locale }: { locale: AppLocale }) {
  if (locale === "fr") {
    return (
      <p className="api-docs-hero-lead mt-[length:var(--space-3)] text-[length:var(--text-sm)]">
        Les administrateurs de l&apos;espace de travail créent des clés dans{" "}
        <strong className="font-medium text-[var(--fg-2)]">Configuration → API</strong>. Vous
        n&apos;avez pas besoin de compte utilisateur pour consulter cette documentation.
      </p>
    );
  }

  return (
    <p className="api-docs-hero-lead mt-[length:var(--space-3)] text-[length:var(--text-sm)]">
      Workspace admins create keys in{" "}
      <strong className="font-medium text-[var(--fg-2)]">Setup → API</strong>. You do not need a
      user account to read this documentation.
    </p>
  );
}

function EndpointsIntro({ ui }: { ui: ApiDocsUiStrings }) {
  const [objectExampleBefore, objectExampleAfter] = ui.endpointsIntroAfter.split(":objectApiName");

  return (
    <p>
      {ui.endpointsIntroBefore} <code>{API_V1_BASE_PATH}</code>. {objectExampleBefore}
      <code>:objectApiName</code>
      {objectExampleAfter}
    </p>
  );
}

export function ApiDocsPage({ baseUrl }: ApiDocsPageProps) {
  const locale = useLocale() as AppLocale;
  const ui = React.useMemo(() => getApiDocsUiStrings(locale), [locale]);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [activeId, setActiveId] = React.useState<string>(() => {
    if (typeof window === "undefined") return "introduction";
    const hash = window.location.hash.replace(/^#/, "");
    return hash || "introduction";
  });

  const guideSections = React.useMemo(
    () => getApiDocsGuideSectionsForLocale(baseUrl, locale),
    [baseUrl, locale],
  );
  const mcpGuideSections = React.useMemo(
    () => getMcpDocsGuideSectionsForLocale(baseUrl, locale),
    [baseUrl, locale],
  );
  const endpoints = React.useMemo(() => getDocumentedEndpointsForLocale(locale), [locale]);
  const navGroups = React.useMemo(() => buildApiDocsNavForLocale(locale), [locale]);
  const normalizedQuery = normalizeQuery(searchQuery);
  const filteredNav = React.useMemo(
    () => filterNavGroups(navGroups, normalizedQuery),
    [navGroups, normalizedQuery],
  );

  const apiBase = `${baseUrl.replace(/\/$/, "")}${API_V1_BASE_PATH}`;
  const mcpEndpoint = `${baseUrl.replace(/\/$/, "")}/api/mcp`;

  React.useEffect(() => {
    const ids = [
      ...guideSections.map((section) => section.id),
      ...mcpGuideSections.map((section) => section.id),
      ...endpoints.map((entry) => entry.docId),
    ];

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]?.target?.id) {
          setActiveId(visible[0].target.id);
        }
      },
      { rootMargin: "-20% 0px -55% 0px", threshold: [0, 0.25, 0.5, 1] },
    );

    for (const id of ids) {
      const element = document.getElementById(id);
      if (element) {
        observer.observe(element);
      }
    }

    return () => observer.disconnect();
  }, [guideSections, mcpGuideSections, endpoints]);

  React.useEffect(() => {
    const hash = window.location.hash.replace(/^#/, "");
    if (!hash) return;
    const element = document.getElementById(hash);
    if (element) {
      element.scrollIntoView({ behavior: "smooth", block: "start" });
      setActiveId(hash);
    }
  }, []);

  const filteredEndpoints = React.useMemo(() => {
    if (!normalizedQuery) return endpoints;
    return endpoints.filter((entry) =>
      matchesQuery(
        [entry.method, entry.path, entry.summary, entry.permission, entry.description],
        normalizedQuery,
      ),
    );
  }, [endpoints, normalizedQuery]);

  const filteredGuide = React.useMemo(() => {
    if (!normalizedQuery) return guideSections;
    return guideSections.filter((section) => matchesQuery(section.keywords, normalizedQuery));
  }, [guideSections, normalizedQuery]);

  const filteredMcpGuide = React.useMemo(() => {
    if (!normalizedQuery) return mcpGuideSections;
    return mcpGuideSections.filter((section) => matchesQuery(section.keywords, normalizedQuery));
  }, [mcpGuideSections, normalizedQuery]);

  return (
    <div className="api-docs-layout">
      <aside className="api-docs-sidebar" aria-label={ui.sidebarAriaLabel}>
        <div className="api-docs-sidebar-header">
          <Link href={API_DOCS_PUBLIC_PATH} className="api-docs-sidebar-title">
            {ui.sidebarTitle}
          </Link>
          <p className="api-docs-sidebar-version">{apiDocsVersionLabel()}</p>
        </div>

        <div className="api-docs-search">
          <label htmlFor="api-docs-search" className="sr-only">
            {ui.searchLabel}
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-[length:var(--space-3)] top-1/2 size-3.5 -translate-y-1/2 text-[var(--fg-3)]"
              strokeWidth={1.5}
              aria-hidden
            />
            <input
              id="api-docs-search"
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder={ui.searchPlaceholder}
              className="api-docs-search-input pl-8"
              autoComplete="off"
            />
          </div>
        </div>

        <nav>
          {filteredNav.length === 0 ? (
            <p className="api-docs-empty-nav">{ui.emptyNav}</p>
          ) : (
            filteredNav.map((group) => (
              <div key={group.title} className="api-docs-nav-group">
                <p className="api-docs-nav-group-title">{group.title}</p>
                <div className="api-docs-nav-list">
                  {group.items.map((item) => (
                    <a
                      key={item.id}
                      href={`#${item.id}`}
                      className={cn(
                        "api-docs-nav-link",
                        activeId === item.id && "api-docs-nav-link--active",
                      )}
                      onClick={() => setActiveId(item.id)}
                    >
                      {item.label}
                    </a>
                  ))}
                </div>
              </div>
            ))
          )}
        </nav>
      </aside>

      <div className="api-docs-main">
        <div className="api-docs-main-inner">
          <header className="api-docs-hero">
            <p className="api-docs-hero-eyebrow">{ui.heroEyebrow}</p>
            <h1 className="api-docs-hero-title">{ui.heroTitle}</h1>
            <p className="api-docs-hero-lead">
              {ui.heroLead}{" "}
              <code className="font-mono text-[length:var(--text-sm)] text-[var(--fg-1)]">
                {apiBase}
              </code>
            </p>
            <p className="api-docs-hero-lead mt-[length:var(--space-2)]">
              {ui.mcpHeroLead}{" "}
              <code className="font-mono text-[length:var(--text-sm)] text-[var(--fg-1)]">
                {mcpEndpoint}
              </code>
            </p>
            <HeroLeadSecondary locale={locale} />
          </header>

          {filteredGuide.map((section) => (
            <GuideSectionBlock key={section.id} section={section} />
          ))}

          {filteredMcpGuide.map((section) => (
            <GuideSectionBlock key={section.id} section={section} />
          ))}

          <section id="endpoints" className="api-docs-section">
            <h2 className="api-docs-section-title">{ui.endpointsTitle}</h2>
            <EndpointsIntro ui={ui} />
          </section>

          {filteredEndpoints.map((entry) => (
            <EndpointSection key={entry.docId} entry={entry} baseUrl={baseUrl} ui={ui} />
          ))}
        </div>
      </div>
    </div>
  );
}
