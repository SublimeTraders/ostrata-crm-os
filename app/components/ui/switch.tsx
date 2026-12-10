"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

type SwitchProps = Omit<React.ComponentProps<"button">, "onClick"> & {
  checked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
};

function Switch({
  className,
  checked = false,
  onCheckedChange,
  disabled,
  ...props
}: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      data-state={checked ? "checked" : "unchecked"}
      className={cn(
        "peer inline-flex h-5 w-9 shrink-0 items-center rounded-[length:var(--radius-pill)] border border-[var(--border-1)] bg-[var(--surface-3)] transition-[background-color,border-color] duration-[length:var(--dur-fast)] ease-[var(--ease-out-quart)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-transparent data-[state=checked]:bg-[var(--accent)] motion-reduce:transition-none",
        className,
      )}
      onClick={() => {
        if (!disabled) {
          onCheckedChange?.(!checked);
        }
      }}
      {...props}
    >
      <span
        className={cn(
          "pointer-events-none block size-4 rounded-[length:var(--radius-pill)] bg-[var(--surface-0)] shadow-none ring-0 transition-transform duration-[length:var(--dur-fast)] ease-[var(--ease-out-quart)] motion-reduce:transition-none",
          checked ? "translate-x-[18px]" : "translate-x-0.5",
        )}
      />
    </button>
  );
}

export { Switch };
