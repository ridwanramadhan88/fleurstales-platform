-- Simple first-party storefront analytics for the Owner.
--
-- The storefront records a few anonymous events (visit, product view, add to
-- cart, checkout start, order placed) with a random visitor/session id kept
-- in the browser, the product code, the UTM campaign and the device type.
-- Nothing that identifies a person is stored: no name, phone, email or IP.
-- Browsers can only append through track_storefront_events(); only the Owner
-- can read, through get_storefront_analytics(). Events older than 180 days
-- are deleted every night.

begin;

create table if not exists public.storefront_events (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  visitor_id uuid not null,
  session_id uuid not null,
  event text not null check (event in ('page_view', 'product_view', 'add_to_cart', 'checkout_start', 'purchase')),
  product_code text check (product_code is null or char_length(product_code) <= 40),
  quantity integer check (quantity is null or quantity between 1 and 999),
  value_idr bigint check (value_idr is null or value_idr between 0 and 100000000000),
  path text check (path is null or char_length(path) <= 200),
  utm_source text check (utm_source is null or char_length(utm_source) <= 80),
  utm_medium text check (utm_medium is null or char_length(utm_medium) <= 80),
  utm_campaign text check (utm_campaign is null or char_length(utm_campaign) <= 120),
  utm_content text check (utm_content is null or char_length(utm_content) <= 160),
  referrer_host text check (referrer_host is null or char_length(referrer_host) <= 120),
  device text check (device is null or device in ('mobile', 'tablet', 'desktop'))
);

create index if not exists storefront_events_occurred_idx on public.storefront_events (occurred_at);
create index if not exists storefront_events_visitor_idx on public.storefront_events (visitor_id, occurred_at);

alter table public.storefront_events enable row level security;
revoke all on public.storefront_events from public, anon, authenticated;

-- Storefront: append up to 25 events per call. Invalid rows are skipped,
-- never raised, so tracking can never break the shop. A visitor that sends
-- more than 600 events in an hour is ignored for the rest of that hour.
create or replace function public.track_storefront_events(p_events jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_event jsonb;
  v_visitor uuid;
  v_session uuid;
  v_name text;
  v_inserted integer := 0;
  v_recent integer;
  v_device text;
  v_quantity integer;
  v_value bigint;
begin
  if p_events is null or jsonb_typeof(p_events) <> 'array' then
    return 0;
  end if;

  for v_event in select value from jsonb_array_elements(p_events) with ordinality as e(value, ord) where ord <= 25 loop
    begin
      v_visitor := nullif(v_event->>'visitorId', '')::uuid;
      v_session := nullif(v_event->>'sessionId', '')::uuid;
    exception when others then
      continue;
    end;
    v_name := v_event->>'event';
    if v_visitor is null or v_session is null
       or v_name is null or v_name not in ('page_view', 'product_view', 'add_to_cart', 'checkout_start', 'purchase') then
      continue;
    end if;

    if v_inserted = 0 then
      select count(*) into v_recent
      from public.storefront_events
      where visitor_id = v_visitor and occurred_at > now() - interval '1 hour';
      if v_recent > 600 then
        return 0;
      end if;
    end if;

    v_device := v_event->>'device';
    if v_device not in ('mobile', 'tablet', 'desktop') then v_device := null; end if;

    begin
      v_quantity := least(greatest((v_event->>'quantity')::integer, 1), 999);
    exception when others then
      v_quantity := null;
    end;
    begin
      v_value := least(greatest((v_event->>'valueIdr')::bigint, 0), 100000000000);
    exception when others then
      v_value := null;
    end;

    insert into public.storefront_events (
      visitor_id, session_id, event, product_code, quantity, value_idr, path,
      utm_source, utm_medium, utm_campaign, utm_content, referrer_host, device
    ) values (
      v_visitor, v_session, v_name,
      nullif(left(v_event->>'productCode', 40), ''),
      v_quantity, v_value,
      nullif(left(v_event->>'path', 200), ''),
      nullif(left(lower(v_event->>'utmSource'), 80), ''),
      nullif(left(lower(v_event->>'utmMedium'), 80), ''),
      nullif(left(v_event->>'utmCampaign', 120), ''),
      nullif(left(v_event->>'utmContent', 160), ''),
      nullif(left(lower(v_event->>'referrerHost'), 120), ''),
      v_device
    );
    v_inserted := v_inserted + 1;
  end loop;

  return v_inserted;
end;
$function$;

revoke execute on function public.track_storefront_events(jsonb) from public;
grant execute on function public.track_storefront_events(jsonb) to anon, authenticated, service_role;

-- Owner: summary for a date range (Jakarta days, both ends included).
create or replace function public.get_storefront_analytics(p_from date, p_to date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_from timestamptz;
  v_to timestamptz;
  v_result jsonb;
begin
  if (select auth.uid()) is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;
  if coalesce(private.current_staff_role(), '') <> 'owner' then
    raise exception 'OWNER_ONLY' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 366 then
    raise exception 'INVALID_RANGE' using errcode = '22023';
  end if;

  v_from := (p_from::timestamp) at time zone 'Asia/Jakarta';
  v_to := ((p_to + 1)::timestamp) at time zone 'Asia/Jakarta';

  with ev as (
    select * from public.storefront_events
    where occurred_at >= v_from and occurred_at < v_to
  ),
  ord as (
    select o.id, o.total_idr, o.status, o.payment_status, o.created_at
    from public.orders o
    where o.source = 'customer_app' and o.created_at >= v_from and o.created_at < v_to
  ),
  days as (
    select d::date as day
    from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') as d
  ),
  daily as (
    select days.day,
      (select count(distinct ev.visitor_id) from ev where (ev.occurred_at at time zone 'Asia/Jakarta')::date = days.day) as visitors,
      (select count(*) from ev where ev.event = 'product_view' and (ev.occurred_at at time zone 'Asia/Jakarta')::date = days.day) as product_views,
      (select count(*) from ev where ev.event = 'add_to_cart' and (ev.occurred_at at time zone 'Asia/Jakarta')::date = days.day) as add_to_cart,
      (select count(*) from ord where ord.status <> 'cancelled' and (ord.created_at at time zone 'Asia/Jakarta')::date = days.day) as orders
    from days
  ),
  product_stats as (
    select ev.product_code,
      count(*) filter (where ev.event = 'product_view') as views,
      count(distinct ev.visitor_id) filter (where ev.event = 'product_view') as viewers,
      coalesce(sum(coalesce(ev.quantity, 1)) filter (where ev.event = 'add_to_cart'), 0) as added
    from ev
    where ev.product_code is not null and ev.event in ('product_view', 'add_to_cart')
    group by ev.product_code
  ),
  first_touch as (
    select distinct on (ev.visitor_id) ev.visitor_id,
      case
        when ev.utm_source is not null then ev.utm_source
        when ev.referrer_host is null then 'langsung'
        when ev.referrer_host like '%instagram%' then 'instagram'
        when ev.referrer_host like '%facebook%' or ev.referrer_host like '%fb.%' then 'facebook'
        when ev.referrer_host like '%whatsapp%' or ev.referrer_host like 'wa.me%' then 'whatsapp'
        when ev.referrer_host like '%google%' then 'google'
        else ev.referrer_host
      end as source,
      ev.utm_campaign
    from ev
    order by ev.visitor_id, ev.occurred_at
  ),
  visitor_flags as (
    select ev.visitor_id,
      bool_or(ev.event = 'product_view') as viewed,
      bool_or(ev.event = 'add_to_cart') as added,
      bool_or(ev.event = 'checkout_start') as checkout,
      bool_or(ev.event = 'purchase') as purchased
    from ev group by ev.visitor_id
  )
  select jsonb_build_object(
    'from', p_from,
    'to', p_to,
    'totals', jsonb_build_object(
      'visitors', (select count(distinct visitor_id) from ev),
      'sessions', (select count(distinct session_id) from ev),
      'pageViews', (select count(*) from ev where event = 'page_view'),
      'productViews', (select count(*) from ev where event = 'product_view'),
      'addToCart', (select count(*) from ev where event = 'add_to_cart'),
      'checkoutStarts', (select count(*) from ev where event = 'checkout_start'),
      'orders', (select count(*) from ord where status <> 'cancelled'),
      'paidOrders', (select count(*) from ord where status <> 'cancelled' and payment_status = 'paid'),
      'revenueIdr', (select coalesce(sum(total_idr), 0) from ord where status <> 'cancelled'),
      'cancelledOrders', (select count(*) from ord where status = 'cancelled')
    ),
    'funnel', jsonb_build_object(
      'visitors', (select count(*) from visitor_flags),
      'viewedProduct', (select count(*) from visitor_flags where viewed),
      'addedToCart', (select count(*) from visitor_flags where added),
      'startedCheckout', (select count(*) from visitor_flags where checkout),
      'purchased', (select count(*) from visitor_flags where purchased)
    ),
    'daily', coalesce((select jsonb_agg(jsonb_build_object(
      'day', day, 'visitors', visitors, 'productViews', product_views, 'addToCart', add_to_cart, 'orders', orders
    ) order by day) from daily), '[]'::jsonb),
    'topProducts', coalesce((select jsonb_agg(row_to_json(t)::jsonb order by t.views desc, t.added desc) from (
      select ps.product_code as "productCode", coalesce(p.name, ps.product_code) as name,
        ps.views, ps.viewers, ps.added
      from product_stats ps
      left join public.products p on p.product_code = ps.product_code
      order by ps.views desc, ps.added desc
      limit 10
    ) t), '[]'::jsonb),
    'sources', coalesce((select jsonb_agg(row_to_json(s)::jsonb order by s.visitors desc) from (
      select ft.source, count(*) as visitors,
        count(*) filter (where vf.added) as "addedToCart",
        count(*) filter (where vf.purchased) as purchased
      from first_touch ft join visitor_flags vf using (visitor_id)
      group by ft.source
      order by count(*) desc
      limit 8
    ) s), '[]'::jsonb),
    'campaigns', coalesce((select jsonb_agg(row_to_json(c)::jsonb order by c.visitors desc) from (
      select ft.utm_campaign as campaign, count(*) as visitors,
        count(*) filter (where vf.added) as "addedToCart",
        count(*) filter (where vf.purchased) as purchased
      from first_touch ft join visitor_flags vf using (visitor_id)
      where ft.utm_campaign is not null
      group by ft.utm_campaign
      order by count(*) desc
      limit 8
    ) c), '[]'::jsonb),
    'devices', coalesce((select jsonb_object_agg(coalesce(device, 'unknown'), visitors) from (
      select device, count(distinct visitor_id) as visitors from ev group by device
    ) d), '{}'::jsonb)
  ) into v_result;

  return v_result;
end;
$function$;

revoke execute on function public.get_storefront_analytics(date, date) from public, anon;
grant execute on function public.get_storefront_analytics(date, date) to authenticated, service_role;

-- Keep 180 days.
create or replace function private.prune_storefront_events()
returns integer
language sql
security definer
set search_path = ''
as $function$
  with deleted as (
    delete from public.storefront_events where occurred_at < now() - interval '180 days' returning 1
  )
  select count(*)::integer from deleted;
$function$;
revoke execute on function private.prune_storefront_events() from public, anon, authenticated;

create extension if not exists pg_cron with schema pg_catalog;
select cron.unschedule(jobid) from cron.job where jobname = 'prune-storefront-events';
select cron.schedule(
  'prune-storefront-events',
  '30 19 * * *',
  $job$select private.prune_storefront_events()$job$
);

commit;
