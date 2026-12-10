import type { AppLocale } from "@/i18n/config";
import type { StaticPageKey } from "@/lib/i18n/marketing-slugs";
import { getStaticLocalizedPath } from "@/lib/i18n/marketing-slugs";
import { absoluteUrl } from "@/lib/site/site-origin";

export type GuideFaqJsonLdItem = {
  question: string;
  answer: string;
};

type GuidePillarJsonLdProps = {
  pageKey: StaticPageKey;
  locale: AppLocale;
  faqs: GuideFaqJsonLdItem[];
  headline: string;
  description: string;
  softwareDescription: string;
  priceAmount: string;
  priceCurrency: string;
  datePublished: string;
  dateModified: string;
};

export function GuidePillarJsonLd({
  pageKey,
  locale,
  faqs,
  headline,
  description,
  softwareDescription,
  priceAmount,
  priceCurrency,
  datePublished,
  dateModified,
}: GuidePillarJsonLdProps) {
  const pagePath = getStaticLocalizedPath(pageKey, locale);
  const pageUrl = absoluteUrl(pagePath);
  const homeUrl = absoluteUrl(locale === "fr" ? "/fr" : "/");
  const pricingUrl = absoluteUrl(getStaticLocalizedPath("pricing", locale));

  const organization = {
    "@type": "Organization",
    name: "OSTRATA",
    legalName: "Example Operator",
    url: absoluteUrl("/"),
    logo: absoluteUrl("/icon-512.png"),
    address: {
      "@type": "PostalAddress",
      addressCountry: "FR",
      addressLocality: "Paris",
    },
  };

  const graph = [
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: "OSTRATA",
          item: homeUrl,
        },
        {
          "@type": "ListItem",
          position: 2,
          name: headline,
          item: pageUrl,
        },
      ],
    },
    {
      "@type": "Article",
      headline,
      description,
      inLanguage: locale === "fr" ? "fr-FR" : "en",
      datePublished,
      dateModified,
      mainEntityOfPage: {
        "@type": "WebPage",
        "@id": pageUrl,
      },
      author: organization,
      publisher: organization,
    },
    {
      "@type": "FAQPage",
      mainEntity: faqs.map((faq) => ({
        "@type": "Question",
        name: faq.question,
        acceptedAnswer: {
          "@type": "Answer",
          text: faq.answer,
        },
      })),
    },
    {
      "@type": "SoftwareApplication",
      name: "OSTRATA",
      applicationCategory: "BusinessApplication",
      applicationSubCategory: "CRM",
      operatingSystem: "Web",
      description: softwareDescription,
      url: absoluteUrl("/"),
      inLanguage: locale === "fr" ? "fr-FR" : "en",
      provider: organization,
      offers: {
        "@type": "Offer",
        price: priceAmount,
        priceCurrency: priceCurrency.toUpperCase(),
        url: pricingUrl,
        availability: "https://schema.org/InStock",
      },
    },
  ];

  const payload = {
    "@context": "https://schema.org",
    "@graph": graph,
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(payload) }}
    />
  );
}
