-- N1: products that ship nationwide, chargeable weight and ready stock.
-- Stock is taken by order items, returned once when the order is cancelled,
-- never set through the catalog snapshot. Rolls back.
begin;

do $static$
begin
  if has_function_privilege('anon', 'public.set_product_stock(text,integer)', 'EXECUTE')
     or has_function_privilege('anon', 'public.save_product_national_shipping(text,boolean,integer)', 'EXECUTE') then
    raise exception 'Anonymous visitors must not write stock or shipping settings';
  end if;
  if has_function_privilege('authenticated', 'private.take_product_stock(text,integer)', 'EXECUTE') then
    raise exception 'take_product_stock must stay private';
  end if;
end
$static$;

insert into auth.users(instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change, email_change_token_new)
values
  ('00000000-0000-0000-0000-000000000000', 'e1000000-0000-4000-8000-0000000000a1', 'authenticated', 'authenticated', 'ns-manager@fleurstales.test', '', now(), '{}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'e1000000-0000-4000-8000-0000000000a2', 'authenticated', 'authenticated', 'ns-florist@fleurstales.test', '', now(), '{}', '{}', now(), now(), '', '', '', '');
insert into public.staff_access_profiles(user_id, employee_id, display_name, role, is_active, username, email, branch_id) values
  ('e1000000-0000-4000-8000-0000000000a1', 'emp-ns-manager', 'NS Manajer', 'manager', true, 'ns-manager', 'ns-manager@fleurstales.test', null),
  ('e1000000-0000-4000-8000-0000000000a2', 'emp-ns-florist', 'NS Florist', 'florist', true, 'ns-florist', 'ns-florist@fleurstales.test', 'Kedamaian');

insert into public.products (id, product_code, material, name, is_active) values
  ('ns-hampers', 'NS-H', 'artificial', 'NS Hampers', true),
  ('ns-fresh', 'NS-F', 'fresh', 'NS Mawar', true);

do $defaults$
declare
  v_row public.products%rowtype;
begin
  select * into v_row from public.products where id = 'ns-hampers';
  if v_row.ships_nationwide or v_row.shipping_weight_g <> 1000 or v_row.stock_qty is not null then
    raise exception 'Defaults are wrong: % % %', v_row.ships_nationwide, v_row.shipping_weight_g, v_row.stock_qty;
  end if;
end
$defaults$;

-- Manager (catalog editor) sets shipping and stock.
select set_config('request.jwt.claims', '{"sub":"e1000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;
do $manager$
declare
  v jsonb;
begin
  v := public.save_product_national_shipping('ns-hampers', true, 1000);
  if (v->>'shipsNationwide')::boolean is not true then
    raise exception 'Shipping flag not saved: %', v;
  end if;
  v := public.set_product_stock('ns-hampers', 3);
  if (v->>'stockQty')::integer <> 3 then
    raise exception 'Stock not saved: %', v;
  end if;
  begin
    perform public.save_product_national_shipping('ns-fresh', true, 1000);
    raise exception 'Fresh product was allowed to ship nationwide';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.set_product_stock('ns-hampers', -1);
    raise exception 'Negative stock accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.save_product_national_shipping('ns-hampers', true, 0);
    raise exception 'Zero weight accepted';
  exception when invalid_parameter_value then null;
  end;
end
$manager$;
reset role;

-- Florist cannot edit the catalog.
select set_config('request.jwt.claims', '{"sub":"e1000000-0000-4000-8000-0000000000a2","role":"authenticated"}', true);
set local role authenticated;
do $florist$
begin
  begin
    perform public.set_product_stock('ns-hampers', 99);
    raise exception 'Florist set stock';
  exception when insufficient_privilege then null;
  end;
end
$florist$;
reset role;

-- Switching a product to fresh clears the nationwide flag.
update public.products set material = 'fresh' where id = 'ns-hampers';
do $fresh$
begin
  if (select ships_nationwide from public.products where id = 'ns-hampers') then
    raise exception 'Fresh product kept ships_nationwide';
  end if;
end
$fresh$;
update public.products set material = 'artificial', ships_nationwide = true where id = 'ns-hampers';

-- Orders take stock; cancel gives it back exactly once.
set local session_replication_role = replica;
insert into public.orders(id, order_number, revision, customer_name_snapshot, source, fulfillment, status, branch_id,
  total_idr, items_subtotal_idr, discount_idr, delivery_fee_idr, payment_status, paid_amount_idr, payment_method,
  florist_schedule_override, finance_verified, edit_unlocked, created_at, updated_at, public_tracking_id)
values
  ('ord-ns-1', 'SMK-NS-1', 1, 'NS Satu', 'whatsapp', 'pickup', 'confirmed', 'Kedamaian',
   200000, 200000, 0, 0, 'unpaid', 0, 'transfer', false, false, false, now(), now(), gen_random_uuid()),
  ('ord-ns-2', 'SMK-NS-2', 1, 'NS Dua', 'whatsapp', 'pickup', 'confirmed', 'Kedamaian',
   200000, 200000, 0, 0, 'unpaid', 0, 'transfer', false, false, false, now(), now(), gen_random_uuid());
set local session_replication_role = origin;

insert into public.order_items(id, order_id, product_id, product_name_snapshot, quantity, unit_price_idr)
values ('oi-ns-1', 'ord-ns-1', 'ns-hampers', 'NS Hampers', 2, 100000);

do $take$
begin
  if (select stock_qty from public.products where id = 'ns-hampers') <> 1 then
    raise exception 'Stock not taken by the order item';
  end if;
  begin
    insert into public.order_items(id, order_id, product_id, product_name_snapshot, quantity, unit_price_idr)
    values ('oi-ns-2', 'ord-ns-2', 'ns-hampers', 'NS Hampers', 2, 100000);
    raise exception 'Order was accepted beyond stock';
  exception when raise_exception then
    if sqlerrm not like 'PRODUCT_OUT_OF_STOCK:%' then raise; end if;
  end;
  -- Unlimited products are never limited.
  insert into public.order_items(id, order_id, product_id, product_name_snapshot, quantity, unit_price_idr)
  values ('oi-ns-3', 'ord-ns-2', 'ns-fresh', 'NS Mawar', 50, 1000);
  if (select stock_qty from public.products where id = 'ns-fresh') is not null then
    raise exception 'Unlimited product got a stock';
  end if;
end
$take$;

-- Editing the quantity moves only the difference.
update public.order_items set quantity = 3 where id = 'oi-ns-1';
do $edit$
begin
  if (select stock_qty from public.products where id = 'ns-hampers') <> 0 then
    raise exception 'Quantity edit did not move the difference';
  end if;
end
$edit$;

update public.orders set status = 'cancelled' where id = 'ord-ns-1';
update public.order_items set quantity = 1 where id = 'oi-ns-1';
do $released$
begin
  if (select stock_qty from public.products where id = 'ns-hampers') <> 3 then
    raise exception 'Cancelled order did not return its stock exactly once: %',
      (select stock_qty from public.products where id = 'ns-hampers');
  end if;
  if (select stock_released_at from public.orders where id = 'ord-ns-1') is null then
    raise exception 'Released order is not marked';
  end if;
end
$released$;

-- Public storefront can read the new columns.
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
do $public$
begin
  if not exists (select 1 from public.products where id = 'ns-hampers' and ships_nationwide and stock_qty = 3 and shipping_weight_g = 1000) then
    raise exception 'Storefront cannot read national shipping fields';
  end if;
end
$public$;
reset role;

rollback;
