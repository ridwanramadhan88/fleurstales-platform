-- Ready-stock orders delivered or picked up locally (Christmas products in
-- Bandar Lampung) skip the florist steps, like Kirim ekspedisi already does:
--   delivery: pending_verification -> confirmed -> delivering -> delivered
--   pickup:   pending_verification -> confirmed -> picked_up
-- An order is ready stock when every item is a nationwide (non-fresh) product.
-- Ready-stock products are kept at Kedamaian only: an order holding one must
-- belong to the Kedamaian branch. A ready-stock delivery leaves only when paid.

alter table public.orders
  add column if not exists ready_stock boolean not null default false;

comment on column public.orders.ready_stock is
  'Every item is a ready-stock (nationwide, non-fresh) product: no florist steps.';

create or replace function private.order_is_ready_stock(p_order_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (select 1 from public.order_items oi where oi.order_id = p_order_id)
     and not exists (
       select 1
       from public.order_items oi
       left join public.products p on p.id = oi.product_id
       where oi.order_id = p_order_id
         and not coalesce(p.ships_nationwide and p.material <> 'fresh', false)
     )
$function$;

revoke all on function private.order_is_ready_stock(text) from public, anon, authenticated;

create or replace function private.order_holds_ready_stock_product(p_order_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.order_items oi
    join public.products p on p.id = oi.product_id
    where oi.order_id = p_order_id and p.ships_nationwide and p.material <> 'fresh'
  )
$function$;

revoke all on function private.order_holds_ready_stock_product(text) from public, anon, authenticated;

-- The flag is derived from the items: refreshing it alone is not an edit of
-- the order, so it must not bump the revision clients compare against.
create or replace function private.bump_order_revision()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if new.ready_stock is distinct from old.ready_stock
     and (to_jsonb(new) - 'ready_stock') = (to_jsonb(old) - 'ready_stock') then
    return new;
  end if;
  new.revision := old.revision + 1;
  new.updated_at := now();
  return new;
end;
$function$;

-- Items changed: refresh the flag and keep ready-stock products at Kedamaian.
create or replace function private.order_items_refresh_ready_stock()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_order_id text := coalesce(new.order_id, old.order_id);
  v_order public.orders%rowtype;
  v_ready boolean;
begin
  select * into v_order from public.orders where id = v_order_id;
  if not found then
    return null;
  end if;

  if tg_op <> 'DELETE'
     and v_order.status not in ('cancelled', 'failed')
     and v_order.branch_id is distinct from private.national_shipping_branch_id()
     and exists (
       select 1 from public.products p
       where p.id = new.product_id and p.ships_nationwide and p.material <> 'fresh'
     ) then
    raise exception 'READY_STOCK_BRANCH_ONLY' using errcode = '22023';
  end if;

  v_ready := private.order_is_ready_stock(v_order_id);
  if v_ready is distinct from v_order.ready_stock then
    update public.orders set ready_stock = v_ready where id = v_order_id;
  end if;
  return null;
end;
$function$;

revoke all on function private.order_items_refresh_ready_stock() from public, anon, authenticated;

drop trigger if exists order_items_refresh_ready_stock on public.order_items;
create trigger order_items_refresh_ready_stock
  after insert or delete or update of product_id, order_id on public.order_items
  for each row execute function private.order_items_refresh_ready_stock();

-- Orders: a ready-stock order cannot move to another branch, and a local
-- ready-stock delivery only leaves when fully paid.
create or replace function private.orders_enforce_ready_stock()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if new.branch_id is distinct from old.branch_id
     and new.branch_id is distinct from private.national_shipping_branch_id()
     and private.order_holds_ready_stock_product(new.id) then
    raise exception 'READY_STOCK_BRANCH_ONLY' using errcode = '22023';
  end if;

  -- Expedition orders have their own gate (EXPEDITION_PAYMENT_REQUIRED_BEFORE_SHIPPING).
  if new.ready_stock
     and new.delivery_method is distinct from 'expedition'
     and new.status = 'delivering'
     and old.status is distinct from 'delivering'
     and not (new.payment_status = 'paid' and coalesce(new.paid_amount_idr, 0) >= coalesce(new.total_idr, 0)) then
    raise exception 'READY_STOCK_PAYMENT_REQUIRED_BEFORE_DELIVERY' using errcode = '22023';
  end if;
  return new;
end;
$function$;

revoke all on function private.orders_enforce_ready_stock() from public, anon, authenticated;

drop trigger if exists orders_enforce_ready_stock on public.orders;
create trigger orders_enforce_ready_stock
  before update of branch_id, status on public.orders
  for each row execute function private.orders_enforce_ready_stock();

-- Existing orders.
update public.orders o
set ready_stock = true
where not o.ready_stock and private.order_is_ready_stock(o.id);

-- ---------------------------------------------------------------------------
-- Status path: ready-stock orders skip the florist steps.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.save_order_operational_state_unchecked(p_order_id text, p_expected_revision integer, p_next_revision integer, p_state jsonb, p_items jsonb DEFAULT '[]'::jsonb, p_payment_events jsonb DEFAULT '[]'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_profile public.staff_access_profiles%rowtype;
  v_before public.orders%rowtype;
  v_after public.orders%rowtype;
  v_state jsonb:=coalesce(p_state,'{}'::jsonb);
  v_next_status text;
  v_pipeline text[];
  v_current_index integer;
  v_next_index integer;
  v_result jsonb;
begin
  if (select auth.uid()) is null then
    raise exception 'AUTH_REQUIRED' using errcode='42501';
  end if;

  select * into v_profile
  from public.staff_access_profiles
  where user_id=(select auth.uid()) and is_active=true
  limit 1;

  if not found then raise exception 'ORDER_WRITE_FORBIDDEN' using errcode='42501'; end if;
  if v_profile.role='florist' then raise exception 'FLORIST_ORDER_READ_ONLY' using errcode='42501'; end if;
  if v_profile.role not in ('owner','admin','finance') then raise exception 'ORDER_WRITE_FORBIDDEN' using errcode='42501'; end if;

  select * into v_before from public.orders where id=p_order_id;
  if not found then raise exception 'ORDER_NOT_FOUND' using errcode='P0002'; end if;

  v_next_status:=coalesce(v_state->>'status',v_before.status);
  if v_next_status is distinct from v_before.status then
    if v_before.status in ('cancelled','failed') then
      raise exception 'TERMINAL_ORDER_STATUS' using errcode='22023';
    end if;

    if v_next_status not in ('cancelled','failed') then
      v_pipeline:=case
        when v_before.fulfillment='delivery' and v_before.delivery_method='expedition'
          then array['confirmed','delivering','delivered']::text[]
        when v_before.fulfillment='delivery' and v_before.ready_stock
          then array['pending_verification','confirmed','delivering','delivered']::text[]
        when v_before.fulfillment<>'delivery' and v_before.ready_stock
          then array['pending_verification','confirmed','picked_up']::text[]
        when v_before.fulfillment='delivery'
          then array['pending_verification','confirmed','processing','ready','delivering','delivered']::text[]
        else array['pending_verification','confirmed','processing','ready','picked_up']::text[]
      end;
      v_current_index:=array_position(v_pipeline,v_before.status);
      v_next_index:=array_position(v_pipeline,v_next_status);

      if v_current_index is null
        or v_next_index is null
        or v_next_index not in (v_current_index+1,v_current_index-1)
      then
        raise exception 'ORDER_STATUS_SEQUENCE_REQUIRED' using errcode='22023';
      end if;
    end if;
  end if;

  v_result:=public.save_order_operational_state_v37_internal(
    p_order_id,p_expected_revision,p_next_revision,v_state,p_items,p_payment_events
  );

  select * into v_after from public.orders where id=p_order_id;
  if v_before.status not in ('delivered','picked_up')
    and v_after.status in ('delivered','picked_up')
  then
    perform private.notify_roles(
      array['owner','finance'],v_after.branch_id,'order_pending_verification','warning',
      'Ready for reconciliation',
      v_after.order_number||' · '||coalesce(v_after.customer_name_snapshot,'Customer'),
      'order',v_after.id,'finance_orders',v_after.order_number
    );
  end if;

  return v_result;
end;
$function$;



-- ---------------------------------------------------------------------------
-- Shipment: a local ready-stock delivery is sent straight from "confirmed".
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.save_order_shipment(p_order_id text, p_expected_revision integer, p_shipment jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_order public.orders%rowtype;
  v_before public.orders%rowtype;
  v_actor text;
  v_provider text := lower(trim(coalesce(p_shipment->>'provider', '')));
  v_courier text := nullif(trim(coalesce(p_shipment->>'courierName', '')), '');
  v_url text := nullif(trim(coalesce(p_shipment->>'trackingUrl', '')), '');
  v_cost bigint;
  v_finance jsonb;
  v_courier_emp text := nullif(trim(coalesce(p_shipment->>'courierEmployeeId', '')), '');
  v_emp jsonb;
  v_courier_id text := null;
  v_tracking_number text := upper(regexp_replace(coalesce(p_shipment->>'trackingNumber', ''), '\s', '', 'g'));
  v_expedition_courier text := nullif(lower(trim(coalesce(p_shipment->>'courier', ''))), '');
begin
  if (select auth.uid()) is null then raise exception 'AUTH_REQUIRED' using errcode = '42501'; end if;
  if private.current_staff_role() is null or private.current_staff_role() not in ('owner', 'admin') then
    raise exception 'ORDER_SHIPMENT_PERMISSION_REQUIRED' using errcode = '42501';
  end if;
  if v_provider not in ('gojek', 'internal', 'expedition') then
    raise exception 'DELIVERY_PROVIDER_INVALID' using errcode = '22023';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002'; end if;
  if v_order.revision <> p_expected_revision then
    raise exception 'REVISION_CONFLICT expected=%, actual=%', p_expected_revision, v_order.revision using errcode = '40001';
  end if;
  if v_order.fulfillment <> 'delivery' then raise exception 'ORDER_NOT_DELIVERY' using errcode = '22023'; end if;
  if (v_provider = 'expedition') <> (v_order.delivery_method = 'expedition') then
    raise exception 'DELIVERY_PROVIDER_INVALID' using errcode = '22023';
  end if;
  if v_order.status not in ('ready', 'delivering')
     and not ((v_order.delivery_method = 'expedition' or v_order.ready_stock) and v_order.status = 'confirmed') then
    raise exception 'ORDER_SHIPMENT_LOCKED' using errcode = '22023';
  end if;

  if v_provider = 'expedition' then
    -- Kirim ekspedisi: courier, resi (wajib) and the real cost paid at the agent.
    v_expedition_courier := coalesce(v_expedition_courier, v_order.shipping_courier);
    if v_expedition_courier is null or v_expedition_courier not in ('jne_reg', 'jnt_ez') then
      raise exception 'EXPEDITION_COURIER_REQUIRED' using errcode = '22023';
    end if;
    if v_tracking_number !~ '^[A-Z0-9-]{6,40}$' then
      raise exception 'EXPEDITION_TRACKING_NUMBER_INVALID' using errcode = '22023';
    end if;
    begin
      v_cost := nullif(trim(coalesce(p_shipment->>'actualCostIdr', '')), '')::bigint;
    exception when others then
      raise exception 'DELIVERY_COST_INVALID' using errcode = '22023';
    end;
    if v_cost is null or v_cost < 0 or v_cost > 100000000 then
      raise exception 'DELIVERY_COST_INVALID' using errcode = '22023';
    end if;
    v_url := null;
    v_courier := null;
    v_courier_emp := null;
  elsif v_provider = 'gojek' then
    begin
      v_cost := nullif(trim(coalesce(p_shipment->>'actualCostIdr', '')), '')::bigint;
    exception when others then
      raise exception 'DELIVERY_COST_INVALID' using errcode = '22023';
    end;
    if v_cost is null or v_cost < 0 or v_cost > 100000000 then
      raise exception 'DELIVERY_COST_INVALID' using errcode = '22023';
    end if;
    if v_url is not null and (char_length(v_url) > 500 or v_url !~* '^https://') then
      raise exception 'DELIVERY_TRACKING_URL_INVALID' using errcode = '22023';
    end if;
    v_courier := null;
    v_courier_emp := null;
  else
    if v_courier is not null and char_length(v_courier) > 120 then
      raise exception 'DELIVERY_COURIER_NAME_TOO_LONG' using errcode = '22023';
    end if;
    v_cost := null;
    v_url := null;
    if v_courier_emp is not null then
      select employee into v_emp
      from private.operational_domain_state state,
           lateral jsonb_array_elements(coalesce(state.snapshot->'employees', '[]'::jsonb)) employee
      where state.domain = 'hr' and employee->>'id' = v_courier_emp
      limit 1;
      if v_emp is null
         or coalesce(v_emp->>'status', '') <> 'active'
         or coalesce(v_emp->>'systemRole', '') <> 'courier'
         or not exists (
           select 1 from public.staff_access_profiles sap
           where sap.employee_id = v_courier_emp and sap.role = 'courier' and sap.is_active = true
         ) then
        raise exception 'ACTIVE_COURIER_REQUIRED' using errcode = '22023';
      end if;
      if v_order.status = 'delivering'
         and v_order.delivery_courier_employee_id is not null
         and v_order.delivery_courier_employee_id is distinct from v_courier_emp then
        raise exception 'DELIVERY_COURIER_LOCKED' using errcode = '22023';
      end if;
      v_courier_id := v_courier_emp;
      v_courier := coalesce(nullif(trim(v_emp->>'name'), ''), v_courier_emp);
    elsif v_order.status = 'delivering' and v_order.delivery_courier_employee_id is not null then
      raise exception 'DELIVERY_COURIER_LOCKED' using errcode = '22023';
    end if;
  end if;

  v_before := v_order;
  select coalesce(nullif(trim(sap.display_name), ''), sap.role) into v_actor
  from public.staff_access_profiles sap
  where sap.user_id = (select auth.uid()) and sap.is_active = true limit 1;

  update public.orders set
    delivery_provider = v_provider,
    delivery_courier_name = v_courier,
    delivery_courier_employee_id = v_courier_id,
    delivery_actual_cost_idr = v_cost,
    delivery_tracking_url = v_url,
    delivery_shipped_at = coalesce(delivery_shipped_at, now()),
    shipping_courier = case when v_provider = 'expedition' then v_expedition_courier else shipping_courier end,
    shipping_tracking_number = case when v_provider = 'expedition' then v_tracking_number else shipping_tracking_number end
  where id = v_order.id;

  v_finance := private.sync_delivery_courier_expense(v_order.id, v_actor);

  if v_courier_id is not null and v_courier_id is distinct from v_before.delivery_courier_employee_id then
    insert into public.staff_notifications(recipient_user_id, recipient_employee_id, kind, severity, title, message, branch_id, entity_type, entity_id, target, target_id)
    select sap.user_id, sap.employee_id, 'delivery_assigned', 'info', 'Tugas antar baru',
           v_order.order_number || ' · ' || coalesce(v_order.recipient_name, v_order.customer_name_snapshot, 'Penerima'),
           v_order.branch_id, 'order', v_order.id, 'order', v_order.order_number
    from public.staff_access_profiles sap
    where sap.employee_id = v_courier_id and sap.role = 'courier' and sap.is_active = true
      and sap.user_id is distinct from (select auth.uid());
  end if;

  insert into public.order_activities(id, order_id, kind, description, actor, occurred_at, metadata)
  values (
    'activity_' || replace(gen_random_uuid()::text, '-', ''), v_order.id, 'fulfillment',
    case when v_provider = 'expedition'
      then 'Dikirim lewat ' || case v_expedition_courier when 'jnt_ez' then 'J&T EZ' else 'JNE REG' end
        || ', resi ' || v_tracking_number || ', ongkos asli ' || private.format_idr(v_cost) || '.'
      when v_provider = 'gojek'
      then 'Pengiriman Gojek dicatat, ongkos asli ' || private.format_idr(v_cost) || '.'
      else 'Pengiriman kurir internal dicatat' || coalesce(' (' || v_courier || ')', '') || '.' end,
    v_actor, now(),
    jsonb_build_object(
      'before', jsonb_build_object('provider', v_before.delivery_provider, 'courierName', v_before.delivery_courier_name, 'courierEmployeeId', v_before.delivery_courier_employee_id,
        'actualCostIdr', v_before.delivery_actual_cost_idr, 'trackingUrl', v_before.delivery_tracking_url),
      'after', jsonb_build_object('provider', v_provider, 'courierName', v_courier, 'courierEmployeeId', v_courier_id,
        'actualCostIdr', v_cost, 'trackingUrl', v_url),
      'finance', v_finance
    )
  );

  select * into v_order from public.orders where id = v_order.id;
  return jsonb_build_object(
    'orderId', v_order.id, 'revision', v_order.revision,
    'deliveryProvider', v_order.delivery_provider,
    'deliveryCourierName', v_order.delivery_courier_name,
    'deliveryCourierEmployeeId', v_order.delivery_courier_employee_id,
    'deliveryActualCostIdr', v_order.delivery_actual_cost_idr,
    'deliveryTrackingUrl', v_order.delivery_tracking_url,
    'shippingCourier', v_order.shipping_courier,
    'shippingTrackingNumber', v_order.shipping_tracking_number,
    'financeRecorded', coalesce((v_finance->>'recorded')::boolean, false),
    'financeReason', v_finance->>'reason'
  );
end;
$function$;


