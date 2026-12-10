"use client";

import { Moon, Sun } from "lucide-react";
import { useTranslations } from "next-intl";

import { useTheme } from "@/components/theme/theme-provider";
import { cn } from "@/lib/utils";

type ThemeToggleProps = {
  className?: string;
  /** Compact footer control vs full nav menu row */
  variant?: "footer" | "nav";
};

export function ThemeToggle({ className, variant = "footer" }: ThemeToggleProps) {
  const t = useTranslations("nav");
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";

  if (variant === "footer") {
    return (
      <button
        type="button"
        className={cn("footer-theme-toggle", className)}
        role="switch"
        aria-checked={isDark}
        aria-label={t("toggleTheme")}
        onClick={toggleTheme}
      >
        <Sun
          width={15}
          height={15}
          strokeWidth={1.75}
          className={cn("footer-theme-icon", !isDark && "is-active")}
          aria-hidden
        />
        <span className="footer-theme-switch" aria-hidden>
          <span className="footer-theme-knob" />
        </span>
        <Moon
          width={15}
          height={15}
          strokeWidth={1.75}
          className={cn("footer-theme-icon", isDark && "is-active")}
          aria-hidden
        />
      </button>
    );
  }

  return (
    <button
      type="button"
      className={cn("nav-user-menu-item nav-user-theme-toggle", className)}
      role="switch"
      aria-checked={isDark}
      aria-label={t("toggleTheme")}
      onClick={toggleTheme}
    >
      <span className="nav-user-theme-label">
        {isDark ? (
          <Moon width={12} height={12} strokeWidth={1.75} aria-hidden />
        ) : (
          <Sun width={12} height={12} strokeWidth={1.75} aria-hidden />
        )}
        {isDark ? t("darkTheme") : t("lightTheme")}
      </span>
      <span className="nav-user-theme-switch" aria-hidden>
        <span className="nav-user-theme-knob" />
      </span>
    </button>
  );
}
