"use client";

import {
  getRecordAttachmentCountAction,
  getRelatedRecordRelationsAction,
  getRelatedRecordsPanelAction,
  listRecordAttachmentsAction,
} from "@/app/[locale]/dashboard/operations/actions";
import type { RelatedRecordRelationSummary } from "@/lib/operations/pilot-record-relations";
import type { RelatedRecordsPanelTarget } from "@/components/operations/pilot-related-records-panel";
import type { RecordAttachmentItem } from "@/lib/operations/record-attachments";
import type { PilotRecordCard } from "@/lib/operations/types";
import {
  pilotPanelCacheKeys,
  readPilotPanelCache,
  writePilotPanelCache,
} from "@/lib/operations/pilot-side-panel-cache";

const inflight = new Map<string, Promise<unknown>>();

function dedupe<T>(key: string, run: () => Promise<T>): Promise<T> {
  const existing = inflight.get(key);
  if (existing) {
    return existing as Promise<T>;
  }
  const promise = run().finally(() => {
    inflight.delete(key);
  });
  inflight.set(key, promise);
  return promise;
}

export function writeRecordAttachmentCaches(
  schemaId: string,
  recordId: string,
  attachments: RecordAttachmentItem[],
) {
  writePilotPanelCache(pilotPanelCacheKeys.attachments(schemaId, recordId), attachments);
  writePilotPanelCache(
    pilotPanelCacheKeys.attachmentCount(schemaId, recordId),
    attachments.length,
  );
}

/** Single deduped fetch for related-record summary (expand + related section). */
export function loadPilotRecordRelations(
  schemaId: string,
  recordId: string,
): Promise<RelatedRecordRelationSummary[]> {
  const key = pilotPanelCacheKeys.relations(schemaId, recordId);
  const cached = readPilotPanelCache<RelatedRecordRelationSummary[]>(key);
  if (cached) {
    return Promise.resolve(cached);
  }

  return dedupe(key, async () => {
    const result = await getRelatedRecordRelationsAction({ schemaId, recordId });
    const relations = result.ok ? result.relations : [];
    writePilotPanelCache(key, relations);
    return relations;
  });
}

export function prefetchPilotRecordRelations(schemaId: string, recordId: string) {
  void loadPilotRecordRelations(schemaId, recordId);
}

/** Lightweight count for the attachments button (hover/focus or after panel close). */
export function loadRecordAttachmentCount(schemaId: string, recordId: string): Promise<number> {
  const countKey = pilotPanelCacheKeys.attachmentCount(schemaId, recordId);
  const cachedCount = readPilotPanelCache<number>(countKey);
  if (cachedCount !== null) {
    return Promise.resolve(cachedCount);
  }

  const listKey = pilotPanelCacheKeys.attachments(schemaId, recordId);
  const cachedList = readPilotPanelCache<RecordAttachmentItem[]>(listKey);
  if (cachedList) {
    const count = cachedList.length;
    writePilotPanelCache(countKey, count);
    return Promise.resolve(count);
  }

  return dedupe(`attachment-count:${schemaId}:${recordId}`, async () => {
    const result = await getRecordAttachmentCountAction({ schemaId, recordId });
    const count = result.ok ? result.count : 0;
    writePilotPanelCache(countKey, count);
    return count;
  });
}

export function prefetchRecordAttachmentCount(schemaId: string, recordId: string) {
  void loadRecordAttachmentCount(schemaId, recordId);
}

export function prefetchRelatedRecordsPanel(target: RelatedRecordsPanelTarget) {
  const key = pilotPanelCacheKeys.relatedPanel(
    target.parentSchemaId,
    target.parentRecordId,
    target.childSchemaId,
    target.fieldApiName,
  );
  if (readPilotPanelCache<PilotRecordCard[]>(key)) {
    return;
  }

  void dedupe(key, async () => {
    const result = await getRelatedRecordsPanelAction({
      parentSchemaId: target.parentSchemaId,
      parentRecordId: target.parentRecordId,
      childSchemaId: target.childSchemaId,
      fieldApiName: target.fieldApiName,
    });
    if (result.ok) {
      writePilotPanelCache(key, result.records);
    }
    return result;
  });
}

/** Full attachment list for the side panel (not loaded on card expand). */
export function loadRecordAttachments(
  schemaId: string,
  recordId: string,
): Promise<RecordAttachmentItem[]> {
  const key = pilotPanelCacheKeys.attachments(schemaId, recordId);
  const cached = readPilotPanelCache<RecordAttachmentItem[]>(key);
  if (cached) {
    return Promise.resolve(cached);
  }

  return dedupe(key, async () => {
    const result = await listRecordAttachmentsAction({ schemaId, recordId });
    const attachments = result.ok ? result.attachments : [];
    writeRecordAttachmentCaches(schemaId, recordId, attachments);
    return attachments;
  });
}

export function prefetchRecordAttachments(schemaId: string, recordId: string) {
  void loadRecordAttachments(schemaId, recordId);
}

/** @deprecated Use prefetchPilotRecordRelations */
export const prefetchRelatedRecordRelations = prefetchPilotRecordRelations;
