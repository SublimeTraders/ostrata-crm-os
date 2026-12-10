"use client";

import { MessageSquareWarning, Upload, X } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { createPortal } from "react-dom";

import {
  listMyOpenPlatformFeedbackTicketsAction,
  submitPlatformFeedbackAction,
} from "@/app/[locale]/dashboard/operations/submit-platform-feedback-actions";
import {
  CancelPlatformFeedbackTicketDialog,
  type CancelPlatformFeedbackTicketDialogTarget,
} from "@/components/operations/cancel-platform-feedback-ticket-dialog";
import { OperationsFeedbackPicklist } from "@/components/operations/operations-feedback-picklist";
import { PlatformFeedbackStatusBadge } from "@/components/operations/platform-feedback-status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  formatPlatformFeedbackIssueCode,
} from "@/lib/platform-feedback/issue-code";
import {
  PLATFORM_FEEDBACK_IMAGE_MAX_BYTES,
  PLATFORM_FEEDBACK_PRIORITIES,
  PLATFORM_FEEDBACK_TYPES,
  type PlatformFeedbackPriority,
  type PlatformFeedbackType,
  type PlatformFeedbackUserTicketSummary,
} from "@/lib/platform-feedback/types";
import { cn } from "@/lib/utils";
import { useClientOnly } from "@/lib/hooks/use-client-only";

type SubmitFeedbackModalProps = {
  open: boolean;
  onClose: () => void;
};

type FeedbackModalTab = "submit" | "open";

const OPEN_REQUEST_PRIORITY_CLASS: Partial<Record<PlatformFeedbackPriority, string>> = {
  major: "operations-feedback-open-priority--major",
  blocker: "operations-feedback-open-priority--blocker",
};

export function SubmitFeedbackModal({ open, onClose }: SubmitFeedbackModalProps) {
  const t = useTranslations("feedback");
  const tCommon = useTranslations("common");
  const typeOptions = React.useMemo(
    () =>
      PLATFORM_FEEDBACK_TYPES.map((value) => ({
        value,
        label: t(`types.${value}`),
      })),
    [t],
  );
  const priorityOptions = React.useMemo(
    () =>
      PLATFORM_FEEDBACK_PRIORITIES.map((value) => ({
        value,
        label: t(`priorities.${value}`),
      })),
    [t],
  );
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const mounted = useClientOnly();
  const [tab, setTab] = React.useState<FeedbackModalTab>("submit");

  const [subject, setSubject] = React.useState("");
  const [type, setType] = React.useState<PlatformFeedbackType>("bug_report");
  const [priority, setPriority] = React.useState<PlatformFeedbackPriority>("minor");
  const [description, setDescription] = React.useState("");
  const [imageFile, setImageFile] = React.useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  const [openTickets, setOpenTickets] = React.useState<PlatformFeedbackUserTicketSummary[]>([]);
  const [openLoading, setOpenLoading] = React.useState(false);
  const [openError, setOpenError] = React.useState<string | null>(null);
  const [cancelTarget, setCancelTarget] =
    React.useState<CancelPlatformFeedbackTicketDialogTarget | null>(null);

  const resetFormState = React.useCallback(() => {
    setSubject("");
    setType("bug_report");
    setPriority("minor");
    setDescription("");
    setImageFile(null);
    setImagePreviewUrl(null);
    setError(null);
    setSuccessMessage(null);
  }, []);

  const resetForm = React.useCallback(() => {
    resetFormState();
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }, [resetFormState]);

  const loadOpenTickets = React.useCallback(async () => {
    setOpenLoading(true);
    setOpenError(null);
    const result = await listMyOpenPlatformFeedbackTicketsAction();
    setOpenLoading(false);
    if (!result.ok) {
      setOpenError(result.error);
      return;
    }
    setOpenTickets(result.tickets);
  }, []);

  const [prevOpen, setPrevOpen] = React.useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (!open) {
      resetFormState();
      if (tab !== "submit") setTab("submit");
      if (openTickets.length > 0) setOpenTickets([]);
      if (openError !== null) setOpenError(null);
      if (openLoading) setOpenLoading(false);
    }
  }

  React.useEffect(() => {
    if (!open) {
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }, [open]);

  React.useEffect(() => {
    if (!open) {
      return;
    }
    queueMicrotask(() => {
      void loadOpenTickets();
    });
  }, [open, loadOpenTickets]);

  React.useEffect(() => {
    if (!imageFile) {
      return;
    }
    const objectUrl = URL.createObjectURL(imageFile);
    queueMicrotask(() => setImagePreviewUrl(objectUrl));
    return () => URL.revokeObjectURL(objectUrl);
  }, [imageFile]);

  if (!imageFile && imagePreviewUrl !== null) {
    setImagePreviewUrl(null);
  }

  React.useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !pending) {
        onClose();
      }
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose, pending]);

  function handleClose() {
    if (pending) return;
    onClose();
  }

  function handleImageSelected(file: File | undefined) {
    if (!file) {
      setImageFile(null);
      return;
    }
    if (!file.type.startsWith("image/")) {
      setError(t("errorImageOnly"));
      return;
    }
    if (file.size > PLATFORM_FEEDBACK_IMAGE_MAX_BYTES) {
      setError(t("errorImageSize"));
      return;
    }
    setError(null);
    setImageFile(file);
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSuccessMessage(null);

    const formData = new FormData();
    formData.append("subject", subject);
    formData.append("type", type);
    formData.append("description", description);
    if (type === "bug_report") {
      formData.append("priority", priority);
    }
    if (imageFile) {
      formData.append("image", imageFile);
    }

    startTransition(async () => {
      const result = await submitPlatformFeedbackAction(formData);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      resetForm();
      setSuccessMessage(t("submitSuccess"));
      setTab("open");
      await loadOpenTickets();
    });
  }

  if (!open || !mounted) {
    return null;
  }

  return createPortal(
    <>
      <div
        className="operations-feedback-overlay"
        role="presentation"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget && !pending) {
            handleClose();
          }
        }}
      >
      <div
        className="operations-feedback-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="operations-feedback-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="operations-feedback-header">
          <div className="operations-feedback-header-icon" aria-hidden="true">
            <MessageSquareWarning className="size-4" />
          </div>
          <div className="operations-feedback-header-copy">
            <h2 id="operations-feedback-title" className="operations-feedback-title">
              {t("title")}
            </h2>
            <p className="operations-feedback-subtitle">
              {t("subtitle")}
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="shrink-0 px-2"
            onClick={handleClose}
            disabled={pending}
            aria-label={t("close")}
          >
            <X className="size-4" />
          </Button>
        </header>

        <div
          className="operations-feedback-tabs"
          role="tablist"
          aria-label={t("tabsAria")}
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "submit"}
            className={cn(
              "operations-feedback-tab",
              tab === "submit" && "operations-feedback-tab--active",
            )}
            onClick={() => setTab("submit")}
            disabled={pending}
          >
            {t("tabNew")}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "open"}
            className={cn(
              "operations-feedback-tab",
              tab === "open" && "operations-feedback-tab--active",
            )}
            onClick={() => setTab("open")}
            disabled={pending}
          >
            {t("tabOpen")}
            {openTickets.length > 0 ? ` (${openTickets.length})` : ""}
          </button>
        </div>

        {tab === "submit" ? (
          <form className="operations-feedback-form" onSubmit={handleSubmit}>
            {error ? (
              <p className="operations-feedback-alert operations-feedback-alert--error" role="alert">
                {error}
              </p>
            ) : null}

            <div className="operations-feedback-body">
              <div className="operations-feedback-field">
                <label className="operations-feedback-field-label" htmlFor="feedback-subject">
                  {t("subject")}
                </label>
                <Input
                  id="feedback-subject"
                  value={subject}
                  onChange={(event) => setSubject(event.target.value)}
                  required
                  maxLength={200}
                  disabled={pending}
                  placeholder={t("subjectPlaceholder")}
                  className="h-10 bg-[var(--surface-2)]"
                />
              </div>

              <div
                className={cn(
                  "operations-feedback-field-row",
                  type !== "bug_report" && "operations-feedback-field-row--single",
                )}
              >
                <OperationsFeedbackPicklist
                  id="feedback-type"
                  label={t("type")}
                  value={type}
                  options={typeOptions}
                  disabled={pending}
                  onChange={setType}
                />

                {type === "bug_report" ? (
                  <OperationsFeedbackPicklist
                    id="feedback-priority"
                    label={t("priority")}
                    value={priority}
                    options={priorityOptions}
                    disabled={pending}
                    onChange={setPriority}
                    getOptionClassName={(value, selected) =>
                      selected && value === "major"
                        ? "operations-feedback-picklist-option--major"
                        : selected && value === "blocker"
                          ? "operations-feedback-picklist-option--blocker"
                          : undefined
                    }
                  />
                ) : null}
              </div>

              <div className="operations-feedback-field">
                <label className="operations-feedback-field-label" htmlFor="feedback-description">
                  {t("description")}
                </label>
                <textarea
                  id="feedback-description"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  required
                  maxLength={10000}
                  rows={3}
                  disabled={pending}
                  placeholder={t("descriptionPlaceholder")}
                  className="operations-feedback-textarea"
                />
              </div>

              <div className="operations-feedback-field">
                <span className="operations-feedback-field-label">
                  {t("screenshot")}{" "}
                  <span className="operations-feedback-field-hint">{t("screenshotHint")}</span>
                </span>
                <div className="operations-feedback-upload-row">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    disabled={pending}
                    onChange={(event) => handleImageSelected(event.target.files?.[0])}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={pending}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload className="size-4" aria-hidden />
                    {imageFile ? t("changeImage") : t("uploadImage")}
                  </Button>
                  {imageFile ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={pending}
                      onClick={() => {
                        setImageFile(null);
                        if (fileInputRef.current) fileInputRef.current.value = "";
                      }}
                    >
                      {t("remove")}
                    </Button>
                  ) : null}
                  {imagePreviewUrl ? (
                    <div className="operations-feedback-image-preview">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={imagePreviewUrl} alt={t("screenshotPreview")} />
                      <span className="truncate text-[length:var(--text-xs)] text-[var(--fg-2)]">
                        {imageFile?.name}
                      </span>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="operations-feedback-footer">
              <Button type="button" variant="secondary" disabled={pending} onClick={handleClose}>
                {tCommon("cancel")}
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? t("sending") : t("submit")}
              </Button>
            </div>
          </form>
        ) : (
          <div className="operations-feedback-open-panel" role="tabpanel">
            {successMessage ? (
              <p
                className="operations-feedback-alert operations-feedback-alert--success"
                role="status"
              >
                {successMessage}
              </p>
            ) : null}

            {openError ? (
              <p className="operations-feedback-alert operations-feedback-alert--error" role="alert">
                {openError}
              </p>
            ) : null}

            <div className="operations-feedback-body">
              {openLoading ? (
                <p className="operations-feedback-open-empty">{t("loadingOpen")}</p>
              ) : openTickets.length === 0 ? (
                <p className="operations-feedback-open-empty">{t("noOpen")}</p>
              ) : (
                <ul className="operations-feedback-open-list">
                  {openTickets.map((ticket) => (
                    <li key={ticket.id} className="operations-feedback-open-item">
                      <div className="operations-feedback-open-top">
                        <div className="operations-feedback-open-meta">
                          <span className="operations-feedback-open-issue">
                            {formatPlatformFeedbackIssueCode(ticket.issueCode)}
                          </span>
                          {ticket.type === "bug_report" && ticket.priority ? (
                            <span
                              className={cn(
                                "operations-feedback-open-priority",
                                OPEN_REQUEST_PRIORITY_CLASS[ticket.priority],
                              )}
                            >
                              {t(`priorities.${ticket.priority}`)}
                            </span>
                          ) : null}
                        </div>
                        <PlatformFeedbackStatusBadge status={ticket.status} />
                      </div>
                      <p className="operations-feedback-open-subject" title={ticket.subject}>
                        {ticket.subject}
                      </p>
                      {ticket.descriptionSnippet ? (
                        <p
                          className="operations-feedback-open-snippet"
                          title={ticket.descriptionSnippet}
                        >
                          {ticket.descriptionSnippet}
                        </p>
                      ) : null}
                      <div className="operations-feedback-open-actions">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="operations-feedback-open-cancel"
                          disabled={openLoading}
                          onClick={() =>
                            setCancelTarget({
                              id: ticket.id,
                              issueCode: ticket.issueCode,
                              subject: ticket.subject,
                            })
                          }
                        >
                          {t("cancelRequest")}
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="operations-feedback-footer">
              <Button
                type="button"
                variant="outline"
                disabled={openLoading}
                onClick={() => void loadOpenTickets()}
              >
                {t("refresh")}
              </Button>
              <Button type="button" variant="secondary" onClick={handleClose}>
                {t("closePanel")}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
      <CancelPlatformFeedbackTicketDialog
        target={cancelTarget}
        onClose={() => setCancelTarget(null)}
        onCancelled={() => void loadOpenTickets()}
      />
    </>,
    document.body,
  );
}
