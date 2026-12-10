-- Prevent duplicate seeded Standard Views under concurrent ensure calls.
-- Deduplicate first if an earlier race left extras.
WITH ranked AS (
  SELECT id,
    ROW_NUMBER() OVER (
      PARTITION BY organization_id, schema_id
      ORDER BY created_at ASC, id ASC
    ) AS rn
  FROM public.standard_views
  WHERE is_seeded = true
)
DELETE FROM public.standard_views sv
USING ranked r
WHERE sv.id = r.id AND r.rn > 1;

CREATE UNIQUE INDEX IF NOT EXISTS standard_views_org_schema_seeded_unique
  ON public.standard_views (organization_id, schema_id)
  WHERE is_seeded = true;
