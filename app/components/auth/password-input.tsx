"use client";

import { Eye, EyeOff } from "lucide-react";
import * as React from "react";

import { getPasswordStrength, type PasswordStrengthScore } from "@/lib/auth/sign-up-error";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const STRENGTH_SEGMENT_COLORS: Record<PasswordStrengthScore, string> = {
  0: "bg-[var(--surface-3)]",
  1: "bg-[var(--danger)]",
  2: "bg-[var(--warning)]",
  3: "bg-[var(--accent)]",
  4: "bg-[var(--success)]",
};

const STRENGTH_LABEL_COLORS: Record<Exclude<PasswordStrengthScore, 0>, string> = {
  1: "text-[var(--danger)]",
  2: "text-[var(--fg-3)]",
  3: "text-[var(--accent)]",
  4: "text-[var(--success)]",
};

type PasswordFieldProps = Omit<React.ComponentProps<typeof Input>, "type">;

export function PasswordField({ className, ...props }: PasswordFieldProps) {
  const [visible, setVisible] = React.useState(false);

  return (
    <div className="relative">
      <Input
        {...props}
        type={visible ? "text" : "password"}
        className={cn("h-9 pr-10 text-[length:var(--text-md)]", className)}
      />
      <button
        type="button"
        onClick={() => setVisible((current) => !current)}
        className={cn(
          "absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-[length:var(--radius-sm)] text-[var(--fg-3)] transition-colors duration-[length:var(--dur-fast)] ease-[var(--ease-out-quart)]",
          "hover:text-[var(--fg-2)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] motion-reduce:transition-none",
        )}
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
        {...(props.id ? { "aria-controls": props.id } : {})}
      >
        {visible ? (
          <EyeOff className="size-4" aria-hidden />
        ) : (
          <Eye className="size-4" aria-hidden />
        )}
      </button>
    </div>
  );
}

export function PasswordStrengthMeter({ password }: { password: string }) {
  const { score, label } = getPasswordStrength(password);

  if (score === 0) {
    return null;
  }

  return (
    <div className="flex flex-col gap-[length:var(--space-1)]">
      <div
        className="flex gap-[length:var(--space-1)]"
        role="meter"
        aria-valuemin={0}
        aria-valuemax={4}
        aria-valuenow={score}
        aria-label={`Password strength: ${label}`}
      >
        {([1, 2, 3, 4] as const).map((segment) => (
          <span
            key={segment}
            className={cn(
              "h-1 flex-1 rounded-full transition-colors duration-[length:var(--dur-fast)] ease-[var(--ease-out-quart)] motion-reduce:transition-none",
              score >= segment ? STRENGTH_SEGMENT_COLORS[score] : "bg-[var(--surface-3)]",
            )}
          />
        ))}
      </div>
      <p
        className={cn(
          "text-[length:var(--text-xs)] leading-[var(--lh-normal)]",
          STRENGTH_LABEL_COLORS[score],
        )}
        aria-live="polite"
      >
        {label}
      </p>
    </div>
  );
}
