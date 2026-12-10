import { cn } from "@/lib/utils";

/** Stroke / status color for setup progress (nav + wizard). */
export function setupGuideProgressTone(percent: number): {
  stroke: string;
  label: "empty" | "low" | "mid" | "done";
} {
  if (percent >= 100) {
    return { stroke: "var(--success)", label: "done" };
  }
  if (percent >= 50) {
    return { stroke: "var(--accent)", label: "mid" };
  }
  if (percent > 0) {
    return { stroke: "var(--warning)", label: "low" };
  }
  return { stroke: "var(--fg-4)", label: "empty" };
}

type SetupGuideProgressRingProps = {
  percent: number;
  /** Outer diameter in px. */
  size?: number;
  /** Ring thickness in px. */
  strokeWidth?: number;
  /** Center label — defaults to `percent%`. */
  centerLabel?: string;
  /** SVG text fill for the center label. */
  labelColor?: string;
  className?: string;
  /** Hide the center text (ring only). */
  hideLabel?: boolean;
};

export function SetupGuideProgressRing({
  percent,
  size = 56,
  strokeWidth = 4,
  centerLabel,
  labelColor = "var(--fg-1)",
  className,
  hideLabel = false,
}: SetupGuideProgressRingProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;
  const { stroke } = setupGuideProgressTone(clamped);
  const fontSize = size <= 32 ? 8 : size <= 40 ? 10 : 12;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className={cn("shrink-0", className)}
      aria-hidden
    >
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="var(--border-1)"
        strokeWidth={strokeWidth}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke={stroke}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
        className="motion-reduce:transition-none transition-[stroke-dashoffset,stroke] duration-[length:var(--dur-normal)]"
      />
      {hideLabel ? null : (
        <text
          x="50%"
          y="50%"
          dominantBaseline="central"
          textAnchor="middle"
          fill={labelColor}
          style={{ fontSize, fontWeight: 600 }}
        >
          {centerLabel ?? `${clamped}%`}
        </text>
      )}
    </svg>
  );
}
