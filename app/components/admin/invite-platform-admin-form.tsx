"use client";

import * as React from "react";

import { sendPlatformAdminInviteAction } from "@/app/[locale]/admin/platform-admin-actions";
import {
  emptyPlatformAdminPermissions,
  PlatformAdminPermissionsPicker,
} from "@/components/admin/platform-admin-permissions-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  hasAnyPlatformAdminPermission,
  type PlatformAdminPermissions,
} from "@/lib/admin/platform-admin-permissions";
import type { PlatformAdminInviteLocale } from "@/lib/notifications/platform-admin-invite-email";

const ERROR_MESSAGES: Record<string, string> = {
  invalid_email: "Enter a valid email address.",
  invalid_name: "Enter the recipient's name.",
  invalid_permissions: "Select at least one page permission.",
  duplicate: "This email already has a pending invite.",
  already_admin: "This email already has platform admin access.",
  unknown: "Could not send the invite. Try again.",
};

const PREVIEW_INVITE_URL = "https://example.com/platform-invite/••••••••";

function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = React.useState(value);
  React.useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

export function InvitePlatformAdminForm({
  grantorPermissions,
}: {
  grantorPermissions: PlatformAdminPermissions;
}) {
  const [email, setEmail] = React.useState("");
  const [recipientName, setRecipientName] = React.useState("");
  const [locale, setLocale] = React.useState<PlatformAdminInviteLocale>("en");
  const [permissions, setPermissions] = React.useState<PlatformAdminPermissions>(
    emptyPlatformAdminPermissions(),
  );
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  const debouncedRecipientName = useDebouncedValue(recipientName, 150);
  const debouncedLocale = useDebouncedValue(locale, 150);
  const debouncedPermissions = useDebouncedValue(permissions, 150);
  const [previewOpen, setPreviewOpen] = React.useState(false);
  const [preview, setPreview] = React.useState<{
    subject: string;
    textContent: string;
  } | null>(null);

  React.useEffect(() => {
    if (!previewOpen) {
      return;
    }
    if (!debouncedRecipientName.trim() || !hasAnyPlatformAdminPermission(debouncedPermissions)) {
      queueMicrotask(() => setPreview(null));
      return;
    }

    let cancelled = false;
    void (async () => {
      const { buildPlatformAdminInviteEmailContent } = await import(
        "@/lib/notifications/platform-admin-invite-email"
      );
      const { platformAdminInviteExpiresAt } = await import(
        "@/lib/admin/platform-admin-invite-token"
      );
      if (cancelled) {
        return;
      }
      setPreview(
        buildPlatformAdminInviteEmailContent({
          recipientName: debouncedRecipientName,
          permissions: debouncedPermissions,
          inviteUrl: PREVIEW_INVITE_URL,
          expiresAt: platformAdminInviteExpiresAt(),
          locale: debouncedLocale,
        }),
      );
    })();

    return () => {
      cancelled = true;
    };
  }, [previewOpen, debouncedRecipientName, debouncedPermissions, debouncedLocale]);

  const canSend =
    email.trim().length > 0 &&
    recipientName.trim().length > 0 &&
    hasAnyPlatformAdminPermission(permissions);

  return (
    <form
      className="platform-admin-card flex flex-col gap-[length:var(--space-6)]"
      onSubmit={(event) => {
        event.preventDefault();
        setError(null);
        setSuccess(null);
        startTransition(async () => {
          const result = await sendPlatformAdminInviteAction({
            email,
            recipientName,
            permissions,
            locale,
          });
          if (!result.ok) {
            setError(ERROR_MESSAGES[result.error] ?? ERROR_MESSAGES.unknown);
            return;
          }
          setEmail("");
          setRecipientName("");
          setPermissions(emptyPlatformAdminPermissions());
          setSuccess("Invite sent.");
        });
      }}
    >
      <div className="grid gap-[length:var(--space-4)] md:grid-cols-2">
        <div className="flex flex-col gap-[length:var(--space-1)]">
          <Label htmlFor="platform-admin-invite-email">Email</Label>
          <Input
            id="platform-admin-invite-email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
            className="h-9"
          />
        </div>
        <div className="flex flex-col gap-[length:var(--space-1)]">
          <Label htmlFor="platform-admin-invite-name">Recipient name</Label>
          <Input
            id="platform-admin-invite-name"
            value={recipientName}
            onChange={(event) => setRecipientName(event.target.value)}
            required
            className="h-9"
          />
        </div>
      </div>

      <div className="flex flex-col gap-[length:var(--space-1)] md:max-w-[12rem]">
        <Label htmlFor="platform-admin-invite-locale">Email language</Label>
        <Select value={locale} onValueChange={(value) => setLocale(value as PlatformAdminInviteLocale)}>
          <SelectTrigger id="platform-admin-invite-locale" className="h-9">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="en">English</SelectItem>
            <SelectItem value="fr">French</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <PlatformAdminPermissionsPicker
        value={permissions}
        grantorPermissions={grantorPermissions}
        onChange={setPermissions}
      />

      {error ? (
        <p role="alert" className="text-[length:var(--text-sm)] text-[var(--danger)]">
          {error}
        </p>
      ) : null}
      {success ? (
        <p className="text-[length:var(--text-sm)] text-[var(--fg-3)]">{success}</p>
      ) : null}

      <div className="flex flex-wrap items-center gap-[length:var(--space-3)]">
        <Button type="submit" disabled={!canSend || pending}>
          {pending ? "Sending…" : "Send invite"}
        </Button>
      </div>

      {previewOpen && preview ? (
        <details
          open
          className="rounded-[length:var(--radius-sm)] border border-[var(--border-1)] p-[length:var(--space-4)]"
          onToggle={(event) => setPreviewOpen((event.target as HTMLDetailsElement).open)}
        >
          <summary className="cursor-pointer text-[length:var(--text-sm)] font-medium text-[var(--fg-2)]">
            Email preview
          </summary>
          <div className="mt-[length:var(--space-4)] space-y-[length:var(--space-3)]">
            <p className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
              <span className="font-medium text-[var(--fg-2)]">Subject:</span> {preview.subject}
            </p>
            <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-[length:var(--radius-xs)] bg-[var(--surface-2)] p-[length:var(--space-3)] text-[length:var(--text-xs)] text-[var(--fg-3)]">
              {preview.textContent}
            </pre>
          </div>
        </details>
      ) : (
        <details
          className="rounded-[length:var(--radius-sm)] border border-[var(--border-1)] p-[length:var(--space-4)]"
          onToggle={(event) => setPreviewOpen((event.target as HTMLDetailsElement).open)}
        >
          <summary className="cursor-pointer text-[length:var(--text-sm)] font-medium text-[var(--fg-2)]">
            Email preview
          </summary>
        </details>
      )}
    </form>
  );
}
