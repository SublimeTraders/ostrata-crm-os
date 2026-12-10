"use client";

import { useEffect, useRef } from "react";

import { cn } from "@/lib/utils";

export type PilotSlashMenuItem = {
  id: string;
  title: string;
  subtitle?: string;
  description: string;
};

type Props = {
  items: PilotSlashMenuItem[];
  activeIndex: number;
  onSelect: (item: PilotSlashMenuItem) => void;
  onHighlight: (index: number) => void;
};

export function PilotSlashMenu({
  items,
  activeIndex,
  onSelect,
  onHighlight,
}: Props) {
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const item = listRef.current?.children[activeIndex] as HTMLElement | undefined;
    item?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  if (items.length === 0) {
    return (
      <div className="pilot-slash-menu" role="listbox" aria-label="Slash commands">
        <p className="px-[length:var(--space-3)] py-[length:var(--space-2)] text-[length:var(--text-xs)] text-[var(--fg-4)]">
          No matching results
        </p>
      </div>
    );
  }

  return (
    <ul
      ref={listRef}
      className="pilot-slash-menu"
      role="listbox"
      aria-label="Slash commands"
    >
      {items.map((item, index) => (
        <li key={item.id} role="presentation">
          <button
            type="button"
            role="option"
            aria-selected={index === activeIndex}
            className={cn(
              "pilot-slash-item",
              index === activeIndex && "pilot-slash-item--active",
            )}
            onMouseEnter={() => onHighlight(index)}
            onMouseDown={(e) => {
              e.preventDefault();
              onSelect(item);
            }}
          >
            {item.subtitle ? <span className="pilot-slash-item-cmd">{item.subtitle}</span> : null}
            <span className="pilot-slash-item-label">{item.title}</span>
            <span className="pilot-slash-item-desc">{item.description}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
