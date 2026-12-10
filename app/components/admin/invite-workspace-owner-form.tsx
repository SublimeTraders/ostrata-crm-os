"use client";

import * as React from "react";

import { sendPlatformOwnerInviteAction } from "@/app/[locale]/admin/invite-actions";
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
  buildPlatformOwnerInviteEmailContent,
  type PlatformOwnerInviteLocale,
} from "@/lib/notifications/platform-owner-invite-email";
import { platformOwnerInviteExpiresAt } from "@/lib/admin/platform-owner-invite-token";
import type { PlatformOwnerInviteSeatExpiryMode } from "@/lib/admin/platform-owner-invite-seats";

const ERROR_MESSAGES: Record<string, string> = {
  invalid_email: "Enter a valid email address.",
  invalid_name: "Enter the recipient's name.",
  invalid_company: "Enter a company name (max 120 characters).",
  invalid_seat_count: "Seat count must be between 1 and 500.",
  invalid_seat_expiry: "Choose a valid seat expiry option.",
  invalid_seat_date: "Choose a future seat expiry date.",
  duplicate: "This email already has a pending invite.",
  other_workspace: "That email already belongs to a workspace.",
  unknown: "Could not send the invite. Try again.",
};

const PREVIEW_INVITE_URL = "https://example.com/welcome/••••••••";

function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = React.useState(value);
  React.useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

export function InviteWorkspaceOwnerForm() {
  const [email, setEmail] = React.useState("");
  const [recipientName, setRecipientName] = React.useState("");
  const [companyName, setCompanyName] = React.useState("");
  const [locale, setLocale] = React.useState<PlatformOwnerInviteLocale>("en");
  const [seatCount, setSeatCount] = React.useState("1");
  const [seatExpiryMode, setSeatExpiryMode] =
    React.useState<PlatformOwnerInviteSeatExpiryMode>("30_days");
  const [seatDateValue, setSeatDateValue] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  const debouncedRecipientName = useDebouncedValue(recipientName, 150);
  const debouncedCompanyName = useDebouncedValue(companyName, 150);
  const debouncedLocale = useDebouncedValue(locale, 150);
  const debouncedSeatCount = useDebouncedValue(seatCount, 150);
  const debouncedSeatExpiryMode = useDebouncedValue(seatExpiryMode, 150);
  const debouncedSeatDateValue = useDebouncedValue(seatDateValue, 150);

  const preview = React.useMemo(() => {
    if (!debouncedRecipientName.trim() || !debouncedCompanyName.trim()) {
      return null;
    }
    const parsedCount = Number.parseInt(debouncedSeatCount, 10);
    const seatCountValue =
      Number.isInteger(parsedCount) && parsedCount >= 1 ? parsedCount : 1;
    const seatExpiresAt =
      debouncedSeatExpiryMode === "date" && debouncedSeatDateValue.trim()
        ? new Date(debouncedSeatDateValue).toISOString()
        : null;
    if (
      debouncedSeatExpiryMode === "date" &&
      (!debouncedSeatDateValue.trim() ||
        Number.isNaN(new Date(debouncedSeatDateValue).getTime()))
    ) {
      return null;
    }
    return buildPlatformOwnerInviteEmailContent({
      recipientName: debouncedRecipientName,
      companyName: debouncedCompanyName,
      inviteUrl: PREVIEW_INVITE_URL,
      expiresAt: platformOwnerInviteExpiresAt(),
      locale: debouncedLocale,
      seatCount: seatCountValue,
      seatExpiryMode: debouncedSeatExpiryMode,
      seatExpiresAt,
    });
  }, [
    debouncedRecipientName,
    debouncedCompanyName,
    debouncedLocale,
    debouncedSeatCount,
    debouncedSeatExpiryMode,
    debouncedSeatDateValue,
  ]);

  const canSend =
    email.trim().length > 0 &&
    recipientName.trim().length > 0 &&
    companyName.trim().length > 0 &&
    (seatExpiryMode !== "date" || seatDateValue.trim().length > 0);

  const resetSeatFields = () => {
    setSeatCount("1");
    setSeatExpiryMode("30_days");
    setSeatDateValue("");
  };

  return (
    <form
      className="platform-admin-card flex flex-col gap-[length:var(--space-6)]"
      onSubmit={(event) => {
        event.preventDefault();
        setError(null);
        setSuccess(null);
        startTransition(async () => {
          const sentEmail = email.trim().toLowerCase();
          const parsedCount = Number.parseInt(seatCount, 10);
          const result = await sendPlatformOwnerInviteAction({
            email: sentEmail,
            recipientName,
            companyName,
            locale,
            seatCount: parsedCount,
            seatExpiryMode,
            seatExpiresAt: seatExpiryMode === "date" ? seatDateValue : null,
          });
          if (!result.ok) {
            setError(ERROR_MESSAGES[result.error] ?? ERROR_MESSAGES.unknown);
            return;
          }
          setEmail("");
          setRecipientName("");
          setCompanyName("");
          resetSeatFields();
          setSuccess(`Invite sent to ${sentEmail}.`);
        });
      }}
    >
      <div className="flex flex-col gap-[length:var(--space-4)] sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-col gap-[length:var(--space-2)]">
          <h2 className="text-[length:var(--text-lg)] font-semibold leading-[var(--lh-snug)] tracking-[var(--tracking-snug)] text-[var(--fg-1)]">
            Invite workspace owner
          </h2>
          <p className="max-w-[min(52ch,var(--measure))] text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--fg-3)]">
            Send a personalized invite when public signup is closed. The recipient creates an account
            and their workspace is provisioned automatically.
          </p>
        </div>

        <div className="flex w-full shrink-0 flex-col gap-[length:var(--space-2)] sm:w-[min(11rem,100%)]">
          <Label htmlFor="invite-email-locale">Email language</Label>
          <Select
            value={locale}
            onValueChange={(value) => setLocale(value as PlatformOwnerInviteLocale)}
          >
            <SelectTrigger id="invite-email-locale" className="h-10">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="en">English</SelectItem>
              <SelectItem value="fr">Français</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-[length:var(--radius-sm)] border border-[color-mix(in_oklch,var(--danger)_45%,var(--border-1))] bg-[color-mix(in_oklch,var(--danger)_10%,var(--surface-2))] px-[length:var(--space-3)] py-[length:var(--space-3)] text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--danger)]"
        >
          {error}
        </div>
      ) : null}

      {success ? (
        <div
          role="status"
          className="rounded-[length:var(--radius-sm)] border border-[color-mix(in_oklch,var(--success)_45%,var(--border-1))] bg-[color-mix(in_oklch,var(--success)_10%,var(--surface-2))] px-[length:var(--space-3)] py-[length:var(--space-3)] text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--success)]"
        >
          {success}
        </div>
      ) : null}

      <div className="grid gap-[length:var(--space-6)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-[length:var(--space-4)]">
          <div className="flex flex-col gap-[length:var(--space-2)]">
            <Label htmlFor="invite-owner-email">Email</Label>
            <Input
              id="invite-owner-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="founder@acme.com"
              className="h-10 border-[var(--border-1)] bg-[var(--surface-2)] text-[length:var(--text-md)]"
            />
          </div>

          <div className="flex flex-col gap-[length:var(--space-2)]">
            <Label htmlFor="invite-recipient-name">Recipient name</Label>
            <Input
              id="invite-recipient-name"
              name="recipientName"
              required
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              placeholder="Jane Doe"
              className="h-10 border-[var(--border-1)] bg-[var(--surface-2)] text-[length:var(--text-md)]"
            />
          </div>

          <div className="flex flex-col gap-[length:var(--space-2)]">
            <Label htmlFor="invite-company-name">Company name</Label>
            <Input
              id="invite-company-name"
              name="companyName"
              required
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="Acme Corp"
              maxLength={120}
              className="h-10 border-[var(--border-1)] bg-[var(--surface-2)] text-[length:var(--text-md)]"
            />
            <p className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
              Used as the workspace name when the invite is accepted.
            </p>
          </div>

          <Button
            type="submit"
            size="lg"
            disabled={pending || !canSend}
            className="h-10 w-full sm:w-auto sm:min-w-[9rem]"
          >
            {pending ? "Sending…" : "Send invite"}
          </Button>
        </div>

        <div className="flex flex-col gap-[length:var(--space-4)]">
          <div className="flex flex-col gap-[length:var(--space-2)]">
            <Label>Email preview</Label>
            <div className="overflow-hidden rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-0)]">
              {preview ? (
                <iframe
                  title="Invite email preview"
                  srcDoc={preview.htmlContent}
                  className="h-[min(28rem,60vh)] w-full border-0 bg-[#0b1020]"
                  sandbox=""
                />
              ) : (
                <p className="px-[length:var(--space-4)] py-[length:var(--space-8)] text-center text-[length:var(--text-sm)] text-[var(--fg-3)]">
                  Enter a recipient name and company name to preview the email.
                </p>
              )}
            </div>
            {preview ? (
              <p className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
                Subject: {preview.subject}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-[length:var(--space-3)] rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] p-[length:var(--space-4)]">
            <div className="flex flex-col gap-[length:var(--space-1)]">
              <p className="text-[length:var(--text-sm)] font-medium text-[var(--fg-1)]">
                Workspace seats
              </p>
              <p className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
                Allocated when the invite is accepted. For “30 days”, the countdown starts at accept.
              </p>
            </div>
            <div className="flex flex-wrap items-end gap-[length:var(--space-3)]">
              <div className="flex flex-col gap-[length:var(--space-2)]">
                <Label htmlFor="invite-seat-count">Seats</Label>
                <Input
                  id="invite-seat-count"
                  name="seatCount"
                  type="number"
                  min={1}
                  max={500}
                  required
                  value={seatCount}
                  onChange={(e) => setSeatCount(e.target.value)}
                  className="h-10 w-24 border-[var(--border-1)] bg-[var(--surface-0)] font-mono text-[length:var(--text-sm)]"
                />
              </div>
              <div className="flex min-w-[10rem] flex-col gap-[length:var(--space-2)]">
                <Label htmlFor="invite-seat-expiry">Seat expiry</Label>
                <select
                  id="invite-seat-expiry"
                  name="seatExpiryMode"
                  className="h-10 rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-0)] px-3 text-[length:var(--text-sm)]"
                  value={seatExpiryMode}
                  onChange={(e) =>
                    setSeatExpiryMode(e.target.value as PlatformOwnerInviteSeatExpiryMode)
                  }
                >
                  <option value="never">Never</option>
                  <option value="30_days">30 days</option>
                  <option value="date">Date</option>
                </select>
              </div>
              {seatExpiryMode === "date" ? (
                <div className="flex min-w-[12rem] flex-1 flex-col gap-[length:var(--space-2)]">
                  <Label htmlFor="invite-seat-date">Expiry date</Label>
                  <Input
                    id="invite-seat-date"
                    name="seatExpiresAt"
                    type="datetime-local"
                    required
                    value={seatDateValue}
                    onChange={(e) => setSeatDateValue(e.target.value)}
                    className="h-10 border-[var(--border-1)] bg-[var(--surface-0)] text-[length:var(--text-sm)]"
                  />
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
