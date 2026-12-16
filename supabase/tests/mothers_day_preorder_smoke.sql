-- Mother's Day pre-order: slot overrides, WhatsApp-only (Custom) products
-- refused at checkout, scheduled price changes applied by cron. Rolls back.
begin;

do $static$
begin
  if position('order_schedule_capacity_overrides' in pg_get_functiondef('private.enforce_order_schedule_capacity'::regproc)) = 0 then
    raise exception 'slot capacity must honour per-day overrides';
  end if;
  if position('order_type is distinct from ''Custom''' in pg_get_functiondef('public.create_storefront_order_v34_internal'::regproc)) = 0 then
    raise exception 'storefront checkout must refuse WhatsApp-only (Custom) products';
  end if;
  if not exists (select 1 from cron.job where jobname = 'apply-catalog-price-schedules') then
    raise exception 'apply-catalog-price-schedules cron job is missing';
  end if;
  if has_table_privilege('anon', 'public.catalog_price_schedules', 'SELECT')
     or has_table_privilege('authenticated', 'public.catalog_price_schedules', 'INSERT')
     or has_table_privilege('anon', 'public.order_schedule_capacity_overrides', 'SELECT')
     or has_table_privilege('authenticated', 'public.order_schedule_capacity_overrides', 'INSERT') then
    raise exception 'pre-order tables must not be reachable from browsers';
  end if;
end
$static$;

insert into public.products(id, product_code, primary_occasion_id, material, name, product_type, pricing_type, order_type, is_active, original_price_idr)
values ('smoke_price_schedule', 'SMK-PRICE-1', (select id from public.occasions order by sort_order limit 1), 'artificial', 'Smoke Price', 'Bouquet', 'Fixed', 'Catalog', true, 120000);
insert into public.product_variants(id, product_id, sku, size, price_idr, status)
values ('smoke_price_schedule_v1', 'smoke_price_schedule', 'SMK-PRICE-1-STD', 'Standard', 100000, 'active');
insert into public.catalog_price_schedules(variant_id, price_idr, run_at)
values ('smoke_price_schedule_v1', 120000, now() - interval '1 minute'),
       ('smoke_price_schedule_v1', 1, now() + interval '1 day');

do $behaviour$
declare
  v_applied integer;
begin
  v_applied := private.apply_due_catalog_price_schedules();
  if v_applied < 1 then
    raise exception 'due price change was not applied';
  end if;
  if (select price_idr from public.product_variants where id = 'smoke_price_schedule_v1') <> 120000 then
    raise exception 'variant price did not move to the scheduled price';
  end if;
  if (select original_price_idr from public.products where id = 'smoke_price_schedule') is not null then
    raise exception 'struck-through price must be cleared';
  end if;
  if (select count(*) from public.catalog_price_schedules where variant_id = 'smoke_price_schedule_v1' and applied_at is null) <> 1 then
    raise exception 'future price change must stay pending';
  end if;
end
$behaviour$;

rollback;
