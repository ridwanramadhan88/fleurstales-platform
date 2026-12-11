-- Kirim ekspedisi: the parcel only leaves after the order is fully paid.
-- Business OS already blocks this in the UI (payment gate before "Kemas &
-- kirim"); this makes the server refuse it too, whatever path writes the
-- order: no resi and no "delivering" while the order is not fully paid.

create or replace function private.enforce_expedition_paid_before_shipping()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if new.delivery_method is distinct from 'expedition' then
    return new;
  end if;
  if new.payment_status = 'paid' and coalesce(new.paid_amount_idr, 0) >= coalesce(new.total_idr, 0) then
    return new;
  end if;
  if new.status = 'delivering' and old.status is distinct from 'delivering' then
    raise exception 'EXPEDITION_PAYMENT_REQUIRED_BEFORE_SHIPPING' using errcode = '22023';
  end if;
  if nullif(trim(coalesce(new.shipping_tracking_number, '')), '') is not null
     and new.shipping_tracking_number is distinct from old.shipping_tracking_number then
    raise exception 'EXPEDITION_PAYMENT_REQUIRED_BEFORE_SHIPPING' using errcode = '22023';
  end if;
  return new;
end;
$function$;

revoke all on function private.enforce_expedition_paid_before_shipping() from public, anon, authenticated;

drop trigger if exists orders_expedition_paid_before_shipping on public.orders;
create trigger orders_expedition_paid_before_shipping
before update of status, shipping_tracking_number on public.orders
for each row execute function private.enforce_expedition_paid_before_shipping();
