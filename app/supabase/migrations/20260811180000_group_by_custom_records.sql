-- GROUP BY COUNT aggregation for custom_records, backing the group_by_* CRM
-- registry tools (Pilot AI). Not SECURITY DEFINER: runs as the invoking
-- authenticated user, so existing custom_records RLS (org + view permission)
-- applies exactly as it does for direct SELECTs.

CREATE OR REPLACE FUNCTION public.group_by_custom_records(
  p_org_id uuid,
  p_schema_id uuid,
  p_field text,
  p_limit integer DEFAULT 25
)
RETURNS TABLE (
  value text,
  count bigint
)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT
    COALESCE(NULLIF(custom_data ->> p_field, ''), '(empty)') AS value,
    COUNT(*) AS count
  FROM public.custom_records
  WHERE org_id = p_org_id
    AND schema_id = p_schema_id
  GROUP BY 1
  ORDER BY count DESC, value ASC
  LIMIT GREATEST(p_limit, 1);
$$;

COMMENT ON FUNCTION public.group_by_custom_records IS
  'GROUP BY COUNT(*) on custom_records.custom_data->>field, scoped to org + schema. Runs with invoker privileges so RLS still applies.';

GRANT EXECUTE ON FUNCTION public.group_by_custom_records(uuid, uuid, text, integer) TO authenticated;
