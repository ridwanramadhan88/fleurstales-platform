-- Product editor: allow saving a NEW product (or switching an existing one to
-- another size chart) in one go. replace_catalog_snapshot validated variant
-- sizes only against size_guide_targets, but the client can only write the
-- product's target after the product row exists, so every new product with a
-- size chart failed with CATALOG_SIZE_TEMPLATE_REQUIRED. The snapshot now
-- carries each product's chosen chart (sizeTemplateId); validation prefers it
-- and falls back to the stored targets as before. The client still writes the
-- size_guide_targets row right after the snapshot commits.

create or replace function private.validate_catalog_snapshot_payload(p_products jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_product jsonb;
  v_variant jsonb;
  v_product_id text;
  v_product_type text;
  v_size_option_id text;
  v_template_id text;
  v_size jsonb;
  v_active_product boolean;
  v_variant_status text;
  v_price numeric;
begin
  if jsonb_typeof(p_products) <> 'array' then
    raise exception 'CATALOG_PRODUCTS_MUST_BE_ARRAY' using errcode = '22023';
  end if;

  if jsonb_array_length(p_products) = 0 then
    raise exception 'CATALOG_EMPTY_SNAPSHOT_REJECTED' using errcode = '22023';
  end if;

  for v_product in select value from jsonb_array_elements(p_products)
  loop
    v_product_id := nullif(trim(v_product->>'id'), '');
    v_product_type := nullif(trim(v_product->>'productType'), '');
    v_active_product := coalesce((v_product->>'isActive')::boolean, true);

    if v_product_id is null then
      raise exception 'CATALOG_PRODUCT_ID_REQUIRED' using errcode = '22023';
    end if;

    if jsonb_typeof(coalesce(v_product->'variants', '[]'::jsonb)) <> 'array' then
      raise exception 'CATALOG_VARIANTS_MUST_BE_ARRAY:%', v_product_id using errcode = '22023';
    end if;

    if v_active_product and not exists (
      select 1
      from jsonb_array_elements(coalesce(v_product->'variants', '[]'::jsonb)) variant
      where coalesce(variant->>'status', 'active') = 'active'
    ) then
      raise exception 'CATALOG_ACTIVE_PRODUCT_REQUIRES_SELLABLE_VARIANT:%', v_product_id using errcode = '23514';
    end if;

    if exists (
      select 1
      from (
        select nullif(trim(variant->>'sizeOptionId'), '') as size_option_id
        from jsonb_array_elements(coalesce(v_product->'variants', '[]'::jsonb)) variant
        where nullif(trim(variant->>'sizeOptionId'), '') is not null
        group by nullif(trim(variant->>'sizeOptionId'), '')
        having count(*) > 1
      ) duplicate_size
    ) then
      raise exception 'CATALOG_DUPLICATE_SIZE_OPTION:%', v_product_id using errcode = '23505';
    end if;

    for v_variant in
      select value from jsonb_array_elements(coalesce(v_product->'variants', '[]'::jsonb))
    loop
      if nullif(trim(v_variant->>'id'), '') is null then
        raise exception 'CATALOG_VARIANT_ID_REQUIRED:%', v_product_id using errcode = '22023';
      end if;

      v_variant_status := coalesce(v_variant->>'status', 'active');
      begin
        v_price := (v_variant->>'priceIdr')::numeric;
      exception when others then
        raise exception 'CATALOG_VARIANT_PRICE_INVALID:%', v_variant->>'id' using errcode = '22023';
      end;

      if v_variant_status = 'active' and coalesce(v_price, 0) <= 0 then
        raise exception 'CATALOG_SELLABLE_VARIANT_PRICE_REQUIRED:%', v_variant->>'id' using errcode = '23514';
      end if;

      v_size_option_id := nullif(trim(v_variant->>'sizeOptionId'), '');
      if v_size_option_id is null then
        continue;
      end if;

      if v_variant_status <> 'active' then
        select size_entry.value
        into v_size
        from public.size_guide_templates template
        cross join lateral jsonb_array_elements(template.sizes) size_entry(value)
        where size_entry.value->>'id' = v_size_option_id
        limit 1;

        if v_size is null then
          raise exception 'CATALOG_HISTORICAL_SIZE_OPTION_MISSING:%:%', v_product_id, v_size_option_id using errcode = '23514';
        end if;
        continue;
      end if;

      select target.template_id
      into v_template_id
      from (
        -- The chart chosen in the product editor travels with the snapshot.
        -- A new product cannot have a size_guide_targets row yet (FK to
        -- products), so without this the first save always failed.
        select template.id as template_id, -1 as priority
        from public.size_guide_templates template
        where template.id = nullif(trim(v_product->>'sizeTemplateId'), '')

        union all

        select guide.template_id, 0 as priority
        from public.size_guide_targets guide
        where guide.scope = 'product'
          and guide.product_id = v_product_id

        union all

        select guide.template_id, 1 as priority
        from public.size_guide_targets guide
        where guide.scope = 'product_type'
          and guide.product_type = v_product_type
      ) target
      order by target.priority
      limit 1;

      if v_template_id is null then
        raise exception 'CATALOG_SIZE_TEMPLATE_REQUIRED:%:%', v_product_id, v_size_option_id using errcode = '23514';
      end if;

      select size_entry.value
      into v_size
      from public.size_guide_templates template
      cross join lateral jsonb_array_elements(template.sizes) size_entry(value)
      where template.id = v_template_id
        and size_entry.value->>'id' = v_size_option_id
      limit 1;

      if v_size is null then
        raise exception 'CATALOG_UNKNOWN_SIZE_OPTION:%:%', v_product_id, v_size_option_id using errcode = '23514';
      end if;

      if coalesce((v_size->>'isActive')::boolean, true) = false then
        raise exception 'CATALOG_ARCHIVED_SIZE_OPTION:%:%', v_product_id, v_size_option_id using errcode = '23514';
      end if;
    end loop;
  end loop;
end;
$function$;

revoke all on function private.validate_catalog_snapshot_payload(jsonb) from public, anon, authenticated;
