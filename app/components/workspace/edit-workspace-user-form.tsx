"use client";

import { useRouter } from "next/navigation";
import * as React from "react";

import { updateWorkspaceMemberAction } from "@/app/[locale]/dashboard/(configure)/members/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { PermissionProfileRow } from "@/lib/workspace/permission-profiles";
import type { WorkspaceUserDetail } from "@/lib/workspace/workspace-users";

const ERROR_MESSAGES: Record<string, string> = {
  invalid_name: "First and last name are required.",
  invalid_email: "Enter a valid email address.",
  email_taken: "That email is already in use.",
  invalid_password: "Password must be at least 8 characters.",
  invalid_profile: "Select a permission profile.",
  username_taken: "Could not generate a unique username.",
  not_found: "User not found.",
  unknown: "Could not save. Try again.",
};

type EditWorkspaceUserFormProps = {
  user: WorkspaceUserDetail;
  profiles: PermissionProfileRow[];
  isOwner: boolean;
};

export function EditWorkspaceUserForm({ user, profiles, isOwner }: EditWorkspaceUserFormProps) {
  const router = useRouter();
  const [firstName, setFirstName] = React.useState(user.firstName ?? "");
  const [lastName, setLastName] = React.useState(user.lastName ?? "");
  const [phone, setPhone] = React.useState(user.phone ?? "");
  const [email, setEmail] = React.useState(user.email ?? "");
  const [password, setPassword] = React.useState("");
  const [passwordConfirmation, setPasswordConfirmation] = React.useState("");
  const [permissionProfileId, setPermissionProfileId] = React.useState(user.permissionProfileId);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  return (
    <form className="flex max-w-xl flex-col gap-[length:var(--space-6)]" onSubmit={(event) => {
      event.preventDefault();
      setError(null);
      setSuccess(null);
      if (password && password !== passwordConfirmation) {
        setError("Password confirmation does not match.");
        return;
      }
      startTransition(async () => {
        const result = await updateWorkspaceMemberAction({
          userId: user.userId,
          firstName,
          lastName,
          phone: phone || undefined,
          email,
          password: password || undefined,
          permissionProfileId,
        });
        if (!result.ok) { setError(ERROR_MESSAGES[result.error] ?? ERROR_MESSAGES.unknown); return; }
        setPassword("");
        setPasswordConfirmation("");
        setSuccess("Changes saved.");
        router.refresh();
      });
    }}>
      {error ? (
        <div role="alert" className="rounded-[length:var(--radius-sm)] border border-[color-mix(in_oklch,var(--danger)_45%,var(--border-1))] px-3 py-3 text-sm text-[var(--danger)]">{error}</div>
      ) : null}
      {success ? (
        <div role="status" className="rounded-[length:var(--radius-sm)] border border-[color-mix(in_oklch,var(--accent)_35%,var(--border-1))] px-3 py-3 text-sm text-[var(--fg-1)]">{success}</div>
      ) : null}
      <div className="grid gap-6 sm:grid-cols-2">
        <div><Label htmlFor="edit-first-name">First name</Label><Input id="edit-first-name" value={firstName} onChange={(e) => setFirstName(e.target.value)} required className="h-10 mt-2" /></div>
        <div><Label htmlFor="edit-last-name">Last name</Label><Input id="edit-last-name" value={lastName} onChange={(e) => setLastName(e.target.value)} required className="h-10 mt-2" /></div>
      </div>
      <div><Label htmlFor="edit-email">Email</Label><Input id="edit-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required className="h-10 mt-2" /><p className="mt-1 text-xs text-[var(--fg-4)]">Email confirmation will be required in the future.</p></div>
      <div><Label>Username</Label><p className="mt-2 font-mono text-sm">{user.username ?? "—"}</p></div>
      <div><Label htmlFor="edit-phone">Phone (optional)</Label><Input id="edit-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="h-10 mt-2" /></div>
      <div className="grid gap-6 sm:grid-cols-2">
        <div><Label htmlFor="edit-password">New password</Label><Input id="edit-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} className="h-10 mt-2" /></div>
        <div><Label htmlFor="edit-password-confirmation">Confirm new password</Label><Input id="edit-password-confirmation" type="password" value={passwordConfirmation} onChange={(e) => setPasswordConfirmation(e.target.value)} minLength={8} className="h-10 mt-2" /></div>
      </div>
      <div><Label htmlFor="edit-profile">Profile</Label><select id="edit-profile" value={permissionProfileId} onChange={(e) => setPermissionProfileId(e.target.value)} disabled={isOwner} className="mt-2 h-10 w-full rounded-sm border border-[var(--border-1)] bg-[var(--surface-2)] px-3 text-sm">{profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>{isOwner ? <p className="mt-1 text-xs text-[var(--fg-4)]">Owners keep admin access.</p> : null}</div>
      <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save changes"}</Button>
    </form>
  );
}
