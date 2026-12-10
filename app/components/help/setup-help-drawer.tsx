"use client";

import { BookOpen, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { HelpGuideContent } from "@/components/help/help-guide-content";
import { useHelpPanel } from "@/components/help/help-panel-context";
import type { AppLocale } from "@/i18n/config";
import { Link } from "@/i18n/navigation";
import { getHelpSectionByIdForLocale } from "@/lib/help/help-locale";
import {
  isSetupHelpRoute,
  resolveHelpSectionFromPath,
} from "@/lib/help/resolve-help-section-from-path";
import { toLogicalPathname } from "@/lib/i18n/auth-paths";
import { cn } from "@/lib/utils";

const DRAWER_ANIM_MS = 320;

export function SetupHelpDrawer() {
  const pathname = usePathname();
  const locale = useLocale() as AppLocale;
  const t = useTranslations("help.drawer");
  const logicalPathname = toLogicalPathname(pathname);
  const panelId = useId();
  const { setupDrawerOpen, closeSetupHelp, freeSeatPoolSize } = useHelpPanel();
  const isSetupRoute = isSetupHelpRoute(logicalPathname);
  const sectionId = resolveHelpSectionFromPath(logicalPathname);
  const section = getHelpSectionByIdForLocale(sectionId, locale, freeSeatPoolSize);

  const bodyRef = useRef<HTMLDivElement>(null);
  const shouldShow = setupDrawerOpen && isSetupRoute && !!section;
  const [mounted, setMounted] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (shouldShow) {
      queueMicrotask(() => setMounted(true));
      const frame = requestAnimationFrame(() => {
        requestAnimationFrame(() => setVisible(true));
      });
      return () => cancelAnimationFrame(frame);
    }

    queueMicrotask(() => setVisible(false));
    const timeout = window.setTimeout(() => setMounted(false), DRAWER_ANIM_MS);
    return () => window.clearTimeout(timeout);
  }, [shouldShow]);

  useEffect(() => {
    if (!isSetupRoute) closeSetupHelp();
  }, [isSetupRoute, closeSetupHelp]);

  useEffect(() => {
    if (!visible) return;
    bodyRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }, [sectionId, visible]);

  useEffect(() => {
    if (!visible) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeSetupHelp();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [visible, closeSetupHelp]);

  if (!mounted || !section) return null;

  return createPortal(
    <aside
      id={panelId}
      className={cn("setup-help-drawer-panel", visible && "setup-help-drawer-panel--open")}
      aria-label={t("ariaLabel")}
      role="complementary"
    >
      <header className="setup-help-drawer-header">
        <div className="setup-help-drawer-header-main">
          <span className="setup-help-drawer-icon-wrap" aria-hidden>
            <BookOpen width={14} height={14} strokeWidth={2} />
          </span>
          <div>
            <p className="setup-help-drawer-eyebrow">{t("eyebrow")}</p>
            <h2 className="setup-help-drawer-title">{section.title}</h2>
          </div>
        </div>
        <button
          type="button"
          className="btn-icon setup-help-drawer-close"
          aria-label={t("close")}
          onClick={closeSetupHelp}
        >
          <X width={16} height={16} strokeWidth={1.5} aria-hidden />
        </button>
      </header>

      <div ref={bodyRef} className="setup-help-drawer-body" key={sectionId}>
        <HelpGuideContent section={section} variant="drawer" />
        {section.codeBlocks?.map((block) => (
          <div key={block.label ?? block.code.slice(0, 24)} className="help-code-block mt-4">
            {block.label ? (
              <p className="mb-1 text-[length:var(--text-2xs)] font-medium text-[var(--fg-3)]">
                {block.label}
              </p>
            ) : null}
            <pre className="overflow-x-auto rounded-[length:var(--radius-xs)] border border-[var(--border-1)] bg-[var(--surface-1)] p-2 text-[length:var(--text-xs)] text-[var(--fg-2)]">
              {block.code}
            </pre>
          </div>
        ))}
      </div>

      <footer className="setup-help-drawer-footer">
        <Link
          href={{ pathname: "/help", hash: section.id }}
          className="setup-help-drawer-full-link"
          onClick={closeSetupHelp}
        >
          {t("fullHelpCenter")}
        </Link>
      </footer>
    </aside>,
    document.body,
  );
}
