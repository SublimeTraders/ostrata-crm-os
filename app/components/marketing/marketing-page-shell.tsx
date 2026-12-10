"use client";

import type { CSSProperties } from "react";
import { useLocale, useTranslations } from "next-intl";

import { MarketingHero } from "@/components/marketing/marketing-hero";
import { MarketingJsonLd } from "@/components/marketing/marketing-json-ld";
import { MarketingPageFooter } from "@/components/marketing/marketing-page-footer";
import { MarketingSectionIcon } from "@/components/marketing/marketing-section-icon";
import { useInViewOnce } from "@/hooks/use-in-view-once";
import type { AppLocale } from "@/i18n/config";
import { localizeMarketingHref } from "@/lib/i18n/nav-hrefs";
import type { MarketingPageContent, MarketingPageSection } from "@/lib/site/pages/types";
import { cn } from "@/lib/utils";

type MarketingPageShellProps = {
  page: MarketingPageContent;
  path: string;
  signupEnabled?: boolean;
};

function MarketingMetricsBand({
  metrics,
  ariaLabel,
}: {
  metrics: NonNullable<MarketingPageContent["metrics"]>;
  ariaLabel: string;
}) {
  const { ref, inView } = useInViewOnce<HTMLElement>();

  return (
    <section
      ref={ref}
      className={cn("marketing-metrics", inView && "marketing-metrics--inview")}
      aria-label={ariaLabel}
    >
      <div className="wrap marketing-metrics-inner">
        {metrics.map((metric, index) => (
          <div
            className="marketing-metric"
            key={metric.label}
            style={{ "--mkt-metric-i": index } as CSSProperties}
          >
            <p className="marketing-metric-value">{metric.value}</p>
            <p className="marketing-metric-label">{metric.label}</p>
            {metric.hint ? <p className="marketing-metric-hint">{metric.hint}</p> : null}
          </div>
        ))}
      </div>
    </section>
  );
}

function MarketingProofRow({
  highlights,
  ariaLabel,
}: {
  highlights: NonNullable<MarketingPageContent["highlights"]>;
  ariaLabel: string;
}) {
  const { ref, inView } = useInViewOnce<HTMLUListElement>();

  return (
    <ul
      ref={ref}
      className={cn("marketing-proof-row", inView && "marketing-proof-row--inview")}
      aria-label={ariaLabel}
    >
      {highlights.map((item, index) => (
        <li
          className="marketing-proof-item"
          key={item.title}
          style={{ "--mkt-proof-i": index } as CSSProperties}
        >
          <span className="marketing-proof-dot" aria-hidden="true" />
          <div>
            <p className="marketing-proof-title">{item.title}</p>
            <p className="marketing-proof-desc">{item.description}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

function MarketingStoryRow({
  section,
  index,
}: {
  section: MarketingPageSection;
  index: number;
}) {
  const { ref, inView } = useInViewOnce<HTMLElement>();

  return (
    <section
      ref={ref}
      className={cn(
        "marketing-story-row",
        section.image && "marketing-story-row--with-media",
        inView && "marketing-story-row--inview",
      )}
      data-section-index={index}
      style={{ "--mkt-row-i": index } as CSSProperties}
    >
      <div className="marketing-story-row-icon" aria-hidden="true">
        {section.icon ? (
          <MarketingSectionIcon
            id={section.icon}
            className="marketing-story-svg"
            active={inView}
          />
        ) : (
          <span className="marketing-story-index">{String(index + 1).padStart(2, "0")}</span>
        )}
      </div>
      <div className="marketing-story-row-copy">
        {section.subtitle ? (
          <p className="marketing-story-row-eyebrow">{section.subtitle}</p>
        ) : null}
        <h3 className="marketing-story-row-title">{section.title}</h3>
        <p className="marketing-story-row-body">{section.body}</p>
        {section.bullets && section.bullets.length > 0 ? (
          <ul className="marketing-story-row-points">
            {section.bullets.map((item, bulletIndex) => (
              <li
                key={item}
                style={{ "--mkt-bullet-i": bulletIndex } as CSSProperties}
              >
                {item}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {section.image ? (
        <figure className="marketing-story-figure">
          <img
            src={section.image.src}
            alt={section.image.alt}
            className="marketing-story-screenshot"
            loading="lazy"
          />
        </figure>
      ) : null}
    </section>
  );
}

export function MarketingPageShell({
  page,
  path,
  signupEnabled = false,
}: MarketingPageShellProps) {
  const locale = useLocale() as AppLocale;
  const t = useTranslations("marketing.shell");
  const { ref: storyHeadRef, inView: storyHeadInView } = useInViewOnce<HTMLElement>();

  return (
    <article className="marketing-page">
      <MarketingJsonLd page={page} path={path} />
      <MarketingHero page={page} signupEnabled={signupEnabled} />

      {page.metrics && page.metrics.length > 0 ? (
        <MarketingMetricsBand metrics={page.metrics} ariaLabel={t("outcomes")} />
      ) : null}

      <div className="marketing-body">
        <div className="wrap">
          {(page.storyTitle || page.intro?.length) ? (
            <header
              ref={storyHeadRef}
              className={cn(
                "marketing-story-head",
                storyHeadInView && "marketing-story-head--inview",
              )}
            >
              {page.storyTitle ? (
                <h2 className="marketing-story-title">{page.storyTitle}</h2>
              ) : null}
              {page.storySubtitle ? (
                <p className="marketing-story-subtitle">{page.storySubtitle}</p>
              ) : null}
              {page.intro && page.intro.length > 0 ? (
                <div className="marketing-intro">
                  {page.intro.map((paragraph, introIndex) => (
                    <p
                      className="marketing-intro-p"
                      key={paragraph.slice(0, 48)}
                      style={{ "--mkt-intro-i": introIndex } as CSSProperties}
                    >
                      {paragraph}
                    </p>
                  ))}
                </div>
              ) : null}
            </header>
          ) : null}

          {page.highlights && page.highlights.length > 0 ? (
            <MarketingProofRow highlights={page.highlights} ariaLabel={t("keyPoints")} />
          ) : null}

          <div className="marketing-page-sections">
            {page.sections.map((section, index) => (
              <MarketingStoryRow section={section} index={index} key={section.title} />
            ))}
          </div>

          {page.faqs && page.faqs.length > 0 ? (
            <section className="marketing-faqs" aria-labelledby="marketing-faq-heading">
              <div className="marketing-faqs-head">
                <p className="marketing-section-label" id="marketing-faq-heading">
                  {t("questions")}
                </p>
                <p className="marketing-faqs-lead">{t("questionsLead")}</p>
              </div>
              <dl className="marketing-faq-list">
                {page.faqs.map((faq) => (
                  <div className="marketing-faq-item" key={faq.question}>
                    <dt className="marketing-faq-q">{faq.question}</dt>
                    <dd className="marketing-faq-a">{faq.answer}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ) : null}

          {page.relatedLinks && page.relatedLinks.length > 0 ? (
            <nav className="marketing-related" aria-label={t("relatedPages")}>
              <p className="marketing-section-label">{t("related")}</p>
              <ul className="marketing-related-list">
                {page.relatedLinks.map((link) => (
                  <li key={link.href}>
                    <a href={localizeMarketingHref(link.href, locale)}>{link.label}</a>
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}

          <MarketingPageFooter signupEnabled={signupEnabled} />
        </div>
      </div>
    </article>
  );
}
