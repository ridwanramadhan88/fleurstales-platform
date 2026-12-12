-- The inner order save (save_order_operational_state_v31_internal) still held
-- the florist status path, so "Kirim" on an expedition or ready-stock order
-- (confirmed -> delivering, confirmed -> picked_up) was refused with
-- ILLEGAL_ORDER_STATUS_TRANSITION after the outer check had allowed it.
-- Give the inner check the same paths as the outer one.
do $patch$
declare
  v_def text := pg_get_functiondef('public.save_order_operational_state_v31_internal(text,integer,integer,jsonb,jsonb,jsonb)'::regprocedure);
  v_anchor text := $a$      v_pipeline := case v_order.fulfillment
        when 'delivery' then array['pending_verification','confirmed','processing','ready','delivering','delivered']::text[]
        else array['pending_verification','confirmed','processing','ready','picked_up']::text[]
      end;$a$;
  v_replacement text := $r$      v_pipeline := case
        when v_order.fulfillment = 'delivery' and v_order.delivery_method = 'expedition'
          then array['confirmed','delivering','delivered']::text[]
        when v_order.fulfillment = 'delivery' and v_order.ready_stock
          then array['pending_verification','confirmed','delivering','delivered']::text[]
        when v_order.fulfillment <> 'delivery' and v_order.ready_stock
          then array['pending_verification','confirmed','picked_up']::text[]
        when v_order.fulfillment = 'delivery'
          then array['pending_verification','confirmed','processing','ready','delivering','delivered']::text[]
        else array['pending_verification','confirmed','processing','ready','picked_up']::text[]
      end;$r$;
begin
  if position(v_replacement in v_def) > 0 then
    return;
  end if;
  if position(v_anchor in v_def) = 0 then
    raise exception 'save_order_operational_state_v31_internal status path anchor not found';
  end if;
  execute replace(v_def, v_anchor, v_replacement);
end
$patch$;
