"use client";

import { Minus, Plus } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import { cn } from "@/lib/utils";

export type FaqItem = {
  question: string;
  answer: string;
};

type FaqDisclosureProps = {
  items: FaqItem[];
  className?: string;
};

export function FaqDisclosure({ items, className }: FaqDisclosureProps) {
  const baseId = useId();
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  return (
    <div className={cn("guide-faq", className)}>
      {items.map((item, index) => {
        const isOpen = openIndex === index;
        const panelId = `${baseId}-panel-${index}`;
        const buttonId = `${baseId}-button-${index}`;

        return (
          <FaqItemRow
            key={item.question}
            buttonId={buttonId}
            panelId={panelId}
            question={item.question}
            answer={item.answer}
            isOpen={isOpen}
            onToggle={() => setOpenIndex(isOpen ? null : index)}
          />
        );
      })}
    </div>
  );
}

function FaqItemRow({
  buttonId,
  panelId,
  question,
  answer,
  isOpen,
  onToggle,
}: {
  buttonId: string;
  panelId: string;
  question: string;
  answer: string;
  isOpen: boolean;
  onToggle: () => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);

  useEffect(() => {
    const el = panelRef.current;
    if (!el) return;

    if (isOpen) {
      setHeight(el.scrollHeight);
      return;
    }
    setHeight(0);
  }, [isOpen, answer]);

  useEffect(() => {
    const el = panelRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      if (isOpen) setHeight(el.scrollHeight);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [isOpen]);

  return (
    <div className={cn("guide-faq-item", isOpen && "guide-faq-item--open")}>
      <h3 className="guide-faq-q-wrap">
        <button
          type="button"
          id={buttonId}
          className="guide-faq-trigger"
          aria-expanded={isOpen}
          aria-controls={panelId}
          onClick={onToggle}
        >
          <span className="guide-faq-q">{question}</span>
          {isOpen ? (
            <Minus
              className="guide-faq-icon"
              size={14}
              strokeWidth={1.5}
              aria-hidden="true"
            />
          ) : (
            <Plus
              className="guide-faq-icon"
              size={14}
              strokeWidth={1.5}
              aria-hidden="true"
            />
          )}
        </button>
      </h3>
      <div
        id={panelId}
        role="region"
        aria-labelledby={buttonId}
        className="guide-faq-panel"
        style={{ height }}
        aria-hidden={!isOpen}
        inert={!isOpen ? true : undefined}
      >
        <div ref={panelRef} className="guide-faq-panel-inner">
          <p className="guide-faq-a">{answer}</p>
        </div>
      </div>
    </div>
  );
}
