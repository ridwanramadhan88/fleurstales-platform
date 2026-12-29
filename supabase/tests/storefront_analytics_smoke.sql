-- Storefront analytics: browsers can only append valid events through the
-- RPC (bad rows skipped, never raised), cannot read the table, and only the
-- Owner can read the summary. Rolls back.
begin;

insert into auth.users(instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change, email_change_token_new)
values
  ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-0000000000a1', 'authenticated', 'authenticated', 'analytics-owner@fleurstales.test', '', now(), '{}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-0000000000a2', 'authenticated', 'authenticated', 'analytics-admin@fleurstales.test', '', now(), '{}', '{}', now(), now(), '', '', '', '');
insert into public.staff_access_profiles(user_id, employee_id, display_name, role, is_active, username, email) values
  ('a1000000-0000-4000-8000-0000000000a1', 'analytics-owner', 'Analytics Owner', 'owner', true, 'analytics-owner', 'analytics-owner@fleurstales.test'),
  ('a1000000-0000-4000-8000-0000000000a2', 'emp-analytics-admin', 'Analytics Admin', 'admin', true, 'analytics-admin', 'analytics-admin@fleurstales.test');

do $static$
begin
  if not has_function_privilege('anon', 'public.track_storefront_events(jsonb)', 'EXECUTE') then
    raise exception 'anon must be able to record storefront events';
  end if;
  if has_function_privilege('anon', 'public.get_storefront_analytics(date,date)', 'EXECUTE') then
    raise exception 'anon must not read storefront analytics';
  end if;
  if has_table_privilege('anon', 'public.storefront_events', 'SELECT')
     or has_table_privilege('anon', 'public.storefront_events', 'INSERT')
     or has_table_privilege('authenticated', 'public.storefront_events', 'SELECT') then
    raise exception 'storefront_events must not be directly readable or writable by browsers';
  end if;
  if position('order by ev.visitor_id, ev.occurred_at, ev.id' in pg_get_functiondef('public.get_storefront_analytics(date,date)'::regprocedure)) = 0 then
    raise exception 'first touch must follow insertion order within a batch';
  end if;
  if position('ev_bursts' in pg_get_functiondef('public.get_storefront_analytics(date,date)'::regprocedure)) = 0 then
    raise exception 'storefront analytics must leave out bursts of machine visits';
  end if;
  if not exists (select 1 from cron.job where jobname = 'prune-storefront-events') then
    raise exception 'prune-storefront-events cron job is missing';
  end if;
end
$static$;

delete from public.storefront_events where visitor_id in ('b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002');

create temporary table analytics_result(step text, value jsonb) on commit drop;
grant all on analytics_result to anon, authenticated;

-- Anonymous storefront: two visitors, one valid funnel, junk skipped.
set local role anon;
insert into analytics_result
select 'tracked', to_jsonb(public.track_storefront_events(jsonb_build_array(
  jsonb_build_object('visitorId', 'b1000000-0000-4000-8000-000000000001', 'sessionId', 'c1000000-0000-4000-8000-000000000001', 'event', 'page_view', 'path', '/shop', 'utmSource', 'Instagram', 'utmCampaign', 'xmas26_jabodetabek', 'utmContent', 'smoke-ad-1', 'device', 'mobile'),
  jsonb_build_object('visitorId', 'b1000000-0000-4000-8000-000000000001', 'sessionId', 'c1000000-0000-4000-8000-000000000001', 'event', 'product_view', 'productCode', 'SMK-ANALYTICS-1', 'device', 'mobile'),
  jsonb_build_object('visitorId', 'b1000000-0000-4000-8000-000000000001', 'sessionId', 'c1000000-0000-4000-8000-000000000001', 'event', 'add_to_cart', 'productCode', 'SMK-ANALYTICS-1', 'quantity', 2, 'valueIdr', 500000, 'device', 'mobile'),
  jsonb_build_object('visitorId', 'b1000000-0000-4000-8000-000000000001', 'sessionId', 'c1000000-0000-4000-8000-000000000001', 'event', 'whatsapp_click', 'productCode', 'SMK-ANALYTICS-1', 'device', 'mobile'),
  jsonb_build_object('visitorId', 'b1000000-0000-4000-8000-000000000002', 'sessionId', 'c1000000-0000-4000-8000-000000000002', 'event', 'page_view', 'path', '/', 'referrerHost', 'l.instagram.com', 'device', 'desktop'),
  jsonb_build_object('visitorId', 'not-a-uuid', 'sessionId', 'c1000000-0000-4000-8000-000000000002', 'event', 'page_view'),
  jsonb_build_object('visitorId', 'b1000000-0000-4000-8000-000000000002', 'sessionId', 'c1000000-0000-4000-8000-000000000002', 'event', 'delete_everything'),
  jsonb_build_object('visitorId', 'b1000000-0000-4000-8000-000000000002', 'sessionId', 'c1000000-0000-4000-8000-000000000002', 'event', 'page_view', 'device', 'toaster', 'quantity', 'many')
)));
insert into analytics_result select 'not_array', to_jsonb(public.track_storefront_events('{"event":"page_view"}'::jsonb));
do $anon_read$
begin
  perform public.get_storefront_analytics(current_date, current_date);
  raise exception 'anon read storefront analytics';
exception when insufficient_privilege then null;
end
$anon_read$;
reset role;

-- Admin cannot read the summary.
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-0000000000a2","role":"authenticated"}', true);
set local role authenticated;
do $admin$
begin
  perform public.get_storefront_analytics(current_date, current_date);
  raise exception 'Admin read storefront analytics';
exception when insufficient_privilege then null;
end
$admin$;
reset role;

-- Owner reads it.
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;
insert into analytics_result
select 'summary', public.get_storefront_analytics((now() at time zone 'Asia/Jakarta')::date, (now() at time zone 'Asia/Jakarta')::date);
insert into analytics_result
select 'before_recording', public.get_storefront_analytics('2020-01-01', '2020-01-07');
do $range$
begin
  perform public.get_storefront_analytics(current_date, current_date - 1);
  raise exception 'Reversed range was accepted';
exception when invalid_parameter_value then null;
end
$range$;
reset role;

do $check$
declare
  v_tracked integer := (select (value)::text::integer from analytics_result where step = 'tracked');
  v_summary jsonb := (select value from analytics_result where step = 'summary');
  v_product jsonb;
  v_source jsonb;
  v_ad jsonb;
begin
  if v_tracked <> 6 then raise exception 'Expected 6 valid events recorded, got %', v_tracked; end if;
  if (select (value)::text::integer from analytics_result where step = 'not_array') <> 0 then
    raise exception 'A non-array payload must record nothing';
  end if;
  if exists (select 1 from public.storefront_events where visitor_id = 'b1000000-0000-4000-8000-000000000002' and device is not null and device not in ('mobile', 'tablet', 'desktop')) then
    raise exception 'Unknown device must be stored as null';
  end if;
  if (select utm_source from public.storefront_events where visitor_id = 'b1000000-0000-4000-8000-000000000001' and event = 'page_view') <> 'instagram' then
    raise exception 'utm_source must be stored lower-case';
  end if;

  if (v_summary->'totals'->>'visitors')::integer < 2 then raise exception 'Visitors total wrong: %', v_summary->'totals'; end if;
  if (v_summary->'totals'->>'addToCart')::integer < 1 then raise exception 'Add to cart total wrong: %', v_summary->'totals'; end if;
  if (v_summary->'funnel'->>'addedToCart')::integer < 1 then raise exception 'Funnel wrong: %', v_summary->'funnel'; end if;
  if (v_summary->'totals'->>'whatsappClicks')::integer < 1 then raise exception 'WhatsApp clicks total wrong: %', v_summary->'totals'; end if;
  if (v_summary->'funnel'->>'clickedWhatsapp')::integer < 1 then raise exception 'WhatsApp funnel wrong: %', v_summary->'funnel'; end if;

  select value into v_product from jsonb_array_elements(v_summary->'topProducts') where value->>'productCode' = 'SMK-ANALYTICS-1';
  if v_product is null or (v_product->>'views')::integer <> 1 or (v_product->>'added')::integer <> 2 or (v_product->>'whatsapp')::integer <> 1 then
    raise exception 'Top product row wrong: %', v_summary->'topProducts';
  end if;

  select value into v_source from jsonb_array_elements(v_summary->'campaigns') where value->>'campaign' = 'xmas26_jabodetabek';
  if v_source is null or (v_source->>'addedToCart')::integer < 1 or (v_source->>'whatsapp')::integer < 1 then
    raise exception 'Campaign row wrong: %', v_summary->'campaigns';
  end if;
  if (v_source->>'viewedProduct')::integer < 1 then raise exception 'Campaign must count visitors who opened a product: %', v_source; end if;
  select value into v_ad from jsonb_array_elements(v_summary->'ads') where value->>'ad' = 'smoke-ad-1';
  if v_ad is null or v_ad->>'campaign' <> 'xmas26_jabodetabek' or (v_ad->>'visitors')::integer <> 1
     or (v_ad->>'viewedProduct')::integer <> 1 or (v_ad->>'addedToCart')::integer <> 1 or (v_ad->>'whatsapp')::integer <> 1 then
    raise exception 'Ad row wrong: %', v_summary->'ads';
  end if;
  if (select value->'previous' from analytics_result where step = 'before_recording') <> 'null'::jsonb then
    raise exception 'There is no earlier period to compare with before recording started';
  end if;
  if jsonb_array_length(v_summary->'daily') <> 1 then raise exception 'Daily series wrong: %', v_summary->'daily'; end if;
end
$check$;

-- The earlier period stops at the same time of day as the running one: a
-- visit at the start of yesterday counts, one a minute later than now does not.
insert into public.storefront_events(occurred_at, visitor_id, session_id, event) values
  (((now() at time zone 'Asia/Jakarta')::date - 1)::timestamp at time zone 'Asia/Jakarta', 'b1000000-0000-4000-8000-000000000003', 'c1000000-0000-4000-8000-000000000003', 'add_to_cart'),
  (now() - interval '1 day' + interval '1 minute', 'b1000000-0000-4000-8000-000000000004', 'c1000000-0000-4000-8000-000000000004', 'add_to_cart');
set local role authenticated;
insert into analytics_result
select 'compared', public.get_storefront_analytics((now() at time zone 'Asia/Jakarta')::date, (now() at time zone 'Asia/Jakarta')::date);
reset role;
do $previous$
declare
  v_before jsonb := (select value->'previous' from analytics_result where step = 'summary');
  v_after jsonb := (select value->'previous' from analytics_result where step = 'compared');
begin
  if (v_after->>'visitors')::integer - coalesce((v_before->>'visitors')::integer, 0) <> 1
     or (v_after->>'addToCart')::integer - coalesce((v_before->>'addToCart')::integer, 0) <> 1 then
    raise exception 'Previous period wrong: before %, after %', v_before, v_after;
  end if;
  if (v_after->>'to')::date <> (now() at time zone 'Asia/Jakarta')::date - 1 then
    raise exception 'Previous period dates wrong: %', v_after;
  end if;
end
$previous$;

rollback;
