-- Existing owner policies continue to control ordinary Kilo web and mobile sessions.
-- OAuth clients receive the authenticated database role with a client_id JWT claim.
do $$
declare
  table_name text;
  first_party text := '(select auth.jwt() ->> ''client_id'') is null';
begin
  foreach table_name in array array[
    'body_measurements', 'custom_exercises', 'routine_folders',
    'routines', 'user_profiles', 'workouts'
  ] loop
    execute format('create policy kilo_oauth_no_insert on public.%I as restrictive for insert to authenticated with check (%s)', table_name, first_party);
    execute format('create policy kilo_oauth_no_update on public.%I as restrictive for update to authenticated using (%s) with check (%s)', table_name, first_party, first_party);
    execute format('create policy kilo_oauth_no_delete on public.%I as restrictive for delete to authenticated using (%s)', table_name, first_party);
  end loop;

  foreach table_name in array array['body_measurements', 'routine_folders', 'user_profiles'] loop
    execute format('create policy kilo_oauth_no_select on public.%I as restrictive for select to authenticated using (%s)', table_name, first_party);
  end loop;
end $$;
