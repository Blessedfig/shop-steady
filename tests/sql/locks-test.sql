-- The holes from the Dec 24 2026 security check, tried again on the throwaway test database (run by tests/sql-apply.sh).
-- Each part first does what an honest person does, then what a dishonest one tried. The test database has the same default
-- rights Supabase gives its web roles (stub-supabase.sql), because that is where the first one came from.
\set ON_ERROR_STOP 1
\set QUIET 1
\pset tuples_only on
\o /dev/null
begin;
create table public.t_said (what text); grant all on public.t_said to public;
-- become a signed-in person, exactly like the web API
create function public.t_be(who text) returns void language plpgsql as $$ begin
  reset role;
  perform set_config('request.jwt.claims', case when who = 'anon' then '{"role":"anon"}' else jsonb_build_object('email', who || '@test.local', 'role', 'authenticated', 'sub',
    '00000000-0000-0000-0000-0000000000' || case who when 'owner' then 'a1' when 'mgr' then 'a2' when 'lead' then 'a3' when 'kay' then 'a4' when 'lee' then 'a5' when 'desk' then 'a6' else 'a9' end)::text end, true);
  if who = 'anon' then set local role anon; else set local role authenticated; end if; end $$;
create function public.t_try(q text) returns text language plpgsql as $$ begin execute q; return 'ok'; exception when others then return sqlerrm; end $$;
create function public.t_is(got anyelement, want anyelement, msg text) returns void language plpgsql as $$ begin
  if got is distinct from want then raise exception '%: got %, wanted %', msg, got, want; end if; end $$;
create function public.t_doc(k text) returns jsonb language sql security definer as $$ select data from public.app_docs where key = k $$;
create function public.t_save(k text, d jsonb) returns text language plpgsql as $$ begin
  perform public.save_doc(k, d, public.t_ver(k)); return 'ok'; exception when others then return sqlerrm; end $$;
create function public.t_ver(k text) returns bigint language sql security definer as $$ select version from public.app_docs where key = k $$;
create function public.t_read(k text) returns jsonb language sql as $$ select data from public.read_docs(array[k]) $$;
create function public.t_ago(h numeric) returns text language sql as $$ select to_char((now() - h * interval '1 hour') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') $$;

insert into auth.users (id, email) select ('00000000-0000-0000-0000-0000000000' || x.i)::uuid, x.e || '@test.local' from (values ('a1','owner'),('a2','mgr'),('a3','lead'),('a4','kay'),('a5','lee'),('a6','desk'),('a9','stranger')) x(i, e) on conflict do nothing;
delete from public.desk_pin_fails; delete from public.desk_pins; delete from public.desk_members;
insert into public.desk_members (email, role, name) values ('owner@test.local','owner','Olive'), ('mgr@test.local','manager','Max'), ('lead@test.local','lead','Lou'), ('kay@test.local','staff','Kay'), ('lee@test.local','staff','Lee'), ('desk@test.local','staff','Front desk');
select set_config('stube.allow_delete', 'on', true); delete from public.app_docs; delete from public.app_docs_history; select set_config('stube.allow_delete', '', true);
insert into public.app_docs (key, data) values
 ('pay', '{"people":{"p1":{"rate":15,"email":"kay@test.local"},"p2":{"rate":16,"email":"lee@test.local"},"m1":{"rate":20,"email":"mgr@test.local"},"l1":{"rate":17,"email":"lead@test.local"}}}'),
 ('shifts', jsonb_build_object('v', 1, 'opts', '{"main":{"phone":true}}'::jsonb,
   'team', '{"main":[{"id":"o1","n":"Olive","tier":"owner"},{"id":"m1","n":"Max","tier":"manager"},{"id":"l1","n":"Lou","tier":"lead"},{"id":"p1","n":"Kay","tier":"staff"},{"id":"p2","n":"Lee","tier":"staff"}]}'::jsonb,
   'punches', jsonb_build_object('main', jsonb_build_array(
     jsonb_build_object('id','a1','pid','p1','who','Kay','in',public.t_ago(192),'out',public.t_ago(190)),
     jsonb_build_object('id','b1','pid','p2','who','Lee','in',public.t_ago(170),'out',public.t_ago(168)),
     jsonb_build_object('id','c1','pid','m1','who','Max','in',public.t_ago(100),'out',public.t_ago(92))))));

-- ---------- 1. what Supabase's default rights open ----------
insert into public.vendors (name, status, order_url) values ('Ingram','Active','https://real.example');
select public.t_be('anon');
do $$ begin
  perform public.t_is(public.t_try($q$insert into public.vendor_directory (name, status) values ('Fake','Active')$q$) like '%permission denied%', true, 'a stranger added a vendor');
  perform public.t_is(public.t_try($q$insert into public.vendors (name, status) values ('Fake','Active')$q$) = 'ok', false, 'a stranger added a vendor straight to the table');
end $$;
select public.t_be('kay');
do $$ begin
  perform public.t_is((select count(*)::int from public.vendor_directory where name = 'Ingram'), 1, 'staff still read the vendor list');
  perform public.t_is(public.t_try($q$update public.vendor_directory set order_url = 'https://evil.example'$q$) = 'ok', false, 'staff changed a vendor');
  perform public.t_is(public.t_try($q$delete from public.vendor_directory$q$) = 'ok', false, 'staff deleted a vendor');
end $$;
-- the old way back in: an update that hands the rights out again. The table's own guard still says no.
reset role; grant all on public.vendor_directory to anon, authenticated; select public.t_be('kay');
do $$ begin perform public.t_is(public.t_try($q$update public.vendor_directory set order_url = 'https://evil.example'$q$), 'manager-only', 'the guard on vendors'); end $$;
select public.t_be('mgr');
do $$ begin
  update public.vendors set order_url = 'https://new.example' where name = 'Ingram';
  perform public.t_is((select order_url from public.vendors where name = 'Ingram'), 'https://new.example', 'a manager changes a vendor');
end $$;
reset role;
do $$ declare bad text; begin
  -- nothing else: no view the web can write through, no table without row level security
  select string_agg(c.relname || ' (' || r || ')', ', ') into bad from pg_class c, unnest(array['anon','authenticated']) r
   where c.relnamespace = 'public'::regnamespace and c.relkind in ('v','m') and c.relname <> 'vendor_directory'
     and (has_table_privilege(r, c.oid, 'insert') or has_table_privilege(r, c.oid, 'update') or has_table_privilege(r, c.oid, 'delete'));
  if bad is not null then raise exception 'views the web may write to: %', bad; end if;
  select string_agg(relname, ', ') into bad from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r','p') and not relrowsecurity and relname <> 't_said';
  if bad is not null then raise exception 'tables without row level security: %', bad; end if;
  -- a check like "role <> 'owner'" lets someone with no role at all through
  select string_agg(p.oid::regprocedure::text, ', ') into bad from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosrc ~ '(my_role|listed_role)\(\)\s*(<>|!=|not in)';
  if bad is not null then raise exception 'these let a stranger through (use "is distinct from"): %', bad; end if;
end $$;
select public.t_be('stranger');
do $$ begin
  perform public.t_is(public.t_try($q$select public.online_save_rules('{"enabled":true}')$q$), 'owner-only', 'a customer changed the online store rules');
end $$;
reset role; do $$ begin perform public.t_is(public.t_try($q$update public.online_rules set enabled = true$q$), 'owner-only', 'the guard on online_rules'); end $$; -- still the stranger's sign-in, by any other way in
select set_config('request.jwt.claims', '', true); update public.online_rules set updated_at = now(); -- a timer still can
select public.t_be('owner'); select public.online_save_rules('{"min_available":3}');
select public.social_team_set('main', 'lee@test.local', true, true); select public.remove_member('  Lee@test.local ');
reset role; do $$ begin perform public.t_is((select count(*)::int from public.social_team where email = 'lee@test.local'), 0, 'someone removed stays on the social media list'); end $$;
select public.t_be('owner'); do $$ begin perform public.t_is(public.t_try($q$select public.social_team_set('main', 'lee@test.local', true, true)$q$) like 'Give them a login%', true, 'someone with no login on the social media list'); end $$;
select public.set_member('lee@test.local', 'staff', 'Lee');
do $$ begin perform public.t_is(public.t_try($q$select public.set_member('  owner@test.local ', 'staff')$q$), 'Keep at least one owner', 'the only owner demoted by a space'); end $$;
insert into public.t_said values (public.voice_send('{"said":"The back door sticks","kind":"concern"}')::text);
select public.t_be('stranger');
do $$ begin
  perform public.t_is(public.t_try(format($q$select public.voice_answer(%L, '{"outcome":"no","why":"Forged by an outsider"}')$q$, (select what from public.t_said))), 'not-found', 'an outsider answered a Team voice post');
end $$;
-- a sign-in with no email is not the timer
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000a9"}', true);
do $$ begin
  perform public.t_is(public.t_try('select public.catalog_from_shopify()'), 'manager-only', 'no email ran the hourly timer');
  perform public.t_is(public.t_try('select public.auto_receive_from_shopify()'), 'manager-only', 'no email ran the check-in timer');
end $$;
reset role; select set_config('request.jwt.claims', '', true); select public.catalog_from_shopify(); select public.auto_receive_from_shopify(); -- the timers themselves
select set_config('request.jwt.claims', '{"role":"service_role"}', true); select public.catalog_from_shopify();

-- ---------- 2. paid hours ----------
create function public.t_punch(p jsonb) returns text language plpgsql as $$ declare d jsonb := public.t_read('shifts'); begin
  return public.t_save('shifts', jsonb_set(d, '{punches,main}', (d #> '{punches,main}') || p)); end $$;
create function public.t_n(i text) returns int language sql security definer as $$ select count(*)::int from public.app_docs, jsonb_array_elements(data #> '{punches,main}') p where key = 'shifts' and p ->> 'id' = i $$;
create function public.t_asks(i text) returns int language sql security definer as $$ select count(*)::int from public.app_docs, jsonb_array_elements(coalesce(data #> '{pendOK,main}', '[]')) p where key = 'shifts' and (p ->> 'pu' = i or i is null) and p ->> 'done' is null $$;
-- the save goes through, the punches stay as they were, and one more ask waits; sent again, it is not asked twice
create function public.t_held(p jsonb, msg text) returns void language plpgsql as $$ declare was jsonb := public.t_doc('shifts') #> '{punches,main}'; n int := public.t_asks(null); begin
  perform public.t_is(public.t_punch(p), 'ok', msg || ' stopped the whole save'); perform public.t_punch(p);
  perform public.t_is(public.t_doc('shifts') #> '{punches,main}', was, msg); perform public.t_is(public.t_asks(null), n + 1, msg || ', asks'); end $$;
select public.t_be('kay');
do $$ declare d jsonb; begin
  -- honest: clock in, break, clock out; and a shift from an offline phone that arrives late
  perform public.t_is(public.t_punch(jsonb_build_object('id','k1','pid','p1','who','Kay','in',public.t_ago(9),'out',public.t_ago(5),'via','phone','brk',0)), 'ok', 'a late offline shift');
  perform public.t_is(public.t_punch(jsonb_build_object('id','k2','pid','p1','who','Kay','in',public.t_ago(0.01),'out',null)), 'ok', 'clock in');
  d := public.t_read('shifts');
  d := jsonb_set(d, '{punches,main}', (select jsonb_agg(case when p ->> 'id' = 'k2' then p || jsonb_build_object('out', public.t_ago(0), 'outVia', 'phone', 'breaks', '[]'::jsonb) else p end) from jsonb_array_elements(d #> '{punches,main}') p));
  perform public.t_is(public.t_save('shifts', d), 'ok', 'clock out');
  -- the holes. The save goes through (good punches in it must not be lost), but no hours are added: the odd one waits for an OK
  perform public.t_held(jsonb_build_object('id','a1','pid','p1','who','Kay','in',public.t_ago(200),'out',public.t_ago(185)), 'an old id added hours to a past day');
  perform public.t_held(jsonb_build_object('pid','p1','who','Kay','in',public.t_ago(3),'out',public.t_ago(1)), 'a punch with no id');
  perform public.t_held(jsonb_build_object('id','x2','pid','p1','who','Kay','in',public.t_ago(8),'out',public.t_ago(1)), 'time on top of time');
  perform public.t_held(jsonb_build_object('id','x3','who','kay','in',public.t_ago(8),'out',public.t_ago(6)), 'the same person by name only');
  perform public.t_held(jsonb_build_object('id','x6','pid','p1','who','Kay','in',public.t_ago(30),'out',public.t_ago(29)), 'a past day');
  perform public.t_held(jsonb_build_object('id','x7','pid','p1','who','Kay','in',public.t_ago(3),'out',left(public.t_ago(2),19)), 'a time with no time zone');
  perform public.t_held(jsonb_build_object('id','x8','pid','p1','who','Kay','in',public.t_ago(3),'out',public.t_ago(-3)), 'time that has not happened yet');
  perform public.t_held(jsonb_build_object('id','x9','pid','p1','who','Kay','in',public.t_ago(4),'out',public.t_ago(1),'added','{"why":"x"}'::jsonb), 'marked as added by a manager');
  d := public.t_doc('shifts') #> '{punches,main}';
  perform public.t_is(public.t_punch('{"id":"y1","pid":"p1","who":"Kay","in":"yesterday-ish","out":null}'), 'ok', 'junk'); perform public.t_is(public.t_doc('shifts') #> '{punches,main}', d, 'junk was stored');
  perform public.t_punch(jsonb_build_object('id','y2','pid','p1','who','Kay','in',public.t_ago(-2),'out',null)); perform public.t_is(public.t_doc('shifts') #> '{punches,main}', d, 'a start still to come was stored');
  -- one new id twice, and clocked in twice at once: one of them counts
  perform public.t_punch(jsonb_build_array(jsonb_build_object('id','x1','pid','p1','who','Kay','in',public.t_ago(3),'out',public.t_ago(2)), jsonb_build_object('id','x1','pid','p1','who','Kay','in',public.t_ago(1.9),'out',public.t_ago(1))));
  perform public.t_is(public.t_n('x1'), 1, 'one new id twice');
  perform public.t_punch(jsonb_build_array(jsonb_build_object('id','x4','pid','p1','who','Kay','in',public.t_ago(0),'out',null), jsonb_build_object('id','x5','pid','p1','who','Kay','in',public.t_ago(0),'out',null)));
  perform public.t_is(public.t_n('x4') + public.t_n('x5'), 1, 'clocked in twice at once');
  -- at another location at the same time; two people with one name, each on their own list, are two people
  d := public.t_read('shifts');
  perform public.t_save('shifts', jsonb_set(d, '{punches,stays}', jsonb_build_array(jsonb_build_object('id','s1','pid','p1','who','Kay','in',public.t_ago(8),'out',public.t_ago(6)))));
  perform public.t_is(public.t_doc('shifts') #> '{punches,stays}', '[]'::jsonb, 'paid at two locations at once');
  -- somebody else working at the same time is fine
  perform public.t_is(public.t_punch(jsonb_build_object('id','l1','pid','p2','who','Lee','in',public.t_ago(8),'out',null)), 'ok', 'two people at once');
end $$;
-- a record that already has a repeated id (from before): honest saves go through, and nothing is lost
reset role; select set_config('request.jwt.claims', '', true);
update public.app_docs set data = jsonb_set(data, '{punches,main}', (data #> '{punches,main}') || jsonb_build_array(jsonb_build_object('id','a1','pid','p1','who','Kay','in',public.t_ago(200),'out',public.t_ago(185)), jsonb_build_object('id','bad','pid','p2','who','Lee','in','not a time','out',null))), version = version + 1 where key = 'shifts';
do $$ declare n int := jsonb_array_length(public.t_doc('shifts') #> '{punches,main}'); d jsonb; w text; begin
  foreach w in array array['kay','desk','lead'] loop
    perform public.t_be(w); d := public.t_read('shifts');
    -- the app's merge folds two records with one id into one: do the same
    d := jsonb_set(d, '{punches,main}', (select jsonb_agg(p order by i) from (select distinct on (p ->> 'id') p, i from jsonb_array_elements(d #> '{punches,main}') with ordinality x(p, i) order by p ->> 'id', i desc) z));
    d := d || jsonb_build_object('note', w);
    perform public.t_is(public.t_save('shifts', d), 'ok', 'an honest save by ' || w || ' over a repeated id');
    perform public.t_is(jsonb_array_length(public.t_doc('shifts') #> '{punches,main}'), n, 'punches kept after ' || w);
  end loop; end $$;
select public.t_be('lead');
do $$ declare d jsonb := public.t_read('shifts'); begin
  d := jsonb_set(d, '{punches,main}', (select jsonb_agg(p) from jsonb_array_elements(d #> '{punches,main}') p where p ->> 'id' <> 'b1'));
  perform public.t_is(public.t_save('shifts', d), 'ok', 'the save itself'); perform public.t_is(public.t_n('b1'), 1, 'a lead removed a finished punch');
end $$;

-- a tablet that was offline: yesterday's shift waits for an OK, a coworker's good punch in the same save is stored, and so is the tick
select public.t_be('desk');
do $$ declare d jsonb := public.t_read('shifts'); a jsonb; k text; begin
  perform public.t_is(public.t_save('shifts', jsonb_set(d, '{punches,main}', (d #> '{punches,main}') || jsonb_build_array(
    jsonb_build_object('id','late1','pid','p1','who','Kay','in',public.t_ago(26),'out',public.t_ago(18)), jsonb_build_object('id','good1','pid','l1','who','Lou','in',public.t_ago(2),'out',null))) || '{"checks":{"x":1}}'), 'ok', 'a late tablet');
  perform public.t_is(public.t_n('good1') || ' ' || public.t_n('late1') || ' ' || public.t_asks('late1') || ' ' || (public.t_doc('shifts') #>> '{checks,x}'), '1 0 1 1', 'the good one stored, the late one waiting');
  perform public.t_is((select count(*)::int from jsonb_array_elements(public.t_read('shifts') #> '{pendOK,main}') p where p ->> 'pu' = 'late1'), 1, 'the tablet that sent it can say so');
  perform public.t_be('lee'); perform public.t_is(coalesce(public.t_read('shifts') #>> '{pendOK,main}', '') ~ 'late1', false, 'another clerk does not see it');
  -- staff can't OK it; a manager can, for somebody else
  perform public.t_be('kay'); d := public.t_read('shifts'); perform public.t_is(d #>> '{pendOK,main}' ~ 'late1', true, 'Kay sees her own');
  perform public.t_save('shifts', jsonb_set(d, '{pendOK,main}', (select jsonb_agg(p || '{"done":"ok"}') from jsonb_array_elements(d #> '{pendOK,main}') p))); perform public.t_is(public.t_asks('late1'), 1, 'staff OK''d their own time');
  perform public.t_be('mgr'); d := public.t_read('shifts'); a := (select p from jsonb_array_elements(d #> '{pendOK,main}') p where p ->> 'pu' = 'late1');
  d := jsonb_set(d, '{pendOK,main}', (select jsonb_agg(case when p ->> 'pu' = 'late1' then p || '{"done":"ok","doneBy":"Olive"}' else p end order by i) from jsonb_array_elements(d #> '{pendOK,main}') with ordinality x(p, i)));
  d := jsonb_set(d, '{punches,main}', (d #> '{punches,main}') || (jsonb_build_object('id','late1','brk',0,'via','added','added','{"by":"Max"}'::jsonb) || jsonb_build_object('pid', a -> 'pid', 'who', a -> 'who', 'in', a -> 'in', 'out', a -> 'out')));
  perform public.t_is(public.t_save('shifts', d), 'ok', 'a manager OKs it'); perform public.t_is(public.t_n('late1') || ' ' || public.t_asks('late1'), '1 0', 'it counts now');
  perform public.t_is((select p ->> 'doneBy' from jsonb_array_elements(public.t_doc('shifts') #> '{pendOK,main}') p where p ->> 'pu' = 'late1'), 'Max', 'and says who');
  -- a manager's own late one only the owner answers
  perform public.t_be('desk'); perform public.t_punch(jsonb_build_object('id','late2','pid','m1','who','Max','in',public.t_ago(40),'out',public.t_ago(32)));
  perform public.t_be('mgr'); d := public.t_read('shifts');
  perform public.t_save('shifts', jsonb_set(d, '{pendOK,main}', (select jsonb_agg(p || '{"done":"ok"}') from jsonb_array_elements(d #> '{pendOK,main}') p where p ->> 'pu' = 'late2'))); perform public.t_is(public.t_asks('late2'), 1, 'a manager OK''d their own late time');
  -- a manager types a time with no time zone for somebody: not stored as it is
  perform public.t_punch(jsonb_build_object('id','z1','pid','p2','who','Lee','in',left(public.t_ago(50),19),'out',left(public.t_ago(49),19))); perform public.t_is(public.t_n('z1') || ' ' || public.t_asks('z1'), '0 1', 'no time zone, by a manager');
end $$;
-- breaks: a finished one stays, a running one can only be ended, and clocking out ends it
reset role; select set_config('request.jwt.claims', '', true);
create function public.t_brk(b jsonb, o text) returns jsonb language plpgsql as $$ declare d jsonb := public.t_read('shifts'); begin
  perform public.t_save('shifts', jsonb_set(d, '{punches,main}', (select jsonb_agg(case when p ->> 'id' = 'br' then case when b is null then p - 'breaks' else p || jsonb_build_object('breaks', b) end || jsonb_build_object('out', o) else p end order by i) from jsonb_array_elements(d #> '{punches,main}') with ordinality x(p, i))));
  return (select p from jsonb_array_elements(public.t_doc('shifts') #> '{punches,main}') p where p ->> 'id' = 'br'); end $$;
create table public.t_keep as select data from public.app_docs where key = 'shifts';
select public.t_be('lee');
do $$ declare b1 jsonb := jsonb_build_object('s', public.t_ago(5), 'e', public.t_ago(3)); b2 jsonb := jsonb_build_object('s', public.t_ago(1), 'e', null); o text := public.t_ago(0); begin
  reset role; perform set_config('request.jwt.claims', '', true); update public.app_docs set data = jsonb_set(data, '{punches,main}', jsonb_build_array(jsonb_build_object('id','br','pid','p2','who','Lee','in',public.t_ago(9),'out',null,'breaks',jsonb_build_array(b1, b2)))) where key = 'shifts'; perform public.t_be('lee');
  perform public.t_is(public.t_brk(jsonb_build_array(b1, b2 || jsonb_build_object('e', public.t_ago(0.5))), null) #>> '{breaks,1,e}', public.t_ago(0.5), 'a break is ended');
  perform public.t_is(public.t_brk(jsonb_build_array(b1 || jsonb_build_object('e', public.t_ago(4.9))), null) -> 'breaks' @> jsonb_build_array(b1), true, 'a finished break made shorter');
  perform public.t_is(public.t_brk('[]', o) -> 'breaks' @> jsonb_build_array(b1), true, 'an unpaid break wiped at clock out');
  reset role; perform set_config('request.jwt.claims', '', true); update public.app_docs set data = jsonb_set(data, '{punches,main,0}', jsonb_build_object('id','br','pid','p2','who','Lee','in',public.t_ago(9),'out',null,'breaks',jsonb_build_array(b2))) where key = 'shifts'; perform public.t_be('lee');
  perform public.t_is(public.t_brk(null, o) #>> '{breaks,0,e}', o, 'clocked out with a break still running');
  -- fixp15 (p32): Undo the break. Dropping a running break is put back (the bug); ending it at its own start is kept.
  reset role; perform set_config('request.jwt.claims', '', true); update public.app_docs set data = jsonb_set(data, '{punches,main,0}', jsonb_build_object('id','br','pid','p2','who','Lee','in',public.t_ago(9),'out',null,'breaks',jsonb_build_array(b2))) where key = 'shifts'; perform public.t_be('lee');
  perform public.t_is(public.t_brk('[]', null) #>> '{breaks,0,e}', null, 'a running break dropped by a clerk comes back');
  perform public.t_is(public.t_brk(jsonb_build_array(b2 || jsonb_build_object('e', b2 ->> 's', 'undo', true)), null) -> 'breaks', jsonb_build_array(b2 || jsonb_build_object('e', b2 ->> 's', 'undo', true)), 'Undo the break: ended at its start, kept');
  -- an old open punch with no id, clocked out by the store tablet
  reset role; perform set_config('request.jwt.claims', '', true); update public.app_docs set data = jsonb_set(data, '{punches,main}', jsonb_build_array(jsonb_build_object('pid','p2','who','Lee','in',public.t_ago(9),'out',null))) where key = 'shifts'; perform public.t_be('desk');
  perform public.t_save('shifts', jsonb_set(public.t_read('shifts'), '{punches,main,0,out}', to_jsonb(o)));
  perform public.t_is(public.t_doc('shifts') #> '{punches,main}', jsonb_build_array(jsonb_build_object('pid','p2','who','Lee','in',public.t_ago(9),'out',o)), 'an open punch with no id');
end $$;
reset role; select set_config('request.jwt.claims', '', true); update public.app_docs set data = (select data from public.t_keep), version = version + 1 where key = 'shifts'; drop table public.t_keep;

-- ---------- 4. levels ----------
reset role;
create function public.t_team(set_ jsonb, who text) returns jsonb language sql as $$ select jsonb_set(public.t_read('shifts'), '{team,main}', (select jsonb_agg(case when p ->> 'id' = who then p || set_ else p end order by i) from jsonb_array_elements(public.t_read('shifts') #> '{team,main}') with ordinality x(p, i))) $$;
create function public.t_tier(who text) returns text language sql security definer as $$ select p ->> 'tier' from public.app_docs, jsonb_array_elements(data #> '{team,main}') p where key = 'shifts' and p ->> 'id' = who $$;
do $$ declare w text; d jsonb; team jsonb := public.t_doc('shifts') #> '{team,main}'; begin
  foreach w in array array['kay','desk','lead'] loop
    perform public.t_be(w);
    perform public.t_is(public.t_save('shifts', public.t_team('{"tier":"owner","rate":99,"n":"Boss"}', 'p1')), 'ok', 'the save itself goes through');
    perform public.t_is(public.t_doc('shifts') #> '{team,main}', team, w || ' changed the team list');
    perform public.t_save('shifts', public.t_team('{"id":"o1x"}', 'p1')); perform public.t_is(public.t_doc('shifts') #> '{team,main}', team, w || ' changed an id');
    perform public.t_save('shifts', public.t_read('shifts') - 'team'); perform public.t_is(public.t_doc('shifts') #> '{team,main}', team, w || ' emptied the team');
    perform public.t_save('shifts', public.t_read('shifts') || '{"opts":{"main":{"lockMin":600}}}'); perform public.t_is(public.t_doc('shifts') -> 'opts', '{"main":{"phone":true}}'::jsonb, w || ' changed the clock settings');
    d := public.t_read('shifts');
    perform public.t_save('shifts', jsonb_set(d, '{team,main}', (d #> '{team,main}') || jsonb_build_object('id', 'new-' || w, 'n', 'New ' || w, 'tier', 'owner')));
    perform public.t_is(public.t_tier('new-' || w), 'staff', 'someone new, added by ' || w); team := public.t_doc('shifts') #> '{team,main}';
  end loop;
  perform public.t_be('mgr');
  perform public.t_save('shifts', public.t_team('{"tier":"owner"}', 'm1')); perform public.t_is(public.t_tier('m1'), 'manager', 'a manager made themselves owner');
  perform public.t_save('shifts', public.t_team('{"tier":"staff"}', 'o1')); perform public.t_is(public.t_tier('o1'), 'owner', 'a manager demoted the owner');
  perform public.t_save('shifts', public.t_team('{"tier":"lead"}', 'p2')); perform public.t_is(public.t_tier('p2'), 'lead', 'a manager sets a level');
  perform public.t_save('shifts', public.t_team('{"tier":"manager"}', 'p2')); perform public.t_is(public.t_tier('p2'), 'lead', 'a manager made another manager');
  perform public.t_save('shifts', jsonb_set(public.t_read('shifts'), '{team,main}', (public.t_read('shifts') #> '{team,main}') || '[{"id":"nm","n":"Nia","tier":"manager"}]')); perform public.t_is(public.t_tier('nm'), 'lead', 'a manager added another manager');
  perform public.t_save('shifts', jsonb_set(public.t_read('shifts'), '{team,main}', (select jsonb_agg(value) from jsonb_array_elements(public.t_read('shifts') #> '{team,main}') where value ->> 'id' <> 'nm')));
  perform public.t_is(public.team_keep('[{"id":"p1","n":"Kay","tier":"staff"}]', '[{"id":"p1","n":"Kay","tier":"staff"},{"id":"m9","n":"Max","tier":"manager"}]', 3, '{}') -> 1 ->> 'tier', 'manager', 'the first manager on a new list');
  perform public.t_be('owner');
  perform public.t_save('shifts', public.t_team('{"tier":"staff"}', 'p2')); perform public.t_is(public.t_tier('p2'), 'staff', 'the owner sets a level');
end $$;

-- PINs
select public.t_be('owner'); select public.set_pin('main', 'o1', '975310');
do $$ begin perform public.t_is(public.set_pin('main', 'p1', '1111'), 'weak', 'an easy PIN is turned down');
  perform public.t_is(public.set_pin('main', 'p1', '123456'), 'weak', 'a run is turned down'); perform public.t_is(public.set_pin('main', 'p1', '1212'), 'weak', 'a pair again is turned down'); end $$;
-- p1 still has an easy PIN from before Dec 26: it keeps working
reset role; insert into public.desk_pins (site, person_id, pin_hash, legacy) values ('main', 'p1', crypt('1111', gen_salt('bf', 4)), false);
select public.t_be('mgr');
do $$ begin
  perform public.t_is(public.t_try($q$select public.set_pin('main','o1','4321')$q$), 'Only the owner can set the owner''s PIN.', 'a manager set the owner''s PIN');
  perform public.t_is(public.set_pin('main', 'p2', '2468'), 'ok', 'a manager sets a clerk''s PIN');
  for i in 1..5 loop perform public.check_pin('main', '000' || i); end loop;
  perform public.t_is(public.check_pin('main', '1111') ? 'locked', true, 'locked after 5');
  perform public.t_is(public.t_try('select public.clear_pin_locks()') like 'You can''t unlock your own login%', true, 'a manager unlocked themselves');
  perform public.t_is(public.check_pin('main', '1111') ? 'locked', true, 'still locked');
end $$;
do $$ begin
  for k in 1..4 loop
    perform public.t_be('desk'); for i in 1..5 loop perform public.check_pin('main', '000' || i); end loop;
    perform public.t_be('mgr'); perform public.t_is(public.t_try('select public.clear_pin_locks()') = 'ok', k <= 3, 'a manager unlocks the tablet, 3 times a day: ' || k);
  end loop;
  perform public.t_be('desk'); perform public.t_is(public.check_pin('main', '1111') ? 'locked', true, 'the fourth time it stays locked');
  perform public.t_be('owner'); perform public.t_is(public.clear_pin_locks() >= 1, true, 'the owner unlocks it');
  perform public.t_be('desk'); perform public.t_is(public.check_pin('main', '1111') ->> 'id', 'p1', 'and the right PIN works');
  -- a name tapped first: wrong PINs lock that name, not the counter
  perform public.t_be('owner'); perform public.set_pin('main', 'p2', '2468'); perform public.t_be('kay');
  perform public.t_is(public.check_pin('main', '2468', 'p1') ->> 'id', null::text, 'someone else''s PIN under this name is a miss, and it does not say whose');
  for i in 1..3 loop perform public.check_pin('main', '000' || i, 'p1'); end loop;
  perform public.t_is((public.check_pin('main', '0009', 'p1') ->> 'locked')::int > 14 * 60, true, 'the fifth miss locks the name, for 15 minutes');
  perform public.t_is(public.check_pin('main', '1111', 'p1') ? 'locked', true, 'even the right PIN waits');
  perform public.t_is(public.check_pin('main', '2468', 'p2') ->> 'id', 'p2', 'a coworker still taps in');
  perform public.t_is(public.check_pin('main', '2468') ->> 'id', 'p2', 'also without a name');
  for i in 1..4 loop perform public.check_pin('main', '000' || i, 'p2'); end loop;
  perform public.t_is(public.check_pin('main', '2468', 'p2') ->> 'id', 'p2', 'four typos, then the right PIN');
  for i in 1..4 loop perform public.check_pin('main', '000' || i, 'p2'); end loop;
  perform public.t_is(public.check_pin('main', '2468', 'p2') ->> 'id', 'p2', 'and the count started over');
  for i in 1..5 loop perform public.check_pin('main', '000' || i, 'p2'); perform public.check_pin('main', '000' || i, 'o1'); end loop;
  perform public.t_is(public.check_pin('main', '1111') ? 'locked', true, '15 misses over all names: the whole tablet waits');
  perform public.t_be('desk'); perform public.t_is(public.check_pin('main', '1111', 'p1') ->> 'id', 'p1', 'another device is not held up');
  perform public.t_be('mgr'); perform public.t_is(public.clear_pin_locks() >= 1, true, 'a manager unlocks it');
  perform public.t_be('kay'); perform public.t_is(public.check_pin('main', '1111', 'p1') ->> 'id', 'p1', 'and it works again');
  -- PINs typed with no name are counted apart: a passer-by's misses under "Someone else" never lock a tapped name (Dec 28 2026)
  perform public.t_be('desk'); for i in 1..5 loop perform public.check_pin('main', '000' || i); end loop;
  perform public.t_is(public.check_pin('main', '2468') ? 'locked', true, 'no name: waits after 5');
  perform public.t_is(public.check_pin('main', '2468', 'p2') ->> 'id', 'p2', 'the tapped name still gets in');
  perform public.t_be('owner'); perform public.clear_pin_locks();
  perform public.t_be('mgr'); for i in 1..5 loop perform public.check_pin('main', '000' || i, 'o1'); end loop;
  perform public.t_is(public.t_try('select public.clear_pin_locks()') like 'You can''t unlock your own login%', true, 'a manager can''t guess the owner''s PIN, unlock and guess again');
  perform public.t_be('desk'); for i in 1..3 loop perform public.check_pin('main', '000' || i, 'nobody'); end loop;
  perform public.t_is(public.check_pin('main', '0008', 'nobody') ? 'left', true, 'a made-up name counts on the login');
  -- the names on the tablet, and the level the server gives
  perform public.t_is(public.pins_who('main'), '{"o1":true,"p1":true,"p2":true}'::jsonb, 'who has a PIN');
  perform public.t_is(public.pins_weak('main'), null::text[], 'a clerk asks who has an easy PIN');
  perform public.t_be('mgr'); perform public.t_is(public.pins_weak('main'), '{p1}'::text[], 'the easy PIN that was typed right is on the manager''s list');
  perform public.t_be('desk');
  perform public.t_is(public.check_pin_level('main', 'o1'), 'owner', 'level of the owner'); perform public.t_is(public.check_pin_level('main', 'm1'), 'manager', 'level of the manager');
  perform public.t_is(public.check_pin_level('main', 'p1'), 'staff', 'level of a clerk'); perform public.t_is(public.check_pin_level('main', 'nobody'), null::text, 'level of nobody');
  perform public.t_be('stranger'); perform public.t_is(public.pins_who('main'), null::jsonb, 'an outsider asks who has a PIN');
  perform public.t_is(public.t_try($q$select public.check_pin_level('main','o1')$q$), 'not-member', 'an outsider asks for a level');
end $$;
-- the easy-PIN list shows a manager only the PINs they can change: not the owner's or another manager's, but their own
reset role; select set_config('request.jwt.claims', '', true);
update public.desk_pins set weak = true where site = 'main' and person_id = 'o1';
insert into public.desk_pins (site, person_id, pin_hash, weak) values ('main', 'm1', 'x', true), ('main', 'l1', 'x', true);
update public.desk_members set role = 'manager' where email = 'lead@test.local';
select public.t_be('mgr');
do $$ declare w text[] := public.pins_weak('main'); begin
  perform public.t_is('o1' = any(w), false, 'a manager is not told the owner has an easy PIN');
  perform public.t_is('l1' = any(w), false, 'a manager is not told another manager has an easy PIN');
  perform public.t_is('p1' = any(w), true, 'a manager still sees a clerk''s easy PIN');
  perform public.t_is('m1' = any(w), true, 'a manager sees their own easy PIN');
end $$;
select public.t_be('owner');
do $$ begin perform public.t_is((select array_agg(x order by x) from unnest(public.pins_weak('main')) x), '{l1,m1,o1,p1}'::text[], 'the owner sees every easy PIN'); end $$;
reset role; select set_config('request.jwt.claims', '', true);
update public.desk_members set role = 'lead' where email = 'lead@test.local';
delete from public.desk_pins where site = 'main' and person_id in ('m1', 'l1');
update public.desk_pins set weak = false where site = 'main' and person_id = 'o1';
-- a level faked before this file ran doesn't count when the person's own login says otherwise
reset role; select set_config('request.jwt.claims', '', true); update public.app_docs set data = jsonb_set(data, '{team,main,3,tier}', '"owner"'), version = version + 1 where key = 'shifts';
select public.t_be('desk'); do $$ begin perform public.t_is(public.check_pin_level('main', 'p1'), 'staff', 'a faked level'); end $$;
select public.t_be('mgr');
do $$ declare r text := 'ok'; i int := 0; begin
  while r = 'ok' and i < 80 loop i := i + 1; r := public.t_try(format($q$select public.set_pin('main','p2',%L)$q$, (5000 + i)::text)); end loop;
  perform public.t_is(r like 'That is a lot of PIN changes%' and i < 65, true, 'guessing the owner''s PIN by "taken"');
end $$;

-- ---------- 5. a manager's own pay and time ----------
reset role; select set_config('request.jwt.claims', '', true); update public.app_docs set data = jsonb_set(data, '{team,main,3,tier}', '"staff"'), version = version + 1 where key = 'shifts'; -- part 4 made Kay an owner on Team
select public.t_be('mgr');
do $$ declare d jsonb; n int; begin
  perform public.t_is(public.t_save('pay', '{"people":{"p1":{"rate":15.5,"email":"kay@test.local"},"p2":{"rate":16,"email":"mgr@test.local"},"m1":{"rate":95,"email":""},"l1":{"rate":17,"email":"lead@test.local"}}}'), 'ok', 'a manager saves pay');
  d := public.t_doc('pay') -> 'people';
  perform public.t_is(d #>> '{m1,rate}', '20', 'a manager changed their own rate'); perform public.t_is(d #>> '{m1,email}', 'mgr@test.local', 'a manager unlinked themselves');
  perform public.t_save('pay', jsonb_set(public.t_read('pay'), '{people,m1,hist}', '[{"rate":90,"from":""}]')); perform public.t_is(public.t_doc('pay') #> '{people,m1,hist}', null::jsonb, 'a linked manager wrote their own rate history');
  d := public.t_doc('pay') -> 'people';
  perform public.t_is(d #>> '{p1,rate}', '15.5', 'a manager sets a clerk''s rate'); perform public.t_is(d #>> '{p2,email}', 'lee@test.local', 'a manager took over a clerk''s entry');
  -- someone else's time: fixed. Their own: becomes an ask for the owner
  d := public.t_read('shifts');
  d := jsonb_set(d, '{punches,main}', (select jsonb_agg(case p ->> 'id' when 'b1' then p || jsonb_build_object('out', public.t_ago(167), 'edits', '[{"why":"forgot"}]'::jsonb)
                                                                       when 'c1' then p || jsonb_build_object('out', public.t_ago(80), 'edits', '[{"why":"stayed late"}]'::jsonb) else p end) from jsonb_array_elements(d #> '{punches,main}') p)
      || jsonb_build_object('id','c9','pid','m1','who','Max','in',public.t_ago(60),'out',public.t_ago(50),'via','added','added','{"why":"never tapped in"}'::jsonb));
  perform public.t_is(public.t_save('shifts', d), 'ok', 'a manager fixes times');
  d := public.t_doc('shifts');
  perform public.t_is((select p ->> 'out' from jsonb_array_elements(d #> '{punches,main}') p where p ->> 'id' = 'b1'), public.t_ago(167), 'a clerk''s time is fixed');
  perform public.t_is((select p ->> 'out' from jsonb_array_elements(d #> '{punches,main}') p where p ->> 'id' = 'c1'), public.t_ago(92), 'a manager changed their own finished time');
  perform public.t_is((select count(*)::int from jsonb_array_elements(d #> '{punches,main}') p where p ->> 'id' = 'c9'), 0, 'a manager added time for themselves');
  perform public.t_is((select string_agg(p ->> 'kind' || ':' || (p ->> 'why'), ', ' order by p ->> 'kind') from jsonb_array_elements(d #> '{pendOK,main}') p where p ->> 'done' is null and not p ? 'late'), 'add:never tapped in, fix:stayed late', 'both wait for the owner');
  -- they can't OK it themselves
  d := public.t_read('shifts');
  perform public.t_save('shifts', jsonb_set(d, '{pendOK,main}', (select jsonb_agg(p || '{"done":"ok","doneBy":"Olive"}') from jsonb_array_elements(d #> '{pendOK,main}') p)));
  perform public.t_is((select count(*)::int from jsonb_array_elements(public.t_doc('shifts') #> '{pendOK,main}') p where p ? 'done' and p ->> 'pid' = 'm1'), 0, 'a manager OK''d their own time');
  -- their own clock still works
  perform public.t_punch(jsonb_build_object('id','c2','pid','m1','who','Max','in',public.t_ago(2),'out',null));
  d := public.t_read('shifts');
  d := jsonb_set(d, '{punches,main}', (select jsonb_agg(case when p ->> 'id' = 'c2' then p || jsonb_build_object('out', public.t_ago(0)) else p end) from jsonb_array_elements(d #> '{punches,main}') p));
  perform public.t_save('shifts', d);
  perform public.t_is((select p ->> 'out' from jsonb_array_elements(public.t_doc('shifts') #> '{punches,main}') p where p ->> 'id' = 'c2'), public.t_ago(0), 'a manager clocks in and out');
end $$;
-- the owner fixes anybody's
select public.t_be('owner');
do $$ declare d jsonb := public.t_read('shifts'); begin
  d := jsonb_set(d, '{punches,main}', (select jsonb_agg(case when p ->> 'id' = 'c1' then p || jsonb_build_object('out', public.t_ago(90)) else p end) from jsonb_array_elements(d #> '{punches,main}') p));
  d := jsonb_set(d, '{pendOK,main}', (select jsonb_agg(p || '{"done":"ok"}') from jsonb_array_elements(d #> '{pendOK,main}') p));
  perform public.t_save('shifts', d);
  perform public.t_is((select p ->> 'out' from jsonb_array_elements(public.t_doc('shifts') #> '{punches,main}') p where p ->> 'id' = 'c1'), public.t_ago(90), 'the owner fixes a manager''s time');
end $$;

-- the very first save, an old flat team list, and a manager nobody linked yet
reset role; select set_config('request.jwt.claims', '', true);
create function public.t_put(k text, d jsonb) returns void language plpgsql security definer as $$ begin
  perform set_config('stube.allow_delete', 'on', true); delete from public.app_docs where key = k; perform set_config('stube.allow_delete', '', true);
  if d is not null then insert into public.app_docs (key, data) values (k, d); end if; end $$;
create function public.t_first(k text, d jsonb) returns text language plpgsql as $$ begin perform public.save_doc(k, d, 0); return 'ok'; exception when others then return sqlerrm; end $$;
create table public.t_keep as select key, data from public.app_docs where key in ('shifts','pay'); grant all on public.t_keep to public;
do $$ declare me text; w text; fl jsonb := '[{"id":"o1","n":"Olive","tier":"owner"},{"id":"p1","n":"Kay","tier":"staff"}]'; boss jsonb := '[{"id":"p1","n":"Kay","tier":"owner","rate":99}]'; d jsonb; begin
  foreach w in array array['kay','desk','lead'] loop
    -- (put as the timer: no sign-in)
    foreach me in array array['object','array'] loop
      reset role; perform set_config('request.jwt.claims', '', true); perform public.t_put('shifts', jsonb_build_object('team', fl)); perform public.t_be(w);
      perform public.t_is(public.t_save('shifts', jsonb_build_object('team', case me when 'object' then jsonb_build_object('main', boss) else boss end)), 'ok', 'a save over a flat list');
      perform public.t_is((select jsonb_agg(p order by p ->> 'id') from jsonb_array_elements(public.t_doc('shifts') #> '{team,main}') p), fl, w || ' over a flat team list with an ' || me);
      reset role; perform set_config('request.jwt.claims', '', true); perform public.t_put('shifts', null); perform public.t_be(w);
      perform public.t_is(public.t_first('shifts', jsonb_build_object('opts', '{"main":{"phone":false}}'::jsonb, 'checks', '{"a":1}'::jsonb, 'team', case me when 'object' then jsonb_build_object('main', boss) else boss end,
        'punches', jsonb_build_object('main', jsonb_build_array(jsonb_build_object('id','f1','pid','p1','who','Kay','in',public.t_ago(1),'out',null), jsonb_build_object('id','f2','pid','p1','who','Kay','in',public.t_ago(90),'out',public.t_ago(80)))))), 'ok', 'the first save');
      d := public.t_doc('shifts'); perform public.t_is(d #> '{team,main,0}', '{"id":"p1","n":"Kay","tier":"staff"}'::jsonb, w || ' made an owner in the first save');
      perform public.t_is(d ? 'opts', false, w || ' set the clock settings first'); perform public.t_is(d #>> '{checks,a}' || jsonb_array_length(d #> '{punches,main}') || jsonb_array_length(d #> '{pendOK,main}'), '111', 'the rest of the first save');
    end loop;
  end loop;
  -- a new store set up by the owner, and by a manager
  reset role; perform set_config('request.jwt.claims', '', true); perform public.t_put('shifts', null); perform public.t_put('pay', null); perform public.t_be('owner');
  d := jsonb_build_object('v', 1, 'opts', '{"main":{"phone":true}}'::jsonb, 'team', jsonb_build_object('main', fl), 'punches', jsonb_build_object('main', jsonb_build_array(jsonb_build_object('id','h1','pid','p1','who','Kay','in',public.t_ago(90),'out',public.t_ago(80)))));
  perform public.t_is(public.t_first('shifts', d), 'ok', 'the owner starts a store'); perform public.t_is(public.t_doc('shifts'), d, 'stored as it is');
  perform public.t_first('pay', '{"people":{"p1":{"rate":15}}}'); perform public.t_is(public.t_doc('pay'), '{"people":{"p1":{"rate":15}}}'::jsonb, 'pay too');
  reset role; perform set_config('request.jwt.claims', '', true); perform public.t_put('shifts', null); perform public.t_put('pay', null); perform public.t_be('mgr');
  d := jsonb_build_object('v', 1, 'opts', '{"main":{"phone":true}}'::jsonb, 'team', '{"main":[{"id":"m1","n":"Max","tier":"manager"},{"id":"l1","n":"Lou","tier":"lead"}]}'::jsonb);
  perform public.t_is(public.t_first('shifts', d), 'ok', 'a manager starts a store'); perform public.t_is(public.t_doc('shifts') - 'punches', d, 'stored as it is');
  perform public.t_is(public.t_first('pay', '{"people":{"m1":{"rate":99},"l1":{"rate":17}}}'), 'ok', 'first pay by a manager'); perform public.t_is(public.t_doc('pay'), '{"people":{"m1":{},"l1":{"rate":17}}}'::jsonb, 'their own rate waits for the owner');
  -- not linked yet: known by name, so that entry stays and keeps its name
  reset role; perform set_config('request.jwt.claims', '', true); update public.app_docs set data = '{"people":{"m1":{"rate":20},"l1":{"rate":17}}}' where key = 'pay'; perform public.t_be('mgr');
  perform public.t_save('shifts', jsonb_set(public.t_read('shifts'), '{team,main,0,n}', '"Maxx"')); perform public.t_is(public.t_doc('shifts') #>> '{team,main,0,n}', 'Max', 'a manager renamed themselves');
  perform public.t_save('shifts', jsonb_set(public.t_read('shifts'), '{team,main}', '[{"id":"l1","n":"Louise","tier":"lead"}]')); perform public.t_is(public.t_doc('shifts') #> '{team,main}' @> '[{"id":"m1","n":"Max","tier":"manager"},{"id":"l1","n":"Louise"}]', true, 'a manager took themselves off');
  perform public.t_save('pay', '{"people":{"m1":{"rate":50},"l1":{"rate":18,"email":"mgr@test.local"}}}'); perform public.t_is((public.t_doc('pay') #- '{people,l1,log}') -> 'people', '{"m1":{"rate":20},"l1":{"rate":18,"email":null}}'::jsonb, 'not linked: own rate, and someone else''s entry');
  perform public.t_save('pay', '{"people":{"m1":{"rate":20,"hist":[{"rate":90,"from":""}]},"l1":{"rate":18}}}'); perform public.t_is(public.t_doc('pay') #> '{people,m1}', '{"rate":20}'::jsonb, 'not linked: own rate history');
  -- the owner's pay schedule and the record of its changes (Dec 31): a manager can't change, clear or start them
  reset role; perform set_config('request.jwt.claims', '', true); update public.app_docs set data = data || '{"period":{"freq":"two","lag":5},"setLog":[{"t":"Set"}]}' where key = 'pay'; perform public.t_be('mgr');
  perform public.t_save('pay', public.t_read('pay') || '{"period":{"freq":"two","lag":9},"setLog":[]}'); perform public.t_is(public.t_doc('pay') -> 'period' ->> 'lag', '5', 'a manager moved payday');
  perform public.t_save('pay', public.t_read('pay') - 'period' - 'setLog'); perform public.t_is(jsonb_array_length(public.t_doc('pay') -> 'setLog'), 1, 'a manager cleared the pay schedule log');
  reset role; perform set_config('request.jwt.claims', '', true); update public.app_docs set data = data - 'period' - 'setLog' where key = 'pay'; perform public.t_be('mgr');
  perform public.t_save('pay', public.t_read('pay') || '{"setLog":[{"t":"Made up"}]}'); perform public.t_is(public.t_doc('pay') ? 'setLog', false, 'a manager made up a schedule change');
  -- the owner's login on a clerk's entry
  perform public.t_save('pay', '{"people":{"m1":{"rate":20,"email":"mgr@test.local"},"l1":{"rate":18,"email":" Owner@test.local"}}}'); perform public.t_is(public.t_doc('pay') #>> '{people,l1,email}', null::text, 'a clerk linked to the owner''s login');
  perform public.t_is(public.t_doc('pay') #>> '{people,m1,email}', 'mgr@test.local', 'they can link themselves');
  perform public.t_be('owner'); perform public.t_save('shifts', jsonb_set(public.t_read('shifts'), '{team,main}', '[{"id":"l1","n":"Lou","tier":"lead"}]')); perform public.t_is(jsonb_array_length(public.t_doc('shifts') #> '{team,main}'), 1, 'the owner takes a manager off');
end $$;
reset role; select set_config('request.jwt.claims', '', true); select public.t_put(key, data) from public.t_keep; drop table public.t_keep;

-- ---------- 6. what staff read ----------
reset role; select set_config('request.jwt.claims', '', true);
insert into public.app_docs (key, data) values
 ('voice', '{"cust":[{"id":"c1","what":"Asked for volume 12"}],"staff":[{"id":"v1","by":"Lee","what":"Max yelled at me"},{"id":"v2","by":"Kay","what":"New aprons"},{"id":"v3","anon":true,"what":"secret"}],"checkins":[{"id":"k1","by":"Lee","score":1}]}'),
 ('staysafe', '{"main":{"plan":{"exits":"2"},"dontServe":[{"id":"d1","desc":"red jacket"}],"reports":[{"id":"r1","by":"Lee","what":"followed me to my car"},{"id":"r2","by":"Kay","what":"shouting"}]}}'),
 ('till', jsonb_build_object('trained','{"Kay":true}'::jsonb,'sites', jsonb_build_object('main', jsonb_build_object('float',150,'sessions', jsonb_build_array(
    jsonb_build_object('id','t1','who','Lee','inAt',public.t_ago(80),'closeAt',public.t_ago(72),'closedBy','Lee','sales',812.4,'diff',-31,'left',150,'outNote','no idea','events','[]'::jsonb),
    jsonb_build_object('id','t2','who','Kay','inAt',public.t_ago(56),'closeAt',public.t_ago(50),'closedBy','Kay','sales',300,'diff',0,'left',150,'events','[]'::jsonb),
    jsonb_build_object('id','t3','who','Lee','inAt',public.t_ago(30),'closeAt',public.t_ago(24),'closedBy','Lee','sales',500,'diff',9,'left',140,'toSafe',360,'events','[]'::jsonb)))))),
 ('intake', '{"main":{"books":[{"id":"i1","t":"Atlas","cost":40,"ownerNotes":"worth $900"}]}}');
do $$ declare w text; d jsonb; o text; begin
  foreach w in array array['kay','desk','lead'] loop
    perform public.t_be(w); o := (select string_agg(data::text, ' ') from public.read_docs(array['voice','staysafe','till','intake']));
    perform public.t_is(o ~ 'yelled|secret|"score"|followed me|no idea|812|"sales": 500|900', false, w || ' reads what isn''t theirs: ' || o);
    perform public.t_is(o ~ 'red jacket' and o ~ 'volume 12' and o ~ '"left": 140', true, w || ' still reads what everyone needs');
    perform public.t_is((select count(*)::int from public.app_docs where key in ('voice','staysafe','till','intake')), 0, w || ' reads them straight from the table');
  end loop;
  perform public.t_be('kay'); o := (select string_agg(data::text, ' ') from public.read_docs(array['voice','staysafe','till']));
  perform public.t_is(o ~ 'aprons' and o ~ 'shouting' and o ~ '"sales": 300', true, 'Kay reads her own');
  perform public.t_be('mgr'); o := (select string_agg(data::text, ' ') from public.read_docs(array['voice','staysafe','till','intake']));
  perform public.t_is(o ~ 'yelled' and o ~ 'followed me' and o ~ 'no idea' and o ~ '900', true, 'a manager reads it all');
end $$;
-- a name two people share hides it from both; the store tablet never gets names' worth of posts
reset role; update public.desk_members set name = 'Kay' where email = 'lee@test.local'; select public.t_be('kay');
do $$ begin perform public.t_is(public.t_read('voice') -> 'staff', '[]'::jsonb, 'two people called Kay'); end $$;
reset role; update public.desk_members set name = 'Lee' where email = 'lee@test.local'; update public.desk_members set name = 'Kay' where email = 'desk@test.local'; delete from public.desk_members where email = 'kay@test.local'; select public.t_be('desk');
do $$ begin perform public.t_is(public.t_read('voice') -> 'staff', '[]'::jsonb, 'a login that isn''t linked to a person'); end $$;
reset role; update public.desk_members set name = 'Front desk' where email = 'desk@test.local'; insert into public.desk_members (email, role, name) values ('kay@test.local', 'staff', 'Kay');
-- saves keep what they didn't see, and add what's new
do $$ declare d jsonb; begin
  perform public.t_be('desk');
  perform public.t_is(public.t_save('voice', public.t_read('voice') || '{"cust":[{"id":"c1","what":"Asked for volume 12"},{"id":"c2","what":"Wants tea"}]}'), 'ok', 'a customer note');
  d := public.t_read('staysafe'); perform public.t_is(public.t_save('staysafe', jsonb_set(d, '{main,reports}', (d #> '{main,reports}') || '[{"id":"r3","by":"Front desk","what":"new one"},{"id":"r1","by":"Lee","what":"changed"}]')), 'ok', 'a new report');
  perform public.t_save('intake', '{"main":{"books":[{"id":"i1","t":"Atlas, big"}]}}');
  -- the drawer: count in, count out, a late cash sale on somebody else's count
  d := public.t_read('till');
  d := jsonb_set(d, '{sites,main,sessions}', (select jsonb_agg(case when x ->> 'id' = 't3' then x || '{"late":[{"amt":12,"by":"Kay"}],"left":0}' else x end) from jsonb_array_elements(d #> '{sites,main,sessions}') x) || jsonb_build_object('id','t4','who','Kay','inAt',public.t_ago(4),'inTotal',140,'events','[]'::jsonb));
  perform public.t_is(public.t_save('till', d), 'ok', 'count in');
  d := public.t_read('till');
  d := jsonb_set(d, '{sites,main,sessions}', (select jsonb_agg(case when x ->> 'id' = 't4' then x || jsonb_build_object('closeAt', public.t_ago(0), 'closedBy', 'Kay', 'sales', 77, 'diff', 1, 'left', 150, 'toSafe', 68) else x end) from jsonb_array_elements(d #> '{sites,main,sessions}') x));
  perform public.t_is(public.t_save('till', d), 'ok', 'count out');
  perform public.t_is(public.t_read('till')::text ~ '"toSafe": 68', true, 'the tablet still shows the count it just finished');
  perform public.t_be('lead'); perform public.t_is(public.t_read('till')::text ~ '"toSafe": 68', false, 'another login doesn''t');
  reset role;
  perform public.t_is(jsonb_array_length(public.t_doc('voice') -> 'staff') || ' ' || jsonb_array_length(public.t_doc('voice') -> 'cust') || ' ' || jsonb_array_length(public.t_doc('voice') -> 'checkins'), '3 2 1', 'Team voice kept');
  perform public.t_is((select string_agg(x ->> 'what', ' | ') from jsonb_array_elements(public.t_doc('staysafe') #> '{main,reports}') x), 'followed me to my car | shouting | new one', 'reports kept');
  perform public.t_is(public.t_doc('intake') #> '{main,books,0}', '{"id":"i1","t":"Atlas, big","cost":40,"ownerNotes":"worth $900"}'::jsonb, 'book kept');
  d := public.t_doc('till') #> '{sites,main,sessions}';
  perform public.t_is((select string_agg(x ->> 'id', ' ' order by i) from jsonb_array_elements(d) with ordinality z(x, i)), 't1 t2 t3 t4', 'drawer counts kept, in order');
  perform public.t_is(d #>> '{0,outNote}' || ' ' || (d #>> '{2,sales}') || ' ' || (d #>> '{2,left}') || ' ' || (d #>> '{2,late,0,amt}'), 'no idea 500 140 12', 'an old count kept, with the late sale added');
  -- the tablet adds to the report it just sent (it can't read it back), and what it said first stays with it. Nobody else can.
  perform public.t_be('desk'); d := public.t_read('staysafe'); perform public.t_is(d::text ~ 'new one', false, 'the tablet reads reports back');
  perform public.t_save('staysafe', jsonb_set(d, '{main,reports}', '[{"id":"r3","by":"Front desk","what":"new one, and the customer hit me"}]'));
  perform public.t_be('lead'); perform public.t_save('staysafe', jsonb_set(d, '{main,reports}', '[{"id":"r3","by":"Front desk","what":"nothing happened"}]'));
  reset role; d := (select x from jsonb_array_elements(public.t_doc('staysafe') #> '{main,reports}') x where x ->> 'id' = 'r3');
  perform public.t_is((d ->> 'what') || ' < ' || (d #>> '{was,0,what}'), 'new one, and the customer hit me < new one', 'added to a report'); perform public.t_is(d::text ~ 'desk@', false, 'the mark names nobody');
  perform set_config('request.jwt.claims', '', true);
  -- costs: two rows with one ISBN, a corrected ISBN, a row with no code at all, one sold out from the middle
  update public.app_docs set data = '{"main":[{"isbn":"978","t":"Dune","cond":"new","cost":10,"price":20},{"isbn":"978","t":"Dune","cond":"used","cost":2,"price":8},{"isbn":"979","t":"Emma","cost":5},{"t":"Mug","cost":3,"price":9},{"t":"Pin","cost":1}]}' where key = 'inv';
  if not found then insert into public.app_docs (key, data) values ('inv', '{"main":[{"isbn":"978","t":"Dune","cond":"new","cost":10,"price":20},{"isbn":"978","t":"Dune","cond":"used","cost":2,"price":8},{"isbn":"979","t":"Emma","cost":5},{"t":"Mug","cost":3,"price":9},{"t":"Pin","cost":1}]}'); end if;
  perform public.t_be('desk'); perform public.t_is(public.t_read('inv')::text ~ 'cost', false, 'costs hidden');
  perform public.t_save('inv', '{"main":[{"isbn":"978","t":"Dune","cond":"new","price":21},{"isbn":"978","t":"Dune","cond":"used","price":7},{"isbn":"9790","t":"Emma"},{"t":"Mug","price":10},{"t":"Pin"}]}');
  perform public.t_is((select string_agg(x ->> 'cost', ' ' order by i) from jsonb_array_elements(public.t_doc('inv') -> 'main') with ordinality z(x, i)), '10 2 5 3 1', 'each cost stays on its own row');
  perform public.t_save('inv', '{"main":[{"t":"New shirt","price":15},{"isbn":"978","t":"Dune","cond":"used","price":7},{"isbn":"9790","t":"Emma"},{"t":"Mug","price":10},{"t":"Pin"}]}');
  perform public.t_is((select string_agg(coalesce(x ->> 'cost', '-'), ' ' order by i) from jsonb_array_elements(public.t_doc('inv') -> 'main') with ordinality z(x, i)), '- 2 5 3 1', 'the new copy sold: the used one keeps its cost, a new row has none');
  -- two rows alike but for the hidden cost: first stays first
  perform set_config('request.jwt.claims', '', true); reset role; update public.app_docs set data = '{"main":[{"isbn":"978","t":"D","cost":10},{"isbn":"978","t":"D","cost":2},{"t":"Mug","cost":3},{"t":"Mug","cost":4}]}' where key = 'inv'; perform public.t_be('desk');
  perform public.t_save('inv', '{"main":[{"isbn":"978","t":"D","price":1},{"isbn":"978","t":"D"},{"t":"Mug","price":1},{"t":"Mug"}]}');
  perform public.t_is((select string_agg(x ->> 'cost', ' ' order by i) from jsonb_array_elements(public.t_doc('inv') -> 'main') with ordinality z(x, i)), '10 2 3 4', 'twins');
  -- emptied on purpose: nothing goes
  perform public.t_be('desk'); perform public.t_save('till', '{}'); perform public.t_save('voice', '{}'); perform public.t_save('staysafe', '{"main":{}}');
  reset role;
  perform public.t_is(jsonb_array_length(public.t_doc('till') #> '{sites,main,sessions}') || ' ' || jsonb_array_length(public.t_doc('voice') -> 'staff') || ' ' || jsonb_array_length(public.t_doc('staysafe') #> '{main,reports}'), '4 3 3', 'emptied by staff');
end $$;

-- ---------- 3. junk saves can't push out the last good copy ----------
reset role; select set_config('request.jwt.claims', '', true);
insert into public.app_docs (key, data, updated_at, updated_by) values ('cal', '{"list":"good"}', now() - interval '20 days', 'owner@test.local');
select public.t_be('desk');
do $$ begin for i in 1..60 loop perform public.t_save('cal', jsonb_build_object('list', 'bad' || i)); end loop; end $$;
reset role;
do $$ declare n int; begin
  perform public.t_is((select count(*)::int from public.app_docs_history where key = 'cal' and data ->> 'list' = 'good'), 1, 'the good copy after 60 junk saves');
  select count(*) into n from public.app_docs_history where key = 'cal'; perform public.t_is(n < 20, true, 'and not every copy is kept: ' || n);
  -- somebody else saves on top, then more junk
  perform public.t_be('lead'); perform public.t_save('cal', '{"list":"on top"}');
  perform public.t_be('desk'); for i in 1..30 loop perform public.t_save('cal', jsonb_build_object('list', 'worse' || i)); end loop;
  reset role; perform public.t_is((select count(*)::int from public.app_docs_history where key = 'cal' and data ->> 'list' in ('good','on top')), 2, 'both good copies');
  -- 40 days on: the first copy of that day is still there, and past 60 days it goes
  update public.app_docs_history set replaced_at = replaced_at - interval '40 days' where key = 'cal';
  perform public.t_be('desk'); for i in 1..30 loop perform public.t_save('cal', jsonb_build_object('list', 'later' || i)); end loop;
  reset role; perform public.t_is((select count(*)::int from public.app_docs_history where key = 'cal' and data ->> 'list' = 'good'), 1, 'the good copy 40 days later');
  update public.app_docs_history set replaced_at = replaced_at - interval '65 days' where key = 'cal' and replaced_at < now() - interval '39 days';
  perform public.t_be('desk'); perform public.t_save('cal', '{"list":"end"}');
  reset role; perform public.t_is((select count(*)::int from public.app_docs_history where key = 'cal' and data ->> 'list' = 'good'), 0, 'old copies go in the end');
end $$;

-- ---------- 7. rewards ----------
select set_config('request.jwt.claims', '', true);
delete from public.rewards_members; delete from public.rewards_pending; update public.rewards_program set on_air = true;
create function public.t_sale(id int, em text, ph text, cid int, net numeric) returns void language sql security definer as $$
  select public.rewards_earn(jsonb_build_array(jsonb_build_object('order_id', id, 'order_name', '#' || id, 'at', now(), 'email', em, 'phone', ph, 'customer_id', cid, 'net', net))) $$;
create function public.t_pts(em text) returns int language sql security definer as $$ select coalesce(sum(l.points), 0)::int from public.rewards_ledger l join public.rewards_members m using (user_id) where m.email = em || '@test.local' and l.kind = 'order' $$;
create function public.t_card(em text) returns text language sql security definer as $$ select member_no from public.rewards_members where email = em || '@test.local' $$;
select public.t_sale(1, 'victim@test.local', '+16085550142', 777, 240);
select public.t_be('stranger'); select public.rewards_enroll('Eve'); select public.rewards_update_me('Eve', '608-555-0142', '', true);
do $$ begin
  perform public.t_is(public.t_pts('stranger'), 0, 'points for a phone somebody typed');
  perform public.t_is((public.rewards_me() #>> '{member,phone_ok}'), 'false', 'not checked yet');
  perform public.t_sale(2, null, '6085550142', 777, 100); perform public.t_is(public.t_pts('stranger'), 0, 'points from a later sale');
  perform public.t_is(public.t_try(format($q$select public.rewards_confirm_phone(%L, '6085550142')$q$, public.t_card('stranger'))), 'not-member', 'a customer checks their own phone');
  -- the real person: Kay is a customer too, and staff check the phone at the counter
  perform public.t_be('kay'); perform public.rewards_enroll('Kay'); perform public.rewards_update_me('Kay', '6085550142', '', true);
  perform public.t_is(public.t_try(format($q$select public.rewards_confirm_phone(%L, '6085550142')$q$, public.t_card('kay'))), 'Someone else on the team has to check your own card', 'staff check their own card');
  perform public.t_be('desk'); perform public.t_is(public.rewards_confirm_phone(public.t_card('kay'), '(608) 555-0142'), 'Kay', 'checked at the counter');
  perform public.t_is(public.t_pts('kay') >= 340, true, 'the waiting sales land on the card'); perform public.t_is(public.t_pts('stranger'), 0, 'not on the other one');
  perform public.t_is(public.t_try(format($q$select public.rewards_confirm_phone(%L, '6085550142')$q$, public.t_card('stranger'))) like 'That number is already checked%', true, 'one number, one card');
  -- a new number has to be checked again
  perform public.t_be('kay'); perform public.rewards_update_me('Kay', '6085550199', '', true); perform public.t_is((public.rewards_me() #>> '{member,phone_ok}'), 'false', 'a changed number');
end $$;
-- a Shopify customer tied to the wrong card goes back to the card with their email
reset role; update public.rewards_members set shopify_customer_id = null; update public.rewards_members set shopify_customer_id = 888 where email = 'stranger@test.local';
select public.t_be('lee'); select public.rewards_enroll('Lee'); select public.t_sale(3, 'lee@test.local', null, 888, 50); select public.t_sale(4, null, null, 888, 50);
do $$ begin perform public.t_is(public.t_pts('lee') || ' ' || public.t_pts('stranger'), '100 0', 'the email on the sale wins'); end $$;
-- Shopify's own customer list knows the number
reset role; delete from public.shopify_customers; insert into public.shopify_customers (id, name, email, phone) values (888, 'Lee', 'Lee@test.local', '+1 608 555 0177');
select public.t_be('lee'); select public.rewards_update_me('Lee', '6085550177', '', true);
do $$ begin perform public.t_is((public.rewards_me() #>> '{member,phone_ok}'), 'true', 'Shopify has the number next to this email'); end $$;
select public.t_be('stranger'); select public.rewards_update_me('Eve', '6085550177', '', true);
do $$ begin perform public.t_is((public.rewards_me() #>> '{member,phone_ok}'), 'false', 'Shopify has it next to somebody else'); end $$;
-- points by hand
select public.t_be('lead'); select public.rewards_enroll('Lou');
do $$ declare kay uuid := (select user_id from public.rewards_members where email = 'kay@test.local'); me uuid := auth.uid(); begin
  perform public.t_is(public.t_try(format($q$select public.rewards_adjust(%L, 200, 'me')$q$, me)) like 'You can''t change the points on your own card%', true, 'a lead gives themselves points');
  perform public.t_is(public.t_try(format($q$select public.rewards_adjust(%L, 200, 'sorry')$q$, kay)), 'ok', 'a lead makes something right'); perform public.rewards_adjust(kay, 200, 'sorry');
  perform public.t_is(public.t_try(format($q$select public.rewards_adjust(%L, 200, 'sorry')$q$, kay)) like 'That is over your 500 points%', true, 'over a day''s total');
end $$;
select public.t_be('mgr');
do $$ declare p jsonb; begin
  p := (select jsonb_build_object('tiers', tiers, 'deals', deals, 'rewards', rewards) from public.rewards_program);
  perform public.t_is(public.t_try(format('select public.rewards_save_program(%L)', p)), 'ok', 'the program as it is');
  p := p || '{"rewards":[{"id":"x","points":1,"title":"Everything","kind":"amount","value":9999}]}';
  perform public.t_is(public.t_try(format('select public.rewards_save_program(%L)', p)) like 'A dollar reward can be at most $50%', true, 'a huge reward by a manager');
  perform public.t_is(public.t_try(format('select public.rewards_save_program(%L)', p || '{"rewards":[{"id":"x","points":1,"value":9999}]}')) like 'Each reward needs%', true, 'a reward of no kind');
  perform public.t_is(public.t_try(format('select public.rewards_save_program(%L)', p || '{"rewards":[{"id":"x","kind":"amount","value":5}]}')) like 'Each reward needs%', true, 'a reward for no points');
  perform public.t_be('owner'); perform public.t_is(public.t_try(format('select public.rewards_save_program(%L)', p)) like 'A dollar reward can be at most $500%', true, 'a huge reward by the owner');
end $$;
-- quests and extra sales: staff log them, a manager checks them, the owner sets the cut
select public.t_be('owner');
do $$ declare base jsonb := '{"list":[{"id":"q1","site":"main","pts":10,"bonus":2,"on":true}],"settings":{"main":{"seeded":true,"cut":{"on":true,"pct":5}}},"done":[{"id":"d0","site":"main","qid":"q1","by":"Kay","status":"ok","pts":10,"bonus":2}],"extra":[{"id":"e0","site":"main","by":"Kay","amt":20,"pct":5,"st":"ok","okBy":"Max"},{"id":"e1","site":"main","by":"Kay","pid":"p1","amt":10,"pct":5,"st":"wait"}]}'; d jsonb; w text; begin
  perform public.t_is(public.t_save('quests', base), 'ok', 'the owner sets up quests');
  foreach w in array array['kay','lead'] loop
    perform public.t_be(w); d := public.t_doc('quests');
    d := jsonb_set(d, '{settings,main,cut,pct}', '30'); d := jsonb_set(d, '{list,0,bonus}', '500'); d := jsonb_set(d, '{extra,0,amt}', '9000'); d := jsonb_set(d, '{extra,1}', (d #> '{extra,1}') || '{"st":"ok","okBy":"Max","pct":90,"by":"Eve"}');
    d := jsonb_set(d, '{extra}', (d -> 'extra') || jsonb_build_array(jsonb_build_object('id', 'n-' || w, 'site', 'main', 'by', 'Kay', 'amt', 12, 'pct', 80, 'st', 'ok', 'okBy', 'Max')));
    d := jsonb_set(d, '{done}', jsonb_build_array(jsonb_build_object('id', 'dn-' || w, 'site', 'main', 'qid', 'q1', 'by', 'Kay', 'status', 'ok', 'bonus', 900, 'pts', 900)));
    perform public.t_is(public.t_save('quests', d), 'ok', 'the save itself goes through'); d := public.t_doc('quests');
    perform public.t_is(d #>> '{settings,main,cut,pct}', '5', w || ' changed the cut'); perform public.t_is(d #>> '{list,0,bonus}', '2', w || ' changed a bonus');
    perform public.t_is((select string_agg((value ->> 'st') || (value ->> 'amt') || (value ->> 'pct') || (value ->> 'by') || coalesce(value ->> 'okBy', '-'), ' ' order by value ->> 'id') from jsonb_array_elements(d -> 'extra') where value ->> 'id' in ('e0','e1','n-' || w)), 'ok205KayMax wait105Kay- wait125Kay-', w || ' checked extra sales');
    perform public.t_is((select string_agg((value ->> 'status') || (value ->> 'bonus'), ' ' order by value ->> 'id') from jsonb_array_elements(d -> 'done') where value ->> 'id' in ('d0','dn-' || w)), 'ok2 waiting2', w || ' checked quests or lost one');
  end loop;
  -- one still waiting can be taken back; a manager checks, but doesn't set the cut
  d := jsonb_set(d, '{extra}', (select jsonb_agg(value) from jsonb_array_elements(d -> 'extra') where value ->> 'id' <> 'n-kay')); perform public.t_be('kay');
  perform public.t_is(public.t_save('quests', d), 'ok', 'undo'); perform public.t_is(public.t_doc('quests') -> 'extra' @> '[{"id":"n-kay"}]', false, 'an extra sale could not be taken back');
  perform public.t_be('mgr'); d := public.t_doc('quests'); d := jsonb_set(jsonb_set(d, '{settings,main,cut,pct}', '30'), '{extra,1}', (d #> '{extra,1}') || '{"st":"ok","okBy":"Max"}');
  perform public.t_is(public.t_save('quests', d), 'ok', 'a manager checks one'); d := public.t_doc('quests');
  perform public.t_is((d #>> '{extra,1,st}') || (d #>> '{settings,main,cut,pct}'), 'ok5', 'a manager checks, and the cut stays the owner''s');
end $$;
-- a clock with years of punches on it still saves quickly (a save over 8 seconds is cut off by Supabase, and then nothing syncs)
reset role; select set_config('request.jwt.claims', '', true);
update public.app_docs set data = jsonb_set(data, '{punches,main}', (select jsonb_agg(jsonb_build_object('id', 'y' || i, 'pid', case i % 2 when 0 then 'p1' else 'm1' end, 'who', case i % 2 when 0 then 'Kay' else 'Max' end,
  'in', public.t_ago(20 + i * 6), 'out', public.t_ago(16 + i * 6), 'brk', 0)) from generate_series(1, 12000) i)) where key = 'shifts';
create function public.t_clock(who text, id text, n text) returns void language plpgsql as $$ declare t0 timestamptz := clock_timestamp(); begin
  perform public.t_be(who); perform public.t_is(public.t_punch(jsonb_build_object('id', 'y-' || id, 'pid', id, 'who', n, 'in', public.t_ago(0), 'out', null)), 'ok', 'clock in on a long record');
  raise notice 'a clock in on 12,000 punches, %: %', who, clock_timestamp() - t0;
  perform public.t_is(clock_timestamp() - t0 < interval '5 seconds', true, 'a clock in on a long record was slow for ' || who); end $$;
select public.t_clock('kay', 'p1', 'Kay'); select public.t_clock('mgr', 'm1', 'Max');
do $$ begin perform public.t_is(jsonb_array_length(public.t_doc('shifts') #> '{punches,main}'), 12002, 'punches kept'); end $$;
-- times written down on the tablet with no internet: a save below owner can't change one, and one that goes missing leaves a trace
reset role; select set_config('request.jwt.claims', '', true);
update public.app_docs set data = (data - 'offGone') || jsonb_build_object('punches', '{"main":[]}'::jsonb, 'offClock', jsonb_build_object('main', jsonb_build_array(
  jsonb_build_object('id','o1','pid','p1','n','Kay','kind','in','at',public.t_ago(3)), jsonb_build_object('id','o2','pid','p2','n','Lee','kind','in','at',public.t_ago(3)), jsonb_build_object('id','o3','pid','p2','n','Lee','kind','out','at',public.t_ago(1))))) where key = 'shifts';
do $$ declare d jsonb; begin
  perform public.t_be('desk'); d := public.t_read('shifts');
  -- Kay's goes in her hours, Lee's stop is dropped, Lee's start is moved an hour earlier, a new one is added
  d := jsonb_set(d, '{punches,main}', jsonb_build_array(jsonb_build_object('id','w-o1','pid','p1','who','Kay','in',d #>> '{offClock,main,0,at}','out',null,'wrote',1)));
  d := jsonb_set(d, '{offClock,main}', jsonb_build_array((d #> '{offClock,main,1}') || jsonb_build_object('at', public.t_ago(4)), jsonb_build_object('id','o4','pid','p2','n','Lee','kind','out','at',public.t_ago(0))));
  perform public.t_is(public.t_save('shifts', d), 'ok', 'the tablet saves'); d := public.t_doc('shifts');
  perform public.t_is(jsonb_array_length(d #> '{punches,main}'), 1, 'the PIN put it in the hours');
  perform public.t_is(jsonb_array_length(d #> '{offClock,main}'), 2, 'what still waits');
  perform public.t_is(d #>> '{offClock,main,0,at}' = public.t_ago(4), false, 'a written-down time was changed');
  perform public.t_is(jsonb_array_length(d #> '{offGone,main}'), 1, 'only the dropped one leaves a trace');
  perform public.t_is((d #>> '{offGone,main,0,id}') || ' ' || (d #>> '{offGone,main,0,no,by}'), 'o3 Front desk', 'with who');
  perform public.t_is(public.t_read('shifts') ? 'offGone', false, 'staff saw what was turned down');
  -- a staff save can't take the trace off; a manager's Undo puts it back on the list
  perform public.t_save('shifts', public.t_read('shifts') || '{"offGone":{"main":[]},"openNote":"x"}'); perform public.t_is(jsonb_array_length(public.t_doc('shifts') #> '{offGone,main}'), 1, 'the trace was taken off');
  perform public.t_be('mgr'); d := public.t_read('shifts');
  perform public.t_save('shifts', jsonb_set(d, '{offClock,main}', (d #> '{offClock,main}') || jsonb_build_array((d #> '{offGone,main,0}') - 'no'))); d := public.t_doc('shifts');
  perform public.t_is(jsonb_array_length(d #> '{offClock,main}') || ' ' || coalesce(jsonb_array_length(d #> '{offGone,main}'), 0), '3 0', 'a manager''s Undo');
  -- only a real time with a person goes on the list, and only the fields it needs
  perform public.t_be('desk'); d := public.t_read('shifts');
  perform public.t_save('shifts', jsonb_set(d, '{offClock,main}', (d #> '{offClock,main}') || jsonb_build_array(
    '{"id":"g1","pid":"p1","n":"Kay","kind":"in","at":"garbage"}'::jsonb, jsonb_build_object('pid','p1','n','Kay','kind','in','at',public.t_ago(1)), jsonb_build_object('id','g2','pid','p1','n','Kay','kind','x','at',public.t_ago(1)),
    jsonb_build_object('id','g3','pid','p1','n',repeat('x',81),'kind','in','at',public.t_ago(1)), jsonb_build_object('id','g4','pid','p1','n','Kay','kind','in','at',public.t_ago(1),'extra','y')))); d := public.t_doc('shifts');
  perform public.t_is((select string_agg(value ->> 'id', ' ' order by value ->> 'id') from jsonb_array_elements(d #> '{offClock,main}')), 'g4 o2 o3 o4', 'something that is not a time went on the list');
  perform public.t_is(d #> '{offClock,main}' @> '[{"extra":"y"}]', false, 'an extra field was kept');
end $$;
-- an old entry with no id waits without leaving a new trace at every save
reset role; select set_config('request.jwt.claims', '', true);
update public.app_docs set data = (data - 'offGone') || jsonb_build_object('offClock', jsonb_build_object('main', jsonb_build_array(jsonb_build_object('pid','p2','n','Lee','kind','in','at',public.t_ago(3))))) where key = 'shifts';
do $$ begin perform public.t_be('desk');
  for i in 1..2 loop perform public.t_is(public.t_save('shifts', public.t_read('shifts') || jsonb_build_object('tick', i)), 'ok', 'a save'); end loop;
  perform public.t_is(public.t_doc('shifts') ? 'offGone', false, 'an entry with no id left a trace'); end $$;
-- my_pay(): a raise that starts later is left out until its day (Dec 28 security read)
reset role; update public.app_docs set data = jsonb_set(data, '{people,p1}', '{"rate":19,"email":"kay@test.local","hist":[{"rate":15,"from":""},{"rate":19,"from":"2999-01-01"}]}') where key = 'pay';
select public.t_be('kay');
do $$ begin perform public.t_is(public.my_pay() ->> 'rate', '15', 'my_pay gave a raise before its day'); perform public.t_is(jsonb_array_length(public.my_pay() -> 'hist'), 1, 'my_pay listed a later raise'); end $$;
rollback;
\o
\echo 'Locks check passed: vendors, store rules, paid hours, levels, PINs, own pay and time, private posts and counts, undo copies, rewards, quests.'
