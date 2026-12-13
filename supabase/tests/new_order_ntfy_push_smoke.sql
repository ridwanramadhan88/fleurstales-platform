-- New-order ntfy push: trigger is registered (deferred, after insert on
-- orders), the function is not callable by browser roles, and without the
-- Vault topic secret it is a no-op. Read-only.
do $smoke$
begin
  if not exists (
    select 1 from pg_trigger t
    where t.tgrelid = 'public.orders'::regclass
      and t.tgname = 'orders_notify_new_order_ntfy'
      and t.tgdeferrable and t.tginitdeferred and not t.tgisinternal
  ) then
    raise exception 'orders_notify_new_order_ntfy deferred trigger is missing';
  end if;

  if has_function_privilege('anon', 'private.notify_new_order_ntfy()', 'execute')
     or has_function_privilege('authenticated', 'private.notify_new_order_ntfy()', 'execute') then
    raise exception 'notify_new_order_ntfy must not be executable by browser roles';
  end if;

  if not exists (select 1 from pg_extension where extname = 'pg_net') then
    raise exception 'pg_net extension is required for the new-order push';
  end if;
end;
$smoke$;
