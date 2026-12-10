"use client";

import { cn } from "@/lib/utils";

export type PasswordStrength = 0 | 1 | 2 | 3 | 4;

const LABELS = ["Too short", "Weak", "Fair", "Good", "Strong"] as const;

export function scorePasswordStrength(password: string): PasswordStrength {
  if (!password) {
    return 0;
  }
  if (password.length < 8) {
    return 0;
  }

  let score = 1;
  if (password.length >= 12) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;

  return Math.min(4, score) as PasswordStrength;
}

type PasswordStrengthIndicatorProps = {
  password: string;
  className?: string;
};

export function PasswordStrengthIndicator({
  password,
  className,
}: PasswordStrengthIndicatorProps) {
  if (!password) {
    return null;
  }

  const strength = scorePasswordStrength(password);
  const label = LABELS[strength];

  return (
    <div className={cn("flex flex-col gap-[length:var(--space-2)]", className)}>
      <div className="flex gap-1" aria-hidden>
        {[0, 1, 2, 3].map((index) => (
          <span
            key={index}
            className={cn(
              "h-1 flex-1 rounded-full bg-[var(--surface-3)] transition-colors",
              strength > index &&
                (strength <= 1
                  ? "bg-[var(--danger)]"
                  : strength === 2
                    ? "bg-[color-mix(in_oklch,var(--accent)_70%,var(--fg-3))]"
                    : "bg-[var(--accent)]"),
            )}
          />
        ))}
      </div>
      <p className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
        Password strength: <span className="text-[var(--fg-2)]">{label}</span>
      </p>
    </div>
  );
}
