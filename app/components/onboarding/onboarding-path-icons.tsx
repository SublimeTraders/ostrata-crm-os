import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

const base = {
  width: 40,
  height: 40,
  viewBox: "0 0 40 40",
  fill: "none",
  xmlns: "http://www.w3.org/2000/svg",
  "aria-hidden": true as const,
};

/** Workspace mark — building with clear header + keyhole cue. */
export function OnboardingCreateIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <rect
        x="7"
        y="12"
        width="26"
        height="20"
        rx="2.5"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      <path
        d="M7 18h26"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <path
        d="M15 12V9.5A3.5 3.5 0 0 1 18.5 6h3A3.5 3.5 0 0 1 25 9.5V12"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <path
        d="M14 24h5M14 28.5h8"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <circle cx="27.5" cy="26.5" r="2.5" stroke="currentColor" strokeWidth="1.75" />
    </svg>
  );
}

/**
 * Two equal figures with a deliberate gap between them.
 * Left ends ~x17.5; right starts ~x22.5 → ~5px clear space.
 */
export function OnboardingJoinIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <circle cx="11.5" cy="12.5" r="3.75" stroke="currentColor" strokeWidth="1.75" />
      <path
        d="M5 28.5c.45-4.1 2.9-6.5 6.5-6.5s6.05 2.4 6.5 6.5"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <circle cx="28.5" cy="12.5" r="3.75" stroke="currentColor" strokeWidth="1.75" />
      <path
        d="M22 28.5c.45-4.1 2.9-6.5 6.5-6.5s6.05 2.4 6.5 6.5"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}
