"use client";

import * as React from "react";

import { createOrganizationWithOwner } from "@/app/[locale]/admin/organization-actions";
import { organizationNameFromOwnerEmail } from "@/lib/admin/organization-name-from-email";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const ERROR_MESSAGES: Record<string, string> = {
  invalid_email: "Enter a valid owner email address.",
  invalid_name: "Could not derive a workspace name from that email.",
  owner_not_found: "No account exists for that email. The owner must register before you can create a workspace.",
  owner_has_org: "That user already belongs to a workspace.",
  unknown: "Could not create the workspace. Try again.",
};

export function CreateOrganizationForm() {
  const [email, setEmail] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  const previewName = React.useMemo(
    () => organizationNameFromOwnerEmail(email),
    [email],
  );

  return (
    <form
      className="platform-admin-card flex flex-col gap-[length:var(--space-6)]"
      onSubmit={(event) => {
        event.preventDefault();
        setError(null);
        setSuccess(null);
        startTransition(async () => {
          const result = await createOrganizationWithOwner(email);
          if (result.ok) {
            setEmail("");
            setSuccess(`Created “${result.name}” and assigned ${result.ownerEmail} as owner.`);
            return;
          }
          setError(ERROR_MESSAGES[result.error] ?? ERROR_MESSAGES.unknown);
        });
      }}
    >
      <div className="flex flex-col gap-[length:var(--space-2)]">
        <h2 className="text-[length:var(--text-lg)] font-semibold leading-[var(--lh-snug)] tracking-[var(--tracking-snug)] text-[var(--fg-1)]">
          New workspace
        </h2>
        <p className="max-w-[min(52ch,var(--measure))] text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--fg-3)]">
          The workspace name is built from the owner email (local part + domain). The owner must
          already have an account — use <strong className="font-medium text-[var(--fg-2)]">Invite workspace owner</strong> above
          when they have not registered yet.
        </p>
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

      <div className="grid gap-[length:var(--space-6)] md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] md:items-end">
        <div className="flex flex-col gap-[length:var(--space-2)]">
          <Label htmlFor="owner-email">Owner email</Label>
          <Input
            id="owner-email"
            name="ownerEmail"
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
          <Label htmlFor="workspace-name-preview">Workspace name</Label>
          <Input
            id="workspace-name-preview"
            readOnly
            tabIndex={-1}
            value={previewName ?? ""}
            placeholder="Derived from email"
            className="h-10 border-[var(--border-1)] bg-[var(--surface-0)] text-[length:var(--text-md)] text-[var(--fg-2)]"
            aria-describedby="workspace-name-hint"
          />
          <p id="workspace-name-hint" className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
            {previewName
              ? "Concatenated from the address before @ and the domain label."
              : "Enter an owner email to preview the name."}
          </p>
        </div>

        <Button
          type="submit"
          size="lg"
          disabled={pending || !previewName}
          className="h-10 md:min-w-[9rem]"
        >
          {pending ? "Creating…" : "Create workspace"}
        </Button>
      </div>
    </form>
  );
}
