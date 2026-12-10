"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { useTranslations } from "next-intl";

import { cn } from "@/lib/utils";

type ObjectId =
  | "companies"
  | "contacts"
  | "deals"
  | "quotes"
  | "tasks"
  | "partnerships";

type ObjectKind = "standard" | "custom";

type DataModelObject = {
  id: ObjectId;
  kind: ObjectKind;
  fields: readonly string[];
  moreCount: number;
};

const OBJECTS: readonly DataModelObject[] = [
  { id: "companies", kind: "standard", fields: ["name", "industry", "website"], moreCount: 21 },
  { id: "partnerships", kind: "custom", fields: ["name", "type", "location"], moreCount: 8 },
  { id: "contacts", kind: "standard", fields: ["firstName", "email", "title"], moreCount: 13 },
  { id: "deals", kind: "standard", fields: ["name", "amount", "stage"], moreCount: 7 },
  { id: "quotes", kind: "standard", fields: ["quoteNumber", "expirationDate", "status"], moreCount: 6 },
  { id: "tasks", kind: "standard", fields: ["title", "dueDate", "priority"], moreCount: 2 },
] as const;

/** Draw order + hover targets. No Contacts↔Opportunités. */
const LINE_META: readonly { id: string; nodes: readonly ObjectId[] }[] = [
  { id: "partnerships-branch", nodes: ["partnerships", "companies"] },
  { id: "contacts-branch", nodes: ["contacts", "companies"] },
  { id: "top-stem", nodes: ["partnerships", "contacts", "companies"] },
  { id: "quotes-branch", nodes: ["quotes", "companies"] },
  { id: "tasks-branch", nodes: ["tasks", "companies"] },
  { id: "deals-spine", nodes: ["deals", "companies"] },
  { id: "quotes-deals", nodes: ["quotes", "deals"] },
  { id: "tasks-deals", nodes: ["tasks", "deals"] },
] as const;

type Point = { x: number; y: number };
type Side = "top" | "right" | "bottom" | "left";

function centerOf(rect: DOMRect, container: DOMRect): Point {
  return {
    x: rect.left - container.left + rect.width / 2,
    y: rect.top - container.top + rect.height / 2,
  };
}

function sidePoint(rect: DOMRect, container: DOMRect, side: Side): Point {
  const c = centerOf(rect, container);
  switch (side) {
    case "top":
      return { x: c.x, y: rect.top - container.top };
    case "bottom":
      return { x: c.x, y: rect.bottom - container.top };
    case "left":
      return { x: rect.left - container.left, y: c.y };
    case "right":
      return { x: rect.right - container.left, y: c.y };
  }
}

function roundedPolyline(points: Point[], radius: number): string {
  if (points.length < 2) return "";
  const snap = (n: number) => Math.round(n * 2) / 2;
  const pts = points.map((p) => ({ x: snap(p.x), y: snap(p.y) }));
  if (pts.length === 2) {
    return `M ${pts[0].x} ${pts[0].y} L ${pts[1].x} ${pts[1].y}`;
  }

  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length - 1; i += 1) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const next = pts[i + 1];
    const v1x = curr.x - prev.x;
    const v1y = curr.y - prev.y;
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;
    const len1 = Math.hypot(v1x, v1y) || 1;
    const len2 = Math.hypot(v2x, v2y) || 1;
    const rr = Math.min(radius, len1 / 2, len2 / 2);
    const before = { x: curr.x - (v1x / len1) * rr, y: curr.y - (v1y / len1) * rr };
    const after = { x: curr.x + (v2x / len2) * rr, y: curr.y + (v2y / len2) * rr };
    d += ` L ${snap(before.x)} ${snap(before.y)} Q ${curr.x} ${curr.y} ${snap(after.x)} ${snap(after.y)}`;
  }
  const last = pts[pts.length - 1];
  d += ` L ${last.x} ${last.y}`;
  return d;
}

function buildLines(container: DOMRect, cards: Partial<Record<ObjectId, HTMLElement | null>>) {
  const required: ObjectId[] = [
    "companies",
    "partnerships",
    "contacts",
    "quotes",
    "tasks",
    "deals",
  ];
  for (const id of required) {
    if (!cards[id]) return {} as Record<string, string>;
  }

  const companies = cards.companies!.getBoundingClientRect();
  const partnerships = cards.partnerships!.getBoundingClientRect();
  const contacts = cards.contacts!.getBoundingClientRect();
  const quotes = cards.quotes!.getBoundingClientRect();
  const tasks = cards.tasks!.getBoundingClientRect();
  const deals = cards.deals!.getBoundingClientRect();

  const companiesTop = sidePoint(companies, container, "top");
  const companiesBottom = sidePoint(companies, container, "bottom");
  const partnershipsBottom = sidePoint(partnerships, container, "bottom");
  const contactsBottom = sidePoint(contacts, container, "bottom");
  const quotesTop = sidePoint(quotes, container, "top");
  const tasksTop = sidePoint(tasks, container, "top");
  const dealsTop = sidePoint(deals, container, "top");
  const quotesRight = sidePoint(quotes, container, "right");
  const dealsLeft = sidePoint(deals, container, "left");
  const dealsRight = sidePoint(deals, container, "right");
  const tasksLeft = sidePoint(tasks, container, "left");

  // Shared X through Entreprises center so spine + bus meet cleanly
  const hubX = companiesTop.x;

  // Top bus: midpoint of gap between top-row bottoms and Entreprises top
  const topGapStart = Math.max(partnershipsBottom.y, contactsBottom.y);
  const topBusY = topGapStart + (companiesTop.y - topGapStart) / 2;
  const topHub: Point = { x: hubX, y: topBusY };

  // Bottom bus: midpoint of gap between Entreprises bottom and bottom-row tops
  const bottomGapEnd = Math.min(quotesTop.y, tasksTop.y, dealsTop.y);
  const bottomBusY = companiesBottom.y + (bottomGapEnd - companiesBottom.y) / 2;
  const bottomHub: Point = { x: hubX, y: bottomBusY };

  // Keep Opportunités attach on the same vertical as Entreprises
  const dealsAttach: Point = { x: hubX, y: dealsTop.y };

  const r = 24;

  return {
    // Top T: L-branches with rounded elbows + stem into Entreprises
    "partnerships-branch": roundedPolyline(
      [partnershipsBottom, { x: partnershipsBottom.x, y: topBusY }, topHub],
      r,
    ),
    "contacts-branch": roundedPolyline(
      [contactsBottom, { x: contactsBottom.x, y: topBusY }, topHub],
      r,
    ),
    "top-stem": roundedPolyline([topHub, companiesTop], r),

    // Bottom T: L-branches with rounded elbows; spine Entreprises → Opportunités
    "quotes-branch": roundedPolyline(
      [quotesTop, { x: quotesTop.x, y: bottomBusY }, bottomHub],
      r,
    ),
    "tasks-branch": roundedPolyline(
      [tasksTop, { x: tasksTop.x, y: bottomBusY }, bottomHub],
      r,
    ),
    "deals-spine": roundedPolyline([companiesBottom, dealsAttach], r),

    // Bottom-row related links (mid-side)
    "quotes-deals": roundedPolyline(
      [
        { x: quotesRight.x, y: (quotesRight.y + dealsLeft.y) / 2 },
        { x: dealsLeft.x, y: (quotesRight.y + dealsLeft.y) / 2 },
      ],
      r,
    ),
    "tasks-deals": roundedPolyline(
      [
        { x: tasksLeft.x, y: (tasksLeft.y + dealsRight.y) / 2 },
        { x: dealsRight.x, y: (tasksLeft.y + dealsRight.y) / 2 },
      ],
      r,
    ),
  } satisfies Record<string, string>;
}

export function FeaturesDataModelShowcase() {
  const t = useTranslations("featuresIndex.dataModel");
  const containerRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Partial<Record<ObjectId, HTMLElement | null>>>({});
  const [paths, setPaths] = useState<Record<string, string>>({});
  const [ready, setReady] = useState(false);
  const [hovered, setHovered] = useState<ObjectId | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  const measure = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;

    const containerRect = container.getBoundingClientRect();
    setSize({ width: containerRect.width, height: containerRect.height });
    setPaths(buildLines(containerRect, cardRefs.current));
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    measure();

    const resizeObserver = new ResizeObserver(() => measure());
    resizeObserver.observe(container);
    for (const object of OBJECTS) {
      const el = cardRefs.current[object.id];
      if (el) resizeObserver.observe(el);
    }

    const intersection = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setReady(true);
          intersection.disconnect();
        }
      },
      { threshold: 0.25 },
    );
    intersection.observe(container);

    window.addEventListener("resize", measure);
    return () => {
      resizeObserver.disconnect();
      intersection.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [measure]);

  useEffect(() => {
    if (!ready) return;
    const timers = [0, 100, 500, 900].map((ms) => window.setTimeout(measure, ms));
    return () => {
      for (const id of timers) window.clearTimeout(id);
    };
  }, [ready, measure]);

  return (
    <section
      className={cn("features-data-model", ready && "is-ready")}
      aria-label={t("ariaLabel")}
    >
      <div className="features-data-model-grid" aria-hidden />
      <div ref={containerRef} className="features-data-model-stage wrap">
        <svg
          className="features-data-model-lines"
          width={size.width}
          height={size.height}
          viewBox={`0 0 ${Math.max(size.width, 1)} ${Math.max(size.height, 1)}`}
          aria-hidden
        >
          {LINE_META.map((line) => {
            const d = paths[line.id];
            if (!d) return null;
            const active = hovered == null || line.nodes.includes(hovered);
            return (
              <path
                key={line.id}
                className={cn(
                  "features-data-model-line",
                  active && "is-active",
                  hovered != null && active && "is-emphasized",
                )}
                d={d}
                fill="none"
              />
            );
          })}
        </svg>

        <div className="features-data-model-cards">
          {OBJECTS.map((object, index) => (
            <article
              key={object.id}
              ref={(el) => {
                cardRefs.current[object.id] = el;
              }}
              className={cn(
                "features-data-model-card",
                `features-data-model-card--${object.id}`,
                hovered != null && hovered !== object.id && "is-dimmed",
              )}
              style={{ "--card-delay": `${0.08 + index * 0.07}s` } as CSSProperties}
              onMouseEnter={() => setHovered(object.id)}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered(object.id)}
              onBlur={() => setHovered(null)}
              tabIndex={0}
            >
              <header className="features-data-model-card-head">
                <h3 className="features-data-model-card-title">{t(`objects.${object.id}.name`)}</h3>
                <span
                  className={cn(
                    "features-data-model-badge",
                    object.kind === "custom" && "features-data-model-badge--custom",
                  )}
                >
                  {t(object.kind)}
                </span>
              </header>
              <ul className="features-data-model-fields">
                {object.fields.map((field) => (
                  <li key={field} className="features-data-model-field">
                    {t(`objects.${object.id}.fields.${field}`)}
                  </li>
                ))}
                <li className="features-data-model-field features-data-model-field--more">
                  {t("moreAttributes", { count: object.moreCount })}
                </li>
              </ul>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
