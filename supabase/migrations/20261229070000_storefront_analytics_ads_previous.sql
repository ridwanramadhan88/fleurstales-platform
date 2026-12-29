-- Storefront analytics: results per ad and a comparison with the period
-- before (29 Des 2026). The Owner summary gains
--   * ads: one row per campaign + ad (utm_content), first touch, like campaigns;
--   * viewedProduct on every source, campaign and ad row;
--   * previous: the headline totals of the equally long period right before,
--     or null when recording had not started by then.
-- Everything else returns what it did before; this restates the whole
-- function, including the earlier in-place patches (bot bursts, first-touch
-- order, WhatsApp taps).

begin;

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
  v_days integer;
  v_prev_from timestamptz;
  v_prev_to timestamptz;
  v_prev_from_date date;
  v_previous jsonb;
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

  with ev_raw as (
    select * from public.storefront_events
    where occurred_at >= v_from and occurred_at < v_to
  ),
  ev_first as (
    select e.visitor_id, date_trunc('minute', min(e.occurred_at)) as bucket
    from public.storefront_events e
    where e.visitor_id in (select r.visitor_id from ev_raw r)
    group by e.visitor_id
  ),
  ev_bursts as (
    select f.bucket from ev_first f group by f.bucket having count(*) >= 6
  ),
  ev as (
    select r.* from ev_raw r
    join ev_first f on f.visitor_id = r.visitor_id
    where f.bucket not in (select b.bucket from ev_bursts b)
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
      coalesce(sum(coalesce(ev.quantity, 1)) filter (where ev.event = 'add_to_cart'), 0) as added,
      count(*) filter (where ev.event = 'whatsapp_click') as whatsapp
    from ev
    where ev.product_code is not null and ev.event in ('product_view', 'add_to_cart', 'whatsapp_click')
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
      ev.utm_campaign,
      ev.utm_content
    from ev
    order by ev.visitor_id, ev.occurred_at, ev.id
  ),
  visitor_flags as (
    select ev.visitor_id,
      bool_or(ev.event = 'product_view') as viewed,
      bool_or(ev.event = 'add_to_cart') as added,
      bool_or(ev.event = 'checkout_start') as checkout,
      bool_or(ev.event = 'purchase') as purchased,
      bool_or(ev.event = 'whatsapp_click') as whatsapp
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
      'whatsappClicks', (select count(*) from ev where event = 'whatsapp_click'),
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
      'purchased', (select count(*) from visitor_flags where purchased),
      'clickedWhatsapp', (select count(*) from visitor_flags where whatsapp)
    ),
    'daily', coalesce((select jsonb_agg(jsonb_build_object(
      'day', day, 'visitors', visitors, 'productViews', product_views, 'addToCart', add_to_cart, 'orders', orders
    ) order by day) from daily), '[]'::jsonb),
    'topProducts', coalesce((select jsonb_agg(row_to_json(t)::jsonb order by t.views desc, t.added desc) from (
      select ps.product_code as "productCode", coalesce(p.name, ps.product_code) as name,
        ps.views, ps.viewers, ps.added, ps.whatsapp
      from product_stats ps
      left join public.products p on p.product_code = ps.product_code
      order by ps.views desc, ps.added desc
      limit 10
    ) t), '[]'::jsonb),
    'sources', coalesce((select jsonb_agg(row_to_json(s)::jsonb order by s.visitors desc) from (
      select ft.source, count(*) as visitors,
        count(*) filter (where vf.viewed) as "viewedProduct",
        count(*) filter (where vf.added) as "addedToCart",
        count(*) filter (where vf.purchased) as purchased,
        count(*) filter (where vf.whatsapp) as whatsapp
      from first_touch ft join visitor_flags vf using (visitor_id)
      group by ft.source
      order by count(*) desc
      limit 8
    ) s), '[]'::jsonb),
    'ads', coalesce((select jsonb_agg(row_to_json(a)::jsonb order by a.visitors desc, a.ad) from (
      select ft.utm_campaign as campaign, ft.utm_content as ad, count(*) as visitors,
        count(*) filter (where vf.viewed) as "viewedProduct",
        count(*) filter (where vf.added) as "addedToCart",
        count(*) filter (where vf.purchased) as purchased,
        count(*) filter (where vf.whatsapp) as whatsapp
      from first_touch ft join visitor_flags vf using (visitor_id)
      where ft.utm_campaign is not null and ft.utm_content is not null
      group by ft.utm_campaign, ft.utm_content
      order by count(*) desc
      limit 40
    ) a), '[]'::jsonb),
    'campaigns', coalesce((select jsonb_agg(row_to_json(c)::jsonb order by c.visitors desc) from (
      select ft.utm_campaign as campaign, count(*) as visitors,
        count(*) filter (where vf.viewed) as "viewedProduct",
        count(*) filter (where vf.added) as "addedToCart",
        count(*) filter (where vf.purchased) as purchased,
        count(*) filter (where vf.whatsapp) as whatsapp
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

  -- The same number of days right before the range. When the range is still
  -- running (it includes today), the earlier one stops at the same time of
  -- day, so a half day is never compared with a full one. Null when recording
  -- had not started yet at the beginning of that earlier period.
  v_days := p_to - p_from + 1;
  v_prev_from_date := p_from - v_days;
  v_prev_from := (v_prev_from_date::timestamp) at time zone 'Asia/Jakarta';
  v_prev_to := least(v_to, greatest(now(), v_from)) - make_interval(days => v_days);

  if exists (select 1 from public.storefront_events where occurred_at <= v_prev_from) then
    with ev_raw as (
      select * from public.storefront_events
      where occurred_at >= v_prev_from and occurred_at < v_prev_to
    ),
    ev_first as (
      select e.visitor_id, date_trunc('minute', min(e.occurred_at)) as bucket
      from public.storefront_events e
      where e.visitor_id in (select r.visitor_id from ev_raw r)
      group by e.visitor_id
    ),
    ev_bursts as (
      select f.bucket from ev_first f group by f.bucket having count(*) >= 6
    ),
    ev as (
      select r.* from ev_raw r
      join ev_first f on f.visitor_id = r.visitor_id
      where f.bucket not in (select b.bucket from ev_bursts b)
    ),
    ord as (
      select o.total_idr from public.orders o
      where o.source = 'customer_app' and o.status <> 'cancelled'
        and o.created_at >= v_prev_from and o.created_at < v_prev_to
    )
    select jsonb_build_object(
      'from', v_prev_from_date,
      'to', p_from - 1,
      'visitors', (select count(distinct visitor_id) from ev),
      'productViews', (select count(*) from ev where event = 'product_view'),
      'addToCart', (select count(*) from ev where event = 'add_to_cart'),
      'whatsappClicks', (select count(*) from ev where event = 'whatsapp_click'),
      'orders', (select count(*) from ord),
      'revenueIdr', (select coalesce(sum(total_idr), 0) from ord)
    ) into v_previous;
  end if;

  return v_result || jsonb_build_object('previous', v_previous);
end;
$function$;

revoke execute on function public.get_storefront_analytics(date, date) from public, anon;
grant execute on function public.get_storefront_analytics(date, date) to authenticated, service_role;

commit;
