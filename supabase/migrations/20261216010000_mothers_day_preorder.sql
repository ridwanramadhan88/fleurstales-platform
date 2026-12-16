-- Mother's Day 2026 pre-order (Owner, 16 Des).
--
-- 1. Per-day slot capacity overrides: every Mother's Day order goes out on
--    22 Des from Kedamaian with no limit per slot (the admin arranges the hour
--    on WhatsApp). A row with slot_limit null means "no limit" for that
--    branch and day; a number replaces the usual 3.
-- 2. Products with Order Type "Custom" are shown on the website but sold on
--    WhatsApp only (fresh Mother's Day flowers): checkout refuses them.
-- 3. Scheduled price changes: presale prices drop back to normal at a set time
--    (fresh 17 Des 00:00 WIB, artificial 21 Des 00:00 WIB), applied by cron.

create table if not exists public.order_schedule_capacity_overrides (
  branch_id text not null references public.branches(id) on delete cascade,
  schedule_date date not null,
  slot_limit integer check (slot_limit is null or slot_limit >= 1),
  note text,
  created_at timestamptz not null default now(),
  primary key (branch_id, schedule_date)
);
alter table public.order_schedule_capacity_overrides enable row level security;
revoke all on public.order_schedule_capacity_overrides from anon, authenticated;

do $patch$
declare
  v_def text := pg_get_functiondef('private.enforce_order_schedule_capacity'::regproc);
  v_anchor text := '  if v_slot_count >= 3 then';
begin
  if position('order_schedule_capacity_overrides' in v_def) > 0 then
    return;
  end if;
  if position(v_anchor in v_def) = 0 then
    raise exception 'enforce_order_schedule_capacity anchor not found';
  end if;
  v_def := replace(v_def, 'declare
  v_active boolean;', 'declare
  v_override public.order_schedule_capacity_overrides%rowtype;
  v_limit integer := 3;
  v_active boolean;');
  v_def := replace(v_def, v_anchor, '  select * into v_override
  from public.order_schedule_capacity_overrides ov
  where ov.branch_id = new.branch_id and ov.schedule_date = new.schedule_date;
  if found then
    if v_override.slot_limit is null then
      return new;
    end if;
    v_limit := v_override.slot_limit;
  end if;

  if v_slot_count >= v_limit then');
  execute v_def;
end
$patch$;

do $patch$
declare
  v_def text := pg_get_functiondef('public.create_storefront_order_v34_internal'::regproc);
  v_anchor text := 'where id = nullif(v_item->>''productId'', '''') and is_active = true;';
begin
  if position('order_type is distinct from ''Custom''' in v_def) > 0 then
    return;
  end if;
  if position(v_anchor in v_def) = 0 then
    raise exception 'create_storefront_order_v34_internal product anchor not found';
  end if;
  v_def := replace(v_def, v_anchor,
    'where id = nullif(v_item->>''productId'', '''') and is_active = true
      and order_type is distinct from ''Custom'';');
  execute v_def;
end
$patch$;

create table if not exists public.catalog_price_schedules (
  id bigint generated always as identity primary key,
  variant_id text not null references public.product_variants(id) on delete cascade,
  price_idr bigint not null check (price_idr >= 0),
  clear_original_price boolean not null default true,
  run_at timestamptz not null,
  applied_at timestamptz,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists catalog_price_schedules_due_idx
  on public.catalog_price_schedules (run_at) where applied_at is null;
alter table public.catalog_price_schedules enable row level security;
revoke all on public.catalog_price_schedules from anon, authenticated;

create or replace function private.apply_due_catalog_price_schedules()
returns integer
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_row public.catalog_price_schedules%rowtype;
  v_count integer := 0;
begin
  for v_row in
    select * from public.catalog_price_schedules
    where applied_at is null and run_at <= now()
    order by run_at, id
    for update skip locked
  loop
    update public.product_variants
       set price_idr = v_row.price_idr, updated_at = now()
     where id = v_row.variant_id;
    if v_row.clear_original_price then
      update public.products p
         set original_price_idr = null, updated_at = now()
        from public.product_variants v
       where v.id = v_row.variant_id and p.id = v.product_id;
    end if;
    update public.catalog_price_schedules set applied_at = now() where id = v_row.id;
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;
revoke all on function private.apply_due_catalog_price_schedules() from public, anon, authenticated;

do $cron$
begin
  if exists (select 1 from cron.job where jobname = 'apply-catalog-price-schedules') then
    perform cron.unschedule('apply-catalog-price-schedules');
  end if;
  perform cron.schedule(
    'apply-catalog-price-schedules',
    '*/5 * * * *',
    $job$select private.apply_due_catalog_price_schedules()$job$
  );
end
$cron$;
