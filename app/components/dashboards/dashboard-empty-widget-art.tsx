"use client";

import * as React from "react";

/**
 * Empty-state art: rounded vertical bars in brand accent.
 * Theme-aware via CSS variables (light + dark). Bars pulse grow/shrink.
 */
export function DashboardEmptyWidgetArt({
  className,
}: {
  className?: string;
}) {
  const uid = React.useId().replace(/:/g, "");
  const g0 = `bar-grad-0-${uid}`;
  const g1 = `bar-grad-1-${uid}`;
  const g2 = `bar-grad-2-${uid}`;
  const g3 = `bar-grad-3-${uid}`;
  const g4 = `bar-grad-4-${uid}`;

  const bars = [
    { x: 48, h: 64, grad: g0, delay: "0s" },
    { x: 78, h: 96, grad: g1, delay: "0.18s" },
    { x: 108, h: 78, grad: g2, delay: "0.36s" },
    { x: 138, h: 118, grad: g3, delay: "0.12s" },
    { x: 168, h: 88, grad: g4, delay: "0.28s" },
  ] as const;

  const baseY = 148;
  const barW = 22;
  const radius = 11;

  return (
    <svg
      className={className}
      viewBox="0 0 240 170"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <defs>
        <linearGradient id={g0} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="var(--accent)" stopOpacity="0.85" />
          <stop offset="1" stopColor="var(--accent-press)" stopOpacity="0.75" />
        </linearGradient>
        <linearGradient id={g1} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="var(--accent-hover)" />
          <stop offset="1" stopColor="var(--accent)" />
        </linearGradient>
        <linearGradient id={g2} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="var(--accent)" stopOpacity="0.95" />
          <stop offset="1" stopColor="var(--accent-press)" stopOpacity="0.85" />
        </linearGradient>
        <linearGradient id={g3} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="var(--accent-hover)" />
          <stop offset="1" stopColor="var(--accent-press)" />
        </linearGradient>
        <linearGradient id={g4} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="var(--accent)" />
          <stop offset="1" stopColor="var(--accent-press)" />
        </linearGradient>
      </defs>

      <line
        x1="40"
        y1={baseY + 2}
        x2="200"
        y2={baseY + 2}
        stroke="var(--border-1)"
        strokeWidth="2"
        strokeLinecap="round"
      />

      {bars.map((bar, index) => {
        const y = baseY - bar.h;
        return (
          <rect
            key={bar.x}
            className="dashboard-builder__empty-art-bar"
            style={
              {
                ["--empty-bar-delay" as string]: bar.delay,
                ["--empty-bar-duration" as string]: `${2.2 + index * 0.15}s`,
              } as React.CSSProperties
            }
            x={bar.x}
            y={y}
            width={barW}
            height={bar.h}
            rx={radius}
            ry={radius}
            fill={`url(#${bar.grad})`}
          />
        );
      })}
    </svg>
  );
}
