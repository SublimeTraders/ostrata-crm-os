import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  [
    "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[length:var(--radius-sm)] font-medium transition-[color,background-color,border-color,box-shadow] duration-[length:var(--dur-fast)] ease-[var(--ease-out-quart)]",
    "disabled:pointer-events-none disabled:opacity-50",
    "[&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
    "focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]",
    "motion-reduce:transition-none",
  ].join(" "),
  {
    variants: {
      variant: {
        default:
          "bg-[var(--accent)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] active:bg-[var(--accent-press)]",
        destructive:
          "bg-destructive text-destructive-foreground hover:opacity-90",
        outline:
          "border border-border bg-background hover:bg-[var(--surface-3)] hover:text-[var(--fg-1)]",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-[var(--surface-3)]",
        ghost:
          "hover:bg-[var(--surface-3)] hover:text-[var(--fg-1)]",
        link: "text-[var(--accent)] underline-offset-4 hover:text-[var(--accent-hover)] hover:underline",
      },
      size: {
        default: "h-9 px-4 py-2 text-[length:var(--text-sm)]",
        sm: "h-8 rounded-[length:var(--radius-sm)] px-3 text-[length:var(--text-xs)]",
        lg: "h-10 rounded-[length:var(--radius-sm)] px-[length:var(--space-5)] text-[length:var(--text-md)]",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export type ButtonProps = React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  };

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot : "button";

  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
