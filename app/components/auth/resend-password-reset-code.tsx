"use client";

import { useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { useTranslations } from "next-intl";

import { resendPasswordResetCode } from "@/app/[locale]/forgot-password/actions";
import { Button } from "@/components/ui/button";

function ResendSubmitButton({ secondsRemaining }: { secondsRemaining: number }) {
  const t = useTranslations("auth");
  const { pending } = useFormStatus();
  const disabled = pending || secondsRemaining > 0;

  let label = t("resendResetCode");
  if (pending) {
    label = t("resendingResetCode");
  } else if (secondsRemaining > 0) {
    label = t("resendResetCodeIn", { seconds: secondsRemaining });
  }

  return (
    <Button type="submit" variant="secondary" size="lg" className="h-10 w-full" disabled={disabled}>
      {label}
    </Button>
  );
}

export function ResendPasswordResetCodeButton({
  email,
  initialSecondsRemaining,
}: {
  email: string;
  initialSecondsRemaining: number;
}) {
  const [secondsRemaining, setSecondsRemaining] = useState(
    Math.max(0, initialSecondsRemaining),
  );
  const normalizedInitial = Math.max(0, initialSecondsRemaining);
  const [prevInitialSecondsRemaining, setPrevInitialSecondsRemaining] = useState(
    initialSecondsRemaining,
  );
  if (initialSecondsRemaining !== prevInitialSecondsRemaining) {
    setPrevInitialSecondsRemaining(initialSecondsRemaining);
    if (secondsRemaining !== normalizedInitial) {
      setSecondsRemaining(normalizedInitial);
    }
  }

  useEffect(() => {
    if (secondsRemaining <= 0) {
      return;
    }

    const timer = window.setInterval(() => {
      setSecondsRemaining((current) => Math.max(0, current - 1));
    }, 1000);

    return () => window.clearInterval(timer);
  }, [secondsRemaining]);

  if (!email) {
    return null;
  }

  return (
    <form action={resendPasswordResetCode} className="w-full">
      <input type="hidden" name="email" value={email} />
      <ResendSubmitButton secondsRemaining={secondsRemaining} />
    </form>
  );
}
