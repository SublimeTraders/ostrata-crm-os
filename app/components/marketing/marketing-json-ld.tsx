import type { MarketingPageContent } from "@/lib/site/pages/types";
import { absoluteUrl } from "@/lib/site/site-origin";

type MarketingJsonLdProps = {
  page: MarketingPageContent;
  path: string;
};

export function MarketingJsonLd({ page, path }: MarketingJsonLdProps) {
  const url = absoluteUrl(path);

  const webPage = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: page.headline,
    description: page.lede,
    url,
  };

  const software = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "OSTRATA",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    description:
      "AI-piloted headless CRM with custom schemas, Operations chat, and Live Views.",
    url: absoluteUrl("/"),
  };

  const faqPage =
    page.faqs && page.faqs.length > 0
      ? {
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: page.faqs.map((faq) => ({
            "@type": "Question",
            name: faq.question,
            acceptedAnswer: {
              "@type": "Answer",
              text: faq.answer,
            },
          })),
        }
      : null;

  const graphs = [webPage, software, ...(faqPage ? [faqPage] : [])];

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(graphs) }}
    />
  );
}
