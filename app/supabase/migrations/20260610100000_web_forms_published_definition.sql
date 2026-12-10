-- Live snapshot for published forms; editor definition is the draft copy.
alter table web_forms
  add column if not exists published_definition jsonb;

-- Backfill: published forms use current definition as the live snapshot.
update web_forms
set published_definition = definition
where status = 'published'
  and published_definition is null;
