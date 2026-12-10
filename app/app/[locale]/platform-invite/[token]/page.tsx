import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { AcceptPlatformAdminInviteForm } from "@/components/auth/accept-platform-admin-invite-form";
import { getPlatformAdminInviteByToken } from "@/lib/admin/platform-admin-invite-row";
import { splitRecipientName } from "@/lib/admin/split-recipient-name";
import { tryCreateServiceRoleClient } from "@/lib/supabase/try-service-role-client";

const ERROR_MESSAGES: Record<string, string> = {
  name: "First and last name are required.",
  password_length: "Use at least 8 characters for your password.",
  password_complexity: "Password must include at least one number and one symbol.",
  password_mismatch: "Passwords do not match.",
  invalid_invite: "This invite link is invalid or has already been used.",
  expired: "This invite link has expired. Ask your platform admin for a new link.",
  revoked: "This invite was revoked. Ask your platform admin for a new link.",
  already_admin: "This email already has platform admin access.",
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

export default async function PlatformAdminInvitePage({ params, searchParams }: PageProps) {
  const { token } = await params;
  const { error } = await searchParams;
  const serviceResult = tryCreateServiceRoleClient();

  if (!serviceResult.ok) {
    return (
      <InviteShell
        title="Invite unavailable"
        description="This page is temporarily unavailable. Contact your platform admin."
      />
    );
  }

  const invite = await getPlatformAdminInviteByToken(serviceResult.client, token);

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
      <InviteShell title="Invite unavailable" description={message} />
    );
  }

  const errorMessage = error ? (ERROR_MESSAGES[error] ?? ERROR_MESSAGES.unknown) : null;
  const { firstName, lastName } = splitRecipientName(invite.recipientName);

  return (
    <InviteShell
      title="Platform admin invite"
      description="Create your account or sign in to accept platform admin access."
    >
      <AcceptPlatformAdminInviteForm
        token={token}
        email={invite.email}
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
    </InviteShell>
  );
}

function InviteShell({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center px-[length:var(--space-5)] py-[length:var(--space-8)]">
      <div className="w-full max-w-[28rem]">
        <div className="mb-[length:var(--space-6)] text-center">
          <p className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
            OSTRATA Platform
          </p>
          <h1 className="mt-[length:var(--space-3)] text-[length:var(--text-xl)] font-semibold tracking-[var(--tracking-snug)] text-[var(--fg-1)]">
            {title}
          </h1>
          <p className="mt-[length:var(--space-3)] text-[length:var(--text-sm)] leading-relaxed text-[var(--fg-3)]">
            {description}
          </p>
        </div>
        {children}
      </div>
    </main>
  );
}
