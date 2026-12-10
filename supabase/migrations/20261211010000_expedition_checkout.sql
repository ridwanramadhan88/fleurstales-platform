-- N2 (10 Des 2026): "Kirim ekspedisi" — Christmas products sent across
-- Indonesia by JNE REG or J&T EZ from the Kedamaian branch.
--
-- Owner decisions:
-- * Own rate table (no paid third party): Rp per kg per destination zone and
--   courier, filled from jne.co.id / cekresi.com on 10 Des 2026. A courier with
--   no rate for a zone is not offered there.
-- * Chargeable weight per unit = products.shipping_weight_g (1 kg for every
--   Christmas product); total rounded per kg like JNE (≤ 0,3 kg rounds down).
-- * No Admin review: an expedition order is confirmed at once and the customer
--   pays straight away. Ready stock: no florist steps. Status path
--   confirmed → delivering → delivered.
--
-- The storefront keeps calling create_storefront_order with fulfillment
-- 'delivery'; the expedition details travel in p_delivery_details.expedition,
-- so the RPC signature does not change.

begin;

-- ---------------------------------------------------------------------------
-- Rate zones
-- ---------------------------------------------------------------------------

create table if not exists public.shipping_zones (
  id text primary key,
  name text not null,
  sort_order integer not null default 0,
  jne_reg_idr integer check (jne_reg_idr is null or jne_reg_idr > 0),
  jnt_ez_idr integer check (jnt_ez_idr is null or jnt_ez_idr > 0),
  etd_label text not null default '',
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.shipping_zones enable row level security;
revoke all on public.shipping_zones from public, anon, authenticated;
grant select on public.shipping_zones to anon, authenticated;
drop policy if exists shipping_zones_public_read on public.shipping_zones;
create policy shipping_zones_public_read on public.shipping_zones
  for select to anon, authenticated using (true);

insert into public.shipping_zones (id, name, sort_order, jne_reg_idr, jnt_ez_idr, etd_label) values
  ('dki-jakarta', 'DKI Jakarta', 10, 17000, 14000, '2–3 hari'),
  ('bodebek', 'Bogor, Depok, Bekasi (kota & kabupaten)', 11, 18000, 15000, '2–3 hari'),
  ('tangerang-raya', 'Tangerang, Tangerang Selatan, Kab. Tangerang', 12, 18000, 15000, '2–3 hari'),
  ('jawa-barat', 'Jawa Barat (selain Bogor, Depok, Bekasi)', 13, 19000, 16000, '3–4 hari'),
  ('banten', 'Banten (selain Tangerang)', 14, 18000, 17000, '2–3 hari'),
  ('jawa-tengah', 'Jawa Tengah', 15, 27000, 22000, '3–4 hari'),
  ('di-yogyakarta', 'DI Yogyakarta', 16, 27000, 20000, '3–4 hari'),
  ('jawa-timur', 'Jawa Timur', 17, 37000, null, '3–4 hari'),
  ('lampung', 'Lampung (di luar Kota Bandar Lampung)', 20, 13000, 14000, '2–3 hari'),
  ('sumatera-selatan', 'Sumatera Selatan', 21, 22000, 18000, '2–3 hari'),
  ('bengkulu', 'Bengkulu', 22, 27000, 22000, '2–3 hari'),
  ('jambi', 'Jambi', 23, 27000, 21000, '2–3 hari'),
  ('sumatera-barat', 'Sumatera Barat', 24, 38000, 27000, '3–4 hari'),
  ('bangka-belitung', 'Kepulauan Bangka Belitung', 25, 42000, 36000, '2–3 hari'),
  ('kepri-batam', 'Kepulauan Riau – Batam', 26, 40000, 34000, '3–4 hari'),
  ('kepri-lainnya', 'Kepulauan Riau – selain Batam', 27, 63000, 42000, '4–5 hari'),
  ('riau', 'Riau', 28, 49000, 33000, '3–4 hari'),
  ('sumatera-utara', 'Sumatera Utara', 29, 49000, 34000, '3–4 hari'),
  ('aceh', 'Aceh', 30, 50000, 36000, '4–5 hari'),
  ('bali', 'Bali', 40, 37000, null, '3–4 hari'),
  ('ntb', 'Nusa Tenggara Barat', 41, 59000, null, '3–4 hari'),
  ('ntt', 'Nusa Tenggara Timur', 42, 95000, 62000, '3–4 hari'),
  ('kalimantan-selatan', 'Kalimantan Selatan', 50, 57000, 41000, '3–4 hari'),
  ('kalimantan-barat', 'Kalimantan Barat', 51, 63000, null, '3–4 hari'),
  ('kalimantan-tengah', 'Kalimantan Tengah', 52, 63000, null, '3–4 hari'),
  ('kalimantan-timur', 'Kalimantan Timur', 53, 69000, 43000, '3–4 hari'),
  ('kalimantan-utara', 'Kalimantan Utara', 54, 75000, 69000, '3–5 hari'),
  ('sulawesi-selatan', 'Sulawesi Selatan', 60, 72000, 50000, '3–4 hari'),
  ('sulawesi-barat', 'Sulawesi Barat', 61, 82000, 73000, '5–7 hari'),
  ('sulawesi-utara', 'Sulawesi Utara', 62, 91000, 61000, '3–4 hari'),
  ('sulawesi-tengah', 'Sulawesi Tengah', 63, 91000, null, '3–4 hari'),
  ('sulawesi-tenggara', 'Sulawesi Tenggara', 64, 91000, 61000, '3–4 hari'),
  ('gorontalo', 'Gorontalo', 65, 104000, 66000, '3–4 hari'),
  ('maluku', 'Maluku', 70, 108000, 66000, '3–4 hari'),
  ('maluku-utara', 'Maluku Utara', 71, 108000, 66000, '3–4 hari'),
  ('papua', 'Papua', 80, 149000, 85000, '4–5 hari'),
  ('papua-selatan', 'Papua Selatan', 81, 160000, 105000, '6–9 hari'),
  ('papua-barat-daya', 'Papua Barat Daya', 82, 162000, 107000, '4–5 hari'),
  ('papua-pegunungan', 'Papua Pegunungan', 83, 166000, 129000, '6–9 hari'),
  ('papua-barat', 'Papua Barat', 84, 180000, 134000, '6–7 hari'),
  ('papua-tengah', 'Papua Tengah', 85, 183000, 105000, '6–9 hari')
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Order columns
-- ---------------------------------------------------------------------------

alter table public.orders
  add column if not exists delivery_method text not null default 'local',
  add column if not exists shipping_zone_id text,
  add column if not exists shipping_courier text,
  add column if not exists shipping_city text,
  add column if not exists shipping_district text,
  add column if not exists shipping_postal_code text,
  add column if not exists shipping_weight_g integer,
  add column if not exists shipping_etd text;

alter table public.orders drop constraint if exists orders_delivery_method_check;
alter table public.orders add constraint orders_delivery_method_check
  check (delivery_method in ('local', 'expedition'));
alter table public.orders drop constraint if exists orders_shipping_courier_check;
alter table public.orders add constraint orders_shipping_courier_check
  check (shipping_courier is null or shipping_courier in ('jne_reg', 'jnt_ez'));
alter table public.orders drop constraint if exists orders_expedition_is_delivery_check;
alter table public.orders add constraint orders_expedition_is_delivery_check
  check (delivery_method = 'local' or fulfillment = 'delivery');

-- ---------------------------------------------------------------------------
-- Pricing
-- ---------------------------------------------------------------------------

create or replace function private.national_shipping_branch_id()
returns text
language sql
immutable
set search_path = ''
as $function$ select 'Kedamaian'::text $function$;

-- JNE rounding: whole kilograms, a remainder of ≤ 300 g rounds down, minimum 1 kg.
create or replace function private.chargeable_shipping_kg(p_grams integer)
returns integer
language sql
immutable
set search_path = ''
as $function$
  select greatest(1, (coalesce(p_grams, 0) / 1000) + case when coalesce(p_grams, 0) % 1000 > 300 then 1 else 0 end)
$function$;

-- p_items: [{ "productId": text, "quantity": int }]. Every product must be
-- active and marked ships_nationwide. Returns weight and one option per
-- courier that has a rate for the zone.
create or replace function private.expedition_quote(p_items jsonb, p_zone_id text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_zone public.shipping_zones%rowtype;
  v_item jsonb;
  v_product public.products%rowtype;
  v_qty integer;
  v_grams integer := 0;
  v_kg integer;
  v_options jsonb := '[]'::jsonb;
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'EXPEDITION_ITEMS_REQUIRED' using errcode = '22023';
  end if;
  select * into v_zone from public.shipping_zones where id = p_zone_id and is_active;
  if not found then
    raise exception 'EXPEDITION_ZONE_UNAVAILABLE' using errcode = '22023';
  end if;

  for v_item in select value from jsonb_array_elements(p_items) loop
    v_qty := coalesce((v_item->>'quantity')::integer, 0);
    if v_qty < 1 then
      raise exception 'EXPEDITION_ITEM_QUANTITY_INVALID' using errcode = '22023';
    end if;
    select * into v_product from public.products where id = v_item->>'productId';
    if not found or not v_product.is_active or not v_product.ships_nationwide or v_product.material = 'fresh' then
      raise exception 'EXPEDITION_PRODUCT_NOT_SHIPPABLE:%', coalesce(v_product.name, v_item->>'productId')
        using errcode = '22023';
    end if;
    v_grams := v_grams + v_qty * v_product.shipping_weight_g;
  end loop;

  v_kg := private.chargeable_shipping_kg(v_grams);
  if v_zone.jne_reg_idr is not null then
    v_options := v_options || jsonb_build_object(
      'courier', 'jne_reg', 'label', 'JNE REG', 'ratePerKgIdr', v_zone.jne_reg_idr,
      'feeIdr', v_kg * v_zone.jne_reg_idr, 'etd', v_zone.etd_label);
  end if;
  if v_zone.jnt_ez_idr is not null then
    v_options := v_options || jsonb_build_object(
      'courier', 'jnt_ez', 'label', 'J&T EZ', 'ratePerKgIdr', v_zone.jnt_ez_idr,
      'feeIdr', v_kg * v_zone.jnt_ez_idr, 'etd', v_zone.etd_label);
  end if;

  return jsonb_build_object(
    'zoneId', v_zone.id, 'zoneName', v_zone.name,
    'weightG', v_grams, 'chargeableKg', v_kg, 'options', v_options);
end;
$function$;

revoke all on function private.expedition_quote(jsonb, text) from public, anon, authenticated;

-- Checkout preview (anyone). The order itself recomputes the fee on the server.
create or replace function public.quote_expedition_shipping(p_items jsonb, p_zone_id text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  return private.expedition_quote(p_items, p_zone_id);
end;
$function$;

revoke all on function public.quote_expedition_shipping(jsonb, text) from public;
grant execute on function public.quote_expedition_shipping(jsonb, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Order creation
-- ---------------------------------------------------------------------------

-- Applies p_expedition to a freshly created storefront delivery order:
-- recipient, address, zone, courier, server-side fee and total; confirms it.
create or replace function private.apply_order_expedition(p_order_id text, p_expedition jsonb)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_order public.orders%rowtype;
  v_items jsonb;
  v_quote jsonb;
  v_option jsonb;
  v_courier text := lower(trim(coalesce(p_expedition->>'courier', '')));
  v_recipient_name text := nullif(trim(coalesce(p_expedition->>'recipientName', '')), '');
  v_recipient_phone text := regexp_replace(coalesce(p_expedition->>'recipientPhone', ''), '[^0-9+]', '', 'g');
  v_city text := nullif(trim(coalesce(p_expedition->>'city', '')), '');
  v_district text := nullif(trim(coalesce(p_expedition->>'district', '')), '');
  v_postal text := trim(coalesce(p_expedition->>'postalCode', ''));
  v_address text := nullif(trim(coalesce(p_expedition->>'address', '')), '');
  v_fee bigint;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002'; end if;

  if v_order.branch_id <> private.national_shipping_branch_id() then
    raise exception 'EXPEDITION_BRANCH_INVALID' using errcode = '22023';
  end if;
  if v_courier not in ('jne_reg', 'jnt_ez') then
    raise exception 'EXPEDITION_COURIER_REQUIRED' using errcode = '22023';
  end if;
  if v_recipient_name is null or length(v_recipient_name) > 120 then
    raise exception 'EXPEDITION_RECIPIENT_NAME_REQUIRED' using errcode = '22023';
  end if;
  if length(regexp_replace(v_recipient_phone, '\D', '', 'g')) < 8 then
    raise exception 'EXPEDITION_RECIPIENT_PHONE_REQUIRED' using errcode = '22023';
  end if;
  if v_city is null or v_district is null or v_address is null then
    raise exception 'EXPEDITION_ADDRESS_REQUIRED' using errcode = '22023';
  end if;
  if v_postal !~ '^\d{5}$' then
    raise exception 'EXPEDITION_POSTAL_CODE_INVALID' using errcode = '22023';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('productId', oi.product_id, 'quantity', oi.quantity)), '[]'::jsonb)
  into v_items
  from public.order_items oi where oi.order_id = v_order.id;

  v_quote := private.expedition_quote(v_items, p_expedition->>'zoneId');
  select value into v_option
  from jsonb_array_elements(v_quote->'options')
  where value->>'courier' = v_courier;
  if v_option is null then
    raise exception 'EXPEDITION_COURIER_UNAVAILABLE' using errcode = '22023';
  end if;
  v_fee := (v_option->>'feeIdr')::bigint;

  update public.orders
  set delivery_method = 'expedition',
      status = case when status = 'pending_verification' then 'confirmed' else status end,
      recipient_name = v_recipient_name,
      recipient_phone = v_recipient_phone,
      delivery_address = concat_ws(', ', v_address, v_district, v_city, v_quote->>'zoneName', v_postal),
      delivery_landmark = null,
      delivery_lat = null,
      delivery_lng = null,
      delivery_vehicle = null,
      delivery_distance_km = null,
      shipping_zone_id = v_quote->>'zoneId',
      shipping_courier = v_courier,
      shipping_city = v_city,
      shipping_district = v_district,
      shipping_postal_code = v_postal,
      shipping_weight_g = (v_quote->>'weightG')::integer,
      shipping_etd = v_option->>'etd',
      delivery_fee_idr = v_fee,
      total_idr = greatest(0, items_subtotal_idr - discount_idr + v_fee),
      updated_at = now()
  where id = v_order.id
  returning * into v_order;

  -- The QRIS amount remembered at creation used the provisional fee.
  if private.is_qris_order(v_order) and v_order.order_number is not null then
    update public.orders
    set qris_amount_shown = private.qris_amount_for(v_order.order_number, greatest(0, total_idr - paid_amount_idr))
    where id = v_order.id
    returning * into v_order;
  end if;

  perform private.write_business_activity(
    'order', v_order.id, v_order.branch_id, 'order_expedition_created',
    format('%s: kirim ekspedisi %s ke %s, %s kg, ongkir Rp%s.',
      v_order.order_number,
      case v_courier when 'jne_reg' then 'JNE REG' else 'J&T EZ' end,
      v_quote->>'zoneName', v_quote->>'chargeableKg', v_fee),
    jsonb_build_object('courier', v_courier, 'zoneId', v_quote->>'zoneId', 'feeIdr', v_fee)
  );

  return v_order;
end;
$function$;

revoke all on function private.apply_order_expedition(text, jsonb) from public, anon, authenticated;

-- Latest definition (20261109010000_delivery_distance_fee) + expedition branch.
CREATE OR REPLACE FUNCTION public.create_storefront_order(p_idempotency_key text, p_customer jsonb, p_branch_id text, p_fulfillment text, p_schedule_date date, p_schedule_time time without time zone, p_items jsonb, p_delivery_address text DEFAULT NULL::text, p_delivery_instructions text DEFAULT NULL::text, p_order_note text DEFAULT NULL::text, p_greeting_message text DEFAULT NULL::text, p_greeting_card_name text DEFAULT NULL::text, p_payment_method text DEFAULT 'transfer'::text, p_promo_code text DEFAULT NULL::text, p_delivery_details jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_account jsonb;
  v_result jsonb;
  v_order public.orders%rowtype;
  v_reward private.customer_review_rewards%rowtype;
  v_reward_discount bigint;
  v_is_dedup boolean;
  v_auto_promo jsonb;
  v_effective_promo_code text;
  v_expedition jsonb := case
    when jsonb_typeof(p_delivery_details) = 'object' and jsonb_typeof(p_delivery_details->'expedition') = 'object'
    then p_delivery_details->'expedition' else null end;
begin
  if not exists (
    select 1 from public.orders o
    where o.storefront_idempotency_key = trim(coalesce(p_idempotency_key, ''))
  ) then
    perform private.consume_public_checkout_budget();
  end if;

  if lower(trim(coalesce(p_payment_method, 'transfer'))) not in ('transfer', 'qris') then
    raise exception 'STOREFRONT_TRANSFER_ONLY' using errcode = '22023';
  end if;

  if v_expedition is not null then
    if p_fulfillment <> 'delivery' then
      raise exception 'EXPEDITION_REQUIRES_DELIVERY' using errcode = '22023';
    end if;
    if p_branch_id <> private.national_shipping_branch_id() then
      raise exception 'EXPEDITION_BRANCH_INVALID' using errcode = '22023';
    end if;
  end if;

  if lower(trim(coalesce(p_payment_method, 'transfer'))) = 'qris' then
    v_account := private.storefront_qris_account(p_branch_id);
    if v_account is null then
      raise exception 'STOREFRONT_QRIS_UNAVAILABLE' using errcode = '22023';
    end if;
  else
    v_account := private.default_storefront_payment_account(p_branch_id);
    if v_account is null then
      raise exception 'STOREFRONT_PAYMENT_ACCOUNT_UNAVAILABLE' using errcode = '22023';
    end if;
  end if;

  v_result := public.create_storefront_order_pre_cashflow(
    p_idempotency_key,p_customer,p_branch_id,p_fulfillment,p_schedule_date,p_schedule_time,
    p_items,p_delivery_address,p_delivery_instructions,p_order_note,p_greeting_message,
    p_greeting_card_name,'transfer',p_promo_code
  );
  v_is_dedup := coalesce((v_result->>'deduplicated')::boolean, false);

  select * into v_order from public.orders where id = v_result->>'orderId' for update;
  if not found then raise exception 'ORDER_NOT_FOUND' using errcode='P0002'; end if;

  if not v_is_dedup then
    if nullif(trim(coalesce(p_promo_code, '')), '') is null
       and v_order.promo_code is null
       and v_order.discount_idr > 0 then
      v_auto_promo := private.resolve_voucher_discount(
        p_customer,
        v_order.items_subtotal_idr,
        null
      );
      if coalesce((v_auto_promo->>'promoAccepted')::boolean, false)
         and coalesce((v_auto_promo->>'discountIdr')::bigint, 0) = v_order.discount_idr then
        v_effective_promo_code := nullif(
          upper(trim(coalesce(v_auto_promo->>'promoCode', ''))),
          ''
        );
      end if;
    end if;

    update public.orders
    set payment_method = 'transfer',
        payment_account_snapshot = v_account,
        promo_code = coalesce(v_order.promo_code, v_effective_promo_code),
        updated_at = now()
    where id = v_order.id
    returning * into v_order;

    select * into v_reward
    from private.customer_review_rewards r
    where r.customer_id = v_order.customer_id
      and r.status = 'available'
      and r.min_order_idr <= v_order.items_subtotal_idr
    order by r.issued_at, r.id
    limit 1
    for update;

    if found then
      v_reward_discount := private.review_reward_discount_idr(v_reward.percent_off, v_reward.amount_off_idr, v_order.items_subtotal_idr);
      if v_reward_discount > v_order.discount_idr then
        update public.orders
        set discount_idr = v_reward_discount,
            total_idr = greatest(0, items_subtotal_idr - v_reward_discount + delivery_fee_idr),
            promo_code = null,
            review_reward_id = v_reward.id,
            updated_at = now()
        where id = v_order.id
        returning * into v_order;

        update private.customer_review_rewards
        set status = 'redeemed', redeemed_order_id = v_order.id, redeemed_at = now()
        where id = v_reward.id and status = 'available';
      end if;
    end if;
  end if;

  if not v_is_dedup and v_order.fulfillment = 'delivery' then
    if v_expedition is not null then
      v_order := private.apply_order_expedition(v_order.id, v_expedition);
    else
      v_order := private.apply_order_delivery_details(v_order.id, p_delivery_details, p_delivery_details is not null);
      v_order := private.apply_order_delivery_fee(v_order.id, p_delivery_details);
    end if;
  end if;

  return private.order_idempotency_result(v_order, v_is_dedup);
end;
$function$;

-- ---------------------------------------------------------------------------
-- Status path: expedition orders skip florist steps.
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
-- Kemas & kirim (N3 core): resi, courier and real cost for expedition orders.
-- ---------------------------------------------------------------------------

alter table public.orders add column if not exists shipping_tracking_number text;
alter table public.orders drop constraint if exists orders_delivery_provider_check;
alter table public.orders add constraint orders_delivery_provider_check
  check (delivery_provider is null or delivery_provider in ('gojek', 'internal', 'expedition'));

-- Latest definition (20261109020000_delivery_shipment) + expedition costs.
create or replace function private.sync_delivery_courier_expense(
  p_order_id text,
  p_actor text,
  p_void_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_branch public.branches%rowtype;
  v_state private.operational_domain_state%rowtype;
  v_transactions jsonb;
  v_tx jsonb;
  v_next jsonb;
  v_id text;
  v_account text;
  v_amount bigint;
  v_month date;
  v_wanted boolean;
  v_reason text;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then return jsonb_build_object('recorded', false, 'reason', 'ORDER_NOT_FOUND'); end if;
  select * into v_branch from public.branches where id = v_order.branch_id;
  v_account := nullif(trim(coalesce(v_branch.courier_payment_account_id, '')), '');
  v_amount := coalesce(v_order.delivery_actual_cost_idr, 0);
  v_reason := coalesce(nullif(trim(coalesce(p_void_reason, '')), ''), 'Ongkos kurir berubah');

  v_wanted := p_void_reason is null
    and v_order.delivery_provider in ('gojek', 'expedition')
    and v_amount > 0
    and v_order.status not in ('cancelled', 'failed');

  select * into v_state from private.operational_domain_state where domain = 'finance' for update;
  if not found then
    return jsonb_build_object('recorded', false, 'reason', 'FINANCE_STATE_NOT_INITIALIZED');
  end if;
  v_transactions := coalesce(v_state.snapshot->'transactions', '[]'::jsonb);

  if v_order.delivery_cost_txn_id is not null then
    select value into v_tx from jsonb_array_elements(v_transactions)
    where value->>'id' = v_order.delivery_cost_txn_id limit 1;
  end if;

  if v_tx is not null and v_tx->>'status' = 'void' then v_tx := null; end if;

  if v_tx is null and not v_wanted then
    return jsonb_build_object('recorded', false, 'reason', case when v_order.delivery_provider in ('gojek', 'expedition') and v_amount > 0 then 'NOT_NEEDED' else 'NO_COST' end);
  end if;

  if v_wanted and (v_account is null or not private.finance_account_is_valid(v_account)) then
    if v_tx is null then
      return jsonb_build_object('recorded', false, 'reason', 'COURIER_PAYMENT_ACCOUNT_REQUIRED');
    end if;
    -- An old expense exists but the account is gone: keep it as it is.
    return jsonb_build_object('recorded', true, 'reason', 'ACCOUNT_UNCHANGED', 'transactionId', v_tx->>'id');
  end if;

  if v_tx is null then
    v_month := private.finance_period_month_from_text(clock_timestamp()::text);
    if v_month is not null and private.finance_period_is_closed(v_month) then
      raise exception 'FINANCE_PERIOD_CLOSED month=%', v_month using errcode = '55000';
    end if;
    v_id := 'txn_' || replace(gen_random_uuid()::text, '-', '');
    v_next := jsonb_build_object(
      'id', v_id, 'type', 'expense', 'category', 'other',
      'branch', v_order.branch_id, 'scope', 'branch',
      'accountId', v_account, 'amount', v_amount,
      'method', case when v_account = 'cash:main' then 'cash' else 'transfer' end,
      'status', 'verified',
      'name', case when v_order.delivery_provider = 'expedition'
        then 'Ongkos ekspedisi ' || case v_order.shipping_courier when 'jnt_ez' then 'J&T' else 'JNE' end || ' ' || v_order.order_number
        else 'Ongkos kurir Gojek ' || v_order.order_number end,
      'description', case when v_order.delivery_provider = 'expedition'
        then 'Ongkos kirim asli ekspedisi untuk pesanan ' || v_order.order_number || coalesce(' (resi ' || v_order.shipping_tracking_number || ')', '')
        else 'Ongkos kirim asli Gojek untuk pesanan ' || v_order.order_number end,
      'orderNumber', v_order.order_number,
      'source', 'delivery_courier', 'entryMode', 'automatic',
      'transactionDate', clock_timestamp(),
      'idempotencyKey', 'delivery-courier:' || v_order.id,
      'isSystemGenerated', true, 'actor', coalesce(p_actor, 'System'),
      'createdAt', clock_timestamp(), 'updatedAt', clock_timestamp()
    );
    v_transactions := jsonb_build_array(v_next) || v_transactions;
    update public.orders set delivery_cost_txn_id = v_id where id = v_order.id;
  elsif v_wanted then
    if (v_tx->>'amount')::bigint = v_amount and v_tx->>'accountId' = v_account then
      return jsonb_build_object('recorded', true, 'reason', 'UNCHANGED', 'transactionId', v_tx->>'id');
    end if;
    v_month := private.finance_transaction_period_month(v_tx);
    if v_month is not null and private.finance_period_is_closed(v_month) then
      raise exception 'FINANCE_PERIOD_CLOSED month=%', v_month using errcode = '55000';
    end if;
    v_id := v_tx->>'id';
    select coalesce(jsonb_agg(case when x->>'id' = v_id then
      x || jsonb_build_object(
        'amount', v_amount, 'accountId', v_account,
        'method', case when v_account = 'cash:main' then 'cash' else 'transfer' end,
        'revision', coalesce((x->>'revision')::integer, 1) + 1,
        'editHistory', coalesce(x->'editHistory', '[]'::jsonb) || jsonb_build_array(private.finance_tx_edit_record(x, coalesce(p_actor, 'System'), v_reason, 'edit')),
        'updatedAt', clock_timestamp(), 'updatedBy', coalesce(p_actor, 'System'))
      else x end), '[]'::jsonb)
    into v_transactions from jsonb_array_elements(v_transactions) x;
  else
    v_month := private.finance_transaction_period_month(v_tx);
    if v_month is not null and private.finance_period_is_closed(v_month) then
      raise exception 'FINANCE_PERIOD_CLOSED month=%', v_month using errcode = '55000';
    end if;
    v_id := v_tx->>'id';
    select coalesce(jsonb_agg(case when x->>'id' = v_id then
      x || jsonb_build_object(
        'status', 'void', 'voidedAt', clock_timestamp(), 'voidedBy', coalesce(p_actor, 'System'), 'voidReason', v_reason,
        'revision', coalesce((x->>'revision')::integer, 1) + 1,
        'editHistory', coalesce(x->'editHistory', '[]'::jsonb) || jsonb_build_array(private.finance_tx_edit_record(x, coalesce(p_actor, 'System'), v_reason, 'void')),
        'updatedAt', clock_timestamp(), 'updatedBy', coalesce(p_actor, 'System'))
      else x end), '[]'::jsonb)
    into v_transactions from jsonb_array_elements(v_transactions) x;
  end if;

  update private.operational_domain_state
  set revision = revision + 1,
      snapshot = jsonb_set(snapshot, '{transactions}', v_transactions, true),
      updated_by = (select auth.uid()), updated_at = now()
  where domain = 'finance';

  return jsonb_build_object('recorded', v_wanted, 'reason', case when v_wanted then 'RECORDED' else 'VOIDED' end, 'transactionId', v_id);
end;
$$;

-- Latest definition (20261110010000_delivery_courier) + provider 'expedition'.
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
     and not (v_order.delivery_method = 'expedition' and v_order.status = 'confirmed') then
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

-- Customer tracking page: courier, resi and estimate for expedition orders.
do $patch$
declare
  v_def text := pg_get_functiondef('public.get_order_public_status(text)'::regprocedure);
  v_anchor text := $a$'deliveryTrackingUrl',case when o.status = 'delivering' and o.delivery_provider = 'gojek' then o.delivery_tracking_url end,$a$;
begin
  if position(v_anchor in v_def) = 0 then
    raise exception 'get_order_public_status anchor not found';
  end if;
  -- "Hubungi Admin": the store WhatsApp, or else the order's branch phone
  -- (the store number is not set; the Owner filled in the branch numbers).
  if position($c$'contactWhatsapp',sp.whatsapp,$c$ in v_def) = 0 then
    raise exception 'get_order_public_status contact anchor not found';
  end if;
  v_def := replace(v_def, $c$'contactWhatsapp',sp.whatsapp,$c$,
    $c$'contactWhatsapp',coalesce(nullif(trim(sp.whatsapp),''),(select nullif(trim(b.phone),'') from public.branches b where b.id = o.branch_id)),$c$);
  v_def := replace(v_def, v_anchor, v_anchor || $b$
    'deliveryMethod',o.delivery_method,
    'shippingCourier',o.shipping_courier,
    'shippingEtd',o.shipping_etd,
    'shippingTrackingNumber',case when o.status in ('delivering','delivered') then o.shipping_tracking_number end,$b$);
  execute v_def;
end
$patch$;

commit;
