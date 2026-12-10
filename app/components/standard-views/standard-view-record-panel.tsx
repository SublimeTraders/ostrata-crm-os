"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { useLocale, useTranslations } from "next-intl";
import { Building2, Mail, X } from "lucide-react";

import {
  discardPilotRecordAction,
  regenerateAiFieldAction,
} from "@/app/[locale]/dashboard/operations/actions";
import { startEmailComposeAction } from "@/app/[locale]/dashboard/operations/email-compose-actions";
import { EmailComposeBottomSheet } from "@/components/email/email-compose-bottom-sheet";
import { CopyRecordLinkButton } from "@/components/operations/copy-record-link-button";
import { PilotRecordCardItem } from "@/components/operations/pilot-record-card";
import { PilotNotesPanel } from "@/components/operations/pilot-notes-panel";
import { PilotRecordAttachmentsPanel } from "@/components/operations/pilot-record-attachments-panel";
import { RecordChromeNotesAttachmentsPair } from "@/components/operations/record-chrome-action-button";
import {
  PilotRelatedRecordsPanel,
  type RelatedRecordsPanelTarget,
} from "@/components/operations/pilot-related-records-panel";
import { StandardViewCompanyCreateWizard } from "@/components/standard-views/standard-view-company-create-wizard";
import {
  searchCompaniesForEnrich,
  StandardViewCompanyEnrichFlow,
  type CompanyEnrichStep,
} from "@/components/standard-views/standard-view-company-enrich-flow";
import { PilotSidePanelSkeleton } from "@/components/operations/pilot-side-panel-skeleton";
import { Button } from "@/components/ui/button";
import { formatNewRecordName } from "@/lib/operations/format-object-label";
import {
  serializeRecordForMeta,
  serializeSchemaFieldsForMeta,
} from "@/lib/operations/record-display";
import { getLocalizedSchemaObjectName } from "@/lib/workspace/schema-label-locale";
import type {
  PilotCompanyCreateFlowMatch,
  PilotEmailComposeMeta,
  PilotRecordCard,
  PilotRecordPermissions,
} from "@/lib/operations/types";
import type { AppLocale } from "@/i18n/config";
import { CONTACTS_OBJECT_NAME } from "@/lib/workspace/contacts-schema";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { PilotRecordListItem } from "@/lib/workspace/pilot-records";
import { cn } from "@/lib/utils";
import { buildRecordShareUrl } from "@/lib/standard-views/record-deep-link";

import "@/components/standard-views/standard-view-record-panel.css";

export type StandardViewRecordPanelMode = "edit" | "create";

function companyDisplayName(record: PilotRecordListItem | null, card: PilotRecordCard | null): string {
  if (card?.name?.trim()) return card.name.trim();
  if (record?.name?.trim()) return record.name.trim();
  const fromCustom =
    record?.customData &&
    typeof record.customData.name === "string" &&
    record.customData.name.trim()
      ? record.customData.name.trim()
      : "";
  if (fromCustom) return fromCustom;
  const cardCustom =
    card?.customData &&
    typeof card.customData.name === "string" &&
    card.customData.name.trim()
      ? card.customData.name.trim()
      : "";
  return cardCustom;
}

export function StandardViewRecordPanel({
  mode = "edit",
  record,
  createCard,
  companyCreateWizard = false,
  wizardPending = false,
  onCompanyCreateStandard,
  onCompanyCreateEnriched,
  schema,
  schemas,
  canUpdate,
  canCreate,
  canDelete,
  registryEnrichEnabled = false,
  onClose,
  onRecordUpdated,
  onRecordDeleted,
  onOpenLinkedRecord,
  onCreateConfirmed,
  onCreateDiscarded,
  viewIdBySchemaId,
}: {
  mode?: StandardViewRecordPanelMode;
  record?: PilotRecordListItem | null;
  createCard?: PilotRecordCard | null;
  /** Companies + registry: name/mode/pick steps before the create form. */
  companyCreateWizard?: boolean;
  wizardPending?: boolean;
  onCompanyCreateStandard?: (companyName: string) => void;
  onCompanyCreateEnriched?: (companyName: string, siren: string) => void;
  schema: CustomObjectSchemaListItem;
  schemas: CustomObjectSchemaListItem[];
  canUpdate: boolean;
  canCreate: boolean;
  canDelete: boolean;
  /** Companies + registry integration enabled — show Enrich on edit panel. */
  registryEnrichEnabled?: boolean;
  onClose: () => void;
  onRecordUpdated: (record: PilotRecordListItem) => void;
  /** After successful delete (or gone record) — parent should drop the row. */
  onRecordDeleted?: (recordId: string) => void;
  onOpenLinkedRecord?: (targetSchemaId: string, recordId: string) => void;
  onCreateConfirmed?: (record: PilotRecordCard) => void;
  onCreateDiscarded?: () => void;
  viewIdBySchemaId?: ReadonlyMap<string, string>;
}) {
  const t = useTranslations("views.standard");
  const tCreate = useTranslations("views.standard.companyCreate");
  const tEnrich = useTranslations("views.standard.companyEnrich");
  const locale = useLocale() as AppLocale;
  const isCreate = mode === "create";
  const inWizard = Boolean(isCreate && companyCreateWizard && !createCard);
  const createDraftPending = Boolean(
    isCreate && !createCard && !companyCreateWizard && wizardPending,
  );
  const sourceRecord = isCreate ? null : record ?? null;
  const [card, setCard] = useState<PilotRecordCard | null>(() => {
    if (isCreate && createCard) return createCard;
    if (sourceRecord) return serializeRecordForMeta(schema, sourceRecord);
    return null;
  });
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [enrichSearching, startEnrichSearch] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [enrichStep, setEnrichStep] = useState<CompanyEnrichStep>("idle");
  const [enrichMatches, setEnrichMatches] = useState<PilotCompanyCreateFlowMatch[]>([]);
  const [enrichEmpty, setEnrichEmpty] = useState(false);
  const [composeSheet, setComposeSheet] = useState<{
    meta: PilotEmailComposeMeta | null;
    loading: boolean;
    error: string | null;
  }>({ meta: null, loading: false, error: null });
  const [mounted, setMounted] = useState(false);
  const [relatedPanel, setRelatedPanel] = useState<RelatedRecordsPanelTarget | null>(null);
  const [notesOpen, setNotesOpen] = useState(false);
  const [attachmentsOpen, setAttachmentsOpen] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const relatedParentId = sourceRecord?.id ?? null;
  const [relatedForRecordId, setRelatedForRecordId] = useState(relatedParentId);
  if (relatedForRecordId !== relatedParentId) {
    setRelatedForRecordId(relatedParentId);
    if (relatedPanel !== null) setRelatedPanel(null);
    setNotesOpen(false);
    setAttachmentsOpen(false);
  }

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      requestAnimationFrame(() => setOpen(true));
    });
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    if (isCreate && createCard) {
      setCard(createCard);
      return;
    }
    if (sourceRecord) {
      setCard(serializeRecordForMeta(schema, sourceRecord));
    }
  }, [isCreate, createCard, schema, sourceRecord]);

  useEffect(() => {
    setEnrichStep("idle");
    setEnrichMatches([]);
    setEnrichEmpty(false);
  }, [sourceRecord?.id]);

  const handleClose = useCallback(() => {
    setRelatedPanel(null);
    if (inWizard || !isCreate || !card) {
      onClose();
      return;
    }
    startTransition(async () => {
      await discardPilotRecordAction({
        schemaId: schema.id,
        recordId: card.id,
      });
      onCreateDiscarded?.();
    });
  }, [inWizard, isCreate, card, onClose, schema.id, onCreateDiscarded]);

  const composeOpen =
    composeSheet.loading || composeSheet.meta != null || composeSheet.error != null;

  useEffect(() => {
    if (composeOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        handleClose();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [composeOpen, handleClose]);

  const fields = useMemo(() => serializeSchemaFieldsForMeta(schema), [schema]);
  const permissions: PilotRecordPermissions = useMemo(() => {
    const bySchemaId: PilotRecordPermissions["bySchemaId"] = {};
    for (const item of schemas) {
      bySchemaId[item.id] = {
        canView: true,
        canCreate: item.id === schema.id ? canCreate : false,
        canUpdate: item.id === schema.id ? canUpdate : false,
        canDelete: item.id === schema.id ? canDelete : false,
      };
    }
    bySchemaId[schema.id] = {
      canView: true,
      canCreate,
      canUpdate,
      canDelete,
    };
    return {
      canCreate,
      canUpdate,
      canDelete,
      bySchemaId,
      fieldsBySchemaId: {},
    };
  }, [schemas, schema.id, canCreate, canUpdate, canDelete]);

  const isContacts = schema.name === CONTACTS_OBJECT_NAME;
  const isCompanies =
    schema.apiName?.toLowerCase() === "companies" ||
    schema.name.trim().toLowerCase() === "companies";
  const showEnrichButton =
    !isCreate &&
    isCompanies &&
    registryEnrichEnabled &&
    canUpdate &&
    enrichStep === "idle" &&
    Boolean(card);
  const inEnrichFlow = enrichStep !== "idle";
  const enrichCompanyName = companyDisplayName(sourceRecord, card);

  const title = inWizard
    ? tCreate("title")
    : inEnrichFlow
      ? enrichStep === "confirm"
        ? tEnrich("confirmTitle")
        : tEnrich("pickTitle")
      : isCreate
        ? formatNewRecordName(schema.name, locale, schema.apiName)
        : card?.name || schema.name;

  const showRecordChrome = Boolean(card) && !isCreate && !inWizard && !inEnrichFlow;
  const sidePanelOpen = showRecordChrome && (notesOpen || attachmentsOpen);
  const [shareOrigin, setShareOrigin] = useState<string | null>(null);

  useEffect(() => {
    setShareOrigin(window.location.origin);
  }, []);

  const recordShareUrl = useMemo(() => {
    const recordId = record?.id ?? card?.id;
    if (!recordId || isCreate || !shareOrigin) {
      return null;
    }
    return buildRecordShareUrl({
      origin: shareOrigin,
      locale,
      schemaId: schema.id,
      recordId,
      viewIdBySchemaId: viewIdBySchemaId ?? new Map(),
    });
  }, [card?.id, isCreate, locale, record?.id, schema.id, shareOrigin, viewIdBySchemaId]);

  useEffect(() => {
    if (!sidePanelOpen) return;
    const body = bodyRef.current;
    if (!body) return;
    const scrollToTop = () => body.scrollTo({ top: 0, behavior: "auto" });
    scrollToTop();
    const frame = requestAnimationFrame(scrollToTop);
    const timeout = window.setTimeout(scrollToTop, 200);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timeout);
    };
  }, [sidePanelOpen, notesOpen, attachmentsOpen]);

  function startEnrich() {
    const name = enrichCompanyName.trim();
    if (!name) {
      setError(tEnrich("nameRequired"));
      return;
    }
    setError(null);
    setEnrichEmpty(false);
    setEnrichMatches([]);
    startEnrichSearch(async () => {
      const result = await searchCompaniesForEnrich(name);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      if (result.empty) {
        setEnrichMatches([]);
        setEnrichEmpty(true);
        setEnrichStep("registry_pick");
        return;
      }
      setEnrichMatches(result.matches);
      setEnrichEmpty(false);
      setEnrichStep("registry_pick");
    });
  }

  function resetEnrichFlow() {
    setEnrichStep("idle");
    setEnrichMatches([]);
    setEnrichEmpty(false);
  }

  function openCompose(contactId: string) {
    startTransition(async () => {
      setComposeSheet({ meta: null, loading: true, error: null });
      const result = await startEmailComposeAction({
        contactId,
        generateDraft: false,
      });
      if (!result.ok) {
        setComposeSheet({ meta: null, loading: false, error: result.error });
        return;
      }
      setComposeSheet({ meta: result.meta, loading: false, error: null });
    });
  }

  function applyCardUpdate(updated: PilotRecordCard) {
    setCard(updated);
    if (isCreate || !sourceRecord) return;
    onRecordUpdated({
      ...sourceRecord,
      name: updated.name,
      customData: updated.customData,
      updatedAt: updated.updatedAt,
      createdAt: updated.createdAt ?? sourceRecord.createdAt,
      createdByLabel: updated.createdByLabel ?? sourceRecord.createdByLabel,
      updatedByLabel: updated.updatedByLabel ?? sourceRecord.updatedByLabel,
    });
  }

  if (!mounted) return null;
  if (!inWizard && !card && !createDraftPending) return null;

  return createPortal(
    <>
      <div
        className={cn(
          "sv-record-panel-overlay",
          open && "sv-record-panel-overlay--open",
        )}
      >
        <button
          type="button"
          className="sv-record-panel-scrim"
          aria-label={t("closePanel")}
          onClick={() => {
            if (composeOpen) return;
            handleClose();
          }}
        />
        <aside
          className={cn(
            "sv-record-panel-sidebar",
            sidePanelOpen && "sv-record-panel-sidebar--notes",
          )}
          role="dialog"
          aria-modal="true"
          aria-labelledby="sv-record-panel-title"
        >
          <header className="sv-record-panel-header">
            <div className="sv-record-panel-header-row">
              <div className="min-w-0 flex-1">
                <p className="sv-record-panel-eyebrow">
                  {getLocalizedSchemaObjectName(locale, schema.apiName, schema.name)}
                </p>
                <h2
                  id="sv-record-panel-title"
                  className="sv-record-panel-title"
                  title={title}
                >
                  {title}
                </h2>
              </div>
              <div className="sv-record-panel-header-actions">
                {recordShareUrl ? (
                  <CopyRecordLinkButton shareUrl={recordShareUrl} size="header" />
                ) : null}
                {isContacts && !isCreate && card && enrichStep === "idle" ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="size-8 border-[var(--border-1)] bg-[var(--surface-2)] p-0 text-[var(--fg-1)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]"
                    disabled={pending || composeSheet.loading}
                    onClick={() => openCompose(card.id)}
                    aria-label={t("sendEmail")}
                    title={t("sendEmail")}
                  >
                    <Mail className="size-4" strokeWidth={2.25} aria-hidden />
                  </Button>
                ) : null}
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="size-8 p-0"
                  onClick={handleClose}
                  aria-label={t("closePanel")}
                >
                  <X className="size-4" strokeWidth={1.75} />
                </Button>
              </div>
            </div>
            {showRecordChrome ? (
              <div className="sv-record-panel-chrome">
                <RecordChromeNotesAttachmentsPair
                  notesLabel={t("notes")}
                  attachmentsLabel={t("attachments")}
                  notesPressed={notesOpen}
                  attachmentsPressed={attachmentsOpen}
                  showAttachments={schema.attachmentsEnabled !== false}
                  onNotes={() => {
                    setAttachmentsOpen(false);
                    setNotesOpen((open) => !open);
                  }}
                  onAttachments={() => {
                    setNotesOpen(false);
                    setAttachmentsOpen((open) => !open);
                  }}
                />
                {showEnrichButton ? (
                  <Button
                    type="button"
                    size="sm"
                    className="sv-record-panel-chrome-btn"
                    disabled={pending || enrichSearching}
                    onClick={startEnrich}
                    aria-label={tEnrich("buttonLong")}
                  >
                    <Building2 aria-hidden />
                    {enrichSearching ? tEnrich("searching") : tEnrich("button")}
                  </Button>
                ) : null}
              </div>
            ) : null}
          </header>

          <div
            ref={bodyRef}
            className={cn(
              "sv-record-panel-body",
              sidePanelOpen && "sv-record-panel-body--with-notes",
            )}
          >
            {error ? (
              <p className="mb-2 text-[length:var(--text-sm)] text-[var(--danger)]" role="alert">
                {error}
              </p>
            ) : null}
            {enrichSearching && enrichStep === "idle" ? (
              <p className="mb-2 text-[length:var(--text-sm)] text-[var(--fg-3)]">
                {tEnrich("searching")}
              </p>
            ) : null}
            {inWizard ? (
              <StandardViewCompanyCreateWizard
                pending={wizardPending}
                embedded
                onCancel={handleClose}
                onCompleteStandard={(name) => onCompanyCreateStandard?.(name)}
                onCompleteEnriched={(name, siren) =>
                  onCompanyCreateEnriched?.(name, siren)
                }
              />
            ) : createDraftPending ? (
              <PilotSidePanelSkeleton rows={6} />
            ) : inEnrichFlow && card ? (
              <StandardViewCompanyEnrichFlow
                schemaId={schema.id}
                recordId={card.id}
                companyName={enrichCompanyName}
                step={enrichStep}
                matches={enrichMatches}
                emptyResults={enrichEmpty}
                onMatchesChange={setEnrichMatches}
                onStepChange={setEnrichStep}
                onCancel={resetEnrichFlow}
                onEnriched={(updated) => {
                  setCard(serializeRecordForMeta(schema, updated));
                  onRecordUpdated(updated);
                  resetEnrichFlow();
                  setError(null);
                }}
              />
            ) : card ? (
              <>
                {notesOpen && !isCreate ? (
                  <PilotNotesPanel
                    className="sv-record-notes-panel"
                    target={{
                      schemaId: schema.id,
                      recordId: card.id,
                      recordName: card.name,
                    }}
                    permissions={permissions}
                    onClose={() => setNotesOpen(false)}
                  />
                ) : null}
                {attachmentsOpen && !isCreate ? (
                  <PilotRecordAttachmentsPanel
                    className="sv-record-notes-panel"
                    closeArrow="right"
                    target={{
                      schemaId: schema.id,
                      recordId: card.id,
                      recordName: card.name,
                    }}
                    permissions={permissions}
                    onClose={() => setAttachmentsOpen(false)}
                  />
                ) : null}
                <div className="sv-record-panel-main">
                <div className="pilot-record-list">
                  <PilotRecordCardItem
                    record={card}
                    schemaId={schema.id}
                    schemaName={schema.name}
                    fields={fields}
                    liveSchema={schema}
                    schemas={schemas}
                    permissions={permissions}
                    expanded
                    onToggle={() => undefined}
                    embeddedInPanel
                    includeSystemFields
                    createReview={isCreate}
                    onUpdated={applyCardUpdate}
                    onDeleted={() => {
                      if (card && onRecordDeleted) {
                        onRecordDeleted(card.id);
                        return;
                      }
                      onClose();
                    }}
                    onDiscard={isCreate ? () => onCreateDiscarded?.() : undefined}
                    onCreateConfirmed={
                      isCreate
                        ? (updated) => {
                            applyCardUpdate(updated);
                            onCreateConfirmed?.(updated);
                          }
                        : undefined
                    }
                    onWriteEmail={({ contactId }) => openCompose(contactId)}
                    onOpenLinkedRecord={onOpenLinkedRecord}
                    relatedPanel={isCreate ? null : relatedPanel}
                    onOpenRelatedPanel={
                      isCreate
                        ? undefined
                        : (next) => {
                            setRelatedPanel(next);
                          }
                    }
                    hideAttachmentsToggle
                    onRegenerateAiField={
                      isCreate
                        ? undefined
                        : async (input) => {
                            const result = await regenerateAiFieldAction(input);
                            if (!result.ok) {
                              setError(result.error);
                              if (result.record) {
                                applyCardUpdate(result.record);
                                return {
                                  ok: false as const,
                                  error: result.error,
                                  record: result.record,
                                };
                              }
                              return { ok: false as const, error: result.error };
                            }
                            if (result.record) {
                              applyCardUpdate(result.record);
                              return { ok: true as const, record: result.record };
                            }
                            return { ok: true as const, record: card };
                          }
                    }
                  />
                </div>
                {!isCreate && relatedPanel ? (
                  <PilotRelatedRecordsPanel
                    target={relatedPanel}
                    permissions={permissions}
                    schemas={schemas}
                    onClose={() => setRelatedPanel(null)}
                    onOpenRecord={(targetSchemaId, targetRecordId) => {
                      setRelatedPanel(null);
                      onOpenLinkedRecord?.(targetSchemaId, targetRecordId);
                    }}
                  />
                ) : null}
                </div>
              </>
            ) : null}
          </div>
        </aside>
      </div>

      {composeOpen ? (
        <EmailComposeBottomSheet
          open
          meta={composeSheet.meta}
          contactsSchemaId={schema.id}
          loading={composeSheet.loading}
          error={composeSheet.error}
          onClose={() => setComposeSheet({ meta: null, loading: false, error: null })}
          onMetaChange={(meta) => setComposeSheet((current) => ({ ...current, meta }))}
        />
      ) : null}
    </>,
    document.body,
  );
}
