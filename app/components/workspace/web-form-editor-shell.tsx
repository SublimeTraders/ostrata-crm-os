"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";
import { ExternalLink, Inbox, Globe } from "lucide-react";

import { Link as AppLink } from "@/i18n/navigation";

import {
  deleteWebFormAction,
  publishWebFormAction,
  saveWebFormAction,
} from "@/app/[locale]/dashboard/(configure)/forms/actions";
import { WebFormBuilder } from "@/components/workspace/web-form-builder";
import { WebFormShareSection } from "@/components/workspace/web-form-share-section";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { WebFormDetail } from "@/lib/workspace/web-forms";
import {
  DEFAULT_WEB_FORM_SUBMIT_LABEL,
  DEFAULT_WEB_FORM_SUCCESS_MESSAGE,
  localizedWebFormCopy,
  webFormDefinitionsEqual,
  type WebFormDefinition,
} from "@/lib/workspace/web-form-types";
import { cn } from "@/lib/utils";

type WebFormEditorShellProps = {
  form: WebFormDetail;
  schema: CustomObjectSchemaListItem;
  siteOrigin: string;
};

type SavedSnapshot = {
  name: string;
  definition: WebFormDefinition;
};

const EDITOR_ERROR_KEYS: Record<string, string> = {
  "Name is required.": "name_required",
  "Could not save form.": "save_failed",
  "Form not found.": "not_found",
  "Add at least one field before publishing.": "empty_fields",
  "Could not update publish status.": "publish_failed",
  "Publish the form before pushing changes live.": "not_published",
  "Add at least one field before publishing changes.": "empty_fields",
  "Could not publish changes.": "publish_changes_failed",
  "Could not delete form.": "delete_failed",
};

export function WebFormEditorShell({ form, schema, siteOrigin }: WebFormEditorShellProps) {
  const router = useRouter();
  const t = useTranslations("configure.formsEditor");
  const [name, setName] = React.useState(form.name);
  const [definition, setDefinition] = React.useState<WebFormDefinition>(form.definition);
  const [status, setStatus] = React.useState(form.status);
  const [saved, setSaved] = React.useState<SavedSnapshot>(() => ({
    name: form.name,
    definition: form.definition,
  }));
  const [saveMessage, setSaveMessage] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = React.useState(false);
  const [pending, startTransition] = React.useTransition();

  const isLocked = status === "published";

  const isDirty =
    !isLocked &&
    (name !== saved.name || !webFormDefinitionsEqual(definition, saved.definition));

  function withLocalizedCopy(next: WebFormDefinition): WebFormDefinition {
    return {
      ...next,
      submitLabel: localizedWebFormCopy(
        next.submitLabel,
        DEFAULT_WEB_FORM_SUBMIT_LABEL,
        t("defaultSubmit"),
      ),
      successMessage: localizedWebFormCopy(
        next.successMessage,
        DEFAULT_WEB_FORM_SUCCESS_MESSAGE,
        t("defaultSuccess"),
      ),
    };
  }

  function editorErrorMessage(message: string): string {
    const key = EDITOR_ERROR_KEYS[message] ?? "unknown";
    return t(`errors.${key}` as "errors.unknown");
  }

  async function persistDraft(): Promise<boolean> {
    const nextDefinition = withLocalizedCopy(definition);
    const result = await saveWebFormAction({
      formId: form.id,
      name,
      definition: nextDefinition,
    });

    if (!result.ok) {
      setError(editorErrorMessage(result.error));
      return false;
    }

    setDefinition(nextDefinition);
    setSaved({ name, definition: nextDefinition });
    return true;
  }

  function handleSave() {
    if (isLocked) {
      return;
    }

    setError(null);
    setSaveMessage(null);

    startTransition(async () => {
      const ok = await persistDraft();
      if (!ok) {
        return;
      }

      setSaveMessage(t("draftSaved"));
    });
  }

  function handlePublish() {
    if (isLocked) {
      return;
    }

    setError(null);
    setSaveMessage(null);

    startTransition(async () => {
      const saveOk = await persistDraft();
      if (!saveOk) {
        return;
      }

      const result = await publishWebFormAction({ formId: form.id, publish: true });
      if (!result.ok) {
        setError(editorErrorMessage(result.error));
        return;
      }

      setStatus("published");
      setSaveMessage(t("formPublished"));
    });
  }

  function handleUnpublish() {
    setError(null);
    setSaveMessage(null);

    startTransition(async () => {
      const result = await publishWebFormAction({ formId: form.id, publish: false });
      if (!result.ok) {
        setError(editorErrorMessage(result.error));
        return;
      }

      setStatus("draft");
      setSaveMessage(t("formUnpublished"));
    });
  }

  function handleDeleteConfirm() {
    startTransition(async () => {
      const result = await deleteWebFormAction(form.id);
      if (!result.ok) {
        setError(editorErrorMessage(result.error));
        setDeleteConfirmOpen(false);
        return;
      }
      router.push("/dashboard/forms");
    });
  }

  return (
    <div className="flex flex-col gap-[length:var(--space-5)]">
      <div className="flex flex-wrap items-start justify-between gap-[length:var(--space-4)]">
        <div className="flex min-w-[16rem] flex-1 flex-col gap-[length:var(--space-2)]">
          <p className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
            {t("eyebrow")}
          </p>
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            disabled={isLocked || pending}
            className="max-w-md text-[length:var(--text-lg)] font-semibold"
            aria-label={t("nameAria")}
          />
          <p className="text-[length:var(--text-sm)] text-[var(--fg-3)]">
            {t("targetObject", { name: schema.name })}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-[length:var(--space-2)]">
          {isLocked ? (
            <Button asChild variant="outline">
              <Link href={`/f/${form.id}`} target="_blank" rel="noreferrer">
                <Globe className="size-4" aria-hidden />
                {t("viewForm")}
                <ExternalLink className="size-3.5 opacity-60" aria-hidden />
              </Link>
            </Button>
          ) : null}

          <Button asChild variant="outline">
            <AppLink
              href={{
                pathname: "/dashboard/forms/[formId]/submissions",
                params: { formId: form.id },
              }}
            >
              <Inbox className="size-4" aria-hidden />
              {t("viewSubmissions")}
            </AppLink>
          </Button>

          {isLocked ? (
            <Button variant="outline" onClick={handleUnpublish} disabled={pending}>
              {t("unpublish")}
            </Button>
          ) : (
            <>
              <Button variant="outline" onClick={handleSave} disabled={pending || !isDirty}>
                {t("saveDraft")}
              </Button>
              <Button onClick={handlePublish} disabled={pending}>
                {t("publish")}
              </Button>
            </>
          )}

          <Button
            variant="outline"
            className="text-[var(--danger)]"
            disabled={pending}
            onClick={() => setDeleteConfirmOpen(true)}
          >
            {t("delete")}
          </Button>
        </div>
      </div>

      <WebFormStatusBanner status={status} isDirty={isDirty} />

      {saveMessage ? (
        <p className="text-[length:var(--text-sm)] text-[var(--success)]">{saveMessage}</p>
      ) : null}
      {error ? <p className="text-[length:var(--text-sm)] text-[var(--danger)]">{error}</p> : null}

      {isLocked ? <WebFormShareSection formId={form.id} siteOrigin={siteOrigin} /> : null}

      <WebFormBuilder
        schema={schema}
        definition={definition}
        onDefinitionChange={setDefinition}
        disabled={isLocked || pending}
      />

      <ConfirmDialog
        open={deleteConfirmOpen}
        title={t("deleteTitle")}
        description={t("deleteDescription")}
        confirmLabel={t("delete")}
        pending={pending}
        onClose={() => setDeleteConfirmOpen(false)}
        onConfirm={handleDeleteConfirm}
      />
    </div>
  );
}

function WebFormStatusBanner({
  status,
  isDirty,
}: {
  status: "draft" | "published";
  isDirty: boolean;
}) {
  const t = useTranslations("configure.formsEditor");
  let message: string;
  let tone: "neutral" | "warning" | "success" = "neutral";

  if (status === "published") {
    message = t("bannerPublished");
    tone = "success";
  } else if (isDirty) {
    message = t("bannerUnsaved");
    tone = "warning";
  } else {
    message = t("bannerDraft");
  }

  return (
    <div
      className={cn(
        "rounded-[length:var(--radius-md)] border px-[length:var(--space-4)] py-[length:var(--space-3)] text-[length:var(--text-sm)]",
        tone === "success" &&
          "border-[color-mix(in_srgb,var(--success)_35%,var(--border-1))] bg-[color-mix(in_srgb,var(--success)_8%,var(--surface-1))] text-[var(--fg-2)]",
        tone === "warning" &&
          "border-[color-mix(in_srgb,var(--accent)_35%,var(--border-1))] bg-[color-mix(in_srgb,var(--accent)_8%,var(--surface-1))] text-[var(--fg-2)]",
        tone === "neutral" && "border-[var(--border-1)] bg-[var(--surface-1)] text-[var(--fg-3)]",
      )}
    >
      {message}
    </div>
  );
}
