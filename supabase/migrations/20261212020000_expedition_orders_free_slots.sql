-- Kirim ekspedisi orders are handed to JNE/J&T on their ship date; they do not
-- use a florist or courier time slot. They still got a slot (the first free one
-- of the day), so each one took one of the 3 seats of a pickup/delivery time and
-- a run of Christmas orders could fill the morning for local customers.
-- Expedition orders no longer count toward slot capacity.
do $patch$
declare
  v_def text;
  v_anchor text := $a$    and o.status in ('pending_verification', 'confirmed', 'processing', 'ready', 'delivering')
    and o.id is distinct from new.id;$a$;
begin
  v_def := pg_get_functiondef('private.enforce_order_schedule_capacity()'::regprocedure);
  if position('o.delivery_method' in v_def) = 0 then
    if position(v_anchor in v_def) = 0 then
      raise exception 'enforce_order_schedule_capacity anchor not found';
    end if;
    execute replace(v_def, v_anchor, $r$    and o.status in ('pending_verification', 'confirmed', 'processing', 'ready', 'delivering')
    and o.delivery_method is distinct from 'expedition'
    and o.id is distinct from new.id;$r$);
  end if;
end
$patch$;

create or replace function public.get_unavailable_order_slots(p_branch_id text, p_schedule_date date)
returns table(schedule_time time without time zone)
language sql
stable security definer
set search_path to ''
as $function$
  select o.schedule_time
  from public.orders o
  where o.branch_id = p_branch_id
    and o.schedule_date = p_schedule_date
    and o.schedule_time is not null
    and o.status in ('pending_verification', 'confirmed', 'processing', 'ready', 'delivering')
    and o.delivery_method is distinct from 'expedition'
  group by o.schedule_time
  having count(*) >= 3
  order by o.schedule_time;
$function$;
