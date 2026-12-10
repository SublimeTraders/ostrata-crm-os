import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { MfaEnrollForm } from "@/components/auth/mfa-enroll-form";
import { MfaVerifyForm } from "@/components/auth/mfa-verify-form";
import { prepareTotpEnrollment } from "@/lib/auth/mfa-client";
import {
  getMfaAssuranceLevel,
  hasVerifiedTotpFactor,
  isAal2,
  listTotpFactors,
} from "@/lib/auth/mfa";
import { resolveSafeNextPath } from "@/lib/auth/safe-next-url";
import { createClient } from "@/lib/supabase/server";

export const metadata = {
  title: "Two-factor authentication",
};

export const dynamic = "force-dynamic";

export default async function MfaPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string; next?: string }>;
}) {
  const params = await searchParams;
  const nextPath = resolveSafeNextPath(params.next) ?? "/dashboard/operations";
  const requestedMode = params.mode === "verify" ? "verify" : "enroll";

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const aal = await getMfaAssuranceLevel(supabase);
  if (isAal2(aal?.currentLevel)) {
    redirect(nextPath);
  }

  const factors = await listTotpFactors(supabase);
  const hasVerifiedTotp = hasVerifiedTotpFactor(factors);
  const mode = hasVerifiedTotp ? "verify" : "enroll";
  const t = await getTranslations("auth.mfa");

  let enrollment = null;
  let enrollError: string | null = null;
  if (mode === "enroll") {
    const prepared = await prepareTotpEnrollment(supabase);
    enrollment = prepared.data;
    enrollError = prepared.error;
  }

  return (
    <section
      className="flex flex-1 flex-col items-center justify-center px-[length:var(--space-6)] py-[length:var(--space-14)] sm:px-[length:var(--space-10)] md:py-[length:var(--space-20)]"
      aria-labelledby="mfa-title"
    >
      <div className="w-full max-w-[min(26rem,100%)]">
        <header className="mb-[length:var(--space-10)] text-center md:mb-[length:var(--space-12)]">
          <p className="mb-[length:var(--space-3)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[length:var(--text-2xs)] text-[var(--fg-3)]">
            {t("eyebrow")}
          </p>
          <h1
            id="mfa-title"
            className="text-[length:var(--text-3xl)] font-semibold leading-[var(--lh-snug)] tracking-[var(--tracking-snug)] text-foreground"
          >
            {mode === "enroll" ? t("enrollTitle") : t("verifyTitle")}
          </h1>
          <div
            className="mx-auto mt-[length:var(--space-4)] h-px w-10 bg-[var(--accent)] opacity-[0.85]"
            aria-hidden="true"
          />
          <p className="mx-auto mt-[length:var(--space-6)] max-w-[40ch] text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-muted-foreground">
            {mode === "enroll" ? t("enrollSubtitle") : t("verifySubtitle")}
          </p>
        </header>

        <div className="rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-7)] md:p-[length:var(--space-8)]">
          {mode === "enroll" ? (
            <MfaEnrollForm
              nextPath={nextPath}
              enrollment={enrollment}
              enrollError={enrollError}
            />
          ) : (
            <MfaVerifyForm nextPath={nextPath} />
          )}
        </div>

        {requestedMode !== mode ? (
          <p className="mx-auto mt-[length:var(--space-5)] max-w-[40ch] text-center text-[length:var(--text-xs)] text-[var(--fg-4)]">
            {mode === "enroll" ? t("switchedToEnroll") : t("switchedToVerify")}
          </p>
        ) : null}
      </div>
    </section>
  );
}
