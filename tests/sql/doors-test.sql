-- Door codes (doors.sql) on the throwaway test database (run by tests/sql-apply.sh). Made-up codes; rolled back at the end.
\set ON_ERROR_STOP 1
\set QUIET 1
\pset tuples_only on
\o /dev/null
begin;
create function public.t_be(who text, extra jsonb default '{}') returns void language plpgsql as $$ begin
  reset role;
  perform set_config('request.jwt.claims', case when who = 'anon' then '{"role":"anon"}' else (jsonb_build_object('email', who || '@test.local', 'role', 'authenticated', 'sub', '00000000-0000-0000-0000-0000000000a9') || extra)::text end, true);
  if who = 'anon' then set local role anon; else set local role authenticated; end if; end $$;
create function public.t_try(q text) returns text language plpgsql as $$ begin execute q; return 'ok'; exception when others then return sqlerrm; end $$;
create function public.t_is(got anyelement, want anyelement, msg text) returns void language plpgsql as $$ begin
  if got is distinct from want then raise exception '%: got %, wanted %', msg, got, want; end if; end $$;
create function public.t_names(p text default null) returns text language sql as $$ select coalesce(string_agg(x ->> 'id', ' ' order by x ->> 'id'), '-') from jsonb_array_elements(public.door_list('main', p)) x $$;

delete from public.desk_pin_fails; delete from public.desk_pins; delete from public.desk_members; delete from public.store_doors; delete from public.store_door_looks;
insert into public.desk_members (email, role, name) values ('owner@test.local','owner','Olive'), ('mgr@test.local','manager','Max'), ('kay@test.local','staff','Kay'), ('lee@test.local','staff','Lee'), ('gone@test.local','staff','Gus'), ('desk@test.local','staff','Front desk');
select set_config('stube.allow_delete', 'on', true); delete from public.app_docs; select set_config('stube.allow_delete', '', true);
insert into public.app_docs (key, data) values
 ('pay', '{"people":{"p1":{"email":"kay@test.local"},"p2":{"email":"lee@test.local"},"m1":{"email":"mgr@test.local"},"g1":{"email":"gone@test.local"}}}'),
 ('shifts', '{"v":1,"team":{"main":[{"id":"o1","n":"Olive","tier":"owner"},{"id":"m1","n":"Max","tier":"manager"},{"id":"p1","n":"Kay","tier":"staff"},{"id":"p2","n":"Lee","tier":"staff"},{"id":"g1","n":"Gus","tier":"staff"}]}}');

create function public.t_mark(k text) returns text language sql security definer set search_path = public as $$ select data #>> array['team','main','1',k] from public.app_docs where key = 'shifts' $$;
create function public.t_unmark() returns void language sql as $$ select public.save_doc('shifts', (select data #- '{team,main,1,left}' #- '{team,main,1,leaving}' from public.app_docs where key = 'shifts'), (select version from public.app_docs where key = 'shifts')) $$;
select public.t_be('owner');
do $$ begin
  perform public.t_is(public.door_save('main', 'front', 'Front door', 'door', 'TEST-1', 'Then press the check mark', 'staff', '{}'), true, 'the owner adds a door');
  perform public.door_save('main', 'back', 'Back room', 'door', 'TEST-2', '', 'manager', '{p2}');
  perform public.door_save('main', 'room', 'Room upstairs', 'door', 'TEST-3', '', 'owner', '{}');
  perform public.t_is(public.door_show('main', 'room') ->> 'code', 'TEST-3', 'the owner sees the owner-only door');
  perform public.set_pin('main', 'p1', '7391'); perform public.set_pin('main', 'p2', '6284'); perform public.set_pin('main', 'g1', '5826');
end $$;

-- nobody reads the table itself, whoever they are
do $$ declare w text; begin
  foreach w in array array['owner','kay','anon'] loop perform public.t_be(w);
    perform public.t_is(public.t_try('select code from public.store_doors') like '%permission denied%', true, w || ' read the table');
    perform public.t_is(public.t_try('select who from public.store_door_looks') like '%permission denied%', true, w || ' read the looks'); end loop;
  reset role; set local role service_role; perform public.t_is(public.t_try('select code from public.store_doors') like '%permission denied%', true, 'a server function read the table'); reset role;
  perform public.t_be('anon'); perform public.t_is(public.t_try($q$select public.door_show('main','front')$q$) like '%permission denied%', true, 'a stranger asked for a code');
  perform public.t_be('stranger'); perform public.t_is(public.t_try($q$select public.door_show('main','front')$q$), 'not-member', 'signed in, but not on the team');
  perform public.t_be('owner', '{"client_id":"some-ai"}'); perform public.t_is(public.t_try($q$select public.door_show('main','front')$q$) = 'ok', false, 'a connected AI app got a code');
  perform public.t_is(public.t_try($q$select public.door_list('main')$q$) = 'ok', false, 'a connected AI app got the list');
end $$;

-- staff on their own phone
select public.t_be('kay');
do $$ begin
  perform public.t_is(public.t_names(), 'front', 'Kay''s doors');
  perform public.t_is(public.door_list('main')::text ~ 'TEST-|people|seen', false, 'the list gave more than names');
  perform public.t_is(public.door_show('main', 'front') ->> 'code', 'TEST-1', 'Kay forgot the front door code');
  perform public.t_is(public.door_show('main', 'back'), '{"no":true}'::jsonb, 'Kay asked for the back room');
  perform public.t_is(public.door_show('main', 'room'), '{"no":true}'::jsonb, 'Kay asked for the upstairs room');
  perform public.t_is(public.door_show('main', 'nothere'), '{"no":true}'::jsonb, 'a door that is not there says the same');
  perform public.t_is(public.t_try($q$select public.door_save('main','front','Front door','door','EVIL','','staff','{}')$q$), 'manager-only', 'staff changed a code');
  perform public.t_is(public.t_try($q$select public.door_remove('main','front')$q$), 'manager-only', 'staff removed a door');
  perform public.t_is(public.t_try($q$select public.door_looks('main')$q$), 'manager-only', 'staff read who looked');
end $$;
select public.t_be('lee'); select public.t_is(public.t_names(), 'back front', 'Lee was given the back room by name');
select public.t_is(public.door_show('main', 'back') ->> 'code', 'TEST-2', 'Lee gets the back room');

-- the store tablet's own login: names, and a code only with a PIN
select public.t_be('desk');
do $$ declare i int; begin
  perform public.t_is(public.t_names(), 'front', 'tablet, nobody tapped in');
  perform public.t_is(public.t_names('p2'), 'back front', 'tablet, Lee tapped in');
  perform public.t_is(public.t_names('o1'), 'back front', 'an owner-only door''s name on the tablet');
  perform public.t_is(public.door_show('main', 'front'), '{"need":"pin"}'::jsonb, 'the tablet without a PIN');
  perform public.t_is(public.door_show('main', 'front', 'p1'), '{"need":"pin"}'::jsonb, 'a name without a PIN');
  perform public.t_is(public.door_show('main', 'front', 'p1', '7391') ->> 'code', 'TEST-1', 'Kay with a PIN');
  perform public.t_is(public.door_show('main', 'back', 'p1', '7391'), '{"no":true}'::jsonb, 'Kay''s PIN on the back room');
  perform public.t_is(public.door_show('main', 'back', 'p1', '6284') ? 'code', false, 'somebody else''s PIN under Kay''s name');
  for i in 1..3 loop perform public.door_show('main', 'front', 'p1', '0000'); end loop;
  perform public.t_is(public.door_show('main', 'front', 'p1', '0000') ? 'locked', true, 'wrong PINs lock the name');
  perform public.t_is(public.door_show('main', 'front', 'p1', '7391') ? 'locked', true, 'and it stays locked');
end $$;

-- a manager: not the owner's doors, and no way to take one over
select public.t_be('mgr');
do $$ begin
  perform public.t_is(public.t_names(), 'back front', 'the manager''s doors');
  perform public.t_is(public.door_show('main', 'room'), '{"no":true}'::jsonb, 'a manager asked for the owner''s door');
  perform public.t_is(public.t_try($q$select public.door_save('main','room','Mine now','door',null,'','staff','{m1}')$q$) like 'Only the owner%', true, 'a manager opened up an owner-only door');
  perform public.t_is(public.t_try($q$select public.door_save('main','front','Front door','door',null,'','owner','{}')$q$) like 'Only the owner%', true, 'a manager made a door owner only');
  perform public.t_is(public.t_try($q$select public.door_remove('main','room')$q$) like 'Only the owner%', true, 'a manager removed an owner-only door');
  perform public.t_is(public.door_looks('main')::text ~ 'Room upstairs', false, 'a manager saw looks at the owner''s door');
  perform public.t_is(public.door_save('main', 'front', 'Front door', 'door', null, '', 'staff', '{}'), false, 'no new code');
  perform public.t_is(public.door_show('main', 'front') ->> 'code', 'TEST-1', 'the code stayed');
end $$;

-- somebody leaves: they get nothing, and the owner is told which codes they knew, until it changes
select public.t_be('gone'); select public.t_is(public.door_show('main', 'front') ->> 'code', 'TEST-1', 'Gus still works here');
reset role; select set_config('request.jwt.claims', '', true); update public.app_docs set data = jsonb_set(data, '{team,main,4,left}', '"2026-12-01"') where key = 'shifts';
select public.t_be('gone'); select public.t_is(public.door_show('main', 'front'), '{"no":true}'::jsonb, 'Gus left'); select public.t_is(public.t_names(), '-', 'Gus still saw the doors');
select public.t_be('desk'); select public.t_is(public.door_show('main', 'front', 'g1', '5826') ? 'code', false, 'Gus''s old PIN');
select public.t_be('owner');
do $$ declare d jsonb; begin
  select x into d from jsonb_array_elements(public.door_list('main')) x where x ->> 'id' = 'front';
  perform public.t_is(d -> 'gone', '["Gus"]'::jsonb, 'the owner is told Gus knew it');
  perform public.t_is(d -> 'seen' @> '["Kay"]', true, 'who has looked');
end $$;
-- (the clock stands still inside one transaction, so the earlier looks are moved back a day)
reset role; update public.store_door_looks set at = at - interval '1 day'; select public.t_be('owner');
select public.t_is(public.door_save('main', 'front', 'Front door', 'door', 'TEST-9', '', 'staff', '{}'), true, 'a new code');
do $$ declare d jsonb; begin
  select x into d from jsonb_array_elements(public.door_list('main')) x where x ->> 'id' = 'front';
  perform public.t_is(d -> 'gone', '[]'::jsonb, 'nobody who left knows the new code');
  perform public.t_be('kay'); select x into d from jsonb_array_elements(public.door_list('main')) x where x ->> 'id' = 'front';
  perform public.t_is(d -> 'fresh', 'true'::jsonb, 'Kay is told the code changed');
  perform public.t_is(public.door_show('main', 'front') ->> 'code', 'TEST-9', 'and gets the new one');
end $$;
-- an owner-only door with a clerk named on it (the ways in the Dec 27 security read found, tried again)
select public.t_be('owner'); select public.door_save('main', 'vault', 'Vault', 'safe', 'TEST-V', '', 'owner', '{p2}');
select public.t_be('lee'); select public.t_is(public.door_show('main', 'vault') ->> 'code', 'TEST-V', 'Lee, named by the owner, on Lee''s own login');
select public.t_be('mgr');
do $$ begin
  perform public.t_is(public.set_pin('main', 'p2', '8305'), 'ok', 'a manager sets a clerk''s PIN');
  perform public.t_is(public.door_show('main', 'vault', 'p2', '8305'), '{"no":true}'::jsonb, 'a manager used a PIN they set to open the owner''s door');
  perform public.t_is(public.t_names() || public.t_names('p2') ~ 'vault', false, 'a manager saw the owner''s door');
end $$;
select public.t_be('desk'); select public.t_is(public.door_show('main', 'vault', 'p2', '8305'), '{"no":true}'::jsonb, 'the same on the store tablet');
select public.t_be('owner'); select public.t_is(public.door_show('main', 'vault', 'p2', '8305'), '{"no":true}'::jsonb, 'the same on a tablet signed in as the owner');
-- the manager points Lee at another login they can use (the tablet's), and saves it through the app's own way in
select public.t_be('mgr');
do $$ declare said text; begin
  begin perform public.save_doc('pay', jsonb_set((select data from public.read_docs(array['pay'])), '{people,p2,email}', '"desk@test.local"'), (select version from public.read_docs(array['pay']))); exception when others then said := sqlerrm; end;
  raise notice 'a manager points a clerk at another login: %', coalesce(said, 'saved'); end $$;
-- even if that save goes through
reset role; select set_config('request.jwt.claims', '', true); update public.app_docs set data = jsonb_set(data, '{people,p2,email}', '"desk@test.local"') where key = 'pay';
select public.t_is((select data #>> '{people,p2,email}' from public.app_docs where key = 'pay'), 'desk@test.local', 'the test moved the login');
select public.t_be('desk'); select public.t_is(public.door_show('main', 'vault'), '{"no":true}'::jsonb, 'another login wearing Lee''s name'); select public.t_is(public.t_names() ~ 'vault', false, 'or its name');
select public.t_be('owner'); select public.t_is((select x -> 'relink' from jsonb_array_elements(public.door_list('main')) x where x ->> 'id' = 'vault'), '["p2"]'::jsonb, 'the owner is told Lee''s login changed');
reset role; select set_config('request.jwt.claims', '', true); update public.app_docs set data = jsonb_set(data, '{people,p2,email}', '"lee@test.local"') where key = 'pay';

-- a tablet signed in as the owner shows the tapped person's doors, and a name alone opens nothing
select public.t_be('owner');
select public.t_is(public.t_names('p1') || '/' || public.t_names(''), 'front/front', 'the owner''s tablet listed more than Kay may see');
select public.t_is(public.door_list('main', 'p1')::text ~ 'people|seen', false, 'and gave the manager part');
select public.t_is(public.door_show('main', 'front', 'p1'), '{"need":"pin"}'::jsonb, 'the owner''s tablet opened a code with no PIN');

-- a manager marked as left, whose login still works
reset role; select set_config('request.jwt.claims', '', true); update public.app_docs set data = jsonb_set(data, '{team,main,1,left}', '"2026-12-01"') where key = 'shifts';
select public.t_be('mgr');
do $$ begin
  perform public.t_is(public.my_role(), 'manager', 'the login itself still works');
  perform public.t_is(public.t_names(), '-', 'a manager who left saw the doors');
  perform public.t_is(public.door_show('main', 'front'), '{"no":true}'::jsonb, 'a manager who left got a code');
  perform public.t_is(public.t_try($q$select public.door_looks('main')$q$), 'manager-only', 'a manager who left read who looked');
  perform public.t_is(public.t_try($q$select public.door_save('main','front','Front door','door','EVIL','','staff','{}')$q$), 'manager-only', 'a manager who left changed a code');
  perform public.t_is(public.t_try($q$select public.door_remove('main','front')$q$), 'manager-only', 'a manager who left removed a door');
end $$;
-- they can't take their own "left" mark off through the team list, nor a last day; the owner can
select public.t_unmark();
select public.t_is(public.t_mark('left'), '2026-12-01', 'a manager who left took their own mark off');
select public.t_is(public.door_show('main', 'front'), '{"no":true}'::jsonb, 'and got a code');
reset role; select set_config('request.jwt.claims', '', true); update public.app_docs set data = jsonb_set(data #- '{team,main,1,left}', '{team,main,1,leaving}', '"2026-12-01"') where key = 'shifts';
select public.t_be('mgr'); select public.t_unmark();
select public.t_is(public.t_mark('leaving'), '2026-12-01', 'a manager took their own last day off');
select public.t_be('owner'); select public.t_unmark();
select public.t_is(public.t_mark('leaving'), null, 'the owner could not take the mark off');
-- the codes stay out of the download, the shared areas and the undo copies
reset role;
select public.t_is('store_doors' = any(public.takeout_left_out()), true, 'left out of the download');
select public.t_is((select count(*)::int from public.app_docs where data::text ~ 'TEST-'), 0, 'a code reached a shared area');
select public.t_is((select count(*)::int from public.store_door_looks x where x::text ~ 'TEST-'), 0, 'a code reached the list of looks');
rollback;
\o
\echo 'Door codes check passed: own login, tablet PIN, owner-only doors, borrowed PINs and logins, leavers, AI apps, looks.'
