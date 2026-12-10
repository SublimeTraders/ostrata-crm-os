import { headers } from "next/headers";
import { getLocale } from "next-intl/server";

import type { AppLocale } from "@/i18n/config";
import { getStaticLocalizedPath } from "@/lib/i18n/marketing-slugs";
import "@/app/api-docs.css";

import { ApiDocsPage } from "@/components/docs/api-docs-page";
import { resolvePageMetadata } from "@/lib/site/resolve-page-metadata";

export async function generateMetadata() {
  const locale = (await getLocale()) as AppLocale;
  return resolvePageMetadata(getStaticLocalizedPath("docsApi", locale), locale);
}

export default async function PublicApiDocsPage() {
  const headerStore = await headers();
  const host = headerStore.get("x-forwarded-host") ?? headerStore.get("host");
  const protocol = headerStore.get("x-forwarded-proto") ?? "https";
  const baseUrl = host ? `${protocol}://${host}` : "";

  return <ApiDocsPage baseUrl={baseUrl} />;
}
