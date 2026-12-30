-- Product photos move from 800x800 / 100 KB to 1200x1500 / 300 KB so they stay
-- sharp on the Storefront. Size guides and other media keep their limits.
update storage.buckets set file_size_limit = 307200 where id = 'product-images';

alter table public.product_images
  drop constraint if exists product_images_byte_size_check,
  add constraint product_images_byte_size_check
    check (byte_size is null or (byte_size >= 0 and byte_size <= 307200));

do $migration$
declare
  v_function regprocedure;
  v_definition text;
begin
  foreach v_function in array array[
    'public.replace_catalog_snapshot(bigint,jsonb,jsonb)'::regprocedure,
    'public.replace_product_images_metadata(bigint,text,jsonb)'::regprocedure,
    'public.replace_product_images_metadata_internal(bigint,text,jsonb)'::regprocedure
  ] loop
    v_definition := pg_get_functiondef(v_function);
    if position('v_byte_size > 102400' in v_definition) = 0 then
      raise exception 'Expected image size guard missing in %', v_function;
    end if;
    execute replace(replace(v_definition,
      'v_byte_size > 102400', 'v_byte_size > 307200'),
      'exceeds the 100 KB limit', 'exceeds the 300 KB limit');
  end loop;
end
$migration$;
