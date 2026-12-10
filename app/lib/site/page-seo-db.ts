import type { AppLocale } from "@/i18n/config";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import {
  getLocalizedRegistryPath,
  inferSeoOverrideIdentity,
} from "@/lib/site/site-page-locale";

import type { PageSeoOverrideRow } from "@/lib/site/resolve-page-metadata";

function isMissingLocaleSchemaError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const record = error as { code?: string; message?: string; details?: string };
  const text = `${record.message ?? ""} ${record.details ?? ""}`.toLowerCase();
  return (
    record.code === "42703" ||
    record.code === "PGRST204" ||
    text.includes("canonical_key") ||
    text.includes("locale") ||
    text.includes("column")
  );
}

function normalizeRow(
  row: Record<string, unknown>,
  canonicalKey: string,
  locale: AppLocale,
  path: string,
): PageSeoOverrideRow {
  return {
    path: String(row.path ?? path),
    canonical_key: (row.canonical_key as string | null) ?? canonicalKey,
    locale: (row.locale as string) ?? locale,
    title: (row.title as string | null) ?? null,
    description: (row.description as string | null) ?? null,
    og_title: (row.og_title as string | null) ?? null,
    og_description: (row.og_description as string | null) ?? null,
    og_image_url: (row.og_image_url as string | null) ?? null,
    canonical_url: (row.canonical_url as string | null) ?? null,
    indexable: (row.indexable as boolean | null) ?? null,
    updated_at: String(row.updated_at ?? new Date().toISOString()),
    updated_by: (row.updated_by as string | null) ?? null,
  };
}

export async function fetchPageSeoOverride(
  canonicalKey: string,
  locale: AppLocale,
): Promise<PageSeoOverrideRow | null> {
  const path = getLocalizedRegistryPath(canonicalKey, locale);
  const service = createServiceRoleClient();

  const modern = await service
    .from("page_seo_overrides")
    .select("*")
    .eq("canonical_key", canonicalKey)
    .eq("locale", locale)
    .maybeSingle();

  if (!modern.error && modern.data) {
    return normalizeRow(modern.data as Record<string, unknown>, canonicalKey, locale, path);
  }

  if (modern.error && !isMissingLocaleSchemaError(modern.error)) {
    return null;
  }

  const legacyPath = getLocalizedRegistryPath(canonicalKey, locale);
  const legacy = await service
    .from("page_seo_overrides")
    .select("*")
    .eq("path", legacyPath)
    .maybeSingle();

  if (legacy.error || !legacy.data) {
    return null;
  }

  return normalizeRow(legacy.data as Record<string, unknown>, canonicalKey, locale, legacyPath);
}

export async function fetchAllPageSeoOverrides(): Promise<PageSeoOverrideRow[]> {
  const service = createServiceRoleClient();
  const { data, error } = await service.from("page_seo_overrides").select("*");
  if (error || !data) return [];

  return data.map((row) => {
    const record = row as Record<string, unknown>;
    const path = String(record.path ?? "/");
    const inferred = inferSeoOverrideIdentity(path);
    const locale = (record.locale as AppLocale | undefined) ?? inferred.locale;
    const canonicalKey =
      (record.canonical_key as string | undefined) ?? inferred.canonicalKey;
    return normalizeRow(record, canonicalKey, locale, path);
  });
}

export type PageSeoUpsertInput = {
  canonicalKey: string;
  locale: AppLocale;
  path: string;
  title: string | null;
  description: string | null;
  ogTitle: string | null;
  ogDescription: string | null;
  ogImageUrl: string | null;
  canonicalUrl: string | null;
  indexable: boolean;
  updatedBy: string | null;
};

export async function upsertPageSeoOverride(
  input: PageSeoUpsertInput,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const service = createServiceRoleClient();
  const payload = {
    canonical_key: input.canonicalKey,
    locale: input.locale,
    path: input.path,
    title: input.title,
    description: input.description,
    og_title: input.ogTitle,
    og_description: input.ogDescription,
    og_image_url: input.ogImageUrl,
    canonical_url: input.canonicalUrl,
    indexable: input.indexable,
    updated_by: input.updatedBy,
    updated_at: new Date().toISOString(),
  };

  const modern = await service
    .from("page_seo_overrides")
    .upsert(payload, { onConflict: "canonical_key,locale" });

  if (!modern.error) {
    return { ok: true };
  }

  if (!isMissingLocaleSchemaError(modern.error)) {
    return { ok: false, error: modern.error.message };
  }

  const legacy = await service.from("page_seo_overrides").upsert(
    {
      path: input.path,
      title: input.title,
      description: input.description,
      og_title: input.ogTitle,
      og_description: input.ogDescription,
      og_image_url: input.ogImageUrl,
      canonical_url: input.canonicalUrl,
      indexable: input.indexable,
      updated_by: input.updatedBy,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "path" },
  );

  if (legacy.error) {
    return { ok: false, error: legacy.error.message };
  }

  return { ok: true };
}

export async function deletePageSeoOverride(
  canonicalKey: string,
  locale: AppLocale,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const service = createServiceRoleClient();
  const path = getLocalizedRegistryPath(canonicalKey, locale);

  const modern = await service
    .from("page_seo_overrides")
    .delete()
    .eq("canonical_key", canonicalKey)
    .eq("locale", locale);

  if (!modern.error) {
    return { ok: true };
  }

  if (!isMissingLocaleSchemaError(modern.error)) {
    return { ok: false, error: modern.error.message };
  }

  const legacy = await service.from("page_seo_overrides").delete().eq("path", path);
  if (legacy.error) {
    return { ok: false, error: legacy.error.message };
  }

  return { ok: true };
}
