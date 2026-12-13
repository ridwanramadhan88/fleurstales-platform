-- Christmas (ready-stock) orders from the website skip the Admin check when
-- nothing needs checking, like Kirim ekspedisi already does:
--   - pickup at the branch;
--   - local delivery when the branch's distance tariff priced it (the fee is
--     computed by the server from a fresh distance quote).
-- Other storefront orders still wait for the Admin (pending_verification).

create or replace function private.auto_confirm_ready_stock_storefront_order(p_order_id text)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_order public.orders%rowtype;
  v_tariff boolean;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found
     or v_order.source <> 'customer_app'
     or v_order.status <> 'pending_verification'
     or not v_order.ready_stock
     or v_order.delivery_method = 'expedition' then
    return v_order;
  end if;

  if v_order.fulfillment = 'delivery' then
    select coalesce(delivery_tariff_enabled, false) into v_tariff from public.branches where id = v_order.branch_id;
    if not coalesce(v_tariff, false) or coalesce(v_order.delivery_fee_idr, 0) <= 0 then
      return v_order;
    end if;
  elsif v_order.fulfillment <> 'pickup' then
    return v_order;
  end if;

  update public.orders
  set status = 'confirmed', updated_at = clock_timestamp()
  where id = p_order_id
  returning * into v_order;

  insert into public.order_activities(id, order_id, kind, description, actor, occurred_at)
  values ('activity_' || replace(gen_random_uuid()::text, '-', ''), v_order.id, 'status',
          'Ready-stock storefront order confirmed automatically.', 'Sistem', clock_timestamp());

  perform private.write_business_activity(
    'order', v_order.id, v_order.branch_id, 'confirmed',
    'Storefront order confirmed automatically (ready stock).',
    jsonb_build_object('orderNumber', v_order.order_number, 'fromStatus', 'pending_verification', 'toStatus', 'confirmed'));

  return v_order;
end;
$function$;

revoke all on function private.auto_confirm_ready_stock_storefront_order(text) from public, anon, authenticated;

do $patch$
declare
  v_def text := pg_get_functiondef('public.create_storefront_order(text,jsonb,text,text,date,time,jsonb,text,text,text,text,text,text,text,jsonb)'::regprocedure);
  v_anchor text := 'return private.order_idempotency_result(v_order, v_is_dedup);';
begin
  if position('auto_confirm_ready_stock_storefront_order' in v_def) > 0 then
    return;
  end if;
  if position(v_anchor in v_def) = 0 then
    raise exception 'create_storefront_order anchor not found';
  end if;
  execute replace(v_def, v_anchor,
    'if not v_is_dedup then
    v_order := private.auto_confirm_ready_stock_storefront_order(v_order.id);
  end if;

  ' || v_anchor);
end
$patch$;

-- A branch can deliver by car only: motorbike limit 0 sends every order by car
-- (the storefront then shows no Motor/Mobil choice).
alter table public.branches drop constraint if exists branches_tariff_values_check;
alter table public.branches add constraint branches_tariff_values_check check (
  motor_base_idr >= 0 and motor_per_km_idr >= 0 and car_base_idr >= 0 and car_per_km_idr >= 0
  and motor_included_km >= 0 and car_included_km >= 0
  and max_delivery_km > 0 and max_delivery_km <= 100
  and (motor_max_items is null or motor_max_items >= 0)
);
