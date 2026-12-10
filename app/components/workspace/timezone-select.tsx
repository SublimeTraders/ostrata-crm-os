"use client";

import * as React from "react";

import { Label } from "@/components/ui/label";
import { getSupportedTimezones } from "@/lib/workspace/member-timezone";
import { useClientOnly } from "@/lib/hooks/use-client-only";
import { cn } from "@/lib/utils";

const SELECT_CLASS =
  "h-10 w-full rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] px-[length:var(--space-3)] text-[length:var(--text-sm)] text-[var(--fg-1)] outline-none focus-visible:border-[var(--border-2)] focus-visible:shadow-[var(--shadow-focus)]";

const REGION_ORDER = [
  "UTC",
  "Africa",
  "America",
  "Antarctica",
  "Arctic",
  "Asia",
  "Atlantic",
  "Australia",
  "Europe",
  "Indian",
  "Pacific",
  "Other",
] as const;

function timezoneRegion(timeZone: string): (typeof REGION_ORDER)[number] {
  if (timeZone === "UTC") {
    return "UTC";
  }
  const prefix = timeZone.split("/")[0];
  if (prefix && REGION_ORDER.includes(prefix as (typeof REGION_ORDER)[number])) {
    return prefix as (typeof REGION_ORDER)[number];
  }
  return "Other";
}

function groupTimezones(timezones: string[]): Map<string, string[]> {
  const groups = new Map<string, string[]>();
  for (const region of REGION_ORDER) {
    groups.set(region, []);
  }

  for (const timeZone of timezones) {
    const region = timezoneRegion(timeZone);
    groups.get(region)?.push(timeZone);
  }

  for (const [, list] of groups) {
    list.sort((a, b) => a.localeCompare(b));
  }

  return groups;
}

type TimezoneSelectProps = {
  id: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  label?: string;
  className?: string;
};

export function TimezoneSelect({
  id,
  value,
  onChange,
  disabled = false,
  label = "Timezone",
  className,
}: TimezoneSelectProps) {
  const [filter, setFilter] = React.useState("");
  const mounted = useClientOnly();

  const grouped = React.useMemo(
    () => (mounted ? groupTimezones(getSupportedTimezones()) : null),
    [mounted],
  );
  const normalizedFilter = filter.trim().toLowerCase();

  const filteredGroups = React.useMemo(() => {
    if (!grouped) {
      return null;
    }
    if (!normalizedFilter) {
      return grouped;
    }

    const next = new Map<string, string[]>();
    for (const [region, list] of grouped) {
      const matches = list.filter((timeZone) =>
        timeZone.toLowerCase().includes(normalizedFilter),
      );
      if (matches.length > 0) {
        next.set(region, matches);
      }
    }
    return next;
  }, [grouped, normalizedFilter]);

  return (
    <div className={cn("flex flex-col gap-[length:var(--space-2)]", className)}>
      <Label htmlFor={id}>{label}</Label>
      <InputFilter
        value={filter}
        onChange={setFilter}
        disabled={disabled || !mounted}
        placeholder="Search timezones…"
      />
      <select
        id={id}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className={SELECT_CLASS}
        size={mounted && normalizedFilter ? 8 : undefined}
      >
        {!value ? <option value="">Select timezone</option> : null}
        {mounted && filteredGroups
          ? [...filteredGroups.entries()].map(([region, list]) =>
              list.length > 0 ? (
                <optgroup key={region} label={region}>
                  {list.map((timeZone) => (
                    <option key={timeZone} value={timeZone}>
                      {timeZone.replace(/_/g, " ")}
                    </option>
                  ))}
                </optgroup>
              ) : null,
            )
          : value
            ? (
                <option value={value}>{value.replace(/_/g, " ")}</option>
              )
            : null}
      </select>
    </div>
  );
}

function InputFilter({
  value,
  onChange,
  disabled,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
}) {
  return (
    <input
      type="search"
      value={value}
      disabled={disabled}
      placeholder={placeholder}
      onChange={(event) => onChange(event.target.value)}
      className="h-9 w-full rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] px-[length:var(--space-3)] text-[length:var(--text-sm)] text-[var(--fg-1)] outline-none focus-visible:border-[var(--border-2)] focus-visible:shadow-[var(--shadow-focus)]"
    />
  );
}
