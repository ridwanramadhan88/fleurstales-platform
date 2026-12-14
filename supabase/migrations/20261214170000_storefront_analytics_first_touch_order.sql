-- Storefront analytics: a visitor's first touch (source and campaign) must be
-- their first recorded event. Events of one batch share the same occurred_at
-- (the insert time), so ordering by occurred_at alone picked an arbitrary row
-- of the landing batch, often a product view without the UTM tags, and the
-- visitor lost its campaign. Break the tie by insertion order (id).
do $patch$
declare
  v_def text := pg_get_functiondef('public.get_storefront_analytics(date,date)'::regprocedure);
  v_anchor text := '    from ev
    order by ev.visitor_id, ev.occurred_at
  ),';
begin
  if position('order by ev.visitor_id, ev.occurred_at, ev.id' in v_def) > 0 then
    return;
  end if;
  if position(v_anchor in v_def) = 0 then
    raise exception 'get_storefront_analytics first_touch anchor not found';
  end if;
  execute replace(v_def, v_anchor, '    from ev
    order by ev.visitor_id, ev.occurred_at, ev.id
  ),');
end
$patch$;
