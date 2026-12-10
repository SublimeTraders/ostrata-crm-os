"use client";

import { ArrowUp } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";

import { cn } from "@/lib/utils";

const SHOW_AFTER_PX = 480;

export function HelpBackToTop() {
  const t = useTranslations("help.center");
  const [visible, setVisible] = React.useState(false);

  React.useEffect(() => {
    const onScroll = () => {
      setVisible(window.scrollY > SHOW_AFTER_PX);
    };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <button
      type="button"
      className={cn("help-back-to-top", visible && "help-back-to-top--visible")}
      aria-label={t("backToTop")}
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
    >
      <ArrowUp className="help-back-to-top-icon" strokeWidth={2.25} aria-hidden />
    </button>
  );
}
