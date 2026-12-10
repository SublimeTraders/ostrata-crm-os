import { Users } from "lucide-react";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import {
  enterJoinPathAction,
  redirectPathForIncompleteBilling,
  signOut,
} from "@/app/[locale]/onboarding/actions";
import { CreateWorkspaceForm } from "@/components/onboarding/create-workspace-form";
import { Link } from "@/i18n/navigation";
import { resolveEmailConfirmed } from "@/lib/auth/email-confirmation";
import { resolveRequestUser } from "@/lib/auth/resolve-request-user";
import { readBillingIntent } from "@/lib/billing/billing-intent";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { getUserJoinRequestView } from "@/lib/workspace/join-requests";

export default async function OnboardingCreatePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const t = await getTranslations("onboarding");
  const supabase = await createClient();
  const user = await resolveRequestUser(supabase);

  if (!user) {
    redirect("/login?next=/onboarding/create");
  }

  const emailConfirmed = await resolveEmailConfirmed(supabase, user);
  if (!emailConfirmed) {
    redirect("/onboarding");
  }

  const service = createServiceRoleClient();
  const intent = await readBillingIntent();
  // Seat picker / paid checkout only for multi-seat or partner promo from pricing.
  const seatsFromPricing =
    intent.source === "pricing" &&
    (intent.quantity >= 2 || Boolean(intent.promotionCode));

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

  const joinRequest = await getUserJoinRequestView(service, user.id);
  if (joinRequest?.status === "pending") {
    redirect("/onboarding");
  }

  const params = await searchParams;
  const errorKey = params.error;
  const errorMessage = errorKey
    ? t.has(`errors.${errorKey}` as "errors.unknown")
      ? t(`errors.${errorKey}` as "errors.unknown")
      : t("errors.unknown")
    : null;

  return (
    <section
      className="flex flex-1 flex-col items-center justify-center px-[length:var(--space-6)] py-[length:var(--space-14)] sm:px-[length:var(--space-10)] md:py-[length:var(--space-20)]"
      aria-labelledby="onboarding-create-title"
    >
      <div className="w-full max-w-[min(28rem,100%)]">
        <header className="mb-[length:var(--space-8)] text-center">
          <h1
            id="onboarding-create-title"
            className="text-[length:var(--text-3xl)] font-semibold leading-[var(--lh-snug)] tracking-[var(--tracking-snug)] text-foreground"
          >
            {t("createTitle")}
          </h1>
          <p className="mx-auto mt-[length:var(--space-4)] max-w-[42ch] text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-muted-foreground">
            {seatsFromPricing ? t("leadWithSeats") : t("lead")}
          </p>
        </header>

        <div className="rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-7)] md:p-[length:var(--space-8)]">
          <CreateWorkspaceForm
            errorMessage={errorMessage}
            initialQuantity={intent.quantity}
            initialInterval={intent.interval}
            seatsFromPricing={seatsFromPricing}
          />
        </div>

        {seatsFromPricing ? (
          <div className="mt-[length:var(--space-6)] flex flex-col gap-[length:var(--space-4)]">
            <p className="text-center text-[length:var(--text-xs)] text-[var(--fg-4)]">
              {t("pricingOwnerHint")}
            </p>
            <div
              className="flex items-center gap-[length:var(--space-3)]"
              role="separator"
              aria-label={t("orJoinSeparator")}
            >
              <span className="h-px flex-1 bg-[var(--border-1)]" />
              <span className="shrink-0 text-[length:var(--text-xs)] font-medium uppercase tracking-[0.08em] text-[var(--fg-3)]">
                {t("orJoinSeparator")}
              </span>
              <span className="h-px flex-1 bg-[var(--border-1)]" />
            </div>
            <form action={enterJoinPathAction}>
              <button
                type="submit"
                className="group flex w-full items-start gap-[length:var(--space-4)] rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-5)] text-left transition-colors hover:border-[color-mix(in_oklch,var(--accent)_45%,var(--border-1))] hover:bg-[color-mix(in_oklch,var(--accent)_6%,var(--surface-1))]"
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-[length:var(--radius-sm)] bg-[var(--surface-3)] text-[var(--fg-2)] transition-colors group-hover:bg-[var(--accent-soft)] group-hover:text-[var(--accent)]">
                  <Users className="size-4" strokeWidth={1.75} aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block text-[length:var(--text-base)] font-semibold text-[var(--fg-1)]">
                    {t("choiceJoinTitle")}
                  </span>
                  <span className="mt-[length:var(--space-1)] block text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--fg-3)]">
                    {t("choiceJoinLead")}
                  </span>
                </span>
              </button>
            </form>
          </div>
        ) : (
          <p className="mt-[length:var(--space-6)] text-center text-[length:var(--text-sm)]">
            <Link
              href="/onboarding"
              className="text-[var(--fg-3)] underline-offset-2 hover:text-[var(--fg-2)] hover:underline"
            >
              {t("backToChoice")}
            </Link>
          </p>
        )}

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
