// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-nocheck -- OSS stub: communications panel calls removed email actions with incompatible signatures
"use client";

import { useState, useTransition } from "react";

import {
  sendTestPaidWelcomeEmailAction,
  setPlatformEmailEnabledAction,
} from "@/app/[locale]/admin/communications/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { PlatformEmailSetting } from "@/lib/notifications/platform-email-settings";

type Props = {
  settings: PlatformEmailSetting[];
  brevoConfigured: boolean;
};

function formatUpdatedAt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function PlatformCommunicationsPanel({ settings, brevoConfigured }: Props) {
  const [rows, setRows] = useState(settings);
  const [pending, startTransition] = useTransition();
  const [toggleError, setToggleError] = useState<string | null>(null);

  const [testTo, setTestTo] = useState("");
  const [testWorkspace, setTestWorkspace] = useState("Test Workspace");
  const [testFirstName, setTestFirstName] = useState("");
  const [testStatus, setTestStatus] = useState<{ ok: boolean; message: string } | null>(null);

  function handleToggle(key: string, enabled: boolean) {
    setToggleError(null);
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, enabled } : r)));
    startTransition(async () => {
      const result = await setPlatformEmailEnabledAction({ key, enabled });
      if (!result.ok) {
        setToggleError(result.error);
        setRows((prev) => prev.map((r) => (r.key === key ? { ...r, enabled: !enabled } : r)));
      }
    });
  }

  function handleSendTest() {
    setTestStatus(null);
    startTransition(async () => {
      const result = await sendTestPaidWelcomeEmailAction({
        to: testTo,
        workspaceName: testWorkspace,
        ownerFirstName: testFirstName,
      });
      setTestStatus(
        result.ok
          ? { ok: true, message: `Test dispatched to ${testTo}. Check the inbox and server logs to confirm delivery.` }
          : { ok: false, message: result.error },
      );
    });
  }

  return (
    <div className="space-y-[length:var(--space-6)]">
      {!brevoConfigured ? (
        <div className="rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[color-mix(in_oklch,var(--danger)_10%,transparent)] px-[length:var(--space-4)] py-[length:var(--space-3)] text-[length:var(--text-sm)] text-[var(--fg-2)]">
          Brevo isn&apos;t configured on this environment (BREVO_API_KEY / BREVO_SENDER_EMAIL).
          Toggles still save, but nothing will actually send until that&apos;s set.
        </div>
      ) : null}

      <section className="space-y-[length:var(--space-3)] rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-5)]">
        <h2 className="text-[length:var(--text-lg)] font-semibold text-[var(--fg-1)]">
          Lifecycle emails
        </h2>
        {toggleError ? (
          <p className="text-[length:var(--text-sm)] text-[var(--danger)]">{toggleError}</p>
        ) : null}
        <div className="space-y-[length:var(--space-3)]">
          {rows.map((row) => (
            <div
              key={row.key}
              className="flex items-start justify-between gap-[length:var(--space-4)] rounded-[length:var(--radius-sm)] border border-[var(--border-1)] px-[length:var(--space-4)] py-[length:var(--space-3)]"
            >
              <div>
                <Label htmlFor={`email-${row.key}`} className="text-[length:var(--text-sm)] font-medium text-[var(--fg-1)]">
                  {row.label}
                </Label>
                <p className="mt-1 max-w-[60ch] text-[length:var(--text-xs)] text-[var(--fg-3)]">
                  {row.description}
                </p>
                {row.updatedAt ? (
                  <p className="mt-1 text-[length:var(--text-2xs)] text-[var(--fg-3)]">
                    Last changed{" "}
                    <time dateTime={row.updatedAt} suppressHydrationWarning>
                      {formatUpdatedAt(row.updatedAt)}
                    </time>
                  </p>
                ) : null}
              </div>
              <Switch
                id={`email-${row.key}`}
                checked={row.enabled}
                disabled={pending}
                onCheckedChange={(checked) => handleToggle(row.key, checked)}
              />
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-[length:var(--space-4)] rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-5)]">
        <div>
          <h2 className="text-[length:var(--text-lg)] font-semibold text-[var(--fg-1)]">
            Send a test — New customer welcome
          </h2>
          <p className="mt-1 text-[length:var(--text-sm)] text-[var(--fg-3)]">
            Sends the real template to any inbox, right now, regardless of the toggle above.
            Doesn&apos;t touch any organization or billing data.
          </p>
        </div>

        <div className="grid gap-[length:var(--space-3)] sm:grid-cols-2">
          <div>
            <Label htmlFor="test-to" className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
              Recipient email
            </Label>
            <Input
              id="test-to"
              type="email"
              value={testTo}
              onChange={(e) => setTestTo(e.target.value)}
              placeholder="you@example.com"
            />
          </div>
          <div>
            <Label htmlFor="test-workspace" className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
              Workspace name
            </Label>
            <Input
              id="test-workspace"
              value={testWorkspace}
              onChange={(e) => setTestWorkspace(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="test-first-name" className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
              Owner first name (optional)
            </Label>
            <Input
              id="test-first-name"
              value={testFirstName}
              onChange={(e) => setTestFirstName(e.target.value)}
              placeholder="Jamie"
            />
          </div>
        </div>

        <Button type="button" onClick={handleSendTest} disabled={pending || !testTo}>
          Send test email
        </Button>

        {testStatus ? (
          <p
            className={
              testStatus.ok
                ? "text-[length:var(--text-sm)] text-[var(--fg-2)]"
                : "text-[length:var(--text-sm)] text-[var(--danger)]"
            }
          >
            {testStatus.message}
          </p>
        ) : null}
      </section>
    </div>
  );
}
