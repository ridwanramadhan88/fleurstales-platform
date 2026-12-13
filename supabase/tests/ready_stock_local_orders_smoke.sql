-- Ready-stock orders delivered or picked up locally (Christmas in Bandar
-- Lampung): flag derived from the items without bumping the revision,
-- Kedamaian only, no florist steps, local delivery sent straight from
-- "confirmed" once paid. Rolls back.
begin;

do $static$
begin
  if has_function_privilege('anon', 'private.order_is_ready_stock(text)', 'EXECUTE')
     or has_function_privilege('authenticated', 'private.order_is_ready_stock(text)', 'EXECUTE')
     or has_function_privilege('authenticated', 'private.order_items_refresh_ready_stock()', 'EXECUTE') then
    raise exception 'Ready-stock helpers must stay private';
  end if;
  if position('ready_stock' in pg_get_functiondef('public.save_order_operational_state_unchecked(text,integer,integer,jsonb,jsonb,jsonb)'::regprocedure)) = 0 then
    raise exception 'Status path does not know ready-stock orders';
  end if;
  if position('auto_confirm_ready_stock_storefront_order' in pg_get_functiondef('public.create_storefront_order(text,jsonb,text,text,date,time,jsonb,text,text,text,text,text,text,text,jsonb)'::regprocedure)) = 0 then
    raise exception 'Website ready-stock orders are not confirmed automatically';
  end if;
  if position('readyStock' in pg_get_functiondef('public.get_order_public_status(text)'::regprocedure)) = 0 then
    raise exception 'Tracking page does not know ready-stock orders';
  end if;
end
$static$;

insert into auth.users(instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change, email_change_token_new)
values ('00000000-0000-0000-0000-000000000000', 'e3000000-0000-4000-8000-0000000000a1', 'authenticated', 'authenticated', 'rs-owner@fleurstales.test', '', now(), '{}', '{}', now(), now(), '', '', '', '');
insert into public.staff_access_profiles(user_id, employee_id, display_name, role, is_active, username, email)
values ('e3000000-0000-4000-8000-0000000000a1', 'rs-owner', 'RS Owner', 'owner', true, 'rs-owner', 'rs-owner@fleurstales.test');

-- The shipment step books Gojek costs to the branch's courier account.
update public.branches set courier_payment_account_id = null where id = 'Kedamaian';

insert into public.products (id, product_code, material, name, is_active, ships_nationwide) values
  ('rs-xmas', 'RS-X', 'artificial', 'RS Xmas', true, true),
  ('rs-fresh', 'RS-F', 'fresh', 'RS Mawar', true, false);

set local session_replication_role = replica;
insert into public.orders(id, order_number, revision, customer_name_snapshot, source, fulfillment, status, branch_id,
  total_idr, items_subtotal_idr, discount_idr, delivery_fee_idr, payment_status, paid_amount_idr, payment_method,
  florist_schedule_override, finance_verified, edit_unlocked, created_at, updated_at, public_tracking_id)
values
  ('ord-rs-1', 'SMK-RS-1', 1, 'RS Satu', 'whatsapp', 'delivery', 'confirmed', 'Kedamaian',
   200000, 200000, 0, 0, 'unpaid', 0, 'transfer', false, false, false, now(), now(), gen_random_uuid()),
  ('ord-rs-2', 'SMK-RS-2', 1, 'RS Dua', 'whatsapp', 'pickup', 'confirmed', 'Kedamaian',
   200000, 200000, 0, 0, 'unpaid', 0, 'transfer', false, false, false, now(), now(), gen_random_uuid()),
  ('ord-rs-3', 'SMK-RS-3', 1, 'RS Tiga', 'whatsapp', 'pickup', 'confirmed', 'Pahoman',
   200000, 200000, 0, 0, 'unpaid', 0, 'transfer', false, false, false, now(), now(), gen_random_uuid()),
  ('ord-rs-4', 'SMK-RS-4', 1, 'RS Empat', 'whatsapp', 'pickup', 'confirmed', 'Kedamaian',
   100000, 100000, 0, 0, 'paid', 100000, 'transfer', false, false, false, now(), now(), gen_random_uuid());
insert into public.orders(id, order_number, revision, customer_name_snapshot, source, fulfillment, status, branch_id,
  total_idr, items_subtotal_idr, discount_idr, delivery_fee_idr, payment_status, paid_amount_idr, payment_method,
  florist_schedule_override, finance_verified, edit_unlocked, created_at, updated_at, public_tracking_id, delivery_method)
values ('ord-rs-5', 'SMK-RS-5', 1, 'RS Lima', 'customer_app', 'delivery', 'confirmed', 'Kedamaian',
   117000, 100000, 0, 17000, 'paid', 117000, 'transfer', false, false, false, now(), now(), gen_random_uuid(), 'expedition');
set local session_replication_role = origin;

do $items$
declare
  v_order public.orders%rowtype;
begin
  insert into public.order_items(id, order_id, product_id, product_name_snapshot, quantity, unit_price_idr)
  values ('oi-rs-1', 'ord-rs-1', 'rs-xmas', 'RS Xmas', 2, 100000),
         ('oi-rs-2', 'ord-rs-2', 'rs-xmas', 'RS Xmas', 1, 100000),
         ('oi-rs-5', 'ord-rs-4', 'rs-xmas', 'RS Xmas', 1, 100000),
         ('oi-rs-6', 'ord-rs-5', 'rs-xmas', 'RS Xmas', 1, 100000);

  select * into v_order from public.orders where id = 'ord-rs-1';
  if not v_order.ready_stock then raise exception 'Ready-stock order not flagged'; end if;
  if v_order.revision <> 1 then raise exception 'Refreshing the flag bumped the revision: %', v_order.revision; end if;

  -- A fresh item makes the order a florist order again.
  insert into public.order_items(id, order_id, product_id, product_name_snapshot, quantity, unit_price_idr)
  values ('oi-rs-3', 'ord-rs-2', 'rs-fresh', 'RS Mawar', 1, 100000);
  if (select ready_stock from public.orders where id = 'ord-rs-2') then raise exception 'Mixed order flagged as ready stock'; end if;
  delete from public.order_items where id = 'oi-rs-3';
  if not (select ready_stock from public.orders where id = 'ord-rs-2') then raise exception 'Flag not restored'; end if;

  -- Ready-stock products only at Kedamaian.
  begin
    insert into public.order_items(id, order_id, product_id, product_name_snapshot, quantity, unit_price_idr)
    values ('oi-rs-4', 'ord-rs-3', 'rs-xmas', 'RS Xmas', 1, 100000);
    raise exception 'Ready-stock product accepted at Pahoman';
  exception when invalid_parameter_value then
    if sqlerrm <> 'READY_STOCK_BRANCH_ONLY' then raise; end if;
  end;
  begin
    update public.orders set branch_id = 'Pahoman' where id = 'ord-rs-1';
    raise exception 'Ready-stock order moved to Pahoman';
  exception when invalid_parameter_value then
    if sqlerrm <> 'READY_STOCK_BRANCH_ONLY' then raise; end if;
  end;

  -- Other edits still bump the revision.
  update public.orders set customer_name_snapshot = 'RS Dua Baru' where id = 'ord-rs-2';
  if (select revision from public.orders where id = 'ord-rs-2') <> 2 then raise exception 'Normal edit did not bump the revision'; end if;

  -- An unpaid local ready-stock delivery does not leave.
  begin
    update public.orders set status = 'delivering' where id = 'ord-rs-1';
    raise exception 'Unpaid ready-stock delivery left';
  exception when invalid_parameter_value then
    if sqlerrm <> 'READY_STOCK_PAYMENT_REQUIRED_BEFORE_DELIVERY' then raise; end if;
  end;

  set local session_replication_role = replica;
  update public.orders set payment_status = 'paid', paid_amount_idr = total_idr where id in ('ord-rs-1', 'ord-rs-2');
  set local session_replication_role = origin;
end
$items$;

select set_config('request.jwt.claims', '{"sub":"e3000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;
do $owner$
declare
  v_order public.orders%rowtype;
  v_result jsonb;
begin
  -- Local delivery is recorded straight from "confirmed" (no florist, no ready).
  select * into v_order from public.orders where id = 'ord-rs-1';
  v_result := public.save_order_shipment_guarded(v_order.id, v_order.revision, '{"provider":"internal","courierName":"Budi"}');
  if (select delivery_provider from public.orders where id = 'ord-rs-1') <> 'internal' then
    raise exception 'Shipment not saved on a confirmed ready-stock order: %', v_result;
  end if;
end
$owner$;
reset role;

do $path$
declare
  v_message text;
begin
  -- The florist steps are not part of the ready-stock path.
  select set_config('request.jwt.claims', '{"sub":"e3000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true) into v_message;
  begin
    perform public.save_order_operational_state_unchecked('ord-rs-2', (select revision from public.orders where id = 'ord-rs-2'),
      (select revision + 1 from public.orders where id = 'ord-rs-2'), '{"status":"processing"}'::jsonb, '[]'::jsonb, '[]'::jsonb);
    raise exception 'Ready-stock pickup went to processing';
  exception when invalid_parameter_value then
    get stacked diagnostics v_message = message_text;
    if v_message <> 'ORDER_STATUS_SEQUENCE_REQUIRED' then raise exception 'Unexpected error: %', v_message; end if;
  end;
end
$path$;

-- The whole save path (outer and inner checks) accepts the short paths:
-- the Admin's "Kirim" / "Sudah diambil" on a paid order.
do $save$
declare
  v_order public.orders%rowtype;
  v_next text;
  v_case record;
begin
  perform set_config('request.jwt.claims', '{"sub":"e3000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
  for v_case in select * from (values ('ord-rs-4', 'picked_up'), ('ord-rs-5', 'delivering'), ('ord-rs-1', 'delivering')) as t(order_id, next_status) loop
    select * into v_order from public.orders where id = v_case.order_id;
    perform public.save_order_operational_state_unchecked(
      v_order.id, v_order.revision, v_order.revision + 1,
      jsonb_build_object('status', v_case.next_status),
      coalesce((select jsonb_agg(to_jsonb(oi)) from public.order_items oi where oi.order_id = v_order.id), '[]'::jsonb),
      coalesce((select jsonb_agg(to_jsonb(ope)) from public.order_payment_events ope where ope.order_id = v_order.id), '[]'::jsonb));
    select status into v_next from public.orders where id = v_order.id;
    if v_next <> v_case.next_status then
      raise exception '% did not move to %: %', v_case.order_id, v_case.next_status, v_next;
    end if;
  end loop;
end
$save$;

rollback;
