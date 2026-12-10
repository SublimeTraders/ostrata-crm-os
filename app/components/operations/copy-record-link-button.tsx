"use client";

import { Link2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import "./copy-record-link-button.css";

type CopyRecordLinkButtonProps = {
  shareUrl: string;
  className?: string;
  size?: "panel" | "card" | "header";
};

const HOLD_MS = 2000;
const FADE_MS = 180;

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function CopyRecordLinkButton({
  shareUrl,
  className,
  size = "panel",
}: CopyRecordLinkButtonProps) {
  const t = useTranslations("views.standard");
  const [feedback, setFeedback] = useState<"idle" | "copied" | "error">("idle");
  const [leaving, setLeaving] = useState(false);
  const holdTimerRef = useRef<number | null>(null);
  const fadeTimerRef = useRef<number | null>(null);

  function clearTimers() {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (fadeTimerRef.current !== null) {
      window.clearTimeout(fadeTimerRef.current);
      fadeTimerRef.current = null;
    }
  }

  function scheduleDismiss() {
    clearTimers();
    holdTimerRef.current = window.setTimeout(() => {
      if (prefersReducedMotion()) {
        setFeedback("idle");
        setLeaving(false);
        return;
      }
      setLeaving(true);
      fadeTimerRef.current = window.setTimeout(() => {
        setFeedback("idle");
        setLeaving(false);
      }, FADE_MS);
    }, HOLD_MS);
  }

  useEffect(() => {
    return () => {
      if (holdTimerRef.current !== null) {
        window.clearTimeout(holdTimerRef.current);
      }
      if (fadeTimerRef.current !== null) {
        window.clearTimeout(fadeTimerRef.current);
      }
    };
  }, []);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setLeaving(false);
      setFeedback("copied");
      scheduleDismiss();
    } catch {
      setLeaving(false);
      setFeedback("error");
      scheduleDismiss();
    }
  }

  return (
    <div
      className={cn(
        "copy-record-link",
        size === "card" && "copy-record-link--card",
        size === "header" && "copy-record-link--header",
        className,
      )}
    >
      <Button
        type="button"
        variant={size === "header" ? "outline" : "link"}
        size={size === "header" ? "sm" : "sm"}
        className={cn(
          "copy-record-link-btn",
          size === "header" && "copy-record-link-btn--header",
        )}
        onClick={(event) => {
          event.stopPropagation();
          void handleCopy();
        }}
        aria-label={t("copyRecordLinkAria")}
        title={size === "panel" ? undefined : t("copyRecordLink")}
      >
        <Link2 className={size === "header" ? "size-4" : "size-3.5"} strokeWidth={2.25} aria-hidden />
        {size === "panel" ? t("copyRecordLink") : null}
      </Button>
      {feedback === "copied" ? (
        <p
          role="status"
          aria-live="polite"
          className={cn(
            "copy-record-link-feedback copy-record-link-feedback--success",
            leaving && "copy-record-link-feedback--leaving",
          )}
        >
          {t("copyRecordLinkCopied")}
        </p>
      ) : null}
      {feedback === "error" ? (
        <p
          role="alert"
          className={cn(
            "copy-record-link-feedback copy-record-link-feedback--error",
            leaving && "copy-record-link-feedback--leaving",
          )}
        >
          {t("copyRecordLinkFailed")}
        </p>
      ) : null}
    </div>
  );
}
