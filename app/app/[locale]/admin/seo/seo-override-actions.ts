/**
 * OSS stub: SEO override admin actions removed from public mirror
 * @proprietary
 */
"use server";

export type SeoAiField = "title" | "description" | "ogTitle" | "ogDescription";

export type SeoEditorPayload = {
  canonicalKey: string;
  locale: string;
  title: string;
  description: string;
  ogTitle: string;
  ogDescription: string;
  ogImageUrlInput: string;
  overrideActive: boolean;
  canonicalUrlInput: string;
  indexable: boolean;
  path: string;
  isCustomized: boolean;
};

export async function loadSeoEditorPayload(
  _canonicalKey: string,
  _locale: string
): Promise<SeoEditorPayload | null> {
  return null;
}

export async function savePageSeoOverrideAction(_params: unknown) {
  return { ok: false, error: "SEO admin not available in OSS mirror" };
}

export async function resetPageSeoOverrideAction(_canonicalKey: string, _locale: "en" | "fr") {
  return { ok: false, error: "SEO admin not available in OSS mirror" };
}
