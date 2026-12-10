"use client";

import { ArrowRight, ChevronDown, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import {
  createRecordNoteAction,
  deleteRecordNoteAction,
  listRecordNotesAction,
} from "@/app/[locale]/dashboard/operations/actions";
import { PilotSidePanelSkeleton } from "@/components/operations/pilot-side-panel-skeleton";
import { Button } from "@/components/ui/button";
import { formatRelativeTimeFromIso } from "@/lib/format/relative-time";
import { getEffectiveSchemaPermissions } from "@/lib/operations/member-record-permissions";
import {
  invalidatePilotPanelCache,
  pilotPanelCacheKeys,
  readPilotPanelCache,
  writePilotPanelCache,
} from "@/lib/operations/pilot-side-panel-cache";
import { scrollPilotWorkspaceToElement } from "@/lib/operations/pilot-thread-scroll";
import type { RecordNoteItem } from "@/lib/operations/record-notes";
import type { AppLocale } from "@/i18n/config";
import type { PilotRecordPermissions } from "@/lib/operations/types";
import { cn } from "@/lib/utils";

export type NotesPanelTarget = {
  schemaId: string;
  recordId: string;
  recordName: string;
};

type Props = {
  target: NotesPanelTarget;
  onClose: () => void;
  permissions?: PilotRecordPermissions;
  className?: string;
};

export function PilotNotesPanel({ target, onClose, permissions, className }: Props) {
  const panelRef = useRef<HTMLElement | null>(null);
  const t = useTranslations("operations.recordCard");
  const locale = useLocale() as AppLocale;
  const canUpdate = permissions
    ? getEffectiveSchemaPermissions(permissions, target.schemaId).canUpdate
    : true;

  const cacheKey = pilotPanelCacheKeys.notes(target.schemaId, target.recordId);
  const cached = readPilotPanelCache<RecordNoteItem[]>(cacheKey);
  const [notes, setNotes] = useState<RecordNoteItem[]>(cached ?? []);
  const [loading, setLoading] = useState(!cached);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const frame = requestAnimationFrame(() => scrollPilotWorkspaceToElement(panel));
    return () => cancelAnimationFrame(frame);
  }, [target.recordId, target.schemaId]);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setLoading(!readPilotPanelCache<RecordNoteItem[]>(cacheKey));
    });
    void listRecordNotesAction({
      schemaId: target.schemaId,
      recordId: target.recordId,
    }).then((result) => {
      if (cancelled) return;
      if (!result.ok) {
        setError(result.error);
        setLoading(false);
        return;
      }
      writePilotPanelCache(cacheKey, result.notes);
      setNotes(result.notes);
      setError(null);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [cacheKey, target.recordId, target.schemaId]);

  async function handleCreate() {
    if (!draft.trim() || saving) return;
    setSaving(true);
    const result = await createRecordNoteAction({
      schemaId: target.schemaId,
      recordId: target.recordId,
      body: draft,
    });
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    const next = [result.note, ...notes];
    setNotes(next);
    writePilotPanelCache(cacheKey, next);
    setDraft("");
    setError(null);
  }

  async function handleDelete(noteId: string) {
    setDeletingId(noteId);
    const result = await deleteRecordNoteAction({
      schemaId: target.schemaId,
      recordId: target.recordId,
      noteId,
    });
    setDeletingId(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    const next = notes.filter((note) => note.id !== noteId);
    setNotes(next);
    writePilotPanelCache(cacheKey, next);
    invalidatePilotPanelCache(cacheKey);
  }

  function toggleExpanded(id: string) {
    setExpandedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <aside
      ref={panelRef}
      className={cn("pilot-related-panel pilot-notes-panel", className)}
      role="complementary"
      aria-label={t("notes")}
    >
      <div className="pilot-related-panel-header">
        <button
          type="button"
          className="pilot-related-panel-back"
          onClick={onClose}
          aria-label={t("backToRecord")}
        >
          <ArrowRight className="size-4" strokeWidth={2} aria-hidden />
        </button>
        <div className="pilot-related-panel-heading">
          <p className="pilot-related-panel-eyebrow">{t("notes")}</p>
          <h3 className="pilot-related-panel-title">{target.recordName}</h3>
        </div>
      </div>

      <div className="pilot-related-panel-body">
        {canUpdate ? (
          <div className="pilot-notes-composer">
            <textarea
              className="pilot-notes-composer-input"
              rows={3}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder={t("notePlaceholder")}
              disabled={saving}
            />
            <Button
              type="button"
              size="sm"
              disabled={saving || !draft.trim()}
              onClick={() => void handleCreate()}
            >
              {saving ? t("savingNote") : t("addNote")}
            </Button>
          </div>
        ) : null}

        {loading ? (
          <PilotSidePanelSkeleton rows={4} />
        ) : error ? (
          <p className="pilot-related-panel-status pilot-related-panel-status--error">{error}</p>
        ) : notes.length === 0 ? (
          <p className="pilot-notes-empty">{t("noNotes")}</p>
        ) : (
          <ol className="pilot-notes-timeline">
            {notes.map((note) => {
              const expanded = expandedIds.has(note.id) || note.body === note.preview;
              const author = note.isSystem ? t("systemAuthor") : (note.createdByName ?? t("unknownAuthor"));
              return (
                <li key={note.id} className="pilot-notes-item">
                  <div className="pilot-notes-item-rail" aria-hidden />
                  <div className="pilot-notes-item-body">
                    <div className="pilot-notes-item-meta">
                      <time dateTime={note.createdAt}>
                        {formatRelativeTimeFromIso(note.createdAt, locale)}
                      </time>
                      <span>{author}</span>
                    </div>
                    <p className={cn("pilot-notes-item-text", !expanded && "pilot-notes-item-text--preview")}>
                      {expanded ? note.body : note.preview}
                    </p>
                    {note.body !== note.preview ? (
                      <button
                        type="button"
                        className="pilot-notes-item-expand"
                        onClick={() => toggleExpanded(note.id)}
                        aria-expanded={expanded}
                      >
                        {expanded ? t("collapseNote") : t("expandNote")}
                        <ChevronDown
                          className={cn("size-3.5", expanded && "rotate-180")}
                          strokeWidth={2}
                          aria-hidden
                        />
                      </button>
                    ) : null}
                    {canUpdate ? (
                      <button
                        type="button"
                        className="pilot-notes-item-delete"
                        disabled={deletingId === note.id}
                        onClick={() => void handleDelete(note.id)}
                      >
                        <Trash2 className="size-3.5" strokeWidth={1.75} aria-hidden />
                        {t("deleteNote")}
                      </button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </aside>
  );
}
