-- Storefront analytics: count taps on the product page's WhatsApp button
-- (15 Des 2026). Lampung buyers often order by chat, so a tap there is a
-- buying signal next to "add to cart". New event 'whatsapp_click'; the Owner
-- summary gains totals.whatsappClicks, funnel.clickedWhatsapp, and a
-- whatsapp count per product, source and campaign.

begin;

alter table public.storefront_events drop constraint if exists storefront_events_event_check;
alter table public.storefront_events add constraint storefront_events_event_check
  check (event in ('page_view', 'product_view', 'add_to_cart', 'checkout_start', 'purchase', 'whatsapp_click'));

do $patch$
declare
  v_def text := pg_get_functiondef('public.track_storefront_events(jsonb)'::regprocedure);
  v_anchor text := 'v_name not in (''page_view'', ''product_view'', ''add_to_cart'', ''checkout_start'', ''purchase'')';
begin
  if position('whatsapp_click' in v_def) > 0 then
    return;
  end if;
  if position(v_anchor in v_def) = 0 then
    raise exception 'track_storefront_events event list anchor not found';
  end if;
  execute replace(v_def, v_anchor,
    'v_name not in (''page_view'', ''product_view'', ''add_to_cart'', ''checkout_start'', ''purchase'', ''whatsapp_click'')');
end
$patch$;

do $patch$
declare
  v_def text := pg_get_functiondef('public.get_storefront_analytics(date,date)'::regprocedure);
  v_anchors text[] := array[
    '      bool_or(ev.event = ''purchase'') as purchased
    from ev group by ev.visitor_id',
    '      ''checkoutStarts'', (select count(*) from ev where event = ''checkout_start''),',
    '      ''purchased'', (select count(*) from visitor_flags where purchased)',
    '        count(*) filter (where vf.purchased) as purchased
      from first_touch ft',
    '      coalesce(sum(coalesce(ev.quantity, 1)) filter (where ev.event = ''add_to_cart''), 0) as added
    from ev',
    'ev.event in (''product_view'', ''add_to_cart'')',
    '        ps.views, ps.viewers, ps.added'
  ];
  v_replacements text[] := array[
    '      bool_or(ev.event = ''purchase'') as purchased,
      bool_or(ev.event = ''whatsapp_click'') as whatsapp
    from ev group by ev.visitor_id',
    '      ''checkoutStarts'', (select count(*) from ev where event = ''checkout_start''),
      ''whatsappClicks'', (select count(*) from ev where event = ''whatsapp_click''),',
    '      ''purchased'', (select count(*) from visitor_flags where purchased),
      ''clickedWhatsapp'', (select count(*) from visitor_flags where whatsapp)',
    '        count(*) filter (where vf.purchased) as purchased,
        count(*) filter (where vf.whatsapp) as whatsapp
      from first_touch ft',
    '      coalesce(sum(coalesce(ev.quantity, 1)) filter (where ev.event = ''add_to_cart''), 0) as added,
      count(*) filter (where ev.event = ''whatsapp_click'') as whatsapp
    from ev',
    'ev.event in (''product_view'', ''add_to_cart'', ''whatsapp_click'')',
    '        ps.views, ps.viewers, ps.added, ps.whatsapp'
  ];
  i integer;
begin
  if position('whatsappClicks' in v_def) > 0 then
    return;
  end if;
  for i in 1 .. array_length(v_anchors, 1) loop
    if position(v_anchors[i] in v_def) = 0 then
      raise exception 'get_storefront_analytics anchor % not found', i;
    end if;
    v_def := replace(v_def, v_anchors[i], v_replacements[i]);
  end loop;
  execute v_def;
end
$patch$;

commit;
