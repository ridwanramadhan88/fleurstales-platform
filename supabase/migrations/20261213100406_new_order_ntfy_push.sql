-- Push a phone notification (ntfy.sh) for every new website order.
-- Applied to production on 13 Dec 2026 (version 20261213100406).
--
-- The ntfy topic is read from Supabase Vault secret `ntfy_new_order_topic`.
-- Without that secret (local replay, staging) the trigger does nothing.
-- The message carries no customer name, phone or address: anyone who knows
-- the topic name can read it. A failed send never blocks the order insert.
-- The trigger is deferred to commit so order_items are already written.

create extension if not exists pg_net;

create or replace function private.notify_new_order_ntfy()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_topic text;
  v_items text;
  v_place text;
  v_total text;
begin
  if new.source is distinct from 'customer_app' then
    return null;
  end if;

  select decrypted_secret into v_topic
  from vault.decrypted_secrets
  where name = 'ntfy_new_order_topic'
  limit 1;

  if coalesce(v_topic, '') = '' then
    return null;
  end if;

  select string_agg(
           oi.product_name_snapshot
           || coalesce(' (' || nullif(oi.variant_size_snapshot, '') || ')', '')
           || ' x' || oi.quantity,
           E'\n' order by oi.created_at)
    into v_items
  from public.order_items oi
  where oi.order_id = new.id;

  v_place := case
    when new.shipping_city is not null then
      'Kirim ' || coalesce(upper(new.shipping_courier) || ' ', '') || 'ke ' || new.shipping_city
    when new.fulfillment = 'pickup' then 'Ambil di toko'
    else 'Antar lokal'
  end;

  v_total := replace(to_char(coalesce(new.total_idr, 0), 'FM999,999,999,999'), ',', '.');

  perform net.http_post(
    url := 'https://ntfy.sh/',
    body := jsonb_build_object(
      'topic', v_topic,
      'title', 'Pesanan baru ' || coalesce(new.order_number, '') || ' · Rp' || v_total,
      'message', coalesce(v_items, '(produk tidak terbaca)') || E'\n' || v_place
                 || E'\nBayar: ' || coalesce(new.payment_method, '-'),
      'tags', jsonb_build_array('bouquet'),
      'priority', 4,
      'click', 'https://fleurstales.work'
    ),
    headers := '{"Content-Type": "application/json"}'::jsonb
  );

  return null;
exception when others then
  raise warning 'notify_new_order_ntfy failed: %', sqlerrm;
  return null;
end;
$$;

revoke all on function private.notify_new_order_ntfy() from public, anon, authenticated;

drop trigger if exists orders_notify_new_order_ntfy on public.orders;
create constraint trigger orders_notify_new_order_ntfy
  after insert on public.orders
  deferrable initially deferred
  for each row
  execute function private.notify_new_order_ntfy();
