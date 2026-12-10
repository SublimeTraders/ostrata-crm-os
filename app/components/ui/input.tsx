import * as React from "react";

import { cn } from "@/lib/utils";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        [
          "flex h-9 w-full min-w-0 rounded-[length:var(--radius-sm)] border border-border bg-secondary px-3 py-1 text-[length:var(--text-md)] text-foreground shadow-none outline-none transition-[color,box-shadow,border-color] duration-[length:var(--dur-fast)] ease-[var(--ease-out-quart)]",
          "selection:bg-[var(--accent-soft)] selection:text-[var(--fg-1)]",
          "file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-[length:var(--text-sm)] file:font-medium file:text-foreground",
          "placeholder:text-muted-foreground",
          "focus-visible:border-border focus-visible:shadow-[var(--shadow-focus)]",
          "disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
          "motion-reduce:transition-none",
          "aria-invalid:border-destructive aria-invalid:shadow-none",
        ].join(" "),
        className,
      )}
      {...props}
    />
  );
}

export { Input };
