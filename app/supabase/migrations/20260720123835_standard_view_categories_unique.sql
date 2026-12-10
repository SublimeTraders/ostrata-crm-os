-- Dedupe raced CRM categories, then enforce unique (org, name).

with ranked as (
  select
    id,
    organization_id,
    name,
    row_number() over (
      partition by organization_id, name
      order by created_at asc, id asc
    ) as rn
  from public.standard_view_categories
),
keepers as (
  select id, organization_id, name from ranked where rn = 1
),
dupes as (
  select id, organization_id, name from ranked where rn > 1
)
update public.standard_view_object_settings s
set category_id = k.id
from dupes d
join keepers k
  on k.organization_id = d.organization_id
 and k.name = d.name
where s.category_id = d.id;

delete from public.standard_view_categories c
using (
  select id
  from (
    select
      id,
      row_number() over (
        partition by organization_id, name
        order by created_at asc, id asc
      ) as rn
    from public.standard_view_categories
  ) ranked
  where rn > 1
) d
where c.id = d.id;

create unique index if not exists standard_view_categories_org_name_unique
  on public.standard_view_categories (organization_id, name);
