import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import {
  redirectPathForIncompleteBilling,
  signOut,
} from "@/app/[locale]/onboarding/actions";
import { OnboardingPathChoice } from "@/components/onboarding/onboarding-path-choice";
import { JoinRequestStatusPanel } from "@/components/onboarding/join-request-status-panel";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { resolveEmailConfirmed } from "@/lib/auth/email-confirmation";
import { resolveRequestUser } from "@/lib/auth/resolve-request-user";
import {
  clearBillingIntent,
  readBillingIntent,
} from "@/lib/billing/billing-intent";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import {
  countUserJoinRequestsInLastDay,
  getUserJoinRequestView,
} from "@/lib/workspace/join-requests";

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const t = await getTranslations("onboarding");
  const supabase = await createClient();
  const user = await resolveRequestUser(supabase);

  if (!user) {
    redirect("/login?next=/onboarding");
  }

  const emailConfirmed = await resolveEmailConfirmed(supabase, user);
  const service = createServiceRoleClient();
  const intent = await readBillingIntent();
  // Stale 1-seat pricing cookie must not force paid checkout / skip path choice.
  if (
    intent.source === "pricing" &&
    intent.quantity === 1 &&
    !intent.promotionCode
  ) {
    await clearBillingIntent();
  }

  const { data: membership } = await supabase
    .from("organization_members")
    .select("organization_id, role")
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
  const errorKey = params.error;
  const errorMessage = errorKey
    ? t.has(`errors.${errorKey}` as "errors.unknown")
      ? t(`errors.${errorKey}` as "errors.unknown")
      : null
    : null;
  const noticeMessage = params.notice
    ? t.has(`notices.${params.notice}` as "notices.join_pending")
      ? t(`notices.${params.notice}` as "notices.join_pending")
      : null
    : null;

  const hasPendingJoin = joinRequest?.status === "pending";
  const canSubmitJoinToday = requestsToday < 1;
  const showPathChoice = emailConfirmed && !hasPendingJoin;

  // Always show create vs join. Multi-seat / promo from pricing is applied
  // on the create form after the user picks “create workspace”.

  return (
    <section
      className="flex flex-1 flex-col items-center justify-center px-[length:var(--space-6)] py-[length:var(--space-14)] sm:px-[length:var(--space-10)] md:py-[length:var(--space-20)]"
      aria-labelledby="onboarding-title"
    >
      <div
        className={
          showPathChoice
            ? "w-full max-w-[min(44rem,100%)]"
            : "w-full max-w-[min(28rem,100%)]"
        }
      >
        <header className="mb-[length:var(--space-10)] text-center md:mb-[length:var(--space-12)]">
          <h1
            id="onboarding-title"
            className="text-[length:var(--text-3xl)] font-semibold leading-[var(--lh-snug)] tracking-[var(--tracking-snug)] text-foreground"
          >
            {t("choiceTitle")}
          </h1>
          <p className="mx-auto mt-[length:var(--space-5)] max-w-[48ch] text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-muted-foreground">
            {!emailConfirmed ? t("leadVerify") : t("choiceLead")}
          </p>
        </header>

        {errorMessage ? (
          <div
            role="alert"
            className="mb-[length:var(--space-6)] rounded-[length:var(--radius-sm)] border border-[color-mix(in_oklch,var(--danger)_45%,var(--border-1))] bg-[color-mix(in_oklch,var(--danger)_10%,var(--surface-2))] px-[length:var(--space-3)] py-[length:var(--space-3)] text-[length:var(--text-sm)] text-[var(--danger)]"
          >
            {errorMessage}
          </div>
        ) : null}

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

        {!emailConfirmed ? (
          <div className="rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-7)] md:p-[length:var(--space-8)]">
            <div className="flex flex-col gap-[length:var(--space-4)]">
              <p className="text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--fg-3)]">
                {t("verifyHint")}
              </p>
              <Button asChild size="lg" className="h-10 w-full">
                <Link href={{ pathname: "/register", query: { notice: "verify_code" } }}>
                  {t("enterVerificationCode")}
                </Link>
              </Button>
              <Button asChild variant="secondary" size="lg" className="h-10 w-full">
                <Link href="/login">{t("signInAfterVerify")}</Link>
              </Button>
            </div>
          </div>
        ) : showPathChoice ? (
          <OnboardingPathChoice />
        ) : null}

        {!canSubmitJoinToday &&
        !hasPendingJoin &&
        emailConfirmed &&
        joinRequest?.status === "rejected" ? (
          <p className="mt-[length:var(--space-6)] text-center text-[length:var(--text-xs)] text-[var(--fg-4)]">
            {t("joinTomorrow")}
          </p>
        ) : null}

        <form action={signOut} className="mt-[length:var(--space-10)] text-center">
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
