"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";

import { createMemberInviteAction } from "@/app/[locale]/dashboard/(configure)/members/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SYSTEM_PERMISSION_PROFILE_IDS } from "@/lib/workspace/permission-profiles";
import type { PermissionProfileRow } from "@/lib/workspace/permission-profiles";

const ERROR_MESSAGES: Record<string, string> = {
  invalid_email: "Enter a valid email address.",
  invalid_profile: "Select a permission profile.",
  duplicate: "This email already has a pending invite or is already a member.",
  other_workspace: "This email belongs to another workspace.",
  service_role_unconfigured:
    "Member management requires SUPABASE_SERVICE_ROLE_KEY on the server.",
  unknown: "Could not create the invite. Try again.",
};

type InviteMemberFormProps = {
  profiles: PermissionProfileRow[];
};

export function InviteMemberForm({ profiles }: InviteMemberFormProps) {
  const tSeats = useTranslations("configure.seats");
  const router = useRouter();
  const [email, setEmail] = React.useState("");
  const [permissionProfileId, setPermissionProfileId] = React.useState<string>(
    SYSTEM_PERMISSION_PROFILE_IDS.STANDARD_USER,
  );
  const [assignSeat, setAssignSeat] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  return (
    <form
      className="flex max-w-xl flex-col gap-[length:var(--space-6)]"
      onSubmit={(event) => {
        event.preventDefault();
        setError(null);
        startTransition(async () => {
          const result = await createMemberInviteAction({
            email,
            permissionProfileId,
            assignSeat,
          });
          if (!result.ok) {
            setError(ERROR_MESSAGES[result.error] ?? ERROR_MESSAGES.unknown);
            return;
          }
          router.push(`/dashboard/members/invite/${result.inviteId}`);
          router.refresh();
        });
      }}
    >
      {error ? (
        <div
          role="alert"
          className="rounded-[length:var(--radius-sm)] border border-[color-mix(in_oklch,var(--danger)_45%,var(--border-1))] bg-[color-mix(in_oklch,var(--danger)_10%,var(--surface-2))] px-[length:var(--space-3)] py-[length:var(--space-3)] text-[length:var(--text-sm)] text-[var(--danger)]"
        >
          {error}
        </div>
      ) : null}
      <div className="flex flex-col gap-[length:var(--space-2)]">
        <Label htmlFor="invite-email">Email</Label>
        <Input
          id="invite-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="email"
          placeholder="colleague@company.com"
          className="h-10"
        />
      </div>
      <div className="flex flex-col gap-[length:var(--space-2)]">
        <Label htmlFor="invite-profile">Profile</Label>
        <select
          id="invite-profile"
          value={permissionProfileId}
          onChange={(e) => setPermissionProfileId(e.target.value)}
          className="h-10 w-full rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] px-[length:var(--space-3)] text-[length:var(--text-sm)]"
        >
          {profiles.map((profile) => (
            <option key={profile.id} value={profile.id}>
              {profile.name}
            </option>
          ))}
        </select>
      </div>
      <label className="flex items-start gap-[length:var(--space-3)] text-[length:var(--text-sm)] text-[var(--fg-2)]">
        <input
          type="checkbox"
          className="mt-1 size-4 accent-[var(--accent)]"
          checked={assignSeat}
          onChange={(e) => setAssignSeat(e.target.checked)}
        />
        <span>
          <span className="font-medium text-[var(--fg-1)]">{tSeats("assignSeat")}</span>
          <span className="mt-1 block text-[length:var(--text-xs)] text-[var(--fg-3)]">
            {tSeats("assignSeatHelp")}
          </span>
        </span>
      </label>
      <Button type="submit" disabled={pending}>
        {pending ? "Creating invite…" : "Add member"}
      </Button>
    </form>
  );
}
