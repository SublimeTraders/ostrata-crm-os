// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-nocheck -- OSS stub: SEO manager references removed action exports and incomplete stub types
"use client";

import { Search, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";

import {
  loadSeoEditorPayload,
  resetPageSeoOverrideAction,
  savePageSeoOverrideAction,
  type SeoAiField,
  type SeoEditorPayload,
} from "@/app/[locale]/admin/seo/seo-override-actions";
import { ADMIN_TABLE_FRAME } from "@/components/admin/admin-table-styles";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { AppLocale } from "@/i18n/config";
import { localeLabels, locales } from "@/i18n/config";
import type { EffectivePageSeo } from "@/lib/site/resolve-page-metadata";
import type { SitePageType } from "@/lib/site/site-page-registry";
import { cn } from "@/lib/utils";

export type PlatformSeoRow = {
  canonicalKey: string;
  label: string;
  type: SitePageType;
  enPath: string;
  frPath: string;
  enEffective: EffectivePageSeo;
  frEffective: EffectivePageSeo;
};

type PlatformSeoManagerProps = {
  rows: PlatformSeoRow[];
};

function SeoFieldHeader({
  htmlFor,
  label,
  onImprove,
  improving,
  disabled,
}: {
  htmlFor: string;
  label: string;
  onImprove: () => void;
  improving: boolean;
  disabled: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-[length:var(--space-2)]">
      <Label htmlFor={htmlFor}>{label}</Label>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-7 w-7 shrink-0 text-[var(--fg-3)] hover:text-[var(--accent)]"
        aria-label={`Improve ${label} with AI`}
        title={`Improve ${label} with AI`}
        disabled={disabled}
        onClick={onImprove}
      >
        <Sparkles className={cn("h-3.5 w-3.5", improving && "animate-pulse text-[var(--accent)]")} />
      </Button>
    </div>
  );
}

function StatusBadge({ customized }: { customized: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex rounded-[length:var(--radius-xs)] px-[length:var(--space-2)] py-[length:var(--space-1)] text-[length:var(--text-2xs)] font-semibold uppercase tracking-wide",
        customized
          ? "bg-[color-mix(in_oklch,var(--accent)_14%,transparent)] text-[var(--accent)]"
          : "bg-[var(--surface-2)] text-[var(--fg-3)]",
      )}
    >
      {customized ? "Custom" : "Default"}
    </span>
  );
}

export function PlatformSeoManager({ rows }: PlatformSeoManagerProps) {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = React.useState("");
  const [selectedKey, setSelectedKey] = React.useState<string | null>(null);
  const [editorLocale, setEditorLocale] = React.useState<AppLocale>("en");
  const [editor, setEditor] = React.useState<SeoEditorPayload | null>(null);
  const [loadingEditor, setLoadingEditor] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [improvingField, setImprovingField] = React.useState<SeoAiField | null>(null);
  const [message, setMessage] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const aiBusy = improvingField !== null;

  const filteredRows = React.useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return rows;

    return rows.filter((row) => {
      const haystack = [
        row.label,
        row.canonicalKey,
        row.type,
        row.enPath,
        row.frPath,
        row.enEffective.title,
        row.frEffective.title,
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(query);
    });
  }, [rows, searchQuery]);

  async function loadEditor(canonicalKey: string, locale: AppLocale) {
    setLoadingEditor(true);
    setMessage(null);
    setError(null);
    try {
      const payload = await loadSeoEditorPayload(canonicalKey, locale);
      setEditor(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load SEO editor.");
      setEditor(null);
    } finally {
      setLoadingEditor(false);
    }
  }

  async function openEditor(canonicalKey: string, locale: AppLocale = "en") {
    setSelectedKey(canonicalKey);
    setEditorLocale(locale);
    await loadEditor(canonicalKey, locale);
  }

  function closeEditor() {
    setSelectedKey(null);
    setEditor(null);
    setMessage(null);
    setError(null);
    setImprovingField(null);
  }

  async function switchEditorLocale(locale: AppLocale) {
    if (!selectedKey || locale === editorLocale) return;
    setEditorLocale(locale);
    await loadEditor(selectedKey, locale);
  }

  async function handleSave() {
    if (!editor) return;
    setSaving(true);
    setError(null);
    setMessage(null);
    const result = await savePageSeoOverrideAction({
      canonicalKey: editor.canonicalKey,
      locale: editor.locale,
      title: editor.title,
      description: editor.description,
      ogTitle: editor.ogTitle,
      ogDescription: editor.ogDescription,
      ogImageUrl: editor.ogImageUrlInput,
      canonicalUrl: editor.canonicalUrlInput,
      indexable: editor.indexable,
    });
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setMessage("Saved. Public metadata will update on the next request.");
    setEditor((prev) => (prev ? { ...prev, isCustomized: true } : prev));
    router.refresh();
  }

  async function handleReset() {
    if (!editor) return;
    setSaving(true);
    setError(null);
    setMessage(null);
    const result = await resetPageSeoOverrideAction(editor.canonicalKey, editor.locale);
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    await loadEditor(editor.canonicalKey, editor.locale);
    setMessage("Reset to registry defaults.");
    router.refresh();
  }

  async function handleImproveField(field: SeoAiField) {
    if (!editor) return;
    setImprovingField(field);
    setError(null);
    setMessage(null);
    const { improvePageSeoFieldWithAiAction } = await import(
      "@/app/[locale]/admin/seo/seo-ai-actions"
    );
    const result = await improvePageSeoFieldWithAiAction({
      canonicalKey: editor.canonicalKey,
      locale: editor.locale,
      field,
      title: editor.title,
      description: editor.description,
      ogTitle: editor.ogTitle,
      ogDescription: editor.ogDescription,
      ogImageUrl: editor.ogImageUrlInput,
    });
    setImprovingField(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }

    setEditor((prev) => {
      if (!prev) return prev;
      switch (field) {
        case "title":
          return { ...prev, title: result.value };
        case "description":
          return { ...prev, description: result.value };
        case "ogTitle":
          return { ...prev, ogTitle: result.value };
        case "ogDescription":
          return { ...prev, ogDescription: result.value };
        case "ogImageUrl":
          return { ...prev, ogImageUrlInput: result.value };
        default:
          return prev;
      }
    });
    setMessage("AI suggestion applied. Review and save when ready.");
  }

  return (
    <>
      <div className="mb-[length:var(--space-4)] flex flex-col gap-[length:var(--space-3)] sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full max-w-xl">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--fg-4)]"
            aria-hidden
          />
          <Input
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Search page name, path, or type…"
            className="h-9 bg-[var(--surface-2)] pl-9"
            aria-label="Search SEO pages"
          />
        </div>
        <p className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
          {searchQuery.trim()
            ? `${filteredRows.length} of ${rows.length} pages`
            : `${rows.length} pages`}
        </p>
      </div>

      <Table className={cn(ADMIN_TABLE_FRAME)}>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Page</TableHead>
            <TableHead className="w-[100px]">Type</TableHead>
            <TableHead className="w-[90px]">EN</TableHead>
            <TableHead className="w-[90px]">FR</TableHead>
            <TableHead className="w-[100px] text-right">Edit</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {filteredRows.length === 0 ? (
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={5} className="py-10 text-center text-[var(--fg-3)]">
                No pages match your search.
              </TableCell>
            </TableRow>
          ) : (
            filteredRows.map((row) => (
              <TableRow key={row.canonicalKey}>
                <TableCell>
                  <p className="text-[var(--fg-1)]">{row.label}</p>
                  <p className="font-mono text-[length:var(--text-2xs)] text-[var(--fg-3)]">
                    {row.enPath}
                  </p>
                  {row.frPath !== row.enPath ? (
                    <p className="font-mono text-[length:var(--text-2xs)] text-[var(--fg-4)]">
                      {row.frPath}
                    </p>
                  ) : null}
                </TableCell>
                <TableCell className="text-[length:var(--text-xs)] uppercase tracking-wide text-[var(--fg-3)]">
                  {row.type}
                </TableCell>
                <TableCell>
                  <StatusBadge customized={row.enEffective.isCustomized} />
                </TableCell>
                <TableCell>
                  <StatusBadge customized={row.frEffective.isCustomized} />
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void openEditor(row.canonicalKey, "en")}
                  >
                    Edit
                  </Button>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>

      {selectedKey ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[color-mix(in_oklch,var(--surface-0)_40%,transparent)] p-[length:var(--space-4)] sm:items-center"
          role="presentation"
          onClick={closeEditor}
        >
          <div
            className="max-h-[min(92svh,720px)] w-full max-w-2xl overflow-y-auto rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-6)] shadow-lg"
            role="dialog"
            aria-labelledby="seo-editor-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-[length:var(--space-4)]">
              <div>
                <p className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
                  Site SEO
                </p>
                <h2
                  id="seo-editor-title"
                  className="mt-[length:var(--space-2)] text-[length:var(--text-sm)] font-medium text-[var(--fg-1)]"
                >
                  {rows.find((r) => r.canonicalKey === selectedKey)?.label ?? selectedKey}
                </h2>
                {editor ? (
                  <p className="mt-1 font-mono text-[length:var(--text-2xs)] text-[var(--fg-3)]">
                    {editor.path}
                  </p>
                ) : null}
              </div>
              <Button type="button" variant="ghost" size="sm" onClick={closeEditor}>
                Close
              </Button>
            </div>

            <div className="mt-[length:var(--space-4)] flex items-center gap-2">
              <Label htmlFor="seo-locale" className="sr-only">
                Language
              </Label>
              <select
                id="seo-locale"
                className="rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-0)] px-3 py-1.5 text-[length:var(--text-sm)]"
                value={editorLocale}
                onChange={(e) => void switchEditorLocale(e.target.value as AppLocale)}
                disabled={loadingEditor || saving}
              >
                {locales.map((locale) => (
                  <option key={locale} value={locale}>
                    {localeLabels[locale]}
                  </option>
                ))}
              </select>
            </div>

            {loadingEditor || !editor ? (
              <p className="mt-[length:var(--space-6)] text-[length:var(--text-sm)] text-[var(--fg-3)]">
                Loading…
              </p>
            ) : (
              <form
                className="mt-[length:var(--space-6)] space-y-[length:var(--space-5)]"
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSave();
                }}
              >
                <div className="space-y-[length:var(--space-2)]">
                  <SeoFieldHeader
                    htmlFor="seo-title"
                    label="Title"
                    improving={improvingField === "title"}
                    disabled={saving || aiBusy}
                    onImprove={() => void handleImproveField("title")}
                  />
                  <Input
                    id="seo-title"
                    value={editor.title}
                    onChange={(e) => setEditor({ ...editor, title: e.target.value })}
                  />
                </div>

                <div className="space-y-[length:var(--space-2)]">
                  <SeoFieldHeader
                    htmlFor="seo-description"
                    label="Description"
                    improving={improvingField === "description"}
                    disabled={saving || aiBusy}
                    onImprove={() => void handleImproveField("description")}
                  />
                  <textarea
                    id="seo-description"
                    className="min-h-[88px] w-full rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-0)] px-[length:var(--space-3)] py-[length:var(--space-2)] text-[length:var(--text-sm)] text-[var(--fg-1)] outline-none focus:border-[var(--accent)]"
                    value={editor.description}
                    onChange={(e) => setEditor({ ...editor, description: e.target.value })}
                  />
                </div>

                <div className="grid gap-[length:var(--space-4)] sm:grid-cols-2">
                  <div className="space-y-[length:var(--space-2)]">
                    <SeoFieldHeader
                      htmlFor="seo-og-title"
                      label="OG title"
                      improving={improvingField === "ogTitle"}
                      disabled={saving || aiBusy}
                      onImprove={() => void handleImproveField("ogTitle")}
                    />
                    <Input
                      id="seo-og-title"
                      value={editor.ogTitle}
                      onChange={(e) => setEditor({ ...editor, ogTitle: e.target.value })}
                    />
                  </div>
                  <div className="space-y-[length:var(--space-2)]">
                    <Label htmlFor="seo-canonical">Canonical URL</Label>
                    <Input
                      id="seo-canonical"
                      value={editor.canonicalUrlInput}
                      onChange={(e) =>
                        setEditor({ ...editor, canonicalUrlInput: e.target.value })
                      }
                    />
                  </div>
                </div>

                <div className="space-y-[length:var(--space-2)]">
                  <SeoFieldHeader
                    htmlFor="seo-og-description"
                    label="OG description"
                    improving={improvingField === "ogDescription"}
                    disabled={saving || aiBusy}
                    onImprove={() => void handleImproveField("ogDescription")}
                  />
                  <textarea
                    id="seo-og-description"
                    className="min-h-[72px] w-full rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-0)] px-[length:var(--space-3)] py-[length:var(--space-2)] text-[length:var(--text-sm)] text-[var(--fg-1)] outline-none focus:border-[var(--accent)]"
                    value={editor.ogDescription}
                    onChange={(e) => setEditor({ ...editor, ogDescription: e.target.value })}
                  />
                </div>

                <div className="space-y-[length:var(--space-2)]">
                  <SeoFieldHeader
                    htmlFor="seo-og-image"
                    label="OG image URL"
                    improving={improvingField === "ogImageUrl"}
                    disabled={saving || aiBusy}
                    onImprove={() => void handleImproveField("ogImageUrl")}
                  />
                  <Input
                    id="seo-og-image"
                    value={editor.ogImageUrlInput}
                    onChange={(e) => setEditor({ ...editor, ogImageUrlInput: e.target.value })}
                    placeholder="https://…"
                  />
                </div>

                <div className="flex items-center justify-between rounded-[length:var(--radius-sm)] border border-[var(--border-1)] px-[length:var(--space-4)] py-[length:var(--space-3)]">
                  <div>
                    <p className="text-[length:var(--text-sm)] font-medium text-[var(--fg-1)]">
                      Allow indexing
                    </p>
                    <p className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
                      When off, crawlers receive noindex for this path.
                    </p>
                  </div>
                  <Switch
                    checked={editor.indexable}
                    onCheckedChange={(checked) => setEditor({ ...editor, indexable: checked })}
                  />
                </div>

                {error ? (
                  <p className="text-[length:var(--text-sm)] text-[var(--danger)]">{error}</p>
                ) : null}
                {message ? (
                  <p className="text-[length:var(--text-sm)] text-[var(--fg-2)]">{message}</p>
                ) : null}

                <div className="flex flex-wrap gap-[length:var(--space-3)]">
                  <Button type="submit" disabled={saving || aiBusy}>
                    {saving ? "Saving…" : "Save"}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={saving || aiBusy || !editor.isCustomized}
                    onClick={() => void handleReset()}
                  >
                    Reset to defaults
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>
      ) : null}
    </>
  );
}
