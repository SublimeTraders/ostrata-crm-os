"use client";

import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";

export type TocEntry = {
  id: string;
  label: string;
};

type GuideTocProps = {
  entries: TocEntry[];
  ariaLabel: string;
  mobileLabel: string;
  variant: "mobile" | "desktop";
  className?: string;
};

export function GuideToc({
  entries,
  ariaLabel,
  mobileLabel,
  variant,
  className,
}: GuideTocProps) {
  const [activeId, setActiveId] = useState(entries[0]?.id ?? "");
  const entryIds = entries.map((e) => e.id).join("|");

  useEffect(() => {
    const ids = entryIds.split("|").filter(Boolean);
    const sections = ids
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => Boolean(el));
    if (sections.length === 0) return;

    const observer = new IntersectionObserver(
      (obsEntries) => {
        const visible = obsEntries
          .filter((e) => e.isIntersecting)
          .sort(
            (a, b) =>
              (a.target as HTMLElement).offsetTop -
              (b.target as HTMLElement).offsetTop,
          );
        if (visible[0]?.target.id) {
          setActiveId(visible[0].target.id);
        }
      },
      { rootMargin: "-20% 0px -55% 0px", threshold: [0, 0.25, 0.5, 1] },
    );

    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, [entryIds]);

  const list = (
    <ol className="guide-toc-list">
      {entries.map((entry) => (
        <li key={entry.id}>
          <a
            href={`#${entry.id}`}
            className={cn(
              "guide-toc-link",
              activeId === entry.id && "guide-toc-link--active",
            )}
          >
            {entry.label}
          </a>
        </li>
      ))}
    </ol>
  );

  if (variant === "mobile") {
    return (
      <details className={cn("guide-toc-mobile", className)}>
        <summary className="guide-toc-mobile-summary">{mobileLabel}</summary>
        <nav aria-label={ariaLabel} className="guide-toc-mobile-nav">
          {list}
        </nav>
      </details>
    );
  }

  return (
    <nav aria-label={ariaLabel} className={cn("guide-toc-desktop", className)}>
      {list}
    </nav>
  );
}
