"use client";

import { useEffect, useState } from "react";
import { useFormStatus } from "react-dom";

import { resendSignupVerificationCode } from "@/app/[locale]/register/actions";
import { Button } from "@/components/ui/button";

function ResendSubmitButton({ secondsRemaining }: { secondsRemaining: number }) {
  const { pending } = useFormStatus();
  const disabled = pending || secondsRemaining > 0;

  let label = "Resend verification email";
  if (pending) {
    label = "Sending…";
  } else if (secondsRemaining > 0) {
    label = `Resend in ${secondsRemaining}s`;
  }

  return (
    <Button type="submit" variant="secondary" size="lg" className="h-10 w-full" disabled={disabled}>
      {label}
    </Button>
  );
}

export function ResendVerificationCodeButton({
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
    <form action={resendSignupVerificationCode} className="w-full">
      <input type="hidden" name="email" value={email} />
      <ResendSubmitButton secondsRemaining={secondsRemaining} />
    </form>
  );
}
