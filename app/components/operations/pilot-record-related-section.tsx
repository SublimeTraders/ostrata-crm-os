"use client";

import { ChevronDown, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";

import type { RelatedRecordsPanelTarget } from "@/components/operations/pilot-related-records-panel";
import type { RelatedRecordRelationSummary } from "@/lib/operations/pilot-record-relations";
import {
  pilotPanelCacheKeys,
  readPilotPanelCache,
} from "@/lib/operations/pilot-side-panel-cache";
import {
  loadPilotRecordRelations,
  prefetchRelatedRecordsPanel,
} from "@/lib/operations/pilot-side-panel-prefetch";
import { cn } from "@/lib/utils";

type Props = {
  schemaId: string;
  recordId: string;
  recordName: string;
  activePanel: RelatedRecordsPanelTarget | null;
  onOpenPanel: (target: RelatedRecordsPanelTarget | null) => void;
  /** Increment to reload relation counts after a record refresh. */
  refreshToken?: number;
  /** Keep section visible when there are no reverse lookups (modify panel). */
  showWhenEmpty?: boolean;
};

export function PilotRecordRelatedSection({
  schemaId,
  recordId,
  recordName,
  activePanel,
  onOpenPanel,
  refreshToken = 0,
  showWhenEmpty = false,
}: Props) {
  const t = useTranslations("operations.recordCard");
  const relationsCacheKey = pilotPanelCacheKeys.relations(schemaId, recordId);
  const cachedRelations = readPilotPanelCache<RelatedRecordRelationSummary[]>(relationsCacheKey);
  const [relations, setRelations] = useState<RelatedRecordRelationSummary[]>(cachedRelations ?? []);
  const [loading, setLoading] = useState(!cachedRelations);
  const [sectionExpanded, setSectionExpanded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const hasCache = Boolean(readPilotPanelCache<RelatedRecordRelationSummary[]>(relationsCacheKey));
    if (!hasCache && relations.length === 0) {
      queueMicrotask(() => {
        if (!cancelled) setLoading(true);
      });
    }

    void loadPilotRecordRelations(schemaId, recordId).then((next) => {
      if (cancelled) {
        return;
      }
      setLoading(false);
      setRelations(next);
    });

    return () => {
      cancelled = true;
    };
  }, [relationsCacheKey, schemaId, recordId, refreshToken, relations.length]);

  const totalCount = useMemo(
    () => relations.reduce((sum, relation) => sum + relation.count, 0),
    [relations],
  );

  if (loading) {
    return (
      <div className="pilot-record-related-section pilot-record-related-section--loading">
        <button
          type="button"
          className="pilot-record-collapsible-section-toggle pilot-record-related-toggle"
          disabled
          aria-busy="true"
          aria-label={t("relatedLoading", { name: recordName })}
        >
          <span className="pilot-record-related-toggle-label">
            {t("relatedRecords")}
            <span className="pilot-record-related-summary">…</span>
          </span>
          <ChevronDown className="pilot-record-more-caret" strokeWidth={2} aria-hidden />
        </button>
      </div>
    );
  }

  if (relations.length === 0 && !showWhenEmpty) {
    return null;
  }

  return (
    <div className="pilot-record-related-section">
      <button
        type="button"
        className="pilot-record-collapsible-section-toggle pilot-record-related-toggle"
        aria-expanded={sectionExpanded}
        onClick={() => setSectionExpanded((open) => !open)}
      >
        <span className="pilot-record-related-toggle-label">
          {t("relatedRecords")}
          {!sectionExpanded ? (
            <span className="pilot-record-related-summary">
              {relations.length === 0
                ? t("relatedEmpty")
                : t("relatedSummary", {
                    types: relations.length,
                    typesLabel:
                      relations.length === 1 ? t("relatedType") : t("relatedTypes"),
                    total: totalCount,
                  })}
            </span>
          ) : null}
        </span>
        <ChevronDown
          className={cn(
            "pilot-record-more-caret",
            sectionExpanded && "pilot-record-more-caret--open",
          )}
          strokeWidth={2}
          aria-hidden
        />
      </button>

      {sectionExpanded ? (
        relations.length === 0 ? (
          <p className="pilot-record-related-empty">{t("relatedEmpty")}</p>
        ) : (
          <ul className="pilot-record-related-list" role="list">
            {relations.map((relation) => {
              const isActive =
                activePanel?.parentRecordId === recordId &&
                activePanel.childSchemaId === relation.childSchemaId &&
                activePanel.fieldApiName === relation.fieldApiName;

              return (
                <li key={`${relation.childSchemaId}:${relation.fieldApiName}`}>
                  <button
                    type="button"
                    className={cn(
                      "pilot-record-related-link",
                      isActive && "pilot-record-related-link--active",
                    )}
                    onMouseEnter={() => {
                      if (relation.count <= 0) {
                        return;
                      }
                      prefetchRelatedRecordsPanel({
                        parentSchemaId: schemaId,
                        parentRecordId: recordId,
                        parentRecordName: recordName,
                        childSchemaId: relation.childSchemaId,
                        childSchemaName: relation.childSchemaName,
                        fieldApiName: relation.fieldApiName,
                        fieldLabel: relation.fieldLabel,
                      });
                    }}
                    onFocus={() => {
                      if (relation.count <= 0) {
                        return;
                      }
                      prefetchRelatedRecordsPanel({
                        parentSchemaId: schemaId,
                        parentRecordId: recordId,
                        parentRecordName: recordName,
                        childSchemaId: relation.childSchemaId,
                        childSchemaName: relation.childSchemaName,
                        fieldApiName: relation.fieldApiName,
                        fieldLabel: relation.fieldLabel,
                      });
                    }}
                    onClick={() => {
                      if (isActive) {
                        onOpenPanel(null);
                        return;
                      }
                      onOpenPanel({
                        parentSchemaId: schemaId,
                        parentRecordId: recordId,
                        parentRecordName: recordName,
                        childSchemaId: relation.childSchemaId,
                        childSchemaName: relation.childSchemaName,
                        fieldApiName: relation.fieldApiName,
                        fieldLabel: relation.fieldLabel,
                      });
                    }}
                  >
                    <span className="pilot-record-related-link-text">
                      <span className="pilot-record-related-link-title">
                        {relation.childSchemaName}
                      </span>
                      <span className="pilot-record-related-link-meta">
                        via {relation.fieldLabel.toLowerCase()}
                      </span>
                    </span>
                    <span className="pilot-record-related-link-count">
                      {relation.count}
                      <ChevronRight className="size-3.5" strokeWidth={2} aria-hidden />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )
      ) : null}
    </div>
  );
}
