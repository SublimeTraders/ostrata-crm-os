"use client";

import { ArrowLeft, Plus } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  createPilotRecordAction,
  getRelatedRecordsPanelAction,
} from "@/app/[locale]/dashboard/operations/actions";
import { PilotRecordCardItem } from "@/components/operations/pilot-record-card";
import { PilotSidePanelSkeleton } from "@/components/operations/pilot-side-panel-skeleton";
import { Button } from "@/components/ui/button";
import { formatObjectSingular } from "@/lib/operations/format-object-label";
import {
  filterPilotRecordListFields,
  getEffectiveSchemaPermissions,
} from "@/lib/operations/member-record-permissions";
import { buildRelatedRecordSeedValues } from "@/lib/operations/related-record-create";
import {
  serializeRecordForMeta,
  serializeSchemaFieldsForMeta,
} from "@/lib/operations/record-display";
import {
  invalidatePilotPanelCache,
  pilotPanelCacheKeys,
  readPilotPanelCache,
  writePilotPanelCache,
} from "@/lib/operations/pilot-side-panel-cache";
import type { PilotLookupCreateRequest } from "@/lib/operations/pilot-lookup-create";
import { scrollPilotWorkspaceToElement } from "@/lib/operations/pilot-thread-scroll";
import { CONTACTS_OBJECT_NAME } from "@/lib/workspace/contacts-schema";
import type { PilotEmailComposeMeta, PilotRecordCard, PilotRecordPermissions } from "@/lib/operations/types";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { cn } from "@/lib/utils";

export type RelatedRecordsPanelTarget = {
  parentSchemaId: string;
  parentRecordId: string;
  parentRecordName: string;
  childSchemaId: string;
  childSchemaName: string;
  fieldApiName: string;
  fieldLabel: string;
};

type Props = {
  target: RelatedRecordsPanelTarget;
  permissions: PilotRecordPermissions;
  schemas: CustomObjectSchemaListItem[];
  workspaceDefaultCurrency?: string;
  onClose: () => void;
  onOpenRecord: (childSchemaId: string, recordId: string) => void;
  onCreateLookupRecord?: (request: PilotLookupCreateRequest) => void;
  onQuoteItemsChanged?: (quoteRecordId: string) => void | Promise<void>;
  onWriteEmail?: (input: {
    contactId: string;
    contactName: string;
    instructions?: string;
    sourceRecord?: PilotEmailComposeMeta["sourceRecord"];
  }) => void;
  gmailConnected?: boolean;
};

export function PilotRelatedRecordsPanel({
  target,
  permissions,
  schemas,
  workspaceDefaultCurrency,
  onClose,
  onOpenRecord,
  onCreateLookupRecord,
  onQuoteItemsChanged,
  onWriteEmail,
  gmailConnected = false,
}: Props) {
  const cacheKey = pilotPanelCacheKeys.relatedPanel(
    target.parentSchemaId,
    target.parentRecordId,
    target.childSchemaId,
    target.fieldApiName,
  );
  const cachedRecords = readPilotPanelCache<PilotRecordCard[]>(cacheKey);
  const [records, setRecords] = useState<PilotRecordCard[]>(cachedRecords ?? []);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(!cachedRecords);
  const [error, setError] = useState<string | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createLoading, setCreateLoading] = useState(false);
  const [createCard, setCreateCard] = useState<PilotRecordCard | null>(null);
  const panelRef = useRef<HTMLElement | null>(null);

  const childSchema = schemas.find((schema) => schema.id === target.childSchemaId);
  const childPermissions = getEffectiveSchemaPermissions(permissions, target.childSchemaId);
  const canCreateChild = childPermissions.canCreate;
  const childSingular = formatObjectSingular(target.childSchemaName);
  const childFields = useMemo(() => {
    if (!childSchema) {
      return [];
    }
    return filterPilotRecordListFields(
      childSchema.id,
      childSchema.name,
      serializeSchemaFieldsForMeta(childSchema),
      permissions,
    );
  }, [childSchema, permissions]);

  const loadRecords = useCallback(async () => {
    const result = await getRelatedRecordsPanelAction({
      parentSchemaId: target.parentSchemaId,
      parentRecordId: target.parentRecordId,
      childSchemaId: target.childSchemaId,
      fieldApiName: target.fieldApiName,
    });

    if (!result.ok) {
      setError(result.error);
      return;
    }

    writePilotPanelCache(cacheKey, result.records);
    setRecords(result.records);
    setError(null);
  }, [
    cacheKey,
    target.parentSchemaId,
    target.parentRecordId,
    target.childSchemaId,
    target.fieldApiName,
  ]);

  useEffect(() => {
    let cancelled = false;
    const hasCache = Boolean(readPilotPanelCache<PilotRecordCard[]>(cacheKey));
    if (!hasCache) {
      queueMicrotask(() => {
        if (!cancelled) {
          setLoading(true);
          setError(null);
          setRecords([]);
        }
      });
    }

    queueMicrotask(() => {
      if (cancelled) return;
      void loadRecords().then(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    });

    return () => {
      cancelled = true;
    };
  }, [cacheKey, loadRecords]);

  const panelTargetKey = `${target.parentRecordId}\0${target.childSchemaId}\0${target.fieldApiName}`;
  const [prevPanelTargetKey, setPrevPanelTargetKey] = useState(panelTargetKey);
  if (prevPanelTargetKey !== panelTargetKey) {
    setPrevPanelTargetKey(panelTargetKey);
    if (createCard !== null) setCreateCard(null);
    if (createError !== null) setCreateError(null);
    if (createLoading) setCreateLoading(false);
    if (expandedId !== null) setExpandedId(null);
  }

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) {
      return;
    }

    const frame = requestAnimationFrame(() => {
      scrollPilotWorkspaceToElement(panel);
    });

    return () => cancelAnimationFrame(frame);
  }, [target.parentRecordId, target.childSchemaId, target.fieldApiName]);

  function handleRecordUpdated(updated: PilotRecordCard) {
    setRecords((prev) =>
      prev.map((record) => (record.id === updated.id ? { ...record, ...updated } : record)),
    );
    invalidatePilotPanelCache(cacheKey);
    void onQuoteItemsChanged?.(target.parentRecordId);
  }

  function handleRecordDeleted(recordId: string) {
    setRecords((prev) => prev.filter((record) => record.id !== recordId));
    setExpandedId((current) => (current === recordId ? null : current));
    invalidatePilotPanelCache(cacheKey);
    invalidatePilotPanelCache(
      pilotPanelCacheKeys.relations(target.parentSchemaId, target.parentRecordId),
    );
    void onQuoteItemsChanged?.(target.parentRecordId);
  }

  async function handleStartCreate() {
    if (!childSchema || !canCreateChild || createLoading || createCard) {
      return;
    }

    setCreateLoading(true);
    setCreateError(null);
    setExpandedId(null);

    const result = await createPilotRecordAction({
      schemaId: target.childSchemaId,
      values: buildRelatedRecordSeedValues(target),
    });

    setCreateLoading(false);

    if (!result.ok) {
      setCreateError(result.error);
      return;
    }

    const card = serializeRecordForMeta(
      childSchema,
      result.record,
      workspaceDefaultCurrency,
    );
    setCreateCard(card);
  }

  function handleCreateDiscarded() {
    setCreateCard(null);
    setCreateError(null);
    void loadRecords();
    invalidatePilotPanelCache(
      pilotPanelCacheKeys.relations(target.parentSchemaId, target.parentRecordId),
    );
  }

  async function handleCreateConfirmed(updated: PilotRecordCard) {
    setCreateCard(null);
    setCreateError(null);
    invalidatePilotPanelCache(cacheKey);
    invalidatePilotPanelCache(
      pilotPanelCacheKeys.relations(target.parentSchemaId, target.parentRecordId),
    );
    await loadRecords();

    setRecords((prev) => {
      if (prev.some((record) => record.id === updated.id)) {
        return prev.map((record) => (record.id === updated.id ? { ...record, ...updated } : record));
      }
      return [updated, ...prev];
    });
    setExpandedId(updated.id);
    await onQuoteItemsChanged?.(target.parentRecordId);
  }

  const showCreateForm = Boolean(createCard && childSchema);

  return (
    <aside
      ref={panelRef}
      className="pilot-related-panel"
      role="complementary"
      aria-label={`Related ${target.childSchemaName}`}
    >
      <div className="pilot-related-panel-header">
        <button
          type="button"
          className="pilot-related-panel-back"
          aria-label="Back to record"
          onClick={onClose}
        >
          <ArrowLeft className="size-4" strokeWidth={2} aria-hidden />
        </button>
        <div className="pilot-related-panel-heading">
          <p className="pilot-related-panel-eyebrow">{target.childSchemaName}</p>
          <h3 className="pilot-related-panel-title">{target.parentRecordName}</h3>
          <p className="pilot-related-panel-subtitle">
            Linked via {target.fieldLabel.toLowerCase()}
          </p>
        </div>
      </div>

      <div className="pilot-related-panel-body">
        {canCreateChild && !showCreateForm ? (
          <div className="pilot-related-panel-toolbar">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="pilot-related-panel-add-btn"
              disabled={createLoading || loading}
              onClick={() => void handleStartCreate()}
            >
              <Plus className="size-3.5" strokeWidth={2} aria-hidden />
              {createLoading ? `Adding ${childSingular}…` : `Add ${childSingular}`}
            </Button>
          </div>
        ) : null}

        {createError ? (
          <p className="pilot-related-panel-status pilot-related-panel-status--error">
            {createError}
          </p>
        ) : null}

        {showCreateForm && createCard && childSchema ? (
          <div className="pilot-related-panel-create">
            <p className="pilot-related-panel-create-label">New {childSingular}</p>
            <PilotRecordCardItem
              record={createCard}
              schemaId={target.childSchemaId}
              schemaName={target.childSchemaName}
              fields={childFields}
              workspaceDefaultCurrency={workspaceDefaultCurrency}
              liveSchema={childSchema}
              permissions={permissions}
              expanded
              embeddedInPanel
              onToggle={() => {}}
              onUpdated={() => {}}
              createReview
              onDiscard={handleCreateDiscarded}
              onCreateConfirmed={(updated) => void handleCreateConfirmed(updated)}
              schemas={schemas}
              onCreateLookupRecord={onCreateLookupRecord}
              onQuoteItemsChanged={() => onQuoteItemsChanged?.(target.parentRecordId)}
            />
          </div>
        ) : null}

        {!showCreateForm ? (
          loading ? (
            <PilotSidePanelSkeleton rows={5} />
          ) : error ? (
            <p className="pilot-related-panel-status pilot-related-panel-status--error">
              {error}
            </p>
          ) : records.length === 0 ? (
            <p className="pilot-related-panel-status">No related records yet.</p>
          ) : (
            <ul className="pilot-related-panel-record-list" role="list">
              {records.map((record, index) => (
                <li
                  key={record.id}
                  className={cn(
                    expandedId === record.id && "pilot-related-panel-record-list-item--expanded",
                  )}
                  style={{ animationDelay: `${index * 40}ms` }}
                >
                  <PilotRecordCardItem
                    record={record}
                    schemaId={target.childSchemaId}
                    schemaName={target.childSchemaName}
                    fields={childFields}
                    workspaceDefaultCurrency={workspaceDefaultCurrency}
                    liveSchema={childSchema}
                    permissions={permissions}
                    expanded={expandedId === record.id}
                    onToggle={() =>
                      setExpandedId((current) =>
                        current === record.id ? null : record.id,
                      )
                    }
                    onUpdated={handleRecordUpdated}
                    onDeleted={() => handleRecordDeleted(record.id)}
                    schemas={schemas}
                    onOpenLinkedRecord={onOpenRecord}
                    onCreateLookupRecord={onCreateLookupRecord}
                    onQuoteItemsChanged={() => onQuoteItemsChanged?.(target.parentRecordId)}
                    onWriteEmail={
                      target.childSchemaName === CONTACTS_OBJECT_NAME ? onWriteEmail : undefined
                    }
                    gmailConnected={gmailConnected}
                  />
                </li>
              ))}
            </ul>
          )
        ) : null}
      </div>
    </aside>
  );
}
