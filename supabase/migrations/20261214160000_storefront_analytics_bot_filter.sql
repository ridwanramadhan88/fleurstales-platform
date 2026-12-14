-- Storefront analytics: leave out machine visits.
--
-- When an ad is published or edited, Meta's review system opens every link of
-- the ad at once from many headless browsers. On 14 Dec 2026 that showed up as
-- ±54 "new visitors" in three minutes (23:06–23:08 WIB), ±40 of them within 4 seconds, mostly from facebook.com and
-- each on one carousel product page. Real shoppers never arrive like that, so
-- the Owner summary skips every visitor first seen in a minute that has 6 or
-- more first-time visitors (a normal minute has at most 2 so far). The rows stay in the table (the nightly
-- prune still removes them after 180 days); only the summary ignores them.
do $patch$
declare
  v_def text := pg_get_functiondef('public.get_storefront_analytics(date,date)'::regprocedure);
  v_anchor text := '  with ev as (
    select * from public.storefront_events
    where occurred_at >= v_from and occurred_at < v_to
  ),';
begin
  if position('ev_bursts' in v_def) > 0 then
    return;
  end if;
  if position(v_anchor in v_def) = 0 then
    raise exception 'get_storefront_analytics anchor not found';
  end if;
  execute replace(v_def, v_anchor, '  with ev_raw as (
    select * from public.storefront_events
    where occurred_at >= v_from and occurred_at < v_to
  ),
  ev_first as (
    select e.visitor_id, date_trunc(''minute'', min(e.occurred_at)) as bucket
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
  ),');
end
$patch$;
