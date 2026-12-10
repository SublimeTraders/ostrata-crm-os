"use client";

import { ChevronDown, Mail, RefreshCw, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  discardPilotRecordAction,
  getPilotRecordListMetaAction,
  getPilotSchemasAction,
  resolveLineItemUnitPriceFromProductAction,
  resolveQuoteAddressFromDealAction,
  resolveQuoteFieldsFromCompanyAction,
  resolveQuoteFieldsFromContactAction,
  updatePilotRecordAction,
} from "@/app/[locale]/dashboard/operations/actions";
import { resolveWriteEmailContactFromRecord } from "@/components/operations/pilot-email-compose-panel";
import { CopyRecordLinkButton } from "@/components/operations/copy-record-link-button";
import { PilotRecordFieldRow } from "@/components/operations/pilot-record-field-row";
import { RegistryPendingChangesBanner } from "@/components/operations/registry-pending-changes-banner";
import { RecordChromeNotesAttachmentsPair } from "@/components/operations/record-chrome-action-button";
import { PilotRecordAttachmentsSection } from "@/components/operations/pilot-record-attachments-section";
import { PilotRecordRelatedSection } from "@/components/operations/pilot-record-related-section";
import type { RelatedRecordsPanelTarget } from "@/components/operations/pilot-related-records-panel";
import { PilotRecordSystemFieldRow } from "@/components/operations/pilot-record-system-field-row";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  formatMissingRequiredFieldLabels,
  getMissingRequiredFields,
} from "@/lib/operations/field-values";
import { isLineItemSchemaName } from "@/lib/operations/quote-item-from-product";
import { EVENTS_OBJECT_NAME } from "@/lib/workspace/events-schema";
import {
  applyComputedQuoteLineTotal,
  isQuoteItemsSchemaName,
} from "@/lib/operations/quote-totals";
import {
  buildInitialRecordValues,
  buildRecordCardDisplayFromFields,
  serializeRecordForMeta,
} from "@/lib/operations/record-display";
import { buildPilotRecordSystemFields } from "@/lib/operations/pilot-record-system-fields";
import {
  invalidatePilotPanelCache,
  pilotPanelCacheKeys,
} from "@/lib/operations/pilot-side-panel-cache";
import { formatRelativeTimeFromIso } from "@/lib/format/relative-time";
import { pilotRecordSaveErrorTranslationKey } from "@/lib/operations/pilot-record-save-errors";
import type { AppLocale } from "@/i18n/config";
import { toApiName } from "@/lib/workspace/api-name";
import { getLocalizedSchemaFieldName } from "@/lib/workspace/schema-label-locale";
import { getEffectiveSchemaPermissions } from "@/lib/operations/member-record-permissions";
import { resolveLookupTargetSchemaId } from "@/lib/operations/resolve-lookup-target";
import type { PilotLookupCreateRequest } from "@/lib/operations/pilot-lookup-create";
import {
  canEditPilotRecordField,
  resolveRecordListFieldsForDisplay,
} from "@/lib/operations/pilot-record-fields";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { CONTACTS_OBJECT_NAME } from "@/lib/workspace/contacts-schema";
import type {
  PilotEmailComposeMeta,
  PilotRecordCard,
  PilotRecordListField,
  PilotRecordPermissions,
} from "@/lib/operations/types";
import { cn } from "@/lib/utils";
import {
  aiFieldStatusKey,
  isAiFieldType,
  recordHasGeneratingAiFields,
} from "@/lib/workspace/ai-field";
import { shouldPersistFieldEdit } from "@/lib/operations/pilot-field-edit-persist";
import {
  reminderEnabledMissingAt,
  shouldDeferSetReminderPersist,
} from "@/lib/operations/task-reminder-fields";
import { REMINDER_AT_FIELD_API_NAME } from "@/lib/workspace/users-schema";

type Props = {
  record: PilotRecordCard;
  schemaId: string;
  schemaName: string;
  fields: PilotRecordListField[];
  workspaceDefaultCurrency?: string;
  liveSchema?: CustomObjectSchemaListItem | null;
  permissions: PilotRecordPermissions;
  expanded: boolean;
  onToggle: () => void;
  onUpdated: (record: PilotRecordCard) => void;
  /** Called after the record is deleted from the database. */
  onDeleted?: () => void;
  /** Post-create review: Cancel + Confirm until the user commits the record. */
  createReview?: boolean;
  onDiscard?: () => void;
  onCreateConfirmed?: (record: PilotRecordCard) => void;
  schemas?: CustomObjectSchemaListItem[];
  onOpenLinkedRecord?: (targetSchemaId: string, recordId: string) => void;
  onCreateLookupRecord?: (request: PilotLookupCreateRequest) => void;
  onQuoteItemsChanged?: (quoteRecordId: string) => void | Promise<void>;
  /** Combined cross-object search — show object type on the card. */
  showObjectType?: boolean;
  relatedPanel?: RelatedRecordsPanelTarget | null;
  onOpenRelatedPanel?: (target: RelatedRecordsPanelTarget | null) => void;
  onOpenAttachmentsPanel?: (target: { schemaId: string; recordId: string; recordName: string } | null) => void;
  onOpenNotesPanel?: (target: { schemaId: string; recordId: string; recordName: string } | null) => void;
  notesPanelOpen?: boolean;
  attachmentsSidePanelOpen?: boolean;
  /** Increment when attachments panel closes to refresh file count. */
  attachmentsRefreshToken?: number;
  /**
   * When true, attachments expand inline (no side panel). Used by standard-view
   * modify panel; also allows the attachments section without onOpenAttachmentsPanel.
   */
  attachmentsInline?: boolean;
  /** When true, hide the meta-row attachments toggle (header chrome owns it). */
  hideAttachmentsToggle?: boolean;
  /** Controlled inline attachments expansion when hideAttachmentsToggle is true. */
  attachmentsInlineOpen?: boolean;
  /** Side panel: fields + footer only by default; related/attachments when handlers set. */
  embeddedInPanel?: boolean;
  /**
   * When embedded, still show the System subsection (created / modified).
   * Record ID is never included in that subsection.
   */
  includeSystemFields?: boolean;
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
  hasAiFieldUpdate?: boolean;
  onMarkAiFieldUpdated?: () => void;
  onClearAiFieldUpdated?: () => void;
  recordShareUrl?: string;
};

function valuesSnapshot(values: Record<string, string>): string {
  return JSON.stringify(values);
}

export function PilotRecordCardItem({
  record,
  schemaId,
  schemaName,
  fields,
  workspaceDefaultCurrency,
  liveSchema,
  permissions,
  expanded,
  onToggle,
  onUpdated,
  onDeleted,
  createReview = false,
  onDiscard,
  onCreateConfirmed,
  schemas = [],
  onOpenLinkedRecord,
  onCreateLookupRecord,
  onQuoteItemsChanged,
  showObjectType = false,
  relatedPanel = null,
  onOpenRelatedPanel,
  onOpenAttachmentsPanel,
  onOpenNotesPanel,
  notesPanelOpen = false,
  attachmentsSidePanelOpen = false,
  attachmentsRefreshToken = 0,
  attachmentsInline = false,
  hideAttachmentsToggle = false,
  attachmentsInlineOpen,
  embeddedInPanel = false,
  includeSystemFields = false,
  onWriteEmail,
  onWriteEmailFromCase,
  gmailConnected = false,
  aiConfigured = true,
  onRegenerateAiField,
  hasAiFieldUpdate = false,
  onMarkAiFieldUpdated,
  onClearAiFieldUpdated,
  recordShareUrl,
}: Props) {
  const locale = useLocale() as AppLocale;
  const t = useTranslations("operations.recordCard");
  const tCompose = useTranslations("operations.emailCompose");
  const schemaPermissions = getEffectiveSchemaPermissions(permissions, schemaId);
  const canEdit = schemaPermissions.canUpdate;
  const displayFields = useMemo(() => {
    const resolved = resolveRecordListFieldsForDisplay(
      { schemaId, schemaName, fields },
      liveSchema,
      schemas,
    );
    const objectApiName =
      liveSchema?.apiName ??
      schemas.find((item) => item.id === schemaId)?.apiName ??
      toApiName(schemaName);
    return resolved.map((field) => ({
      ...field,
      name: getLocalizedSchemaFieldName(
        locale,
        objectApiName,
        field.apiName,
        field.name,
      ),
    }));
  }, [schemaId, schemaName, fields, liveSchema, schemas, locale]);

  const cardDisplay = useMemo(() => {
    const schemaForDisplay =
      liveSchema && liveSchema.id === schemaId
        ? liveSchema
        : schemas.find((item) => item.id === schemaId) ?? null;

    if (!schemaForDisplay) {
      return { metaLine: record.metaLine, badge: record.badge };
    }

    return buildRecordCardDisplayFromFields(
      schemaForDisplay.name,
      schemaForDisplay.fields,
      {
        name: record.name,
        customData: record.customData,
        updatedAt: record.updatedAt,
      },
      workspaceDefaultCurrency,
    );
  }, [
    liveSchema,
    schemas,
    schemaId,
    record.name,
    record.customData,
    record.updatedAt,
    record.metaLine,
    record.badge,
    workspaceDefaultCurrency,
  ]);

  const recordMetadata = useMemo(() => {
    const systemFields =
      record.systemFields ??
      buildPilotRecordSystemFields({
        createdAt: record.createdAt ?? null,
        updatedAt: record.updatedAt,
        createdByLabel: record.createdByLabel,
        updatedByLabel: record.updatedByLabel,
      });

    // Embedded drawers (Standard Views, related, Telegram): never show Record ID.
    if (embeddedInPanel) {
      return includeSystemFields ? systemFields : [];
    }

    const hasRecordIdField = systemFields.some(
      (field) => field.label.trim().toLowerCase() === "record id",
    );

    if (hasRecordIdField) {
      return systemFields;
    }

    return [{ label: t("recordId"), value: record.id }, ...systemFields];
  }, [record, t, embeddedInPanel, includeSystemFields]);

  const [savedValues, setSavedValues] = useState(() =>
    buildInitialRecordValues(record, displayFields, schemaName),
  );
  const [draftValues, setDraftValues] = useState(savedValues);
  const draftValuesRef = useRef(draftValues);
  const savedValuesRef = useRef(savedValues);
  const editingFieldRef = useRef<string | null>(null);
  const onUpdatedRef = useRef(onUpdated);
  const auditHydratedRecordIdRef = useRef<string | null>(null);

  const setDraftValuesTracked = useCallback((next: Record<string, string>) => {
    draftValuesRef.current = next;
    setDraftValues(next);
  }, []);

  const serverValuesKey = useMemo(
    () =>
      valuesSnapshot(
        buildInitialRecordValues(record, displayFields, schemaName),
      ),
    [displayFields, record, schemaName],
  );

  const handleValuesChange = useCallback(
    (next: Record<string, string>) => {
      const normalizedSchema = schemaName.trim().toLowerCase();
      const isQuotes = normalizedSchema === "quotes";
      const isLineItem = isLineItemSchemaName(schemaName);
      const isQuoteItem = isQuoteItemsSchemaName(schemaName);
      const valuesForLineItem = isQuoteItem ? applyComputedQuoteLineTotal(next) : next;

      if (!isQuotes && !isLineItem) {
        setDraftValuesTracked(valuesForLineItem);
        return;
      }

      if (isQuotes) {
        const prevDeal = draftValuesRef.current.deal?.trim() ?? "";
        const nextDeal = next.deal?.trim() ?? "";
        const prevCompany = draftValuesRef.current.company?.trim() ?? "";
        const nextCompany = next.company?.trim() ?? "";
        const prevContact = draftValuesRef.current.contact?.trim() ?? "";
        const nextContact = next.contact?.trim() ?? "";

        if (nextDeal && nextDeal !== prevDeal) {
          void resolveQuoteAddressFromDealAction({
            dealRecordId: nextDeal,
            values: next,
            overwrite: true,
          }).then((result) => {
            setDraftValuesTracked(result.ok ? result.values : next);
          });
          return;
        }

        if (nextCompany && nextCompany !== prevCompany) {
          void resolveQuoteFieldsFromCompanyAction({
            companyRecordId: nextCompany,
            values: next,
            overwrite: true,
          }).then((result) => {
            setDraftValuesTracked(result.ok ? result.values : next);
          });
          return;
        }

        if (nextContact && nextContact !== prevContact) {
          void resolveQuoteFieldsFromContactAction({
            contactRecordId: nextContact,
            values: next,
            overwrite: true,
          }).then((result) => {
            setDraftValuesTracked(result.ok ? result.values : next);
          });
          return;
        }
      }

      if (isLineItem) {
        const prevProduct = draftValuesRef.current.product?.trim() ?? "";
        const nextProduct = valuesForLineItem.product?.trim() ?? "";

        if (nextProduct && nextProduct !== prevProduct) {
          void resolveLineItemUnitPriceFromProductAction({
            lineItemSchemaId: schemaId,
            productRecordId: nextProduct,
            values: valuesForLineItem,
            overwrite: true,
          }).then((result) => {
            const merged = result.ok ? result.values : valuesForLineItem;
            setDraftValuesTracked(
              isQuoteItem ? applyComputedQuoteLineTotal(merged) : merged,
            );
          });
          return;
        }
      }

      setDraftValuesTracked(valuesForLineItem);
    },
    [schemaId, schemaName, setDraftValuesTracked],
  );

  useEffect(() => {
    draftValuesRef.current = draftValues;
  }, [draftValues]);
  const [editingField, setEditingFieldState] = useState<string | null>(null);
  const setEditingField = useCallback((next: string | null) => {
    editingFieldRef.current = next;
    setEditingFieldState(next);
  }, []);
  useEffect(() => {
    editingFieldRef.current = editingField;
  }, [editingField]);
  const [, setEditSnapshotState] = useState<string | null>(null);
  const editSnapshotRef = useRef<string | null>(null);
  const setEditSnapshot = useCallback((next: string | null) => {
    editSnapshotRef.current = next;
    setEditSnapshotState(next);
  }, []);
  const skipBlurSaveRef = useRef(false);
  const isSavingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isDiscarding, setIsDiscarding] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [systemFieldsExpanded, setSystemFieldsExpanded] = useState(
    () => Boolean(embeddedInPanel && includeSystemFields),
  );
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [sideDataRefreshToken, setSideDataRefreshToken] = useState(0);
  const [regeneratingAiField, setRegeneratingAiField] = useState<string | null>(null);
  const aiPollAttemptsRef = useRef(0);
  const expandedRef = useRef(expanded);
  const onMarkAiFieldUpdatedRef = useRef(onMarkAiFieldUpdated);

  useEffect(() => {
    expandedRef.current = expanded;
  }, [expanded]);

  useEffect(() => {
    onMarkAiFieldUpdatedRef.current = onMarkAiFieldUpdated;
  }, [onMarkAiFieldUpdated]);

  useEffect(() => {
    if (expanded && hasAiFieldUpdate) {
      onClearAiFieldUpdated?.();
    }
  }, [expanded, hasAiFieldUpdate, onClearAiFieldUpdated]);

  const showSystemSection =
    recordMetadata.length > 0 &&
    !createReview &&
    (!embeddedInPanel || includeSystemFields);
  const showExpanded = embeddedInPanel || expanded;

  const showCancelCreation =
    createReview && schemaPermissions.canDelete && Boolean(onDiscard);
  const showDeleteRecord =
    !createReview && schemaPermissions.canDelete && Boolean(onDeleted);

  const writeEmailContact = useMemo(
    () =>
      resolveWriteEmailContactFromRecord({
        schemaName,
        record: { id: record.id, name: record.name, customData: record.customData },
      }),
    [record.customData, record.id, record.name, schemaName],
  );

  const showWriteEmail =
    !createReview &&
    !embeddedInPanel &&
    Boolean(onWriteEmail || onWriteEmailFromCase) &&
    (writeEmailContact != null ||
      (schemaName === "Cases" &&
        Boolean(record.customData.contact?.trim()) &&
        Boolean(onWriteEmailFromCase)));

  const handleWriteEmailClick = useCallback(
    (event: React.MouseEvent) => {
      event.stopPropagation();
      if (writeEmailContact && onWriteEmail) {
        onWriteEmail({
          contactId: writeEmailContact.contactId,
          contactName: writeEmailContact.contactName,
          sourceRecord:
            schemaName === CONTACTS_OBJECT_NAME
              ? { schemaId, recordId: record.id, schemaName }
              : undefined,
        });
        return;
      }
      if (schemaName === "Cases" && onWriteEmailFromCase) {
        onWriteEmailFromCase({
          caseSchemaId: schemaId,
          caseRecordId: record.id,
          caseName: record.name,
          sourceRecord: { schemaId, recordId: record.id, schemaName },
        });
      }
    },
    [
      onWriteEmail,
      onWriteEmailFromCase,
      record.id,
      record.name,
      schemaId,
      schemaName,
      writeEmailContact,
    ],
  );

  useEffect(() => {
    onUpdatedRef.current = onUpdated;
  }, [onUpdated]);

  useEffect(() => {
    savedValuesRef.current = savedValues;
  }, [savedValues]);

  /** Sync server record into local state without clobbering in-progress edits. */
  const [prevServerValuesKey, setPrevServerValuesKey] = useState(serverValuesKey);
  const [prevRecordIdForSync, setPrevRecordIdForSync] = useState(record.id);
  if (serverValuesKey !== prevServerValuesKey) {
    setPrevServerValuesKey(serverValuesKey);
    const nextSaved = buildInitialRecordValues(record, displayFields, schemaName);
    const recordChanged = record.id !== prevRecordIdForSync;
    setPrevRecordIdForSync(record.id);

    const dirty =
      valuesSnapshot(draftValues) !== valuesSnapshot(savedValues);

    setSavedValues(nextSaved);

    if (recordChanged) {
      setDraftValues(nextSaved);
      setEditingFieldState(null);
      setEditSnapshot(null);
      setError(null);
      setSuccessMessage(null);
    } else if (!dirty && editingField === null) {
      setDraftValues(nextSaved);
    }
  }

  useEffect(() => {
    if (!expanded) {
      // Collapse mid-edit: revert local draft, do not persist.
      if (isSavingRef.current) {
        setEditingField(null);
        setEditSnapshot(null);
        setSystemFieldsExpanded(false);
        return;
      }
      skipBlurSaveRef.current = true;
      setDraftValuesTracked(savedValuesRef.current);
      setEditingField(null);
      setEditSnapshot(null);
      setError(null);
      setSuccessMessage(null);
      setSystemFieldsExpanded(false);
      queueMicrotask(() => {
        skipBlurSaveRef.current = false;
      });
    }
  }, [expanded, setDraftValuesTracked, setEditingField, setEditSnapshot]);

  useEffect(() => {
    if (createReview) {
      return;
    }

    const needsAuditHydration =
      !record.systemFields?.length && record.createdAt == null;
    if (!expanded || !needsAuditHydration) {
      return;
    }

    if (auditHydratedRecordIdRef.current === record.id) {
      return;
    }

    let cancelled = false;
    auditHydratedRecordIdRef.current = record.id;

    void getPilotRecordListMetaAction({ schemaId, recordId: record.id }).then((result) => {
      if (cancelled || !result.ok) {
        if (auditHydratedRecordIdRef.current === record.id) {
          auditHydratedRecordIdRef.current = null;
        }
        return;
      }

      const fresh = result.meta.records[0];
      if (!fresh) {
        if (auditHydratedRecordIdRef.current === record.id) {
          auditHydratedRecordIdRef.current = null;
        }
        return;
      }

      onUpdatedRef.current(fresh);
    });

    return () => {
      cancelled = true;
    };
  }, [expanded, createReview, record.id, record.systemFields, record.createdAt, schemaId]);

  const aiFieldDefs = useMemo(
    () => displayFields.filter((field) => isAiFieldType(field.type)),
    [displayFields],
  );

  const hasGeneratingAiFields = useMemo(
    () => recordHasGeneratingAiFields(aiFieldDefs, record.customData),
    [aiFieldDefs, record.customData],
  );

  useEffect(() => {
    if (createReview || aiFieldDefs.length === 0) {
      return;
    }

    if (!hasGeneratingAiFields && !regeneratingAiField) {
      aiPollAttemptsRef.current = 0;
      return;
    }

    if (aiPollAttemptsRef.current >= 20) {
      setRegeneratingAiField(null);
      return;
    }

    const timer = window.setTimeout(() => {
      aiPollAttemptsRef.current += 1;
      void getPilotRecordListMetaAction({ schemaId, recordId: record.id }).then((result) => {
        if (!result.ok) {
          return;
        }
        const fresh = result.meta.records[0];
        if (!fresh) {
          return;
        }
        const stillGenerating = recordHasGeneratingAiFields(aiFieldDefs, fresh.customData);
        if (!stillGenerating) {
          setRegeneratingAiField(null);
          aiPollAttemptsRef.current = 0;
          if (!expandedRef.current) {
            onMarkAiFieldUpdatedRef.current?.();
          }
        }
        onUpdatedRef.current(fresh);
      });
    }, 3000);

    return () => window.clearTimeout(timer);
  }, [
    aiFieldDefs,
    createReview,
    hasGeneratingAiFields,
    record.customData,
    record.id,
    regeneratingAiField,
    schemaId,
  ]);

  const handleRegenerateAiField = useCallback(
    async (fieldApiName: string) => {
      if (createReview || !canEdit || !onRegenerateAiField) {
        return;
      }

      setRegeneratingAiField(fieldApiName);
      setError(null);
      aiPollAttemptsRef.current = 0;

      const optimisticValues = {
        ...draftValuesRef.current,
        [aiFieldStatusKey(fieldApiName)]: "generating",
      };
      setDraftValuesTracked(optimisticValues);

      const result = await onRegenerateAiField({
        schemaId,
        recordId: record.id,
        fieldApiName,
      }).catch((error: unknown) => ({
        ok: false as const,
        error: error instanceof Error ? error.message : "AI field refresh failed.",
      }));

      if (!result.ok) {
        setRegeneratingAiField(null);
        const errorKey = pilotRecordSaveErrorTranslationKey(result.error);
        setError(errorKey ? t(errorKey) : result.error);
        if ("record" in result && result.record) {
          const nextValues = buildInitialRecordValues(result.record, displayFields, schemaName);
          setSavedValues(nextValues);
          setDraftValuesTracked(nextValues);
          onUpdated(result.record);
        }
        return;
      }

      const nextValues = buildInitialRecordValues(result.record, displayFields, schemaName);
      setSavedValues(nextValues);
      setDraftValuesTracked(nextValues);
      setRegeneratingAiField(null);
      onUpdated(result.record);
      if (!expandedRef.current) {
        onMarkAiFieldUpdatedRef.current?.();
      }
    },
    [
      canEdit,
      createReview,
      displayFields,
      onRegenerateAiField,
      onUpdated,
      record.id,
      schemaId,
      schemaName,
      setDraftValuesTracked,
      t,
    ],
  );

  function formatRecordError(message: string): string {
    const key = pilotRecordSaveErrorTranslationKey(message);
    return key ? t(key) : message;
  }

  function startEdit(apiName: string) {
    skipBlurSaveRef.current = false;
    setEditingField(apiName);
    setEditSnapshot(JSON.stringify(draftValuesRef.current));
    setSuccessMessage(null);
  }

  function cancelEdit() {
    skipBlurSaveRef.current = true;
    const field = editingFieldRef.current;
    const snapshot = editSnapshotRef.current;
    if (field && snapshot !== null) {
      try {
        const restored = JSON.parse(snapshot) as Record<string, string>;
        setDraftValuesTracked(restored);
      } catch {
        setDraftValuesTracked({
          ...draftValuesRef.current,
          [field]: "",
        });
      }
    }
    setEditingField(null);
    setEditSnapshot(null);
    queueMicrotask(() => {
      skipBlurSaveRef.current = false;
    });
  }

  function restoreFieldEdit(fieldApiName: string) {
    setEditingField(fieldApiName);
    setEditSnapshot(JSON.stringify(savedValuesRef.current));
  }

  /** Exit field edit; persist when draft differs from edit-start snapshot. */
  function commitAndSaveEdit() {
    if (createReview) {
      return;
    }
    if (skipBlurSaveRef.current || isSavingRef.current) {
      return;
    }

    const fieldApiName = editingFieldRef.current;
    const snapshot = editSnapshotRef.current;
    if (fieldApiName == null && snapshot == null) {
      return;
    }

    if (!shouldPersistFieldEdit(draftValuesRef.current, snapshot)) {
      setEditingField(null);
      setEditSnapshot(null);
      return;
    }

    // Toggle on without a confirmed datetime: show Reminder at instead of failing save.
    if (
      shouldDeferSetReminderPersist(
        fieldApiName,
        draftValuesRef.current,
        snapshot,
      )
    ) {
      setError(null);
      setEditingField(REMINDER_AT_FIELD_API_NAME);
      return;
    }

    void handleSave({
      fromFieldEdit: true,
      fieldApiName: fieldApiName ?? undefined,
    });
  }

  async function handleSave(options?: {
    fromFieldEdit?: boolean;
    fieldApiName?: string;
  }) {
    if (!canEdit) return;
    if (isSavingRef.current) return;

    const valuesToSave = isQuoteItemsSchemaName(schemaName)
      ? applyComputedQuoteLineTotal(draftValuesRef.current)
      : draftValuesRef.current;

    if (reminderEnabledMissingAt(valuesToSave)) {
      setError(t("reminderAtRequired"));
      if (!createReview) {
        setEditingField(REMINDER_AT_FIELD_API_NAME);
        if (editSnapshotRef.current == null) {
          setEditSnapshot(JSON.stringify(savedValuesRef.current));
        }
      }
      return;
    }

    const fieldToRestore = options?.fromFieldEdit
      ? (options.fieldApiName ?? editingFieldRef.current)
      : null;

    setEditingField(null);
    setEditSnapshot(null);

    isSavingRef.current = true;
    setIsSaving(true);
    setError(null);
    setSuccessMessage(null);

    const schemasResult = await getPilotSchemasAction();
    const freshSchema = schemasResult.ok
      ? schemasResult.schemas.find((item) => item.id === schemaId)
      : undefined;
    const validationSchema =
      freshSchema ??
      schemas.find((item) => item.id === schemaId) ??
      (liveSchema && liveSchema.id === schemaId ? liveSchema : null);

    if (validationSchema) {
      const missing = getMissingRequiredFields(validationSchema, valuesToSave);
      if (missing.length > 0) {
        isSavingRef.current = false;
        setIsSaving(false);
        setError(
          t("requiredFields", {
            fields: formatMissingRequiredFieldLabels(
              locale,
              validationSchema.apiName,
              missing,
            ),
          }),
        );
        if (fieldToRestore) {
          restoreFieldEdit(fieldToRestore);
        }
        return;
      }
    }

    const result = await updatePilotRecordAction({
      schemaId,
      recordId: record.id,
      values: valuesToSave,
    });

    isSavingRef.current = false;
    setIsSaving(false);

    if (!result.ok) {
      setError(formatRecordError(result.error));
      if (fieldToRestore) {
        restoreFieldEdit(fieldToRestore);
      }
      return;
    }

    const schemaForSerialize: CustomObjectSchemaListItem =
      freshSchema ??
      schemas.find((item) => item.id === schemaId) ??
      (liveSchema && liveSchema.id === schemaId
        ? liveSchema
        : {
            id: schemaId,
            name: schemaName,
            apiName: "",
            createdBy: null,
            updatedBy: null,
            createdAt: null,
            updatedAt: null,
            isDefault: false,
            attachmentsEnabled: true,
            fields: displayFields.map((field) => ({
              ...field,
              maxLength: null,
              createdBy: "system",
              updatedBy: "system",
              createdAt: "",
              updatedAt: "",
              lookup: field.lookup,
            })),
          });

    const updated = serializeRecordForMeta(
      schemaForSerialize,
      result.record,
      workspaceDefaultCurrency,
    );
    const nextValues = buildInitialRecordValues(updated, displayFields, schemaName);
    setSavedValues(nextValues);
    setDraftValuesTracked(nextValues);
    setEditingField(null);
    setEditSnapshot(null);
    let successText = createReview ? t("recordConfirmed") : t("changesSaved");
    if (schemaName === EVENTS_OBJECT_NAME) {
      const calendarResult = result as {
        eventCalendarSync?: { meetingLink: string | null };
        eventCalendarSyncWarning?: string;
      };
      if (calendarResult.eventCalendarSync?.meetingLink) {
        successText = `${successText} Google Calendar meeting created.`;
      } else if (calendarResult.eventCalendarSyncWarning) {
        setError(
          `Saved, but Google Calendar was not updated: ${calendarResult.eventCalendarSyncWarning}`,
        );
        successText = "";
      }
    }
    if (successText) {
      setSuccessMessage(successText);
    }
    if (createReview) {
      onCreateConfirmed?.(updated);
    } else {
      onUpdated(updated);
    }

    if (isQuoteItemsSchemaName(schemaName)) {
      const quoteId = valuesToSave.quote?.trim();
      if (quoteId && onQuoteItemsChanged) {
        await onQuoteItemsChanged(quoteId);
      }
    }
  }

  async function handleDiscardCreation() {
    if (!showCancelCreation || !onDiscard) {
      return;
    }

    setIsDiscarding(true);
    setError(null);

    try {
      const result = await discardPilotRecordAction({
        schemaId,
        recordId: record.id,
      });

      if (!result.ok) {
        const alreadyGone =
          result.error === "Record not found or could not be deleted." ||
          result.error === "Record not found.";
        if (alreadyGone) {
          onDiscard();
          return;
        }
        setError(result.error);
        return;
      }

      onDiscard();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not discard this record.",
      );
    } finally {
      setIsDiscarding(false);
    }
  }

  async function handleRefresh() {
    if (createReview || embeddedInPanel) {
      return;
    }

    const dirty =
      valuesSnapshot(draftValuesRef.current) !== valuesSnapshot(savedValuesRef.current);
    if (dirty) {
      setError(t("refreshBlockedDirty"));
      setSuccessMessage(null);
      return;
    }

    setIsRefreshing(true);
    setError(null);
    setSuccessMessage(null);

    try {
      const result = await getPilotRecordListMetaAction({
        schemaId,
        recordId: record.id,
      });

      if (!result.ok) {
        if (result.error === "Record not found." && onDeleted) {
          onDeleted();
          return;
        }
        setError(result.error);
        return;
      }

      const fresh = result.meta.records[0];
      if (!fresh) {
        if (onDeleted) {
          onDeleted();
        } else {
          setError("Record not found.");
        }
        return;
      }

      invalidatePilotPanelCache(pilotPanelCacheKeys.relations(schemaId, record.id));
      invalidatePilotPanelCache(pilotPanelCacheKeys.attachments(schemaId, record.id));
      invalidatePilotPanelCache(
        pilotPanelCacheKeys.attachmentCount(schemaId, record.id),
      );
      setSideDataRefreshToken((current) => current + 1);

      auditHydratedRecordIdRef.current = record.id;

      const nextValues = buildInitialRecordValues(fresh, displayFields, schemaName);
      setSavedValues(nextValues);
      setDraftValuesTracked(nextValues);
      setEditingField(null);
      setEditSnapshot(null);
      onUpdated(fresh);
    } finally {
      setIsRefreshing(false);
    }
  }

  async function performDeleteRecord() {
    if (!showDeleteRecord || !onDeleted) {
      return;
    }

    setIsDeleting(true);
    setError(null);

    try {
      const result = await discardPilotRecordAction({
        schemaId,
        recordId: record.id,
      });

      if (!result.ok) {
        setError(result.error);
        return;
      }

      setDeleteConfirmOpen(false);
      onDeleted();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not delete this record.",
      );
    } finally {
      setIsDeleting(false);
    }
  }

  const deleteRecordLabel = record.name.trim() || schemaName;

  function renderFieldRows(fieldList: PilotRecordListField[]) {
    return fieldList.map((field) => {
      const lookupTargetSchemaId =
        field.type === "lookup" && field.lookup
          ? resolveLookupTargetSchemaId(field, schemas)
          : null;
      const lookupTargetSchema = lookupTargetSchemaId
        ? schemas.find((item) => item.id === lookupTargetSchemaId)
        : null;
      const fieldCanEdit = canEditPilotRecordField(
        field,
        permissions,
        schemaId,
        schemaName,
      );
      const fieldIsEditing = createReview
        ? fieldCanEdit
        : editingField === field.apiName;
      const canCreateLookup = Boolean(
        lookupTargetSchemaId &&
          lookupTargetSchema &&
          getEffectiveSchemaPermissions(permissions, lookupTargetSchemaId).canCreate &&
          onCreateLookupRecord,
      );

      return (
        <PilotRecordFieldRow
          key={field.apiName}
          field={field}
          workspaceDefaultCurrency={workspaceDefaultCurrency}
          value={draftValues[field.apiName] ?? ""}
          values={draftValues}
          canEdit={fieldCanEdit}
          isEditing={fieldIsEditing}
          showEditActions={!createReview}
          disabled={
            isSaving ||
            (!createReview &&
              editingField !== null &&
              editingField !== field.apiName)
          }
          onStartEdit={() => startEdit(field.apiName)}
          onCancelEdit={cancelEdit}
          onCommitEdit={commitAndSaveEdit}
          onChange={(value) =>
            setDraftValuesTracked({ ...draftValuesRef.current, [field.apiName]: value })
          }
          onValuesChange={handleValuesChange}
          schemas={schemas}
          onOpenLinkedRecord={onOpenLinkedRecord}
          canCreateLookup={canCreateLookup}
          onCreateLookupRecord={
            canCreateLookup && lookupTargetSchemaId && lookupTargetSchema && onCreateLookupRecord
              ? () => {
                  onCreateLookupRecord({
                    targetSchemaId: lookupTargetSchemaId,
                    targetSchemaName: lookupTargetSchema.name,
                    parentSchemaId: schemaId,
                    parentRecordId: record.id,
                    parentFieldApiName: field.apiName,
                    applyToParentValues: (patch) =>
                      handleValuesChange({ ...draftValuesRef.current, ...patch }),
                  });
                }
              : undefined
          }
          canRegenerateAi={canEdit && !createReview && aiConfigured && Boolean(onRegenerateAiField)}
          aiConfigured={aiConfigured}
          onRegenerateAiField={(fieldApiName) => void handleRegenerateAiField(fieldApiName)}
          regeneratingAiField={regeneratingAiField}
        />
      );
    });
  }

  return (
    <article
      className={cn(
        "pilot-record-card",
        showExpanded && "pilot-record-card--expanded",
        embeddedInPanel && "pilot-record-card--panel-embedded",
      )}
    >
      {!embeddedInPanel ? (
      <>
      <div className="pilot-record-card-compact">
        {!showExpanded && hasAiFieldUpdate ? (
          <span
            className="pilot-record-card-ai-update-dot"
            aria-label={t("aiFieldUpdateDotAria")}
            title={t("aiFieldUpdateDotAria")}
          />
        ) : null}
        <div className="pilot-record-card-title">
          {showObjectType ? (
            <span className="pilot-record-card-type">{schemaName}</span>
          ) : null}
          <span className="pilot-record-card-name">{record.name}</span>
        </div>
        {cardDisplay.metaLine ? (
          <span className="pilot-record-card-meta">{cardDisplay.metaLine}</span>
        ) : (
          <span className="pilot-record-card-meta pilot-record-card-meta--empty" />
        )}
        {cardDisplay.badge ? (
          <span className="pilot-record-card-badge">{cardDisplay.badge}</span>
        ) : (
          <span className="pilot-record-card-badge pilot-record-card-badge--empty" />
        )}
        <span className="pilot-record-card-time">
          {record.updatedAt
            ? formatRelativeTimeFromIso(record.updatedAt, locale)
            : record.relativeTime || ""}
        </span>
        {!createReview && showExpanded && onOpenNotesPanel ? (
          <div className="pilot-record-card-chrome">
            <RecordChromeNotesAttachmentsPair
              notesLabel={t("notes")}
              attachmentsLabel={t("attachments")}
              notesPressed={notesPanelOpen}
              attachmentsPressed={attachmentsSidePanelOpen}
              showAttachments={
                Boolean(onOpenAttachmentsPanel) && liveSchema?.attachmentsEnabled !== false
              }
              onNotes={() =>
                onOpenNotesPanel(
                  notesPanelOpen
                    ? null
                    : { schemaId, recordId: record.id, recordName: record.name },
                )
              }
              onAttachments={
                onOpenAttachmentsPanel
                  ? () =>
                      onOpenAttachmentsPanel(
                        attachmentsSidePanelOpen
                          ? null
                          : { schemaId, recordId: record.id, recordName: record.name },
                      )
                  : undefined
              }
            />
          </div>
        ) : null}
        <div className="pilot-record-card-actions">
          {!createReview ? (
            <button
              type="button"
              className="pilot-record-refresh-btn"
              aria-label={isRefreshing ? t("refreshingAria") : t("refreshAria")}
              aria-busy={isRefreshing}
              disabled={isRefreshing || isSaving || isDiscarding || isDeleting}
              onClick={(event) => {
                event.stopPropagation();
                void handleRefresh();
              }}
            >
              <RefreshCw
                className={cn(
                  "pilot-record-refresh-icon",
                  isRefreshing && "pilot-record-refresh-icon--spinning",
                )}
                strokeWidth={2}
                aria-hidden
              />
            </button>
          ) : null}
          {recordShareUrl && !createReview ? (
            <CopyRecordLinkButton shareUrl={recordShareUrl} size="card" />
          ) : null}
          {onOpenLinkedRecord ? (
            <button
              type="button"
              className="pilot-record-open-btn"
              onClick={(event) => {
                event.stopPropagation();
                onOpenLinkedRecord(schemaId, record.id);
              }}
            >
              {t("open")}
            </button>
          ) : null}
          {showWriteEmail ? (
            <button
              type="button"
              data-testid="record-write-email"
              className="pilot-record-write-email-btn"
              aria-label={tCompose("writeEmail")}
              title={gmailConnected ? tCompose("writeEmail") : tCompose("connectGmail")}
              onClick={handleWriteEmailClick}
            >
              <Mail className="size-3.5" strokeWidth={1.75} aria-hidden />
            </button>
          ) : null}
          <button
            type="button"
            className="pilot-record-more-btn"
            aria-expanded={expanded}
            onClick={onToggle}
          >
            {t("more")}
            <ChevronDown
              className={cn(
                "pilot-record-more-caret",
                expanded && "pilot-record-more-caret--open",
              )}
              strokeWidth={2}
              aria-hidden
            />
          </button>
        </div>
      </div>
      {error && !showExpanded ? (
        <p className="pilot-record-expanded-error pilot-record-compact-error">{error}</p>
      ) : null}
      </>
      ) : null}

      {showExpanded ? (
        <div className="pilot-record-card-expanded">
          {schemaName === "Companies" &&
          String(draftValues.bodacc_alert ?? "").toLowerCase() === "true" ? (
            <RegistryPendingChangesBanner
              recordId={record.id}
              schemaName={schemaName}
              bodaccAlert
            />
          ) : null}
          <div className="pilot-record-field-list">{renderFieldRows(displayFields)}</div>

          {!createReview &&
          (onOpenRelatedPanel ||
            ((onOpenAttachmentsPanel || attachmentsInline) &&
              liveSchema?.attachmentsEnabled !== false &&
              !(
                hideAttachmentsToggle &&
                (!attachmentsInline || !attachmentsInlineOpen)
              ))) ? (
            <div
              className={cn(
                "pilot-record-meta-row",
                !onOpenRelatedPanel && "pilot-record-meta-row--attachments-only",
                attachmentsInline && "pilot-record-meta-row--panel-stacked",
              )}
            >
              {onOpenRelatedPanel ? (
                <PilotRecordRelatedSection
                  schemaId={schemaId}
                  recordId={record.id}
                  recordName={record.name}
                  activePanel={relatedPanel}
                  onOpenPanel={onOpenRelatedPanel}
                  refreshToken={sideDataRefreshToken}
                  showWhenEmpty={attachmentsInline}
                />
              ) : null}
              {(onOpenAttachmentsPanel || attachmentsInline) &&
              liveSchema?.attachmentsEnabled !== false &&
              !(
                hideAttachmentsToggle &&
                (!attachmentsInline || !attachmentsInlineOpen)
              ) ? (
                <PilotRecordAttachmentsSection
                  schemaId={schemaId}
                  recordId={record.id}
                  recordName={record.name}
                  sidePanelOpen={attachmentsSidePanelOpen}
                  refreshToken={attachmentsRefreshToken + sideDataRefreshToken}
                  onOpenSidePanel={onOpenAttachmentsPanel}
                  forceInline={attachmentsInline}
                  canUpdate={schemaPermissions.canUpdate}
                  hideToggle={hideAttachmentsToggle}
                  inlineOpen={attachmentsInlineOpen}
                />
              ) : null}
            </div>
          ) : null}

          {showSystemSection ? (
            <div className="pilot-record-collapsible-section pilot-record-system-section">
              <button
                type="button"
                className="pilot-record-collapsible-section-toggle"
                aria-expanded={systemFieldsExpanded}
                onClick={() => setSystemFieldsExpanded((open) => !open)}
              >
                {t("system")}
                <ChevronDown
                  className={cn(
                    "pilot-record-more-caret",
                    systemFieldsExpanded && "pilot-record-more-caret--open",
                  )}
                  strokeWidth={2}
                  aria-hidden
                />
              </button>
              {systemFieldsExpanded ? (
                <div className="pilot-record-field-list pilot-record-field-list--subsection">
                  {recordMetadata.map((field) => (
                    <PilotRecordSystemFieldRow
                      key={field.label}
                      label={field.label}
                      value={field.value}
                    />
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          {error ? <p className="pilot-record-expanded-error">{error}</p> : null}
          {successMessage ? (
            <p className="pilot-record-expanded-success">{successMessage}</p>
          ) : null}

          {(canEdit && createReview) ||
          showDeleteRecord ||
          showCancelCreation ? (
            <div
              className={cn(
                "pilot-record-expanded-footer",
                showCancelCreation &&
                  canEdit &&
                  "pilot-record-expanded-footer--split",
              )}
            >
              {showCancelCreation ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isSaving || isDiscarding || isDeleting}
                  onClick={() => void handleDiscardCreation()}
                >
                  {isDiscarding ? t("cancelling") : t("cancel")}
                </Button>
              ) : showDeleteRecord ? (
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="pilot-record-delete-btn"
                  disabled={isSaving || isDiscarding || isDeleting}
                  aria-label={t("delete")}
                  onClick={() => setDeleteConfirmOpen(true)}
                >
                  <Trash2 className="size-4" strokeWidth={1.75} aria-hidden />
                </Button>
              ) : null}
              {canEdit && createReview ? (
                <div className="pilot-record-expanded-footer-actions">
                  <Button
                    type="button"
                    size="sm"
                    disabled={isSaving || isDiscarding || isDeleting}
                    onClick={() => void handleSave()}
                  >
                    {isSaving ? t("confirming") : t("confirm")}
                  </Button>
                </div>
              ) : null}
            </div>
          ) : !canEdit ? (
            <p className="pilot-record-expanded-readonly">{t("viewOnly")}</p>
          ) : null}
        </div>
      ) : null}

      <ConfirmDialog
        open={deleteConfirmOpen}
        title={t("deleteRecordTitle")}
        description={t("deleteRecordBody", { name: deleteRecordLabel })}
        confirmLabel={t("delete")}
        pending={isDeleting}
        onClose={() => {
          if (!isDeleting) {
            setDeleteConfirmOpen(false);
          }
        }}
        onConfirm={() => void performDeleteRecord()}
      />
    </article>
  );
}

