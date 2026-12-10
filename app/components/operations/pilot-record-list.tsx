"use client";

import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";

import { PilotRecordCardItem } from "@/components/operations/pilot-record-card";
import {
  PilotRelatedRecordsPanel,
  type RelatedRecordsPanelTarget,
} from "@/components/operations/pilot-related-records-panel";
import { PilotRecordAttachmentsPanel } from "@/components/operations/pilot-record-attachments-panel";
import { PilotNotesPanel } from "@/components/operations/pilot-notes-panel";
import { refreshQuoteTotalAction } from "@/app/[locale]/dashboard/operations/actions";
import {
  prefetchPilotRecordRelations,
} from "@/lib/operations/pilot-side-panel-prefetch";
import { formatObjectPlural } from "@/lib/operations/format-object-label";
import type { AppLocale } from "@/i18n/config";
import { buildRecordShareUrl } from "@/lib/standard-views/record-deep-link";
import { cn } from "@/lib/utils";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { PilotLookupCreateRequest } from "@/lib/operations/pilot-lookup-create";
import type {
  PilotEmailComposeMeta,
  PilotRecordCard,
  PilotRecordListEntry,
  PilotRecordListMeta,
  PilotRecordPermissions,
} from "@/lib/operations/types";

const INITIAL_VISIBLE = 4;

type Props = {
  meta: PilotRecordListMeta;
  permissions: PilotRecordPermissions;
  workspaceDefaultCurrency?: string;
  liveSchema?: CustomObjectSchemaListItem | null;
  /** Open a record expanded on first render (e.g. right after /create). */
  initialExpandedId?: string | null;
  /** Record id in post-/create review (shows Cancel). */
  createReviewRecordId?: string | null;
  onCreateDiscarded?: () => void;
  onCreateConfirmed?: (updated: PilotRecordCard) => void;
  onRecordUpdated?: (updated: PilotRecordCard) => void;
  onRecordDeleted?: (recordId: string, schemaId: string) => void;
  schemas?: CustomObjectSchemaListItem[];
  onOpenLinkedRecord?: (targetSchemaId: string, recordId: string) => void;
  onCreateLookupRecord?: (request: PilotLookupCreateRequest) => void;
  onWriteEmail?: (input: {
    contactId: string;
    contactName: string;
    instructions?: string;
    sourceRecord?: PilotEmailComposeMeta["sourceRecord"];
  }) => void;
  onWriteEmailFromCase?: (input: {
    caseSchemaId: string;
    caseRecordId: string;
    caseName: string;
    sourceRecord: NonNullable<PilotEmailComposeMeta["sourceRecord"]>;
  }) => void;
  gmailConnected?: boolean;
  aiConfigured?: boolean;
  onRegenerateAiField?: (input: {
    schemaId: string;
    recordId: string;
    fieldApiName: string;
  }) => Promise<
    | { ok: true; record: PilotRecordCard }
    | { ok: false; error: string; record?: PilotRecordCard }
  >;
  hasRecordAiUpdated?: (recordId: string) => boolean;
  onMarkRecordAiUpdated?: (recordId: string) => void;
  onClearRecordAiUpdated?: (recordId: string) => void;
  viewIdBySchemaId?: ReadonlyMap<string, string>;
};

export function PilotRecordList({
  meta,
  permissions,
  workspaceDefaultCurrency,
  liveSchema,
  initialExpandedId = null,
  createReviewRecordId = null,
  onCreateDiscarded,
  onCreateConfirmed,
  onRecordUpdated,
  onRecordDeleted,
  schemas = [],
  onOpenLinkedRecord,
  onCreateLookupRecord,
  onWriteEmail,
  onWriteEmailFromCase,
  gmailConnected = false,
  aiConfigured = true,
  onRegenerateAiField,
  hasRecordAiUpdated,
  onMarkRecordAiUpdated,
  onClearRecordAiUpdated,
  viewIdBySchemaId,
}: Props) {
  const locale = useLocale() as AppLocale;
  const t = useTranslations("operations.recordList");
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE);
  const [expandedId, setExpandedId] = useState<string | null>(initialExpandedId);
  const [relatedPanel, setRelatedPanel] = useState<RelatedRecordsPanelTarget | null>(null);
  const [attachmentsPanel, setAttachmentsPanel] = useState<{
    schemaId: string;
    recordId: string;
    recordName: string;
  } | null>(null);
  const [notesPanel, setNotesPanel] = useState<{
    schemaId: string;
    recordId: string;
    recordName: string;
  } | null>(null);
  const [attachmentsRefreshByRecord, setAttachmentsRefreshByRecord] = useState<
    Record<string, number>
  >({});
  const [records, setRecords] = useState<PilotRecordListEntry[]>(meta.records);
  const [shareOrigin, setShareOrigin] = useState<string | null>(null);

  useEffect(() => {
    setShareOrigin(window.location.origin);
  }, []);

  const visibleRecords = records.slice(0, visibleCount);
  const hiddenCount = records.length - visibleCount;

  const listSyncKey = meta.multiSchema
    ? `multi:${meta.records.map((r) => `${r.schemaId}:${r.id}:${r.updatedAt ?? ""}:${r.name}`).join("|")}`
    : `${meta.schemaId}:${meta.records.map((r) => `${r.id}:${r.updatedAt ?? ""}:${r.name}`).join("|")}`;

  const [prevListSyncKey, setPrevListSyncKey] = useState(listSyncKey);
  if (listSyncKey !== prevListSyncKey) {
    setPrevListSyncKey(listSyncKey);
    setRecords(meta.records);
  }

  const [prevInitialExpandedId, setPrevInitialExpandedId] = useState(initialExpandedId);
  if (initialExpandedId && initialExpandedId !== prevInitialExpandedId) {
    setPrevInitialExpandedId(initialExpandedId);
    if (expandedId !== initialExpandedId) setExpandedId(initialExpandedId);
  }

  useEffect(() => {
    if (!expandedId) {
      return;
    }
    const record = records.find((entry) => entry.id === expandedId);
    if (!record) {
      return;
    }
    const schemaId = record.schemaId || meta.schemaId;
    if (!schemaId) {
      return;
    }

    prefetchPilotRecordRelations(schemaId, expandedId);
  }, [expandedId, records, meta.schemaId]);

  const handleUpdated = useCallback(
    (updated: PilotRecordCard) => {
      setRecords((prev) =>
        prev.map((record) =>
          record.id === updated.id
            ? {
                ...record,
                ...updated,
                schemaId: record.schemaId,
                schemaName: record.schemaName,
              }
            : record,
        ),
      );
      onRecordUpdated?.(updated);
    },
    [onRecordUpdated],
  );

  const refreshParentQuoteTotal = useCallback(async (quoteRecordId: string) => {
    const result = await refreshQuoteTotalAction({ quoteRecordId });
    if (!result.ok) {
      return;
    }
    setRecords((prev) =>
      prev.map((record) =>
        record.id === result.record.id
          ? {
              ...record,
              ...result.record,
              schemaId: record.schemaId,
              schemaName: record.schemaName,
            }
          : record,
      ),
    );
    onRecordUpdated?.(result.record);
  }, [onRecordUpdated]);

  function handleDeleted(recordId: string, schemaId: string) {
    setRecords((prev) => prev.filter((record) => record.id !== recordId));
    setExpandedId((current) => (current === recordId ? null : current));
    setRelatedPanel((current) =>
      current?.parentRecordId === recordId ? null : current,
    );
    setAttachmentsPanel((current) =>
      current?.recordId === recordId ? null : current,
    );
    setNotesPanel((current) => (current?.recordId === recordId ? null : current));
    onRecordDeleted?.(recordId, schemaId);
  }

  function toggleExpanded(recordId: string) {
    setExpandedId((current) => {
      const next = current === recordId ? null : recordId;
      if (next === recordId) {
        onClearRecordAiUpdated?.(recordId);
      }
      if (next !== recordId) {
        setRelatedPanel(null);
        setAttachmentsPanel(null);
        setNotesPanel(null);
      }
      return next;
    });
  }

  if (records.length === 0) {
    if (meta.records.length === 0) {
      return null;
    }
    return (
      <p className="mt-[length:var(--space-3)] text-[length:var(--text-sm)] text-[var(--fg-3)]">
        Record deleted.
      </p>
    );
  }

  return (
    <div className="pilot-record-list" role="list" aria-live="off">
      {visibleRecords.map((record, index) => {
        const cardSchemaId = record.schemaId || meta.schemaId;
        const cardSchemaName = record.schemaName || meta.schemaName;
        const cardFields =
          meta.fieldsBySchemaId?.[cardSchemaId] ?? meta.fields;
        const cardLiveSchema =
          schemas.find((schema) => schema.id === cardSchemaId) ?? liveSchema;

        const showRelatedPanel =
          relatedPanel != null &&
          relatedPanel.parentRecordId === record.id &&
          expandedId === record.id;
        const showAttachmentsPanel =
          attachmentsPanel != null &&
          attachmentsPanel.recordId === record.id &&
          expandedId === record.id;
        const showNotesPanel =
          notesPanel != null &&
          notesPanel.recordId === record.id &&
          expandedId === record.id;

        return (
          <div
            key={`${cardSchemaId}:${record.id}`}
            className={cn(
              "pilot-record-detail-host",
              (showRelatedPanel || showAttachmentsPanel) &&
                "pilot-record-detail-host--open",
              showNotesPanel && "pilot-record-detail-host--notes",
            )}
            data-pilot-record-id={record.id}
            data-pilot-schema-id={cardSchemaId}
            style={{ transitionDelay: `${index * 40}ms` }}
          >
            {showNotesPanel && notesPanel ? (
              <PilotNotesPanel
                target={notesPanel}
                permissions={permissions}
                onClose={() => setNotesPanel(null)}
              />
            ) : null}
            <div className="pilot-record-detail-host-main">
              <PilotRecordCardItem
                record={record}
                schemaId={cardSchemaId}
                schemaName={cardSchemaName}
                fields={cardFields}
                workspaceDefaultCurrency={workspaceDefaultCurrency}
                liveSchema={cardLiveSchema}
                permissions={permissions}
                expanded={expandedId === record.id}
                onToggle={() => toggleExpanded(record.id)}
                onUpdated={handleUpdated}
                showObjectType={meta.multiSchema}
                createReview={createReviewRecordId === record.id}
                onDiscard={createReviewRecordId === record.id ? onCreateDiscarded : undefined}
                onCreateConfirmed={
                  createReviewRecordId === record.id ? onCreateConfirmed : undefined
                }
                onDeleted={() => handleDeleted(record.id, cardSchemaId)}
                schemas={schemas}
                onOpenLinkedRecord={onOpenLinkedRecord}
                onCreateLookupRecord={onCreateLookupRecord}
                onQuoteItemsChanged={
                  cardSchemaName === "Quote Items"
                    ? (quoteRecordId) => refreshParentQuoteTotal(quoteRecordId)
                    : undefined
                }
                relatedPanel={relatedPanel}
                onOpenRelatedPanel={(next) => {
                  setNotesPanel(null);
                  setAttachmentsPanel(null);
                  setRelatedPanel(next);
                }}
                attachmentsSidePanelOpen={showAttachmentsPanel}
                attachmentsRefreshToken={attachmentsRefreshByRecord[record.id] ?? 0}
                notesPanelOpen={showNotesPanel}
                onOpenNotesPanel={(next) => {
                  setRelatedPanel(null);
                  setAttachmentsPanel(null);
                  setNotesPanel(next);
                }}
                hideAttachmentsToggle
                onOpenAttachmentsPanel={(next) => {
                  setNotesPanel(null);
                  setRelatedPanel(null);
                  setAttachmentsPanel(next);
                }}
                onWriteEmail={onWriteEmail}
                onWriteEmailFromCase={onWriteEmailFromCase}
                gmailConnected={gmailConnected}
                aiConfigured={aiConfigured}
                onRegenerateAiField={onRegenerateAiField}
                hasAiFieldUpdate={hasRecordAiUpdated?.(record.id) ?? false}
                onMarkAiFieldUpdated={() => onMarkRecordAiUpdated?.(record.id)}
                onClearAiFieldUpdated={() => onClearRecordAiUpdated?.(record.id)}
                recordShareUrl={
                  shareOrigin && viewIdBySchemaId
                    ? buildRecordShareUrl({
                        origin: shareOrigin,
                        locale,
                        schemaId: cardSchemaId,
                        recordId: record.id,
                        viewIdBySchemaId,
                      })
                    : undefined
                }
              />
            </div>
            {showRelatedPanel && relatedPanel ? (
              <PilotRelatedRecordsPanel
                target={relatedPanel}
                permissions={permissions}
                schemas={schemas}
                workspaceDefaultCurrency={workspaceDefaultCurrency}
                onClose={() => setRelatedPanel(null)}
                onOpenRecord={(targetSchemaId, targetRecordId) => {
                  setRelatedPanel(null);
                  onOpenLinkedRecord?.(targetSchemaId, targetRecordId);
                }}
                onCreateLookupRecord={onCreateLookupRecord}
                onQuoteItemsChanged={() => refreshParentQuoteTotal(relatedPanel.parentRecordId)}
                onWriteEmail={onWriteEmail}
                gmailConnected={gmailConnected}
              />
            ) : null}
            {showAttachmentsPanel && attachmentsPanel ? (
              <PilotRecordAttachmentsPanel
                target={attachmentsPanel}
                permissions={permissions}
                onClose={() => {
                  const closedRecordId = attachmentsPanel.recordId;
                  setAttachmentsPanel(null);
                  setAttachmentsRefreshByRecord((prev) => ({
                    ...prev,
                    [closedRecordId]: (prev[closedRecordId] ?? 0) + 1,
                  }));
                }}
              />
            ) : null}
          </div>
        );
      })}

      {hiddenCount > 0 ? (
        <button
          type="button"
          className="pilot-record-see-more"
          onClick={() => setVisibleCount(records.length)}
        >
          {meta.multiSchema
            ? t("seeMoreResults", { count: hiddenCount })
            : t("seeMore", {
                count: hiddenCount,
                object: formatObjectPlural(meta.schemaName, locale),
              })}
        </button>
      ) : null}

      {meta.hasMore && hiddenCount === 0 ? (
        <p className="pilot-record-list-footnote">
          {t("footnote", { count: records.length })}
        </p>
      ) : null}
    </div>
  );
}
