import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import {
  redirectPathForIncompleteBilling,
  signOut,
} from "@/app/[locale]/onboarding/actions";
import { JoinRequestStatusPanel } from "@/components/onboarding/join-request-status-panel";
import { JoinWorkspacePanel } from "@/components/onboarding/join-workspace-panel";
import { Link } from "@/i18n/navigation";
import { resolveEmailConfirmed } from "@/lib/auth/email-confirmation";
import { resolveRequestUser } from "@/lib/auth/resolve-request-user";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import {
  countUserJoinRequestsInLastDay,
  getUserJoinRequestView,
} from "@/lib/workspace/join-requests";

export default async function OnboardingJoinPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const t = await getTranslations("onboarding");
  const supabase = await createClient();
  const user = await resolveRequestUser(supabase);

  if (!user) {
    redirect("/login?next=/onboarding/join");
  }

  const emailConfirmed = await resolveEmailConfirmed(supabase, user);
  if (!emailConfirmed) {
    redirect("/onboarding");
  }

  const service = createServiceRoleClient();

  const { data: membership } = await supabase
    .from("organization_members")
    .select("organization_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (membership) {
    redirect(
      await redirectPathForIncompleteBilling({
        organizationId: membership.organization_id as string,
        userId: user.id,
      }),
    );
  }

  const [joinRequest, requestsToday] = await Promise.all([
    getUserJoinRequestView(service, user.id),
    countUserJoinRequestsInLastDay(service, user.id),
  ]);

  const params = await searchParams;
  const noticeMessage = params.notice
    ? t.has(`notices.${params.notice}` as "notices.join_pending")
      ? t(`notices.${params.notice}` as "notices.join_pending")
      : null
    : null;

  const hasPendingJoin = joinRequest?.status === "pending";
  const canSubmitJoinToday = requestsToday < 1;
  const showJoinForm = !hasPendingJoin && canSubmitJoinToday;

  const joinErrorCode = params.error?.trim() || undefined;

  return (
    <section
      className="flex flex-1 flex-col items-center justify-center px-[length:var(--space-6)] py-[length:var(--space-14)] sm:px-[length:var(--space-10)] md:py-[length:var(--space-20)]"
      aria-labelledby="onboarding-join-title"
    >
      <div className="w-full max-w-[min(28rem,100%)]">
        <header className="mb-[length:var(--space-8)] text-center">
          <h1
            id="onboarding-join-title"
            className="text-[length:var(--text-3xl)] font-semibold leading-[var(--lh-snug)] tracking-[var(--tracking-snug)] text-foreground"
          >
            {t("joinTitle")}
          </h1>
          <p className="mx-auto mt-[length:var(--space-4)] max-w-[42ch] text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-muted-foreground">
            {t("joinLead")}
          </p>
        </header>

        {noticeMessage ? (
          <div
            role="status"
            className="mb-[length:var(--space-6)] rounded-[length:var(--radius-sm)] border border-[color-mix(in_oklch,var(--accent)_45%,var(--border-1))] bg-[color-mix(in_oklch,var(--accent)_10%,var(--surface-2))] px-[length:var(--space-3)] py-[length:var(--space-3)] text-[length:var(--text-sm)] text-foreground"
          >
            {noticeMessage}
          </div>
        ) : null}

        {joinRequest &&
        (joinRequest.status === "pending" || joinRequest.status === "rejected") ? (
          <div className="mb-[length:var(--space-8)]">
            <JoinRequestStatusPanel request={joinRequest} />
          </div>
        ) : null}

        {showJoinForm ? (
          <div className="rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-7)] md:p-[length:var(--space-8)]">
            <JoinWorkspacePanel errorCode={joinErrorCode} />
          </div>
        ) : null}

        {!canSubmitJoinToday && !hasPendingJoin && joinRequest?.status === "rejected" ? (
          <p className="mt-[length:var(--space-6)] text-center text-[length:var(--text-xs)] text-[var(--fg-4)]">
            {t("joinTomorrow")}
          </p>
        ) : null}

        <p className="mt-[length:var(--space-6)] text-center text-[length:var(--text-sm)]">
          <Link
            href="/onboarding"
            className="text-[var(--fg-3)] underline-offset-2 hover:text-[var(--fg-2)] hover:underline"
          >
            {t("backToChoice")}
          </Link>
        </p>

        <form action={signOut} className="mt-[length:var(--space-8)] text-center">
          <button
            type="submit"
            className="cursor-pointer border-none bg-transparent p-0 text-[length:var(--text-xs)] text-[var(--fg-3)] underline underline-offset-[3px] transition-colors duration-[length:var(--dur-fast)] ease-[var(--ease-out-quart)] hover:text-[var(--fg-2)] motion-reduce:transition-none"
          >
            {t("signOut")}
          </button>
        </form>
      </div>
    </section>
  );
}
