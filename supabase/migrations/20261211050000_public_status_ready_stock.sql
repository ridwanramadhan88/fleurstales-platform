-- Customer tracking page: tell ready-stock (Christmas) orders apart so the
-- status bar skips the florist steps (no "Diproses" / "Siap").
do $patch$
declare
  v_def text := pg_get_functiondef('public.get_order_public_status(text)'::regprocedure);
  v_anchor text := $a$'deliveryMethod',o.delivery_method,$a$;
begin
  if position(v_anchor in v_def) = 0 then
    raise exception 'get_order_public_status anchor not found';
  end if;
  if position($r$'readyStock'$r$ in v_def) = 0 then
    v_def := replace(v_def, v_anchor, v_anchor || $b$
    'readyStock',o.ready_stock,$b$);
    execute v_def;
  end if;
end
$patch$;
