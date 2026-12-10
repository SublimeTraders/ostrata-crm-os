"use client";

import { CheckCircle2, Loader2, Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";

import {
  getEmailComposeGmailStatusAction,
  regenerateEmailDraftAction,
  sendPilotEmailAction,
} from "@/app/[locale]/dashboard/operations/email-compose-actions";
import { PilotLookupSpinner } from "@/components/operations/pilot-lookup-spinner";
import { Button } from "@/components/ui/button";
import { InfoHint } from "@/components/ui/info-hint";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Link } from "@/i18n/navigation";
import { usePagedLookup } from "@/lib/operations/use-paged-lookup";
import { CONTACTS_OBJECT_NAME } from "@/lib/workspace/contacts-schema";
import type {
  PilotEmailComposeCcContact,
  PilotEmailComposeMeta,
} from "@/lib/operations/types";
import { cn } from "@/lib/utils";

type ContactOption = { id: string; name: string; email?: string };

type Props = {
  meta: PilotEmailComposeMeta;
  contactsSchemaId: string;
  readOnly?: boolean;
  onMetaChange: (meta: PilotEmailComposeMeta) => void;
  /** When set, shows a dismiss control after a successful send (live-view sheet). */
  onDismiss?: () => void;
  className?: string;
};

function stripMarkdownForEmail(text: string): string {
  return text
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/\*(.+?)\*/g, "$1")
    .replace(/^#+\s+/gm, "")
    .trim();
}

function EmailComposeContactPicker({
  testId,
  label,
  contactsSchemaId,
  selectedContactId,
  selectedLabel,
  selectedEmail,
  disabled,
  onSelect,
}: {
  testId: string;
  label: string;
  contactsSchemaId: string;
  selectedContactId: string;
  selectedLabel: string;
  selectedEmail: string;
  disabled?: boolean;
  onSelect: (contact: ContactOption) => void;
}) {
  const listboxId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const {
    records: options,
    isLoading: loading,
    isLoadingMore,
    hasMore,
    onListScroll,
  } = usePagedLookup({
    targetSchemaId: contactsSchemaId,
    query: query.trim() || undefined,
    enabled: open && Boolean(contactsSchemaId),
    prefetch: Boolean(contactsSchemaId),
  });

  useEffect(() => {
    if (!open) return;
    function onDocClick(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  const displayValue = open ? query : selectedLabel;
  const placeholder =
    selectedEmail && selectedLabel !== selectedEmail ? selectedEmail : selectedLabel;

  return (
    <div
      ref={rootRef}
      className={cn(
        "pilot-record-field-row pilot-record-field-row--editing pilot-email-compose-row",
        open && "pilot-email-compose-row--open",
      )}
    >
      <label className="pilot-record-field-label" htmlFor={`${testId}-input`}>
        {label}
      </label>
      <div className="pilot-record-field-value-wrap">
        <div className="pilot-lookup-wrap">
          <div
            className={cn("pilot-lookup-control", open && "pilot-lookup-control--open")}
          >
            <input
              id={`${testId}-input`}
              data-testid={testId}
              type="text"
              className="pilot-lookup-input"
              value={displayValue}
              placeholder={placeholder || undefined}
              disabled={disabled}
              aria-expanded={open}
              aria-controls={listboxId}
              onFocus={() => {
                if (!disabled) {
                  setQuery("");
                  setOpen(true);
                }
              }}
              onChange={(event) => {
                setQuery(event.target.value);
                setOpen(true);
              }}
            />
          </div>
          {open && !disabled ? (
            <ul
              id={listboxId}
              className="pilot-lookup-dropdown"
              role="listbox"
              onScroll={onListScroll}
            >
              {loading && options.length === 0 && !hasMore ? (
                <li>
                  <PilotLookupSpinner />
                </li>
              ) : options.length === 0 && !hasMore ? (
                <li className="pilot-lookup-dropdown-empty">—</li>
              ) : (
                <>
                  {options.map((option) => (
                    <li key={option.id}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={option.id === selectedContactId}
                        className={cn(
                          "pilot-lookup-dropdown-option",
                          option.id === selectedContactId &&
                            "pilot-lookup-dropdown-option--selected",
                        )}
                        onClick={() => {
                          onSelect(option);
                          setOpen(false);
                          setQuery("");
                        }}
                      >
                        {option.name}
                      </button>
                    </li>
                  ))}
                  {hasMore ? (
                    <li>
                      {isLoadingMore ? (
                        <PilotLookupSpinner compact label="Loading more" />
                      ) : (
                        <div className="pilot-lookup-load-more" aria-hidden />
                      )}
                    </li>
                  ) : null}
                </>
              )}
            </ul>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function EmailComposeCcLookup({
  contactsSchemaId,
  excludeContactId,
  selected,
  disabled,
  label,
  placeholder,
  removeCcLabel,
  onAdd,
  onRemove,
}: {
  contactsSchemaId: string;
  excludeContactId: string;
  selected: PilotEmailComposeCcContact[];
  disabled?: boolean;
  label: string;
  placeholder: string;
  removeCcLabel: (name: string) => string;
  onAdd: (contact: ContactOption) => void;
  onRemove: (contactId: string) => void;
}) {
  const listboxId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const {
    records: loadedOptions,
    isLoading: loading,
    isLoadingMore,
    hasMore,
    onListScroll,
  } = usePagedLookup({
    targetSchemaId: contactsSchemaId,
    query: query.trim() || undefined,
    enabled: open && Boolean(contactsSchemaId) && !disabled,
    prefetch: Boolean(contactsSchemaId) && !disabled,
  });

  const selectedIds = useMemo(
    () => new Set(selected.map((item) => item.contactId)),
    [selected],
  );
  const options = loadedOptions.filter(
    (record) => record.id !== excludeContactId && !selectedIds.has(record.id),
  );

  useEffect(() => {
    if (!open) return;
    function onDocClick(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  return (
    <div
      ref={rootRef}
      className={cn(
        "pilot-record-field-row pilot-record-field-row--editing pilot-email-compose-row",
        open && "pilot-email-compose-row--open",
      )}
    >
      <label className="pilot-record-field-label" htmlFor="email-compose-cc-input">
        {label}
      </label>
      <div className="pilot-record-field-value-wrap">
        <div className="pilot-lookup-wrap">
          <div
            className={cn(
              "pilot-lookup-control pilot-email-compose-cc-control",
              open && "pilot-lookup-control--open",
            )}
            data-testid="email-compose-cc"
          >
            {selected.map((item) => (
              <span key={item.contactId} className="pilot-email-compose-cc-chip">
                {item.name}
                {!disabled ? (
                  <button
                    type="button"
                    className="pilot-email-compose-cc-chip-remove"
                    aria-label={removeCcLabel(item.name)}
                    onClick={() => onRemove(item.contactId)}
                  >
                    ×
                  </button>
                ) : null}
              </span>
            ))}
            {!disabled ? (
              <input
                id="email-compose-cc-input"
                type="text"
                className="pilot-lookup-input pilot-email-compose-cc-input"
                value={query}
                placeholder={selected.length === 0 ? placeholder : undefined}
                aria-expanded={open}
                aria-controls={listboxId}
                disabled={!contactsSchemaId}
                onFocus={() => {
                  if (!contactsSchemaId) return;
                  setQuery("");
                  setOpen(true);
                }}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setOpen(true);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    setOpen(false);
                  }
                }}
              />
            ) : selected.length === 0 ? (
              <span className="pilot-email-compose-cc-empty">—</span>
            ) : null}
          </div>
          {open && !disabled && contactsSchemaId ? (
            <ul
              id={listboxId}
              className="pilot-lookup-dropdown"
              role="listbox"
              onScroll={onListScroll}
            >
              {loading && options.length === 0 && !hasMore ? (
                <li>
                  <PilotLookupSpinner />
                </li>
              ) : options.length === 0 && !hasMore ? (
                <li className="pilot-lookup-dropdown-empty">—</li>
              ) : (
                <>
                  {options.map((option) => (
                    <li key={option.id}>
                      <button
                        type="button"
                        role="option"
                        className="pilot-lookup-dropdown-option"
                        onClick={() => {
                          onAdd(option);
                          setQuery("");
                          setOpen(false);
                        }}
                      >
                        {option.name}
                      </button>
                    </li>
                  ))}
                  {hasMore ? (
                    <li>
                      {isLoadingMore ? (
                        <PilotLookupSpinner compact label="Loading more" />
                      ) : (
                        <div className="pilot-lookup-load-more" aria-hidden />
                      )}
                    </li>
                  ) : null}
                </>
              )}
            </ul>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function PilotEmailComposePanel({
  meta,
  contactsSchemaId,
  readOnly = false,
  onMetaChange,
  onDismiss,
  className,
}: Props) {
  const t = useTranslations("operations.emailCompose");
  const [subject, setSubject] = useState(meta.subject);
  const [body, setBody] = useState(meta.body);
  const [toEmail, setToEmail] = useState(meta.toEmail);
  const [instructions, setInstructions] = useState(meta.instructions ?? "");
  const [contactId, setContactId] = useState(meta.contactId);
  const [contactName, setContactName] = useState(meta.contactName);
  const [cc, setCc] = useState<PilotEmailComposeCcContact[]>(meta.cc);
  const [busy, setBusy] = useState<"subject" | "body" | "both" | "send" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [contextOpen, setContextOpen] = useState(false);
  const fromAccountsHydratedRef = useRef(false);

  const isDraft = meta.status === "draft";
  const isSent = meta.status === "sent";
  const isCancelled = meta.status === "cancelled";
  const editable = isDraft && !readOnly;
  const fromAccounts = meta.fromAccounts ?? [];
  const canPickFrom = editable && fromAccounts.length > 1;
  const selectedFromId =
    meta.fromConnectionId ??
    fromAccounts.find((account) => account.isPrimary)?.connectionId ??
    fromAccounts[0]?.connectionId ??
    "";
  const selectedFromEmail =
    fromAccounts.find((account) => account.connectionId === selectedFromId)?.email ??
    meta.fromEmail ??
    null;

  const canSend =
    editable &&
    meta.gmailConnected &&
    toEmail.trim().length > 0 &&
    subject.trim().length > 0 &&
    body.trim().length > 0 &&
    busy === null;

  useEffect(() => {
    setSubject(meta.subject);
    setBody(meta.body);
    setToEmail(meta.toEmail);
    setInstructions(meta.instructions ?? "");
    setContactId(meta.contactId);
    setContactName(meta.contactName);
    setCc(meta.cc);
  }, [meta]);

  useEffect(() => {
    if (!editable || !meta.gmailConnected) return;
    if ((meta.fromAccounts?.length ?? 0) > 0) {
      fromAccountsHydratedRef.current = true;
      return;
    }
    if (fromAccountsHydratedRef.current) return;
    fromAccountsHydratedRef.current = true;
    let cancelled = false;
    void (async () => {
      const status = await getEmailComposeGmailStatusAction();
      if (cancelled || status.fromAccounts.length === 0) return;
      const preferred =
        meta.fromConnectionId ??
        status.primaryConnectionId ??
        status.fromAccounts[0]?.connectionId ??
        null;
      const selected =
        status.fromAccounts.find((account) => account.connectionId === preferred) ??
        status.fromAccounts[0]!;
      onMetaChange({
        ...meta,
        fromAccounts: status.fromAccounts,
        fromConnectionId: selected.connectionId,
        fromEmail: selected.email,
        gmailConnected: status.gmailConnected,
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [
    editable,
    meta,
    meta.fromAccounts?.length,
    meta.fromConnectionId,
    meta.gmailConnected,
    onMetaChange,
  ]);

  const ccContactIds = useMemo(() => cc.map((item) => item.contactId), [cc]);

  const handleFromChange = useCallback(
    (connectionId: string) => {
      if (!editable) return;
      const account = fromAccounts.find((item) => item.connectionId === connectionId);
      if (!account) return;
      onMetaChange({
        ...meta,
        fromConnectionId: account.connectionId,
        fromEmail: account.email,
      });
    },
    [editable, fromAccounts, meta, onMetaChange],
  );

  const runRegenerate = useCallback(
    async (regenerate: "subject" | "body" | "both") => {
      if (!editable) return;
      setBusy(regenerate);
      setError(null);
      try {
        const result = await regenerateEmailDraftAction({
          meta,
          subject,
          body,
          instructions,
          contactId,
          toEmail,
          ccContactIds,
          regenerate,
        });
        if (!result.ok) {
          setError(result.error);
          return;
        }
        onMetaChange(result.meta);
      } finally {
        setBusy(null);
      }
    },
    [body, ccContactIds, contactId, editable, instructions, meta, onMetaChange, subject, toEmail],
  );

  const handleSend = useCallback(async () => {
    if (!canSend) return;
    setBusy("send");
    setError(null);
    try {
      const result = await sendPilotEmailAction({
        meta,
        subject: subject.trim(),
        body: stripMarkdownForEmail(body),
        toEmail: toEmail.trim(),
        ccEmails: cc.map((item) => item.email).filter(Boolean),
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onMetaChange(result.meta);
    } finally {
      setBusy(null);
    }
  }, [body, canSend, cc, meta, onMetaChange, subject, toEmail]);

  const handleCancel = useCallback(() => {
    if (!editable) return;
    onMetaChange({ ...meta, status: "cancelled" });
  }, [editable, meta, onMetaChange]);

  if (isCancelled) {
    return (
      <p className="mt-[length:var(--space-3)] text-[length:var(--text-sm)] text-[var(--fg-3)]">
        {t("cancelled")}
      </p>
    );
  }

  if (isSent && onDismiss) {
    return (
      <div
        data-testid="email-compose-panel"
        className={cn("pilot-email-compose-panel pilot-email-compose-panel--sheet-sent", className)}
      >
        <div className="pilot-email-compose-sheet-sent">
          <div className="pilot-email-compose-sheet-sent-main">
            <CheckCircle2
              className="pilot-email-compose-sheet-sent-icon"
              strokeWidth={1.75}
              aria-hidden
            />
            <div className="pilot-email-compose-sheet-sent-copy">
              <span className="pilot-success-badge">{t("sentTitle")}</span>
              <p className="pilot-email-compose-sheet-sent-message">
                {t("sentNote", { name: contactName })}
              </p>
              {selectedFromEmail || meta.fromEmail ? (
                <p className="pilot-email-compose-sheet-sent-from">
                  {t("fromGmail", { email: selectedFromEmail ?? meta.fromEmail! })}
                </p>
              ) : null}
            </div>
          </div>
          <div className="pilot-email-compose-sent-footer">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              data-testid="email-compose-dismiss"
              onClick={onDismiss}
            >
              {t("sentDismiss")}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="email-compose-panel"
      className={cn(
        "pilot-email-compose-panel",
        contextOpen && "pilot-email-compose-panel--open",
        isSent && "pilot-email-compose-panel--sent",
        className,
      )}
    >
      <div className="pilot-email-compose-header">
        <span className="pilot-email-compose-title">
          {isSent ? t("sentTitle") : t("draftTitle")}
        </span>
        {canPickFrom ? (
          <div className="pilot-email-compose-from-picker">
            <span className="pilot-email-compose-from-label">{t("fromLabel")}</span>
            <Select
              value={selectedFromId}
              disabled={busy !== null}
              onValueChange={handleFromChange}
            >
              <SelectTrigger
                size="sm"
                data-testid="email-compose-from"
                aria-label={t("fromSelectAria")}
                className="pilot-email-compose-from-select"
              >
                <SelectValue placeholder={t("fromSelectPlaceholder")}>
                  {selectedFromEmail
                    ? t("fromAccount", { email: selectedFromEmail })
                    : null}
                </SelectValue>
              </SelectTrigger>
              <SelectContent align="end">
                {fromAccounts.map((account) => (
                  <SelectItem key={account.connectionId} value={account.connectionId}>
                    {account.isPrimary
                      ? t("fromAccountPrimary", { email: account.email })
                      : t("fromAccount", { email: account.email })}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : selectedFromEmail || meta.fromEmail ? (
          <span className="pilot-email-compose-from">
            {t("fromGmail", { email: selectedFromEmail ?? meta.fromEmail! })}
          </span>
        ) : null}
      </div>

      {isSent ? (
        <p className="pilot-email-compose-sent-note pilot-success-lead">
          {t("sentNote", { name: contactName })}
        </p>
      ) : (
        <>
          <div className="pilot-email-compose-fields">
            <EmailComposeContactPicker
              testId="email-compose-to"
              label={t("sentTo")}
              contactsSchemaId={contactsSchemaId}
              selectedContactId={contactId}
              selectedLabel={contactName}
              selectedEmail={toEmail}
              disabled={!editable || busy !== null}
              onSelect={(option) => {
                setContactId(option.id);
                setContactName(option.name);
                if (option.email) {
                  setToEmail(option.email);
                }
              }}
            />

            <EmailComposeCcLookup
              contactsSchemaId={contactsSchemaId}
              excludeContactId={contactId}
              selected={cc}
              disabled={!editable || busy !== null}
              label={t("cc")}
              placeholder={t("ccPlaceholder")}
              removeCcLabel={(name) => t("removeCc", { name })}
              onAdd={(option) => {
                if (cc.some((item) => item.contactId === option.id)) {
                  return;
                }
                setCc((prev) => [
                  ...prev,
                  {
                    contactId: option.id,
                    name: option.name,
                    email: option.email ?? "",
                  },
                ]);
              }}
              onRemove={(contactIdToRemove) => {
                setCc((prev) =>
                  prev.filter((entry) => entry.contactId !== contactIdToRemove),
                );
              }}
            />

            <div className="pilot-record-field-row pilot-record-field-row--editing pilot-email-compose-row">
              <div className="pilot-email-compose-label-with-hint">
                <label className="pilot-record-field-label" htmlFor="email-compose-instructions">
                  {t("instructions")}
                </label>
                <InfoHint label={t("instructionsHintLabel")}>
                  <p className="font-medium text-[var(--fg-1)]">{t("instructionsHintTitle")}</p>
                  <p className="mt-[length:var(--space-2)]">{t("instructionsHintBody")}</p>
                </InfoHint>
              </div>
              <div className="pilot-record-field-value-wrap">
                <Input
                  id="email-compose-instructions"
                  data-testid="email-compose-instructions"
                  type="text"
                  className="pilot-record-field-input h-7"
                  value={instructions}
                  disabled={!editable || busy !== null}
                  placeholder={t("instructionsPlaceholder")}
                  onChange={(event) => setInstructions(event.target.value)}
                />
              </div>
            </div>

            <div className="pilot-record-field-row pilot-record-field-row--editing pilot-email-compose-row">
              <label className="pilot-record-field-label" htmlFor="email-compose-subject">
                {t("subject")}
              </label>
              <div className="pilot-record-field-value-wrap">
                <Input
                  id="email-compose-subject"
                  data-testid="email-compose-subject"
                  type="text"
                  className="pilot-record-field-input h-7"
                  value={subject}
                  disabled={!editable || busy !== null}
                  onChange={(event) => setSubject(event.target.value)}
                />
              </div>
            </div>

            <div className="pilot-record-field-row pilot-record-field-row--editing pilot-email-compose-row pilot-email-compose-row--body">
              <label className="pilot-record-field-label" htmlFor="email-compose-body">
                {t("message")}
              </label>
              <div className="pilot-record-field-value-wrap">
                <div className="pilot-email-compose-body-wrap">
                  <textarea
                    id="email-compose-body"
                    data-testid="email-compose-body"
                    className="pilot-email-compose-textarea"
                    rows={5}
                    value={body}
                    disabled={!editable || busy !== null}
                    placeholder={t("bodyPlaceholder")}
                    onChange={(event) => setBody(event.target.value)}
                  />
                  {editable ? (
                    <button
                      type="button"
                      data-testid="email-compose-draft-with-ai"
                      className="pilot-record-field-icon-btn pilot-email-compose-body-sparkle"
                      aria-label={t("draftWithAi")}
                      title={t("draftWithAi")}
                      disabled={busy !== null}
                      onClick={() => void runRegenerate("both")}
                    >
                      {busy === "body" || busy === "both" ? (
                        <Loader2 className="size-3.5 animate-spin" aria-hidden />
                      ) : (
                        <Sparkles className="size-3.5" aria-hidden />
                      )}
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          </div>

          {meta.gmailHistoryCount != null && meta.gmailHistoryCount > 0 ? (
            <div className="pilot-email-compose-context">
              <button
                type="button"
                className="pilot-record-collapsible-section-toggle"
                aria-expanded={contextOpen}
                onClick={() => setContextOpen((open) => !open)}
              >
                {t("contextUsed", { count: meta.gmailHistoryCount })}
              </button>
              {contextOpen ? (
                <p className="pilot-email-compose-context-body">{t("contextGmailHint")}</p>
              ) : null}
            </div>
          ) : null}

          {!meta.gmailConnected ? (
            <p className="pilot-email-compose-connect">
              {t("connectGmail")}{" "}
              <Link
                href="/dashboard/personal/connect"
                data-testid="email-compose-gmail-connect"
                className="pilot-email-compose-connect-link"
              >
                {t("connectGmailLink")}
              </Link>
            </p>
          ) : null}

          {error ? <p className="pilot-record-expanded-error">{error}</p> : null}

          {editable ? (
            <div className="pilot-record-expanded-footer">
              <div className="pilot-record-expanded-footer-actions">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  data-testid="email-compose-cancel"
                  disabled={busy !== null}
                  onClick={handleCancel}
                >
                  {t("cancel")}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  data-testid="email-compose-send"
                  disabled={!canSend}
                  onClick={() => void handleSend()}
                >
                  {busy === "send" ? (
                    <Loader2 className="size-3.5 animate-spin" aria-hidden />
                  ) : null}
                  {t("send")}
                </Button>
              </div>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

export function resolveWriteEmailContactFromRecord(input: {
  schemaName: string;
  record: { id: string; name: string; customData: Record<string, string> };
}): { contactId: string; contactName: string; contactEmail: string } | null {
  if (input.schemaName === CONTACTS_OBJECT_NAME) {
    const email = input.record.customData.email?.trim() ?? "";
    if (!email) return null;
    return {
      contactId: input.record.id,
      contactName: input.record.name,
      contactEmail: email,
    };
  }
  return null;
}
