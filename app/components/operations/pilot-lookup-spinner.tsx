import { cn } from "@/lib/utils";

type Props = {
  className?: string;
  label?: string;
  compact?: boolean;
};

export function PilotLookupSpinner({
  className,
  label = "Loading",
  compact = false,
}: Props) {
  return (
    <div
      className={cn(
        "pilot-lookup-dropdown-loading",
        compact && "pilot-lookup-dropdown-loading--more",
        className,
      )}
      role="status"
      aria-label={label}
    >
      <span className="pilot-lookup-spinner" aria-hidden />
    </div>
  );
}
