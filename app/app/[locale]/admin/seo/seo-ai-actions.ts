/**
 * OSS stub: SEO AI admin actions removed from public mirror
 * @proprietary
 */
"use server";

import type { SeoAiField } from "./seo-override-actions";

export async function improvePageSeoFieldWithAiAction(_params: {
  canonicalKey: string;
  locale: string;
  field: SeoAiField;
  title: string;
  description: string;
  ogTitle: string;
  ogDescription: string;
  ogImageUrl: string;
}) {
  return { ok: false, error: "SEO AI not available in OSS mirror" };
}
