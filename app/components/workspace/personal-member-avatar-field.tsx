"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { WorkspaceAvatar } from "@/components/workspace/workspace-branding";
import {
  AVATAR_MIME_TYPES,
  isWorkspaceAvatarTooLarge,
  WORKSPACE_AVATAR_MAX_SIZE_LABEL,
} from "@/lib/workspace/workspace-branding";

type UploadResponse = { ok: true; avatarUrl: string } | { ok: false; error: string };

type PersonalMemberAvatarFieldProps = {
  displayName: string;
  initialAvatarUrl: string | null;
  hasOAuthPicture?: boolean;
};

export function PersonalMemberAvatarField({
  displayName,
  initialAvatarUrl,
  hasOAuthPicture = false,
}: PersonalMemberAvatarFieldProps) {
  const t = useTranslations("personalSettings");
  const router = useRouter();
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [avatarUrl, setAvatarUrl] = React.useState(initialAvatarUrl);
  const [error, setError] = React.useState<string | null>(null);
  const [uploading, setUploading] = React.useState(false);

  const avatarErrorMessages = React.useMemo(
    () => ({
      invalid_file: t("avatarErrors.invalid_file"),
      invalid_type: t("avatarErrors.invalid_type"),
      file_too_large: t("avatarErrors.file_too_large", {
        maxSize: WORKSPACE_AVATAR_MAX_SIZE_LABEL,
      }),
      upload_failed: t("avatarErrors.upload_failed"),
      unauthorized: t("avatarErrors.unauthorized"),
      unknown: t("avatarErrors.unknown"),
    }),
    [t],
  );

  const [prevInitialAvatarUrl, setPrevInitialAvatarUrl] = React.useState(initialAvatarUrl);
  if (initialAvatarUrl !== prevInitialAvatarUrl) {
    setPrevInitialAvatarUrl(initialAvatarUrl);
    if (avatarUrl !== initialAvatarUrl) setAvatarUrl(initialAvatarUrl);
  }

  return (
    <div>
      <Label>{t("profilePhoto")}</Label>
      <div className="mt-[length:var(--space-3)] flex flex-wrap items-center gap-[length:var(--space-4)]">
        <WorkspaceAvatar name={displayName} imageUrl={avatarUrl} size="lg" />
        <div className="flex min-w-[12rem] flex-col gap-[length:var(--space-2)]">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;

              if (isWorkspaceAvatarTooLarge(file.size)) {
                setError(avatarErrorMessages.file_too_large);
                return;
              }

              const mimeType = file.type.trim().toLowerCase();
              if (!AVATAR_MIME_TYPES.includes(mimeType)) {
                setError(avatarErrorMessages.invalid_type);
                return;
              }

              setError(null);
              setUploading(true);
              void (async () => {
                try {
                  const formData = new FormData();
                  formData.set("file", file);
                  const response = await fetch("/api/member/avatar", {
                    method: "POST",
                    body: formData,
                    credentials: "same-origin",
                  });
                  const result = (await response.json()) as UploadResponse;
                  if (!response.ok || !result.ok) {
                    const code = result.ok ? "upload_failed" : result.error;
                    setError(
                      avatarErrorMessages[code as keyof typeof avatarErrorMessages] ??
                        avatarErrorMessages.unknown,
                    );
                    return;
                  }
                  setAvatarUrl(result.avatarUrl);
                  router.refresh();
                } catch {
                  setError(avatarErrorMessages.upload_failed);
                } finally {
                  setUploading(false);
                }
              })();
            }}
          />
          <div className="flex flex-wrap gap-[length:var(--space-2)]">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
            >
              {uploading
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
                disabled={uploading}
                onClick={() => {
                  setError(null);
                  setUploading(true);
                  void fetch("/api/member/avatar", { method: "DELETE", credentials: "same-origin" })
                    .then(async (response) => {
                      const result = (await response.json()) as { ok: boolean; error?: string };
                      if (!response.ok || !result.ok) {
                        setError(avatarErrorMessages.unknown);
                        return;
                      }
                      router.refresh();
                    })
                    .finally(() => setUploading(false));
                }}
              >
                {t("remove")}
              </Button>
            ) : null}
          </div>
          <p className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
            {t("fileHint", { maxSize: WORKSPACE_AVATAR_MAX_SIZE_LABEL })}
            {hasOAuthPicture ? ` ${t("oauthPhotoHint")}` : null}
          </p>
          {error ? (
            <p className="text-[length:var(--text-xs)] text-[var(--danger)]">{error}</p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
