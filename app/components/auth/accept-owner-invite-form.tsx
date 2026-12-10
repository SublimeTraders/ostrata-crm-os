"use client";

import * as React from "react";
import { useFormStatus } from "react-dom";

import {
  completeOwnerInviteAction,
  completeOwnerInviteWithGoogleAction,
} from "@/app/[locale]/welcome/[token]/actions";
import { GoogleOAuthButton } from "@/components/auth/google-oauth-button";
import { PasswordField, PasswordStrengthMeter } from "@/components/auth/password-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { validatePasswordPair } from "@/lib/auth/sign-up-error";
import { buildUsername } from "@/lib/workspace/username";

const CLIENT_ERROR_MESSAGES: Record<string, string> = {
  password_length: "Use at least 8 characters for your password.",
  password_complexity: "Password must include at least one number and one symbol.",
  password_mismatch: "Passwords do not match.",
};

type AcceptOwnerInviteFormProps = {
  token: string;
  email: string;
  companyName: string;
  defaultFirstName: string;
  defaultLastName: string;
  errorMessage: string | null;
  errorCode?: string;
};

export function AcceptOwnerInviteForm({
  token,
  email,
  companyName,
  defaultFirstName,
  defaultLastName,
  errorMessage,
}: AcceptOwnerInviteFormProps) {
  const action = completeOwnerInviteAction.bind(null, token);
  const [firstName, setFirstName] = React.useState(defaultFirstName);
  const [lastName, setLastName] = React.useState(defaultLastName);
  const [password, setPassword] = React.useState("");
  const [passwordConfirm, setPasswordConfirm] = React.useState("");
  const [clientErrorCode, setClientErrorCode] = React.useState<string | null>(null);

  const displayErrorMessage =
    clientErrorCode != null
      ? (CLIENT_ERROR_MESSAGES[clientErrorCode] ?? errorMessage)
      : errorMessage;

  const usernamePreview = React.useMemo(
    () => buildUsername(firstName, lastName, companyName),
    [firstName, lastName, companyName],
  );

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    const passwordError = validatePasswordPair(password, passwordConfirm);
    if (passwordError) {
      event.preventDefault();
      setClientErrorCode(passwordError);
      return;
    }
    setClientErrorCode(null);
  };

  const googleAction = completeOwnerInviteWithGoogleAction.bind(null, token);

  return (
    <div className="flex flex-col gap-[length:var(--space-4)]">
      <form action={googleAction}>
        <GoogleOAuthButton />
      </form>
      <p className="text-center text-[length:var(--text-xs)] text-[var(--fg-4)]">
        or continue with email
      </p>
      <p className="text-center text-[length:var(--text-2xs)] leading-snug text-[var(--fg-4)]">
        Use the Google account for <span className="text-[var(--fg-3)]">{email}</span>.
      </p>

      <form action={action} onSubmit={handleSubmit} className="flex flex-col gap-[length:var(--space-4)]">
      {displayErrorMessage ? (
        <div
          role="alert"
          className="rounded-[length:var(--radius-sm)] border border-[color-mix(in_oklch,var(--danger)_45%,var(--border-1))] bg-[color-mix(in_oklch,var(--danger)_10%,var(--surface-2))] px-[length:var(--space-3)] py-[length:var(--space-2)] text-[length:var(--text-sm)] text-[var(--danger)]"
        >
          {displayErrorMessage}
        </div>
      ) : null}

      <div className="flex flex-col gap-[length:var(--space-1)]">
        <Label htmlFor="welcome-company">Workspace</Label>
        <Input
          id="welcome-company"
          readOnly
          value={companyName}
          className="h-9 bg-[var(--surface-2)]"
        />
      </div>

      <div className="grid gap-[length:var(--space-3)] sm:grid-cols-2">
        <div className="flex flex-col gap-[length:var(--space-1)]">
          <Label htmlFor="welcome-first-name">First name</Label>
          <Input
            id="welcome-first-name"
            name="firstName"
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            required
            autoComplete="given-name"
            className="h-9"
          />
        </div>
        <div className="flex flex-col gap-[length:var(--space-1)]">
          <Label htmlFor="welcome-last-name">Last name</Label>
          <Input
            id="welcome-last-name"
            name="lastName"
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            required
            autoComplete="family-name"
            className="h-9"
          />
        </div>
      </div>

      <div className="flex flex-col gap-[length:var(--space-1)]">
        <Label htmlFor="welcome-username">Username</Label>
        <Input
          id="welcome-username"
          readOnly
          value={usernamePreview ?? ""}
          placeholder="firstname.lastname@workspace"
          className="h-9 bg-[var(--surface-2)] font-mono text-[length:var(--text-sm)]"
        />
      </div>

      <div className="flex flex-col gap-[length:var(--space-1)]">
        <Label htmlFor="welcome-email">Email</Label>
        <Input
          id="welcome-email"
          name="email"
          type="email"
          value={email}
          readOnly
          className="h-9 bg-[var(--surface-2)]"
        />
      </div>

      <div className="flex flex-col gap-[length:var(--space-1)]">
        <Label htmlFor="welcome-password">Password</Label>
        <PasswordField
          id="welcome-password"
          name="password"
          autoComplete="new-password"
          required
          minLength={8}
          value={password}
          onChange={(event) => {
            setPassword(event.target.value);
            if (clientErrorCode) {
              setClientErrorCode(null);
            }
          }}
        />
        <PasswordStrengthMeter password={password} />
        <p className="text-[length:var(--text-2xs)] leading-snug text-[var(--fg-4)]">
          At least 8 characters, including one number and one symbol.
        </p>
      </div>

      <div className="flex flex-col gap-[length:var(--space-1)]">
        <Label htmlFor="welcome-password-confirm">Confirm password</Label>
        <PasswordField
          id="welcome-password-confirm"
          name="passwordConfirm"
          autoComplete="new-password"
          required
          minLength={8}
          value={passwordConfirm}
          onChange={(event) => {
            setPasswordConfirm(event.target.value);
            if (clientErrorCode) {
              setClientErrorCode(null);
            }
          }}
        />
      </div>

      <WelcomeSubmitButton />
      </form>
    </div>
  );
}

function WelcomeSubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="lg" className="h-9 w-full" disabled={pending}>
      {pending ? "Setting up…" : "Create workspace"}
    </Button>
  );
}
