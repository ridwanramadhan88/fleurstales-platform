-- Storefront sales toggles (Owner, 11 Des 2026).
--
-- What the website sells, without touching product data:
--   * sell_regular / sell_seasonal: the two product groups, can be on together.
--     A product is seasonal when its primary occasion is listed in
--     seasonal_occasion_ids (Christmas now; later Imlek, Valentine, ...).
--   * hidden_occasion_ids: occasions (regular or seasonal) switched off.
--   * hidden_arrangement_types: arrangement types switched off.
-- The Business OS catalog snapshot rewrites public.occasions, so these
-- toggles live in their own singleton row instead of occasions.is_active.

create table if not exists public.storefront_catalog_settings (
  id text primary key default 'primary' check (id = 'primary'),
  sell_regular boolean not null default true,
  sell_seasonal boolean not null default true,
  seasonal_occasion_ids text[] not null default '{}',
  hidden_occasion_ids text[] not null default '{}',
  hidden_arrangement_types text[] not null default '{}',
  updated_at timestamptz not null default now(),
  updated_by uuid
);

alter table public.storefront_catalog_settings enable row level security;

drop policy if exists storefront_catalog_settings_public_read on public.storefront_catalog_settings;
create policy storefront_catalog_settings_public_read on public.storefront_catalog_settings
for select to anon, authenticated using (true);

revoke all on table public.storefront_catalog_settings from anon, authenticated;
grant select on table public.storefront_catalog_settings to anon, authenticated;

-- Christmas is the first seasonal occasion. Regular products start hidden
-- (Owner: only the Christmas range ships nationwide right now).
insert into public.storefront_catalog_settings (id, sell_regular, sell_seasonal, seasonal_occasion_ids)
select 'primary', false, true,
  coalesce(array(select o.id from public.occasions o where lower(o.name) = 'christmas'), '{}')
on conflict (id) do nothing;

create or replace function public.save_storefront_catalog_settings(p_settings jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_row public.storefront_catalog_settings%rowtype;
  v_seasonal text[];
  v_hidden_occasions text[];
  v_hidden_types text[];
begin
  if (select auth.uid()) is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;
  if not private.has_section_access('catalog', 'edit') then
    raise exception 'CATALOG_EDIT_NOT_AUTHORIZED' using errcode = '42501';
  end if;
  if p_settings is null or jsonb_typeof(p_settings) <> 'object' then
    raise exception 'STOREFRONT_SETTINGS_INVALID' using errcode = '22023';
  end if;

  select coalesce(array_agg(distinct value), '{}') into v_seasonal
  from jsonb_array_elements_text(coalesce(p_settings->'seasonalOccasionIds', '[]'::jsonb)) as value
  where exists (select 1 from public.occasions o where o.id = value);

  select coalesce(array_agg(distinct value), '{}') into v_hidden_occasions
  from jsonb_array_elements_text(coalesce(p_settings->'hiddenOccasionIds', '[]'::jsonb)) as value
  where exists (select 1 from public.occasions o where o.id = value);

  select coalesce(array_agg(distinct trim(value)), '{}') into v_hidden_types
  from jsonb_array_elements_text(coalesce(p_settings->'hiddenArrangementTypes', '[]'::jsonb)) as value
  where char_length(trim(value)) between 1 and 80;

  insert into public.storefront_catalog_settings as s (
    id, sell_regular, sell_seasonal, seasonal_occasion_ids, hidden_occasion_ids, hidden_arrangement_types, updated_at, updated_by
  ) values (
    'primary',
    coalesce((p_settings->>'sellRegular')::boolean, true),
    coalesce((p_settings->>'sellSeasonal')::boolean, true),
    v_seasonal, v_hidden_occasions, v_hidden_types, now(), (select auth.uid())
  )
  on conflict (id) do update set
    sell_regular = excluded.sell_regular,
    sell_seasonal = excluded.sell_seasonal,
    seasonal_occasion_ids = excluded.seasonal_occasion_ids,
    hidden_occasion_ids = excluded.hidden_occasion_ids,
    hidden_arrangement_types = excluded.hidden_arrangement_types,
    updated_at = excluded.updated_at,
    updated_by = excluded.updated_by
  returning * into v_row;

  return jsonb_build_object(
    'sellRegular', v_row.sell_regular,
    'sellSeasonal', v_row.sell_seasonal,
    'seasonalOccasionIds', to_jsonb(v_row.seasonal_occasion_ids),
    'hiddenOccasionIds', to_jsonb(v_row.hidden_occasion_ids),
    'hiddenArrangementTypes', to_jsonb(v_row.hidden_arrangement_types),
    'updatedAt', v_row.updated_at
  );
end;
$function$;

revoke execute on function public.save_storefront_catalog_settings(jsonb) from public, anon;
grant execute on function public.save_storefront_catalog_settings(jsonb) to authenticated;
