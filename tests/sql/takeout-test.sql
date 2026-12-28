-- Checks takeout.sql on the throwaway test database (run by tests/sql-apply.sh). Rolled back at the end.
\set ON_ERROR_STOP 1
begin;
do $$ declare x text; begin
  -- every table is either in the download or left out on purpose
  select string_agg(c.relname, ', ') into x from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
    and not public.takeout_tables() ? c.relname and not c.relname = any(public.takeout_left_out());
  if x is not null then raise exception 'add these tables to one of the lists in takeout.sql: %', x; end if;
  select string_agg(k, ', ') into x from jsonb_object_keys(public.takeout_tables()) k where k = any(public.takeout_left_out());
  if x is not null then raise exception 'in both lists: %', x; end if;
  -- anything that looks like a secret stays behind
  select string_agg(c.relname || '.' || a.attname, ', ') into x from pg_class c join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
    where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and public.takeout_tables() ? c.relname
      and a.attname ~ '(token|secret|password|private_key|pin_hash|key_hash|cron_key)' and not (public.takeout_tables() -> c.relname) ? a.attname;
  if x is not null then raise exception 'secret columns in the download: %', x; end if;
end $$;
insert into public.desk_members (email, role, name) values ('owner@test.local','owner','Olive'), ('mgr@test.local','manager','Max')
  on conflict (email) do update set role = excluded.role;
delete from public.team_voice; delete from public.app_photos;
insert into public.app_photos (id, data, taken_by) select 'p' || lpad(g::text, 2, '0'), 'data:image/png;base64,AA==', 'x@test.local' from generate_series(1, 7) g;
create or replace function pg_temp.be(e text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('email', e, 'sub', '00000000-0000-0000-0000-000000000001')::text, true) $$;
grant execute on function pg_temp.be(text) to authenticated;
set local role authenticated;
do $$ declare d jsonb; bad boolean; part text; begin
  perform pg_temp.be('mgr@test.local');
  perform public.voice_send('{"kind":"gripe","said":"No name on this","anon":true,"key":"0123456789abcdef0123456789abcdef"}');
  perform public.voice_send('{"kind":"idea","said":"A named one"}');
  bad := true; begin perform public.takeout_parts(); exception when others then bad := false; end;
  if bad then raise exception 'a manager listed the download'; end if;
  bad := true; begin perform public.takeout_rows('vendors'); exception when others then bad := false; end;
  if bad then raise exception 'a manager read the download'; end if;
  perform pg_temp.be('owner@test.local');
  for part in select x ->> 't' from jsonb_array_elements(public.takeout_parts()) x loop perform public.takeout_rows(part, 0, 5); end loop;
  d := public.takeout_rows('app_photos', 0, 5) || public.takeout_rows('app_photos', 5, 5);
  if (select count(distinct x ->> 'id') from jsonb_array_elements(d) x) <> 7 then raise exception 'pages missed or repeated a photo: %', d; end if;
  d := public.takeout_rows('team_voice');
  if jsonb_array_length(d) <> 2 or d::text ~ 'mgr@test|key_hash|by_email' then raise exception 'team posts say who sent them: %', d; end if;
  foreach part in array array['shopify_conn', 'desk_pins', 'pg_authid', 'vendors; drop table x'] loop
    bad := true; begin perform public.takeout_rows(part); exception when others then bad := false; end;
    if bad then raise exception 'handed out %', part; end if;
  end loop;
end $$;
reset role;
rollback;
\echo takeout: owner only, every table accounted for, no keys or hidden names
