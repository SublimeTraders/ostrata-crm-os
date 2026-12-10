"use client";

import { useRouter } from "next/navigation";
import * as React from "react";

import {
  regenerateMemberInviteAction,
  revokeMemberInviteAction,
} from "@/app/[locale]/dashboard/(configure)/members/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { WorkspaceMemberInviteDetail } from "@/lib/workspace/member-invites";
import { formatSchemaDate } from "@/lib/workspace/format-schema-date";

type MemberInvitePanelProps = {
  invite: WorkspaceMemberInviteDetail;
  initialInviteUrl: string;
};

export function MemberInvitePanel({ invite, initialInviteUrl }: MemberInvitePanelProps) {
  const router = useRouter();
  const [inviteUrl, setInviteUrl] = React.useState(initialInviteUrl);
  const [copied, setCopied] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  const canManage =
    invite.effectiveStatus === "pending" || invite.effectiveStatus === "expired";

  return (
    <div className="flex max-w-xl flex-col gap-[length:var(--space-6)]">
      <div>
        <p className="text-[length:var(--text-sm)] text-[var(--fg-2)]">
          Status:{" "}
          <span className="font-medium capitalize text-[var(--fg-1)]">
            {invite.effectiveStatus}
          </span>
        </p>
        <p className="mt-1 text-[length:var(--text-xs)] text-[var(--fg-3)]">
          Expires {formatSchemaDate(invite.expiresAt)}
        </p>
      </div>

      <div className="flex flex-col gap-[length:var(--space-2)]">
        <Label htmlFor="invite-link">Invite link</Label>
        <div className="flex gap-2">
          <Input id="invite-link" readOnly value={inviteUrl} className="h-10 font-mono text-[length:var(--text-xs)]" />
          <Button
            type="button"
            variant="outline"
            disabled={!inviteUrl || pending}
            onClick={() => {
              void navigator.clipboard.writeText(inviteUrl);
              setCopied(true);
              window.setTimeout(() => setCopied(false), 2000);
            }}
          >
            {copied ? "Copied" : "Copy"}
          </Button>
        </div>
        <p className="text-[length:var(--text-xs)] text-[var(--fg-4)]">
          Share this link directly. It expires 24 hours after each regeneration.
        </p>
      </div>
      {error ? <p className="text-[length:var(--text-sm)] text-[var(--danger)]">{error}</p> : null}
      {canManage ? (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() => {
              setError(null);
              startTransition(async () => {
                const result = await regenerateMemberInviteAction(invite.id);
                if (!result.ok) {
                  setError("Could not regenerate link.");
                  return;
                }
                setInviteUrl(result.inviteUrl);
              });
            }}
          >
            Regenerate link
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="text-[var(--danger)]"
            disabled={pending || invite.effectiveStatus !== "pending"}
            onClick={() => {
              setError(null);
              startTransition(async () => {
                const result = await revokeMemberInviteAction(invite.id);
                if (!result.ok) {
                  setError("Could not revoke invite.");
                  return;
                }
                router.push("/dashboard/members");
                router.refresh();
              });
            }}
          >
            Revoke invite
          </Button>
        </div>
      ) : null}
    </div>
  );
}
