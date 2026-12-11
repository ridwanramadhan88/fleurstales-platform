-- Storefront sales toggles: public read, catalog editors write, florists
-- cannot, unknown occasions are dropped. Rolls back.
begin;

do $static$
begin
  if has_function_privilege('anon', 'public.save_storefront_catalog_settings(jsonb)', 'EXECUTE') then
    raise exception 'Anonymous visitors must not change storefront sales settings';
  end if;
  if not has_table_privilege('anon', 'public.storefront_catalog_settings', 'SELECT') then
    raise exception 'The Storefront must be able to read sales settings';
  end if;
  if has_table_privilege('anon', 'public.storefront_catalog_settings', 'UPDATE')
     or has_table_privilege('authenticated', 'public.storefront_catalog_settings', 'UPDATE') then
    raise exception 'Sales settings must only change through the RPC';
  end if;
end
$static$;

insert into auth.users(instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change, email_change_token_new)
values
  ('00000000-0000-0000-0000-000000000000', 'e2000000-0000-4000-8000-0000000000b1', 'authenticated', 'authenticated', 'st-manager@fleurstales.test', '', now(), '{}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'e2000000-0000-4000-8000-0000000000b2', 'authenticated', 'authenticated', 'st-florist@fleurstales.test', '', now(), '{}', '{}', now(), now(), '', '', '', '');
insert into public.staff_access_profiles(user_id, employee_id, display_name, role, is_active, username, email, branch_id) values
  ('e2000000-0000-4000-8000-0000000000b1', 'emp-st-manager', 'ST Manajer', 'manager', true, 'st-manager', 'st-manager@fleurstales.test', null),
  ('e2000000-0000-4000-8000-0000000000b2', 'emp-st-florist', 'ST Florist', 'florist', true, 'st-florist', 'st-florist@fleurstales.test', 'Kedamaian');
insert into public.occasions(id, name, prefix, sort_order) values ('st-xmas', 'ST Natal', 'STX', 99);

select set_config('request.jwt.claims', '{"sub":"e2000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
set local role authenticated;

do $editor$
declare
  v_saved jsonb;
begin
  v_saved := public.save_storefront_catalog_settings(jsonb_build_object(
    'sellRegular', false,
    'sellSeasonal', true,
    'seasonalOccasionIds', jsonb_build_array('st-xmas', 'does-not-exist'),
    'hiddenOccasionIds', jsonb_build_array(),
    'hiddenArrangementTypes', jsonb_build_array(' Bouquet ', '')
  ));
  if (v_saved->>'sellRegular')::boolean or not (v_saved->>'sellSeasonal')::boolean then
    raise exception 'Groups not saved: %', v_saved;
  end if;
  if v_saved->'seasonalOccasionIds' <> '["st-xmas"]'::jsonb then
    raise exception 'Unknown occasions must be dropped: %', v_saved->'seasonalOccasionIds';
  end if;
  if v_saved->'hiddenArrangementTypes' <> '["Bouquet"]'::jsonb then
    raise exception 'Arrangement types must be trimmed: %', v_saved->'hiddenArrangementTypes';
  end if;
end
$editor$;

reset role;
select set_config('request.jwt.claims', '{"sub":"e2000000-0000-4000-8000-0000000000b2","role":"authenticated"}', true);
set local role authenticated;

do $florist$
begin
  begin
    perform public.save_storefront_catalog_settings('{"sellRegular": true}'::jsonb);
    raise exception 'A florist must not change storefront sales settings';
  exception when insufficient_privilege then
    null;
  end;
end
$florist$;

reset role;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;

do $public$
begin
  if not exists (select 1 from public.storefront_catalog_settings where id = 'primary' and not sell_regular and 'st-xmas' = any(seasonal_occasion_ids)) then
    raise exception 'The Storefront cannot read the saved settings';
  end if;
end
$public$;

rollback;
