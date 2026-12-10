"use client";

import { useTranslations } from "next-intl";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  SearchableSelect,
  type SearchableSelectOption,
} from "@/components/workspace/searchable-select";

/** Show search once a list is long enough to scroll past. */
export const DASHBOARD_SELECT_SEARCH_MIN = 6;

export type DashboardSelectOption = SearchableSelectOption;

type DashboardCompactSelectProps = {
  value: string;
  onValueChange: (value: string) => void;
  options: DashboardSelectOption[];
  placeholder?: string;
  disabled?: boolean;
  /** Force search (field/source pickers). Default: auto by option count. */
  searchable?: boolean | "auto";
  searchPlaceholder?: string;
};

/**
 * Compact select for dashboard sidebars.
 * Field / long action lists get a search box at the top of the menu.
 */
export function DashboardCompactSelect({
  value,
  onValueChange,
  options,
  placeholder,
  disabled,
  searchable = "auto",
  searchPlaceholder,
}: DashboardCompactSelectProps) {
  const t = useTranslations("Dashboards");
  const showSearch =
    searchable === true ||
    (searchable === "auto" && options.length >= DASHBOARD_SELECT_SEARCH_MIN);

  if (showSearch) {
    return (
      <SearchableSelect
        size="sm"
        value={value}
        onValueChange={onValueChange}
        options={options}
        placeholder={placeholder}
        searchPlaceholder={searchPlaceholder ?? t("searchOptions")}
        emptyLabel={t("noMatches")}
        disabled={disabled}
      />
    );
  }

  return (
    <Select value={value} onValueChange={onValueChange} disabled={disabled}>
      <SelectTrigger size="sm" className="w-full min-w-0">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
