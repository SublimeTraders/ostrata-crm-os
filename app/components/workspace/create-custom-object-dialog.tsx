"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";

import { createCustomObjectAction } from "@/app/[locale]/dashboard/(configure)/actions";
import { useSetupGuide } from "@/components/setup-guide/setup-guide-provider";
import { ApiNameField } from "@/components/workspace/api-name-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isValidApiName } from "@/lib/workspace/api-name";
import { NATIVE_DIALOG_BASE_CLASS, useNativeDialog } from "@/components/ui/native-dialog";
import { cn } from "@/lib/utils";

type CreateCustomObjectDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialError?: string | null;
};

export function CreateCustomObjectDialog({
  open,
  onOpenChange,
  initialError,
}: CreateCustomObjectDialogProps) {
  const t = useTranslations("configure.createObjectDialog");
  const router = useRouter();
  const { tourActive, activeStep, setTourPhase, completeStepAndContinueTour } =
    useSetupGuide();
  const guideCreateObject = tourActive && activeStep?.id === "create-object";
  const dialogRef = useNativeDialog(open);
  const [name, setName] = React.useState("");
  const [apiName, setApiName] = React.useState("");
  const ERROR_KEYS = [
    "name",
    "api_name",
    "duplicate",
    "duplicate_api",
    "unknown",
    "invalid_name",
    "invalid_api_name",
    "duplicate_name",
    "duplicate_api_name",
  ] as const;

  type ErrorKey = (typeof ERROR_KEYS)[number];

  function resolveError(code: string | null | undefined): string | null {
    if (!code) return null;
    if ((ERROR_KEYS as readonly string[]).includes(code)) {
      return t(`errors.${code as ErrorKey}`);
    }
    return t("errors.unknown");
  }

  const [error, setError] = React.useState<string | null>(resolveError(initialError));
  const [attachmentsEnabled, setAttachmentsEnabled] = React.useState(true);
  const [pending, startTransition] = React.useTransition();

  const closeDialog = React.useCallback(
    (opts?: { resetTourPhase?: boolean }) => {
      setName("");
      setApiName("");
      setAttachmentsEnabled(true);
      setError(null);
      // Cancel mid-tour → back to "click Create object" tip.
      if (opts?.resetTourPhase !== false && guideCreateObject) {
        setTourPhase("open-create");
      }
      onOpenChange(false);
    },
    [guideCreateObject, onOpenChange, setTourPhase],
  );

  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync server action error into local state
    setError(resolveError(initialError));
  }, [initialError, t]);

  // Only when the dialog opens — do not fight later "save" phase advances.
  const wasOpenRef = React.useRef(false);
  React.useEffect(() => {
    if (open && guideCreateObject && !wasOpenRef.current) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-shot open → name tip
      setTourPhase("name-in-dialog");
    }
    wasOpenRef.current = open;
  }, [open, guideCreateObject, setTourPhase]);

  return (
    <dialog
      ref={dialogRef}
      className={cn(
        NATIVE_DIALOG_BASE_CLASS,
        "relative w-[min(32rem,calc(100vw-2rem))] max-h-[min(90vh,40rem)]",
        // Coachmark portals into this dialog; keep tip from being clipped.
        guideCreateObject && "!overflow-visible",
      )}
      onClose={() => closeDialog()}
      onCancel={(event) => {
        event.preventDefault();
        if (!pending) {
          closeDialog();
        }
      }}
    >
      <form
        className="flex flex-col gap-[length:var(--space-6)] p-[length:var(--space-7)]"
        onSubmit={(event) => {
          event.preventDefault();
          setError(null);
          startTransition(async () => {
            const result = await createCustomObjectAction(name, apiName, attachmentsEnabled);
            if (result.ok) {
              // Finishing tour step — do not bounce phase back to open-create.
              closeDialog({ resetTourPhase: false });
              if (tourActive && activeStep?.id === "create-object") {
                completeStepAndContinueTour("create-object", {
                  href: `/dashboard/objects/${result.id}?guide=create-field`,
                });
                return;
              }
              router.push(`/dashboard/objects/${result.id}`);
              router.refresh();
              return;
            }
            const code =
              result.error === "duplicate_name"
                ? "duplicate"
                : result.error === "duplicate_api_name"
                  ? "duplicate_api"
                  : result.error === "invalid_api_name"
                    ? "api_name"
                    : result.error === "invalid_name"
                      ? "name"
                      : "unknown";
            setError(t(`errors.${code}`));
          });
        }}
      >
        <header className="flex flex-col gap-[length:var(--space-2)]">
          <h2 className="text-[length:var(--text-lg)] font-semibold tracking-[var(--tracking-snug)] text-[var(--fg-1)]">
            {t("title")}
          </h2>
          <p className="text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--fg-3)]">
            {t("description")}
          </p>
        </header>

        {error ? (
          <div
            role="alert"
            className="rounded-[length:var(--radius-sm)] border border-[color-mix(in_oklch,var(--danger)_45%,var(--border-1))] bg-[color-mix(in_oklch,var(--danger)_10%,var(--surface-2))] px-[length:var(--space-3)] py-[length:var(--space-3)] text-[length:var(--text-sm)] text-[var(--danger)]"
          >
            {error}
          </div>
        ) : null}

        <div className="grid gap-[length:var(--space-5)] sm:grid-cols-2">
          <div className="flex flex-col gap-[length:var(--space-2)]">
            <Label htmlFor="object-name">{t("objectName")}</Label>
            <Input
              id="object-name"
              name="name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (guideCreateObject && e.target.value.trim()) {
                  setTourPhase("save");
                }
              }}
              required
              maxLength={80}
              className="h-10 border-[var(--border-1)] bg-[var(--surface-2)]"
              autoFocus
              data-setup-guide={
                guideCreateObject ? "create-object--name-in-dialog" : undefined
              }
            />
          </div>
          <ApiNameField
            id="object-api-name"
            value={apiName}
            onChange={setApiName}
            suggestFrom={name}
            uniquenessScope="workspace"
          />
        </div>
        <label className="flex items-start gap-[length:var(--space-2)] text-[length:var(--text-sm)] text-[var(--fg-2)]">
          <input
            type="checkbox"
            checked={attachmentsEnabled}
            onChange={(event) => setAttachmentsEnabled(event.target.checked)}
            className="mt-0.5 size-4 rounded border-[var(--border-1)]"
          />
          <span>{t("attachmentsEnabled")}</span>
        </label>

        <div className="flex flex-col-reverse gap-[length:var(--space-3)] sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="secondary"
            disabled={pending}
            onClick={() => closeDialog()}
          >
            {t("cancel")}
          </Button>
          <Button
            type="submit"
            disabled={pending || !name.trim() || !isValidApiName(apiName)}
            className="h-10 shrink-0"
            data-setup-guide={guideCreateObject ? "create-object--save" : undefined}
          >
            {pending ? t("creating") : t("submit")}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
