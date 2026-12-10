-- N1 (10 Des 2026): Christmas catalog shipped across Indonesia.
-- * products.ships_nationwide  — may be sent by expedition (JNE/J&T). Never for
--   fresh flowers: switching a product to 'fresh' clears the flag.
-- * products.shipping_weight_g — chargeable weight per unit (default 1 kg, Owner
--   decision: every Christmas product counts as 1 kg).
-- * products.stock_qty         — ready stock; NULL = unlimited. Taken when an
--   order item is created, returned when the order is cancelled or fails.
-- Shipping fields and stock are written by their own RPCs, never by the catalog
-- snapshot, so a stale OS tab cannot overwrite stock taken by new orders.

begin;

alter table public.products
  add column if not exists ships_nationwide boolean not null default false,
  add column if not exists shipping_weight_g integer not null default 1000,
  add column if not exists stock_qty integer;

alter table public.products drop constraint if exists products_shipping_weight_g_check;
alter table public.products add constraint products_shipping_weight_g_check
  check (shipping_weight_g between 1 and 50000);
alter table public.products drop constraint if exists products_stock_qty_check;
alter table public.products add constraint products_stock_qty_check
  check (stock_qty is null or stock_qty >= 0);

alter table public.orders
  add column if not exists stock_released_at timestamptz;

-- Fresh flowers never ship nationwide.
create or replace function private.products_fresh_never_ships_nationwide()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if new.material = 'fresh' then
    new.ships_nationwide := false;
  end if;
  return new;
end;
$function$;

drop trigger if exists products_fresh_never_ships_nationwide on public.products;
create trigger products_fresh_never_ships_nationwide
  before insert or update of material, ships_nationwide on public.products
  for each row execute function private.products_fresh_never_ships_nationwide();

-- ---------------------------------------------------------------------------
-- Stock movements
-- ---------------------------------------------------------------------------

-- Take p_quantity from a product with limited stock. Products without a stock
-- (NULL) are unlimited. Raises PRODUCT_OUT_OF_STOCK when not enough is left.
create or replace function private.take_product_stock(p_product_id text, p_quantity integer)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_stock integer;
  v_name text;
begin
  if p_product_id is null or coalesce(p_quantity, 0) = 0 then
    return;
  end if;

  select stock_qty, name into v_stock, v_name
  from public.products
  where id = p_product_id
  for update;

  if not found or v_stock is null then
    return;
  end if;

  if p_quantity > 0 and v_stock < p_quantity then
    raise exception 'PRODUCT_OUT_OF_STOCK:%', v_name
      using errcode = 'P0001',
            detail = format('product=%s available=%s requested=%s', p_product_id, v_stock, p_quantity);
  end if;

  update public.products
  set stock_qty = greatest(0, v_stock - p_quantity),
      updated_at = now()
  where id = p_product_id;
end;
$function$;

revoke all on function private.take_product_stock(text, integer) from public, anon, authenticated;

-- Order items move stock while their order is live. Once an order released its
-- stock (cancelled/failed), later item edits do not move stock again.
create or replace function private.order_items_move_stock()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_order_id text := coalesce(new.order_id, old.order_id);
  v_live boolean;
begin
  select o.stock_released_at is null and o.status not in ('cancelled', 'failed')
  into v_live
  from public.orders o
  where o.id = v_order_id;

  if not coalesce(v_live, false) then
    return null;
  end if;

  if tg_op = 'INSERT' then
    perform private.take_product_stock(new.product_id, new.quantity);
  elsif tg_op = 'DELETE' then
    perform private.take_product_stock(old.product_id, -old.quantity);
  elsif new.product_id is distinct from old.product_id then
    perform private.take_product_stock(old.product_id, -old.quantity);
    perform private.take_product_stock(new.product_id, new.quantity);
  elsif new.quantity <> old.quantity then
    perform private.take_product_stock(new.product_id, new.quantity - old.quantity);
  end if;
  return null;
end;
$function$;

revoke all on function private.order_items_move_stock() from public, anon, authenticated;

drop trigger if exists order_items_move_stock on public.order_items;
create trigger order_items_move_stock
  after insert or delete or update of product_id, quantity on public.order_items
  for each row execute function private.order_items_move_stock();

-- Cancelled or failed orders give their stock back, once.
create or replace function private.orders_release_stock()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_item record;
begin
  if new.status in ('cancelled', 'failed')
     and old.status not in ('cancelled', 'failed')
     and new.stock_released_at is null then
    for v_item in
      select oi.product_id, sum(oi.quantity)::integer as quantity
      from public.order_items oi
      where oi.order_id = new.id and oi.product_id is not null
      group by oi.product_id
    loop
      perform private.take_product_stock(v_item.product_id, -v_item.quantity);
    end loop;
    new.stock_released_at := now();
  end if;
  return new;
end;
$function$;

revoke all on function private.orders_release_stock() from public, anon, authenticated;

drop trigger if exists orders_release_stock on public.orders;
create trigger orders_release_stock
  before update of status on public.orders
  for each row execute function private.orders_release_stock();

-- ---------------------------------------------------------------------------
-- OS writers (catalog editors: Owner, Admin, Manager)
-- ---------------------------------------------------------------------------

create or replace function public.save_product_national_shipping(
  p_product_id text,
  p_ships_nationwide boolean,
  p_shipping_weight_g integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_product public.products%rowtype;
begin
  if (select auth.uid()) is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;
  if not private.has_section_access('catalog', 'edit') then
    raise exception 'CATALOG_EDIT_NOT_AUTHORIZED' using errcode = '42501';
  end if;
  if p_ships_nationwide is null then
    raise exception 'SHIPS_NATIONWIDE_REQUIRED' using errcode = '22023';
  end if;
  if p_shipping_weight_g is null or p_shipping_weight_g < 1 or p_shipping_weight_g > 50000 then
    raise exception 'SHIPPING_WEIGHT_INVALID' using errcode = '22023';
  end if;

  select * into v_product from public.products where id = p_product_id for update;
  if not found then
    raise exception 'PRODUCT_NOT_FOUND' using errcode = 'P0002';
  end if;
  if p_ships_nationwide and v_product.material = 'fresh' then
    raise exception 'FRESH_PRODUCT_CANNOT_SHIP_NATIONWIDE' using errcode = '22023';
  end if;

  if v_product.ships_nationwide is distinct from p_ships_nationwide
     or v_product.shipping_weight_g is distinct from p_shipping_weight_g then
    update public.products
    set ships_nationwide = p_ships_nationwide,
        shipping_weight_g = p_shipping_weight_g,
        updated_at = now()
    where id = p_product_id
    returning * into v_product;

    perform private.write_business_activity(
      'stock', p_product_id, null, 'product_shipping_updated',
      format('%s: kirim nasional %s, berat %s g.', v_product.name,
        case when p_ships_nationwide then 'aktif' else 'nonaktif' end, p_shipping_weight_g),
      jsonb_build_object('activityScope', 'catalog_national_shipping')
    );
  end if;

  return jsonb_build_object(
    'productId', v_product.id,
    'shipsNationwide', v_product.ships_nationwide,
    'shippingWeightG', v_product.shipping_weight_g
  );
end;
$function$;

revoke execute on function public.save_product_national_shipping(text, boolean, integer) from public, anon;
grant execute on function public.save_product_national_shipping(text, boolean, integer) to authenticated;

-- Set the ready stock of one product (NULL = unlimited). Written separately
-- from the catalog snapshot so stock taken by orders is never overwritten by
-- an unrelated catalog edit.
create or replace function public.set_product_stock(p_product_id text, p_stock_qty integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_product public.products%rowtype;
begin
  if (select auth.uid()) is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;
  if not private.has_section_access('catalog', 'edit') then
    raise exception 'CATALOG_EDIT_NOT_AUTHORIZED' using errcode = '42501';
  end if;
  if p_stock_qty is not null and (p_stock_qty < 0 or p_stock_qty > 100000) then
    raise exception 'STOCK_QTY_INVALID' using errcode = '22023';
  end if;

  select * into v_product from public.products where id = p_product_id for update;
  if not found then
    raise exception 'PRODUCT_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_product.stock_qty is distinct from p_stock_qty then
    update public.products
    set stock_qty = p_stock_qty, updated_at = now()
    where id = p_product_id
    returning * into v_product;

    perform private.write_business_activity(
      'stock', p_product_id, null, 'product_stock_set',
      format('%s: stok diatur ke %s.', v_product.name, coalesce(p_stock_qty::text, 'tidak dibatasi')),
      jsonb_build_object('activityScope', 'catalog_stock', 'stockQty', p_stock_qty)
    );
  end if;

  return jsonb_build_object('productId', v_product.id, 'stockQty', v_product.stock_qty);
end;
$function$;

revoke execute on function public.set_product_stock(text, integer) from public, anon;
grant execute on function public.set_product_stock(text, integer) to authenticated;

commit;
