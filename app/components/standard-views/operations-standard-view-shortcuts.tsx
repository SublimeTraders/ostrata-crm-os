"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition, type MutableRefObject } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ChevronDown, ExternalLink, X } from "lucide-react";

import {
  listOperationsStandardViewShortcutsAction,
  loadStandardViewWorkspaceAction,
  type StandardViewDetailPayload,
} from "@/app/[locale]/dashboard/views/standard-actions";
import { StandardViewIcon } from "@/components/standard-views/standard-view-icon";
import { StandardViewWorkspace } from "@/components/standard-views/standard-view-workspace";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/config";
import { catchPilotTransportError } from "@/lib/operations/server-action-errors";
import {
  buildLookupRecordHref,
  resolveOperationsRecordOpen,
} from "@/lib/standard-views/record-deep-link";
import {
  STANDARD_VIEWS_OPS_INLINE,
  type StandardViewOpsShortcut,
} from "@/lib/standard-views/types";
import type { PilotRecordListItem } from "@/lib/workspace/pilot-records";

export type OpenOpsViewRecord = (schemaId: string, recordId: string) => Promise<boolean>;

export function OperationsStandardViewShortcuts({
  openRecordApiRef,
}: {
  openRecordApiRef?: MutableRefObject<OpenOpsViewRecord | null>;
} = {}) {
  const t = useTranslations("views.standard");
  const locale = useLocale() as AppLocale;
  const [shortcuts, setShortcuts] = useState<StandardViewOpsShortcut[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeViewId, setActiveViewId] = useState<string | null>(null);
  const [pendingRecordId, setPendingRecordId] = useState<string | null>(null);
  const [detail, setDetail] = useState<StandardViewDetailPayload | null>(null);
  const [records, setRecords] = useState<PilotRecordListItem[]>([]);
  const [totalMatched, setTotalMatched] = useState(0);
  const [truncated, setTruncated] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const shortcutsRef = useRef(shortcuts);
  shortcutsRef.current = shortcuts;
  const shortcutsLoadRef = useRef<Promise<StandardViewOpsShortcut[]> | null>(null);

  const loadShortcuts = useCallback(async () => {
    if (shortcutsLoadRef.current) {
      return shortcutsLoadRef.current;
    }
    const request = catchPilotTransportError(
      listOperationsStandardViewShortcutsAction().then((result) => {
        const list = result.ok ? result.shortcuts : [];
        setShortcuts(list);
        return list;
      }),
      "[ops-shortcuts] list",
    ).then((list) => list ?? shortcutsRef.current);
    shortcutsLoadRef.current = request;
    return request;
  }, []);

  useEffect(() => {
    let cancelled = false;
    void loadShortcuts().then((list) => {
      if (!cancelled) setShortcuts(list);
    });
    return () => {
      cancelled = true;
    };
  }, [loadShortcuts]);

  const viewIdBySchemaId = useMemo(() => {
    const map = new Map<string, string>();
    for (const shortcut of shortcuts) {
      if (shortcut.schemaId) {
        map.set(shortcut.schemaId, shortcut.viewId);
      }
    }
    if (detail) {
      map.set(detail.view.schemaId, detail.view.id);
    }
    return map;
  }, [detail, shortcuts]);

  const openView = useCallback((viewId: string, recordId?: string | null) => {
    setMenuOpen(false);
    setActiveViewId(viewId);
    setPendingRecordId(recordId ?? null);
    startTransition(async () => {
      const result = await loadStandardViewWorkspaceAction({ viewId });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setError(null);
      setDetail(result.detail);
      setRecords(result.records);
      setTotalMatched(result.totalMatched);
      setTruncated(result.truncated);
    });
  }, []);

  useEffect(() => {
    if (!openRecordApiRef) {
      return;
    }
    openRecordApiRef.current = async (schemaId, recordId) => {
      const list = await loadShortcuts();
      const map = new Map(list.map((item) => [item.schemaId, item.viewId]));
      if (detail) {
        map.set(detail.view.schemaId, detail.view.id);
      }
      const resolved = resolveOperationsRecordOpen({
        schemaId,
        viewIdBySchemaId: map,
      });
      if (resolved.kind !== "standard-view") {
        return false;
      }
      openView(resolved.viewId, recordId);
      return true;
    };
    return () => {
      openRecordApiRef.current = null;
    };
  }, [detail, loadShortcuts, openRecordApiRef, openView]);

  if (shortcuts.length === 0) return null;

  const inline = shortcuts.slice(0, STANDARD_VIEWS_OPS_INLINE);
  const overflow = shortcuts.slice(STANDARD_VIEWS_OPS_INLINE);

  return (
    <>
      <div className="flex items-center gap-1">
        {inline.map((item) => (
          <button
            key={item.viewId}
            type="button"
            title={item.title}
            className="flex size-8 items-center justify-center rounded-[var(--radius-md)] hover:bg-[var(--surface-2)]"
            style={{ color: item.color }}
            onClick={() => openView(item.viewId)}
          >
            <StandardViewIcon name={item.icon} className="size-4" />
            <span className="sr-only">{item.title}</span>
          </button>
        ))}
        {overflow.length > 0 ? (
          <div className="relative">
            <button
              type="button"
              className="flex size-8 items-center justify-center rounded-[var(--radius-md)] hover:bg-[var(--surface-2)]"
              onClick={() => setMenuOpen((v) => !v)}
              aria-expanded={menuOpen}
              aria-label={t("moreShortcuts")}
            >
              <ChevronDown className="size-4 text-[var(--fg-3)]" />
            </button>
            {menuOpen ? (
              <ul className="absolute right-0 z-30 mt-1 min-w-[12rem] rounded-[var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] py-1 shadow-lg">
                {overflow.map((item) => (
                  <li key={item.viewId}>
                    <button
                      type="button"
                      className="flex w-full min-w-0 items-center gap-2 px-3 py-2 text-left text-[length:var(--text-sm)] hover:bg-[var(--surface-2)]"
                      title={item.title}
                      onClick={() => openView(item.viewId)}
                    >
                      <StandardViewIcon
                        name={item.icon}
                        className="size-4 shrink-0"
                        style={{ color: item.color }}
                      />
                      <span className="min-w-0 truncate">{item.title}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </div>

      {activeViewId ? (
        <div className="fixed inset-x-0 bottom-0 top-[var(--site-nav-height)] z-50 flex items-center justify-center bg-black/50 p-4 sm:p-6">
          <div
            className="flex h-[min(84svh,calc(100svh-var(--site-nav-height)-3rem))] w-[min(86vw,72rem)] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border-1)] bg-[var(--surface-1)] shadow-2xl"
            role="dialog"
            aria-modal="true"
          >
            <header className="flex min-w-0 items-center justify-between gap-2 border-b border-[var(--border-1)] px-4 py-2">
              <p
                className="min-w-0 flex-1 truncate text-[length:var(--text-sm)] font-medium text-[var(--fg-1)]"
                title={detail?.view.title ?? t("loading")}
              >
                {detail?.view.title ?? t("loading")}
              </p>
              <div className="flex shrink-0 items-center gap-2">
                <Button type="button" size="sm" variant="outline" asChild>
                  <Link
                    href={{
                      pathname: "/dashboard/views/standard/[viewId]",
                      params: { viewId: activeViewId },
                      query: pendingRecordId ? { record: pendingRecordId } : undefined,
                    }}
                  >
                    <ExternalLink className="mr-1 size-3.5" />
                    {t("openFullPage")}
                  </Link>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setActiveViewId(null);
                    setDetail(null);
                    setPendingRecordId(null);
                  }}
                  aria-label={t("closePanel")}
                >
                  <X className="size-4" />
                </Button>
              </div>
            </header>
            <div className="min-h-0 flex-1 p-4">
              {error ? (
                <p className="text-[var(--danger)]" role="alert">
                  {error}
                </p>
              ) : null}
              {pending && !detail ? (
                <p className="text-[var(--fg-3)]">{t("loading")}</p>
              ) : null}
              {detail ? (
                <StandardViewWorkspace
                  key={`${detail.view.id}:${pendingRecordId ?? ""}`}
                  detail={detail}
                  initialRecords={records}
                  initialTotalMatched={totalMatched}
                  initialTruncated={truncated}
                  skipInitialRecordsFetch
                  compact
                  viewIdBySchemaId={viewIdBySchemaId}
                  initialOpenRecordId={pendingRecordId}
                  onOpenLinkedRecord={(targetSchemaId, targetRecordId) => {
                    const resolved = resolveOperationsRecordOpen({
                      schemaId: targetSchemaId,
                      viewIdBySchemaId,
                    });
                    if (resolved.kind === "standard-view") {
                      openView(resolved.viewId, targetRecordId);
                      return;
                    }
                    window.location.assign(
                      buildLookupRecordHref({
                        locale,
                        schemaId: targetSchemaId,
                        recordId: targetRecordId,
                        viewIdBySchemaId,
                      }),
                    );
                  }}
                />
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
