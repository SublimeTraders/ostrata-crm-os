import type { SupabaseClient } from "@supabase/supabase-js";

import { computeNextExportRunAt } from "@/lib/export/schedule-next-run";
import type { ExportJobConfig, ExportSchedule } from "@/lib/export/types";
import { normalizeExportEncoding } from "@/lib/export/export-encodings";

type ScheduleRow = {
  organization_id: string;
  enabled: boolean;
  frequency: string;
  day_of_week: number | null;
  day_of_month: number | null;
  preferred_hour: number;
  timezone: string;
  start_date: string;
  end_date: string;
  encoding: string;
  replace_carriage_returns: boolean;
  include_all_objects: boolean;
  schema_ids: string[] | null;
  next_run_at: string | null;
  last_run_at: string | null;
  updated_by: string;
  updated_at: string;
};

function mapScheduleRow(row: ScheduleRow): ExportSchedule {
  return {
    organizationId: row.organization_id,
    enabled: row.enabled,
    frequency: row.frequency as ExportSchedule["frequency"],
    dayOfWeek: row.day_of_week,
    dayOfMonth: row.day_of_month,
    preferredHour: row.preferred_hour,
    timezone: row.timezone,
    startDate: row.start_date,
    endDate: row.end_date,
    encoding: normalizeExportEncoding(row.encoding),
    replaceCarriageReturns: row.replace_carriage_returns,
    includeAllObjects: row.include_all_objects,
    schemaIds: row.schema_ids ?? [],
    nextRunAt: row.next_run_at,
    lastRunAt: row.last_run_at,
    updatedBy: row.updated_by,
    updatedAt: row.updated_at,
  };
}

export async function getExportSchedule(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<ExportSchedule | null> {
  const { data, error } = await supabase
    .from("workspace_export_schedules")
    .select(
      "organization_id, enabled, frequency, day_of_week, day_of_month, preferred_hour, timezone, start_date, end_date, encoding, replace_carriage_returns, include_all_objects, schema_ids, next_run_at, last_run_at, updated_by, updated_at",
    )
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (error || !data) {
    if (error) {
      console.error("[export-schedules] get", error.message ?? error.code ?? error);
    }
    return null;
  }

  return mapScheduleRow(data as ScheduleRow);
}

export async function upsertExportSchedule(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    updatedBy: string;
    enabled: boolean;
    frequency: ExportSchedule["frequency"];
    dayOfWeek: number | null;
    dayOfMonth: number | null;
    preferredHour: number;
    timezone: string;
    startDate: string;
    endDate: string;
    config: ExportJobConfig;
  },
): Promise<{ ok: true; schedule: ExportSchedule } | { ok: false; error: string }> {
  const nextRunAt = input.enabled
    ? computeNextExportRunAt({
        frequency: input.frequency,
        dayOfWeek: input.dayOfWeek ?? 1,
        dayOfMonth: input.dayOfMonth ?? 1,
        preferredHour: input.preferredHour,
        timezone: input.timezone,
        startDate: input.startDate,
        endDate: input.endDate,
      })
    : null;

  const payload = {
    organization_id: input.organizationId,
    enabled: input.enabled,
    frequency: input.frequency,
    day_of_week: input.frequency === "weekly" ? input.dayOfWeek : null,
    day_of_month: input.frequency === "monthly" ? input.dayOfMonth : null,
    preferred_hour: input.preferredHour,
    timezone: input.timezone,
    start_date: input.startDate,
    end_date: input.endDate,
    encoding: normalizeExportEncoding(input.config.encoding),
    replace_carriage_returns: input.config.replaceCarriageReturns,
    include_all_objects: input.config.includeAllObjects,
    schema_ids: input.config.schemaIds,
    next_run_at: nextRunAt?.toISOString() ?? null,
    updated_by: input.updatedBy,
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await supabase
    .from("workspace_export_schedules")
    .upsert(payload, { onConflict: "organization_id" })
    .select(
      "organization_id, enabled, frequency, day_of_week, day_of_month, preferred_hour, timezone, start_date, end_date, encoding, replace_carriage_returns, include_all_objects, schema_ids, next_run_at, last_run_at, updated_by, updated_at",
    )
    .single();

  if (error || !data) {
    console.error("[export-schedules] upsert", error);
    return { ok: false, error: error?.message ?? "Could not save schedule." };
  }

  return { ok: true, schedule: mapScheduleRow(data as ScheduleRow) };
}

export async function disableExportSchedule(
  supabase: SupabaseClient,
  organizationId: string,
  updatedBy: string,
): Promise<void> {
  await supabase
    .from("workspace_export_schedules")
    .update({
      enabled: false,
      next_run_at: null,
      updated_by: updatedBy,
      updated_at: new Date().toISOString(),
    })
    .eq("organization_id", organizationId);
}

export async function listDueExportSchedules(
  supabase: SupabaseClient,
  limit = 5,
): Promise<ExportSchedule[]> {
  const { data, error } = await supabase
    .from("workspace_export_schedules")
    .select(
      "organization_id, enabled, frequency, day_of_week, day_of_month, preferred_hour, timezone, start_date, end_date, encoding, replace_carriage_returns, include_all_objects, schema_ids, next_run_at, last_run_at, updated_by, updated_at",
    )
    .eq("enabled", true)
    .not("next_run_at", "is", null)
    .lte("next_run_at", new Date().toISOString())
    .order("next_run_at", { ascending: true })
    .limit(limit);

  if (error) {
    console.error("[export-schedules] list due", error);
    return [];
  }

  return (data as ScheduleRow[] | null)?.map(mapScheduleRow) ?? [];
}

export async function advanceExportScheduleAfterRun(
  supabase: SupabaseClient,
  schedule: ExportSchedule,
): Promise<void> {
  const nextRunAt = computeNextExportRunAt({
    frequency: schedule.frequency,
    dayOfWeek: schedule.dayOfWeek ?? 1,
    dayOfMonth: schedule.dayOfMonth ?? 1,
    preferredHour: schedule.preferredHour,
    timezone: schedule.timezone,
    startDate: schedule.startDate,
    endDate: schedule.endDate,
    after: new Date(),
  });

  await supabase
    .from("workspace_export_schedules")
    .update({
      next_run_at: nextRunAt?.toISOString() ?? null,
      last_run_at: new Date().toISOString(),
      enabled: nextRunAt ? schedule.enabled : false,
      updated_at: new Date().toISOString(),
    })
    .eq("organization_id", schedule.organizationId);
}
