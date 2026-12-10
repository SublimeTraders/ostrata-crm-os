import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { AcceptOwnerInviteForm } from "@/components/auth/accept-owner-invite-form";
import { getPlatformOwnerInviteByToken, splitRecipientName } from "@/lib/admin/platform-owner-invites";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

const ERROR_MESSAGES: Record<string, string> = {
  name: "First and last name are required.",
  password_length: "Use at least 8 characters for your password.",
  password_complexity: "Password must include at least one number and one symbol.",
  password_mismatch: "Passwords do not match.",
  invalid_invite: "This invite link is invalid or has already been used.",
  expired: "This invite link has expired. Ask your platform admin for a new link.",
  revoked: "This invite was revoked. Ask your platform admin for a new link.",
  other_workspace: "This email belongs to another workspace. Use a different email or contact support.",
  wrong_password: "Incorrect password for this email. Sign in or use the password for this account.",
  email_mismatch: "Your Google account email does not match this invite. Sign in with the invited address.",
  oauth_start: "Could not start Google sign-in. Try again.",
  unknown: "Something went wrong. Try again.",
};

type PageProps = {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ error?: string }>;
};

export const dynamic = "force-dynamic";

export default async function WelcomeOwnerInvitePage({ params, searchParams }: PageProps) {
  const { token } = await params;
  const { error } = await searchParams;
  const service = createServiceRoleClient();
  const invite = await getPlatformOwnerInviteByToken(service, token);

  if (!invite) {
    notFound();
  }

  if (invite.effectiveStatus !== "pending") {
    const message =
      invite.effectiveStatus === "expired"
        ? ERROR_MESSAGES.expired
        : invite.status === "revoked"
          ? ERROR_MESSAGES.revoked
          : ERROR_MESSAGES.invalid_invite;
    return (
      <WelcomeShell title="Invite unavailable" description={message} />
    );
  }

  const errorMessage = error ? (ERROR_MESSAGES[error] ?? ERROR_MESSAGES.unknown) : null;
  const { firstName, lastName } = splitRecipientName(invite.recipientName);

  return (
    <WelcomeShell
      title={`Welcome to ${invite.companyName}`}
      description="Create your account to set up your workspace."
    >
      <AcceptOwnerInviteForm
        token={token}
        email={invite.email}
        companyName={invite.companyName}
        defaultFirstName={firstName}
        defaultLastName={lastName}
        errorMessage={errorMessage}
        errorCode={error}
      />
      <p className="mx-auto mt-[length:var(--space-5)] max-w-[34ch] text-center text-[length:var(--text-sm)] text-[var(--fg-4)]">
        Already have an account?{" "}
        <Link href="/login" className="text-[var(--fg-3)] underline underline-offset-[3px] hover:text-[var(--fg-2)]">
          Sign in
        </Link>
      </p>
    </WelcomeShell>
  );
}

function WelcomeShell({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <section className="flex flex-1 flex-col items-center justify-center px-[length:var(--space-6)] py-[length:var(--space-14)] sm:px-[length:var(--space-10)]">
      <div className="w-full max-w-[min(26rem,100%)]">
        <header className="mb-[length:var(--space-6)] text-center">
          <p className="mb-[length:var(--space-2)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[length:var(--text-2xs)] text-[var(--fg-3)]">
            Workspace setup
          </p>
          <h1 className="text-[length:var(--text-3xl)] font-semibold text-foreground">{title}</h1>
          <p className="mx-auto mt-[length:var(--space-4)] max-w-[34ch] text-[length:var(--text-sm)] text-muted-foreground">
            {description}
          </p>
        </header>
        {children ? (
          <div className="rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-5)]">
            {children}
          </div>
        ) : null}
        <p className="mt-[length:var(--space-6)] text-center text-[length:var(--text-xs)] text-[var(--fg-4)]">
          <Link href="/" className="text-[var(--fg-3)] underline underline-offset-[3px] hover:text-[var(--fg-2)]">
            Back to home
          </Link>
        </p>
      </div>
    </section>
  );
}
