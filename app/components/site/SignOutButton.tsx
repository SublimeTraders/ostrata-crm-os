"use client";

import { useTranslations } from "next-intl";
import { useFormStatus } from "react-dom";

import { signOutFromApp } from "@/app/auth/actions";

function SubmitInner({ className }: { className: string }) {
  const { pending } = useFormStatus();
  const t = useTranslations("nav");

  return (
    <button type="submit" className={className} disabled={pending}>
      {t("signOut")}
    </button>
  );
}

export function SignOutButton({ className }: { className: string }) {
  return (
    <form action={signOutFromApp} className="contents">
      <SubmitInner className={className} />
    </form>
  );
}
