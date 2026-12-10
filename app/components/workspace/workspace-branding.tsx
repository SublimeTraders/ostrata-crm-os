"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";

import {
  clearWorkspaceAvatarAction,
  updateWorkspaceBrandingNamesAction,
} from "@/app/[locale]/dashboard/(configure)/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AVATAR_MIME_TYPES,
  DEFAULT_PILOT_NAME,
  MAX_PILOT_NAME_LENGTH,
  MAX_WORKSPACE_NAME_LENGTH,
  WORKSPACE_AVATAR_MAX_SIZE_LABEL,
  isWorkspaceAvatarTooLarge,
} from "@/lib/workspace/workspace-branding";
import { useSetupGuide } from "@/components/setup-guide/setup-guide-provider";
import { SeatsUsageBar } from "@/components/workspace/seats-usage-bar";
import { cn } from "@/lib/utils";

const SIZE_CLASS = {
  sm: "size-7 text-[length:var(--text-2xs)]",
  md: "size-10 text-[length:var(--text-xs)]",
  lg: "size-16 text-[length:var(--text-sm)]",
} as const;

function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return "?";
  }
  if (parts.length === 1) {
    return parts[0]!.slice(0, 2).toUpperCase();
  }
  return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
}

type WorkspaceAvatarProps = {
  name: string;
  imageUrl?: string | null;
  size?: "sm" | "md" | "lg";
  className?: string;
};

/** Shared workspace / Pilot avatar (image or initials). */
export function WorkspaceAvatar({
  name,
  imageUrl,
  size = "md",
  className,
}: WorkspaceAvatarProps) {
  const t = useTranslations("configure.settingsForm.identity");
  const label = name.trim() || t("avatarFallback");

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] font-semibold text-[var(--fg-2)]",
        SIZE_CLASS[size],
        className,
      )}
      aria-hidden={imageUrl ? undefined : true}
    >
      {imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- user-uploaded Supabase URLs
        <img src={imageUrl} alt="" className="size-full object-cover" />
      ) : (
        initialsFromName(label)
      )}
    </span>
  );
}

type WorkspaceAvatarUploadResponse =
  | { ok: true; avatarUrl: string }
  | { ok: false; error: string };

type WorkspaceBrandingFormProps = {
  initialWorkspaceName: string;
  initialPilotName: string;
  initialAvatarUrl: string | null;
  seatsUsage?: {
    consumed: number;
    total: number;
    label: string;
    consumedLabel: string;
    availableLabel: string;
  };
};

export function WorkspaceBrandingForm({
  initialWorkspaceName,
  initialPilotName,
  initialAvatarUrl,
  seatsUsage,
}: WorkspaceBrandingFormProps) {
  const t = useTranslations("configure.settingsForm.identity");
  const tCommon = useTranslations("common");
  const router = useRouter();
  const { tourActive, activeStep, setTourPhase, completeStepAndContinueTour } =
    useSetupGuide();
  const guideBranding = tourActive && activeStep?.id === "workspace-branding";
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const [workspaceName, setWorkspaceName] = React.useState(initialWorkspaceName);
  const [pilotName, setPilotName] = React.useState(initialPilotName);
  const [avatarUrl, setAvatarUrl] = React.useState(initialAvatarUrl);
  const [nameError, setNameError] = React.useState<string | null>(null);
  const [avatarError, setAvatarError] = React.useState<string | null>(null);
  const [namePending, startNameTransition] = React.useTransition();
  const [avatarUploading, setAvatarUploading] = React.useState(false);
  const brandingKey = `${initialWorkspaceName}\0${initialPilotName}\0${initialAvatarUrl ?? ""}`;
  const [prevBrandingKey, setPrevBrandingKey] = React.useState(brandingKey);
  if (brandingKey !== prevBrandingKey) {
    setPrevBrandingKey(brandingKey);
    if (workspaceName !== initialWorkspaceName) setWorkspaceName(initialWorkspaceName);
    if (pilotName !== initialPilotName) setPilotName(initialPilotName);
    if (avatarUrl !== initialAvatarUrl) setAvatarUrl(initialAvatarUrl);
  }

  const namesDirty =
    workspaceName.trim() !== initialWorkspaceName.trim() ||
    pilotName.trim() !== initialPilotName.trim();

  const previewName = pilotName.trim() || DEFAULT_PILOT_NAME;

  function avatarErrorMessage(code: string): string {
    if (code === "file_too_large") {
      return t("errors.avatar.file_too_large", { maxSize: WORKSPACE_AVATAR_MAX_SIZE_LABEL });
    }
    const key = `errors.avatar.${code}` as Parameters<typeof t>[0];
    return t.has(key) ? t(key) : t("errors.avatar.unknown");
  }

  function nameErrorMessage(code: string): string {
    const key = `errors.name.${code}` as Parameters<typeof t>[0];
    return t.has(key) ? t(key) : t("errors.name.unknown");
  }

  function onNameFieldChange(
    setter: (value: string) => void,
    value: string,
  ) {
    setter(value);
    if (guideBranding && value.trim()) {
      setTourPhase("save");
    }
  }

  return (
    <section
      className="platform-admin-section"
      aria-labelledby="workspace-branding-heading"
    >
      <h2
        id="workspace-branding-heading"
        className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
      >
        {t("heading")}
      </h2>
      <p className="mt-[length:var(--space-2)] max-w-xl text-[length:var(--text-sm)] text-[var(--fg-3)]">
        {t("description")}
      </p>

      <div
        className={cn(
          "mt-[length:var(--space-6)] grid w-full gap-[length:var(--space-5)]",
          seatsUsage ? "lg:grid-cols-3" : "lg:grid-cols-2",
        )}
      >
        {/* 1 — Photo */}
        <div className="flex min-w-0 flex-col items-center justify-center gap-[length:var(--space-4)] rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-5)]">
          <div className="flex flex-wrap items-center justify-center gap-[length:var(--space-5)]">
            <WorkspaceAvatar name={previewName} imageUrl={avatarUrl} size="lg" />
            <div className="flex min-w-[10rem] flex-col items-start gap-[length:var(--space-3)]">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (!file) {
                    return;
                  }

                  if (isWorkspaceAvatarTooLarge(file.size)) {
                    setAvatarError(avatarErrorMessage("file_too_large"));
                    return;
                  }

                  const mimeType = file.type.trim().toLowerCase();
                  if (!AVATAR_MIME_TYPES.includes(mimeType)) {
                    setAvatarError(avatarErrorMessage("invalid_type"));
                    return;
                  }

                  setAvatarError(null);
                  setAvatarUploading(true);
                  void (async () => {
                    try {
                      const formData = new FormData();
                      formData.set("file", file);
                      const response = await fetch("/api/workspace/avatar", {
                        method: "POST",
                        body: formData,
                        credentials: "same-origin",
                      });

                      let result: WorkspaceAvatarUploadResponse;
                      try {
                        result = (await response.json()) as WorkspaceAvatarUploadResponse;
                      } catch {
                        setAvatarError(avatarErrorMessage("upload_failed"));
                        return;
                      }

                      if (!response.ok || !result.ok) {
                        const code = result.ok ? "upload_failed" : result.error;
                        setAvatarError(avatarErrorMessage(code));
                        return;
                      }

                      setAvatarUrl(result.avatarUrl);
                      router.refresh();
                    } catch (error) {
                      console.error("[workspace] avatar upload", error);
                      setAvatarError(avatarErrorMessage("upload_failed"));
                    } finally {
                      setAvatarUploading(false);
                    }
                  })();
                }}
              />
              <div className="flex flex-wrap gap-[length:var(--space-3)]">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={avatarUploading}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {avatarUploading
                    ? t("uploading")
                    : avatarUrl
                      ? t("changePhoto")
                      : t("uploadPhoto")}
                </Button>
                {avatarUrl ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={avatarUploading}
                    onClick={() => {
                      setAvatarError(null);
                      setAvatarUploading(true);
                      void clearWorkspaceAvatarAction()
                        .then((result) => {
                          if (result.ok) {
                            setAvatarUrl(null);
                            router.refresh();
                            return;
                          }
                          setAvatarError(avatarErrorMessage(result.error));
                        })
                        .finally(() => {
                          setAvatarUploading(false);
                        });
                    }}
                  >
                    {t("remove")}
                  </Button>
                ) : null}
              </div>
              <p className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
                {t("fileHint", { maxSize: WORKSPACE_AVATAR_MAX_SIZE_LABEL })}
              </p>
            </div>
          </div>
          {avatarError ? (
            <div
              role="alert"
              className="rounded-[length:var(--radius-sm)] border border-[color-mix(in_oklch,var(--danger)_45%,var(--border-1))] bg-[color-mix(in_oklch,var(--danger)_10%,var(--surface-2))] px-[length:var(--space-3)] py-[length:var(--space-3)] text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--danger)]"
            >
              {avatarError}
            </div>
          ) : null}
        </div>

        {/* 2 — Names + save */}
        <div
          className="flex min-w-0 flex-col gap-[length:var(--space-4)] rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-5)]"
          data-setup-guide={guideBranding ? "workspace-branding--names" : undefined}
        >
          <div className="flex flex-col gap-[length:var(--space-2)]">
            <Label htmlFor="workspace-name">{t("workspaceName")}</Label>
            <Input
              id="workspace-name"
              value={workspaceName}
              maxLength={MAX_WORKSPACE_NAME_LENGTH}
              disabled={namePending}
              onChange={(event) =>
                onNameFieldChange(setWorkspaceName, event.target.value)
              }
              className="h-10 border-[var(--border-1)] bg-[var(--surface-2)]"
            />
          </div>
          <div className="flex flex-col gap-[length:var(--space-2)]">
            <Label htmlFor="pilot-name">{t("pilotName")}</Label>
            <Input
              id="pilot-name"
              value={pilotName}
              maxLength={MAX_PILOT_NAME_LENGTH}
              disabled={namePending}
              onChange={(event) =>
                onNameFieldChange(setPilotName, event.target.value)
              }
              className="h-10 border-[var(--border-1)] bg-[var(--surface-2)]"
              placeholder={DEFAULT_PILOT_NAME}
            />
          </div>
          {nameError ? (
            <p role="alert" className="text-[length:var(--text-sm)] text-[var(--danger)]">
              {nameError}
            </p>
          ) : null}
          <div className="mt-auto flex justify-end pt-[length:var(--space-2)]">
            <Button
              type="button"
              disabled={!namesDirty || namePending}
              data-setup-guide={guideBranding ? "workspace-branding--save" : undefined}
              onClick={() => {
                setNameError(null);
                startNameTransition(async () => {
                  const result = await updateWorkspaceBrandingNamesAction({
                    workspaceName: workspaceName.trim(),
                    pilotName: pilotName.trim(),
                  });
                  if (result.ok) {
                    if (guideBranding) {
                      completeStepAndContinueTour("workspace-branding");
                      return;
                    }
                    router.refresh();
                    return;
                  }
                  setNameError(nameErrorMessage(result.error));
                });
              }}
            >
              {namePending ? tCommon("saving") : t("saveNames")}
            </Button>
          </div>
        </div>

        {/* 3 — Seats */}
        {seatsUsage ? (
          <div className="flex min-w-0 items-center justify-center rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-5)]">
            <SeatsUsageBar
              variant="inline"
              className="max-w-full"
              consumed={seatsUsage.consumed}
              total={seatsUsage.total}
              label={seatsUsage.label}
              consumedLabel={seatsUsage.consumedLabel}
              availableLabel={seatsUsage.availableLabel}
            />
          </div>
        ) : null}
      </div>
    </section>
  );
}
