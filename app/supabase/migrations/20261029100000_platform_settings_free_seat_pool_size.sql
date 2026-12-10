-- Controllable Free plan seat cap (platform admin pricing page).
alter table public.platform_settings
  add column if not exists free_seat_pool_size integer not null default 3;

alter table public.platform_settings
  drop constraint if exists platform_settings_free_seat_pool_size_check;

alter table public.platform_settings
  add constraint platform_settings_free_seat_pool_size_check
  check (free_seat_pool_size >= 1 and free_seat_pool_size <= 50);

comment on column public.platform_settings.free_seat_pool_size is
  'Max Free-plan CRM seats provisioned per new Free workspace (and used when topping up after PRO cancel).';

update public.platform_settings
set free_seat_pool_size = 3
where id = 1 and free_seat_pool_size is distinct from 3;
