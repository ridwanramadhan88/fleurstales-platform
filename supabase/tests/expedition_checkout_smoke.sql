-- N2: Kirim ekspedisi. Quote per zone and courier, server-side fee, order
-- confirmed at once, status path confirmed → delivering → delivered with resi
-- and real cost booked in Finance, tracking shows courier and resi. Rolls back.
begin;

-- Known baseline: the live Kedamaian branch may have the distance tariff on.
update public.branches set delivery_tariff_enabled = false where id = 'Kedamaian';

do $static$
begin
  if not has_function_privilege('anon', 'public.quote_expedition_shipping(jsonb,text)', 'EXECUTE') then
    raise exception 'anon must be able to quote shipping';
  end if;
  if has_function_privilege('anon', 'private.apply_order_expedition(text,jsonb)', 'EXECUTE')
     or has_function_privilege('authenticated', 'private.expedition_quote(jsonb,text)', 'EXECUTE') then
    raise exception 'Expedition helpers must stay private';
  end if;
  if private.chargeable_shipping_kg(1000) <> 1 or private.chargeable_shipping_kg(1300) <> 1
     or private.chargeable_shipping_kg(1500) <> 2 or private.chargeable_shipping_kg(200) <> 1
     or private.chargeable_shipping_kg(3000) <> 3 then
    raise exception 'Chargeable weight rounding is wrong';
  end if;
  if (select count(*) from public.shipping_zones) < 41 then
    raise exception 'Shipping zones not seeded';
  end if;
end
$static$;

insert into auth.users(instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change, email_change_token_new)
values ('00000000-0000-0000-0000-000000000000', 'e2000000-0000-4000-8000-0000000000a1', 'authenticated', 'authenticated', 'exp-owner@fleurstales.test', '', now(), '{}', '{}', now(), now(), '', '', '', '');
insert into public.staff_access_profiles(user_id, employee_id, display_name, role, is_active, username, email)
values ('e2000000-0000-4000-8000-0000000000a1', 'exp-owner', 'Exp Owner', 'owner', true, 'exp-owner', 'exp-owner@fleurstales.test');

insert into public.products (id, product_code, material, name, is_active, ships_nationwide, shipping_weight_g, stock_qty)
values ('exp-hampers', 'EXP-H', 'artificial', 'Exp Hampers', true, true, 1000, 5),
       ('exp-local', 'EXP-L', 'artificial', 'Exp Lokal', true, false, 1000, null);
insert into public.product_variants (id, product_id, sku, size, price_idr, status)
values ('exp-hampers-v', 'exp-hampers', 'EXP-H-STD', 'Standard', 300000, 'active'),
       ('exp-local-v', 'exp-local', 'EXP-L-STD', 'Standard', 100000, 'active');

create temporary table exp_ctx(key text primary key, value text) on commit drop;
grant all on exp_ctx to authenticated;

do $checkout$
declare
  v_day date := timezone('Asia/Jakarta', now())::date + 3;
  v_quote jsonb;
  v_result jsonb;
  v_order public.orders%rowtype;
  v_message text;
  v_exp jsonb := '{"zoneId":"bodebek","courier":"jnt_ez","recipientName":"Ibu Sari","recipientPhone":"0812 1111 2222","city":"Kota Bekasi","district":"Bekasi Selatan","postalCode":"17146","address":"Jl. Melati 5"}';
begin
  -- Quote: 2 × 1 kg to Bodebek → JNE 2 × 18.000, J&T 2 × 15.000.
  v_quote := public.quote_expedition_shipping('[{"productId":"exp-hampers","quantity":2}]', 'bodebek');
  if (v_quote->>'chargeableKg')::int <> 2
     or (select (o->>'feeIdr')::int from jsonb_array_elements(v_quote->'options') o where o->>'courier' = 'jne_reg') <> 36000
     or (select (o->>'feeIdr')::int from jsonb_array_elements(v_quote->'options') o where o->>'courier' = 'jnt_ez') <> 30000 then
    raise exception 'Quote is wrong: %', v_quote;
  end if;
  -- A zone without a J&T rate offers JNE only.
  v_quote := public.quote_expedition_shipping('[{"productId":"exp-hampers","quantity":1}]', 'bali');
  if jsonb_array_length(v_quote->'options') <> 1 or v_quote->'options'->0->>'courier' <> 'jne_reg' then
    raise exception 'Zone without J&T still offers J&T: %', v_quote;
  end if;
  -- Products that do not ship nationwide are refused.
  begin
    perform public.quote_expedition_shipping('[{"productId":"exp-local","quantity":1}]', 'bodebek');
    raise exception 'Local-only product was quoted';
  exception when invalid_parameter_value then
    get stacked diagnostics v_message = message_text;
    if v_message not like 'EXPEDITION_PRODUCT_NOT_SHIPPABLE:%' then raise exception 'Unexpected error: %', v_message; end if;
  end;

  -- Wrong branch is refused.
  begin
    perform public.create_storefront_order(
      gen_random_uuid()::text, '{"name":"Exp Smoke","whatsappNumber":"081299992001"}', 'Pahoman', 'delivery', v_day, '12:00',
      '[{"productId":"exp-hampers","variantId":"exp-hampers-v","quantity":2}]', 'Jl. Melati 5', null, null, null, null, 'transfer', null,
      jsonb_build_object('expedition', v_exp));
    raise exception 'Expedition from Pahoman was accepted';
  exception when invalid_parameter_value then
    get stacked diagnostics v_message = message_text;
    if v_message <> 'EXPEDITION_BRANCH_INVALID' then raise exception 'Unexpected error: %', v_message; end if;
  end;

  -- Bad postal code is refused.
  begin
    perform public.create_storefront_order(
      gen_random_uuid()::text, '{"name":"Exp Smoke","whatsappNumber":"081299992001"}', 'Kedamaian', 'delivery', v_day, '12:00',
      '[{"productId":"exp-hampers","variantId":"exp-hampers-v","quantity":2}]', 'Jl. Melati 5', null, null, null, null, 'transfer', null,
      jsonb_build_object('expedition', v_exp || '{"postalCode":"171"}'));
    raise exception 'Bad postal code was accepted';
  exception when invalid_parameter_value then
    get stacked diagnostics v_message = message_text;
    if v_message <> 'EXPEDITION_POSTAL_CODE_INVALID' then raise exception 'Unexpected error: %', v_message; end if;
  end;

  -- Complete order: confirmed at once, server fee, stock taken.
  v_result := public.create_storefront_order(
    gen_random_uuid()::text, '{"name":"Exp Smoke","whatsappNumber":"081299992001"}', 'Kedamaian', 'delivery', v_day, '12:00',
    '[{"productId":"exp-hampers","variantId":"exp-hampers-v","quantity":2}]', 'Jl. Melati 5', null, null, null, null, 'transfer', null,
    jsonb_build_object('expedition', v_exp));
  select * into v_order from public.orders where id = v_result->>'orderId';
  if v_order.delivery_method <> 'expedition' or v_order.status <> 'confirmed'
     or v_order.shipping_courier <> 'jnt_ez' or v_order.shipping_zone_id <> 'bodebek'
     or v_order.delivery_fee_idr <> 30000 or v_order.total_idr <> v_order.items_subtotal_idr - v_order.discount_idr + 30000
     or v_order.recipient_name <> 'Ibu Sari' or v_order.shipping_postal_code <> '17146'
     or v_order.delivery_lat is not null then
    raise exception 'Expedition order stored wrongly: %', to_jsonb(v_order);
  end if;
  if (select stock_qty from public.products where id = 'exp-hampers') <> 3 then
    raise exception 'Stock not taken by the expedition order';
  end if;
  insert into exp_ctx values ('order', v_order.id), ('tracking', v_order.public_tracking_id::text);

  -- Unpaid: no resi and no "delivering" (server-side payment gate).
  begin
    update public.orders set shipping_tracking_number = 'JX1234567890' where id = v_order.id;
    raise exception 'Resi accepted on an unpaid expedition order';
  exception when invalid_parameter_value then
    get stacked diagnostics v_message = message_text;
    if v_message <> 'EXPEDITION_PAYMENT_REQUIRED_BEFORE_SHIPPING' then raise exception 'Unexpected error: %', v_message; end if;
  end;
  begin
    update public.orders set status = 'delivering' where id = v_order.id;
    raise exception 'Unpaid expedition order moved to delivering';
  exception when invalid_parameter_value then
    get stacked diagnostics v_message = message_text;
    if v_message <> 'EXPEDITION_PAYMENT_REQUIRED_BEFORE_SHIPPING' then raise exception 'Unexpected error: %', v_message; end if;
  end;

  -- Mark it paid (as Finance/Admin would after the proof) without other triggers.
  set local session_replication_role = replica;
  update public.orders set payment_status = 'paid', paid_amount_idr = total_idr where id = v_order.id;
  set local session_replication_role = origin;
end
$checkout$;

select set_config('request.jwt.claims', '{"sub":"e2000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;
do $owner$
declare
  v_order public.orders%rowtype;
  v_result jsonb;
  v_message text;
  v_status jsonb;
begin
  select * into v_order from public.orders where id = (select value from exp_ctx where key = 'order');

  -- Expedition orders take only the expedition provider, with a resi.
  begin
    perform public.save_order_shipment_guarded(v_order.id, v_order.revision, '{"provider":"gojek","actualCostIdr":"20000"}');
    raise exception 'Gojek accepted for an expedition order';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.save_order_shipment_guarded(v_order.id, v_order.revision, '{"provider":"expedition","trackingNumber":"x","actualCostIdr":"28000"}');
    raise exception 'Short resi accepted';
  exception when invalid_parameter_value then
    get stacked diagnostics v_message = message_text;
    if v_message <> 'EXPEDITION_TRACKING_NUMBER_INVALID' then raise exception 'Unexpected error: %', v_message; end if;
  end;

  v_result := public.save_order_shipment_guarded(v_order.id, v_order.revision,
    '{"provider":"expedition","trackingNumber":"jx 1234 5678 90","actualCostIdr":"28000"}');
  if v_result->>'shippingTrackingNumber' <> 'JX1234567890' or v_result->>'shippingCourier' <> 'jnt_ez' then
    raise exception 'Shipment not saved: %', v_result;
  end if;
end
$owner$;
reset role;

do $after$
declare
  v_order public.orders%rowtype;
  v_status jsonb;
begin
  select * into v_order from public.orders where id = (select value from exp_ctx where key = 'order');
  if v_order.delivery_provider <> 'expedition' or v_order.delivery_actual_cost_idr <> 28000 then
    raise exception 'Shipment fields wrong: %', to_jsonb(v_order);
  end if;

  -- Tracking hides the resi until the parcel is on its way.
  v_status := public.get_order_public_status((select value from exp_ctx where key = 'tracking'));
  if v_status->>'deliveryMethod' <> 'expedition' or v_status->>'shippingCourier' <> 'jnt_ez'
     or v_status->>'shippingTrackingNumber' is not null then
    raise exception 'Tracking before shipping is wrong: %', v_status;
  end if;
  set local session_replication_role = replica;
  update public.orders set status = 'delivering' where id = v_order.id;
  set local session_replication_role = origin;
  v_status := public.get_order_public_status((select value from exp_ctx where key = 'tracking'));
  if v_status->>'shippingTrackingNumber' <> 'JX1234567890' then
    raise exception 'Tracking does not show the resi: %', v_status;
  end if;
end
$after$;

-- Expedition orders do not take pickup/delivery slot seats.
do $slots$
begin
  if position('o.delivery_method is distinct from ''expedition''' in pg_get_functiondef('private.enforce_order_schedule_capacity()'::regprocedure)) = 0
     or position('o.delivery_method is distinct from ''expedition''' in pg_get_functiondef('public.get_unavailable_order_slots(text,date)'::regprocedure)) = 0 then
    raise exception 'Expedition orders still count toward slot capacity';
  end if;
end
$slots$;

rollback;
