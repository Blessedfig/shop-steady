-- Checks team-voice.sql on the throwaway test database (run by tests/sql-apply.sh after every file has applied).
-- Coworkers and managers must not reach what isn't theirs, a post with no name must hold nothing that says who sent
-- it, and an answer must carry a reason. Everything is rolled back at the end.
\set ON_ERROR_STOP 1
begin;
insert into public.desk_members (email, role, name) values ('owner@test.local','owner','Olive'), ('mgr@test.local','manager','Max'),
  ('desk@test.local','staff','Dee'), ('desk2@test.local','staff','Sol') on conflict (email) do update set role = excluded.role, name = excluded.name;
delete from public.team_voice;
create temp table ids (k text, id uuid); grant all on ids to authenticated;
create or replace function pg_temp.be(e text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('email', e, 'sub', '00000000-0000-0000-0000-000000000001')::text, true) $$;
grant execute on function pg_temp.be(text) to authenticated;
set local role authenticated;
do $$
declare d jsonb; bad boolean;
begin
  perform pg_temp.be('desk@test.local');
  insert into ids values ('named', public.voice_send('{"kind":"gripe","said":"Printer jams","topic":"equipment"}'));
  insert into ids values ('anon', public.voice_send('{"kind":"gripe","said":"No name on this","anon":true,"key":"0123456789abcdef0123456789abcdef"}'));
  insert into ids values ('owner', public.voice_send('{"kind":"concern","said":"About the manager","to":"owner","serious":"harass"}'));
  insert into ids values ('tablet', public.voice_send('{"kind":"idea","said":"From the tablet","shared":true,"name":"Sol"}'));
  if jsonb_array_length(public.voice_mine('main', '{}', false)) <> 2 then raise exception 'by login: own named posts only, saw %', public.voice_mine('main', '{}', false); end if;
  if jsonb_array_length(public.voice_mine('main', '{0123456789abcdef0123456789abcdef}', true)) <> 1 then raise exception 'the key should find the post with no name, and only that on a shared tablet'; end if;
  bad := true; begin perform public.voice_list('main'); exception when others then bad := false; end;
  if bad then raise exception 'staff listed everyone''s posts'; end if;
  bad := true; begin perform 1 from public.team_voice; exception when insufficient_privilege then bad := false; end;
  if bad then raise exception 'staff read the table directly'; end if;

  perform pg_temp.be('desk2@test.local');
  if jsonb_array_length(public.voice_mine('main', '{}', false)) <> 0 then raise exception 'a coworker saw a post'; end if;
  bad := true; begin perform public.voice_takeback((select id from ids where k = 'named'), '{}', false); exception when others then bad := false; end;
  if bad then raise exception 'a coworker took back someone else''s post'; end if;
  bad := true; begin perform public.voice_answer((select id from ids where k = 'named'), '{"outcome":"no","why":"because I say so"}'); exception when others then bad := false; end;
  if bad then raise exception 'staff answered a post'; end if;

  perform pg_temp.be('mgr@test.local');
  d := public.voice_list('main');
  if jsonb_array_length(d) <> 3 or d::text like '%About the manager%' then raise exception 'the manager should see 3 posts and not the owner-only one: %', d; end if;
  if d::text like '%@test.local%' or d::text like '%key%' then raise exception 'the store side got a login or a key: %', d; end if;
  perform public.voice_seen(array(select id from ids));
  bad := true; begin perform public.voice_answer((select id from ids where k = 'owner'), '{"outcome":"no","why":"a long enough reason"}'); exception when others then bad := false; end;
  if bad then raise exception 'the manager answered an owner-only post'; end if;
  bad := true; begin perform public.voice_answer((select id from ids where k = 'named'), '{"outcome":"no","why":"no"}'); exception when others then bad := false; end;
  if bad then raise exception 'an answer went out without a reason'; end if;
  perform public.voice_answer((select id from ids where k = 'named'), '{"outcome":"trying","why":"New printer on trial this week","board":"New printer on trial"}');

  perform pg_temp.be('desk@test.local');
  bad := true; begin perform public.voice_takeback((select id from ids where k = 'named'), '{}', false); exception when others then bad := false; end;
  if bad then raise exception 'a post was taken back after it was read'; end if;
  select x into d from jsonb_array_elements(public.voice_mine('main', '{}', false)) x where x ->> 'said' = 'Printer jams';
  if d -> 'answer' ->> 'why' <> 'New printer on trial this week' or d ? 'guess' then raise exception 'the writer should see the answer and not the sorting: %', d; end if;
  if (select x ->> 'seen' from jsonb_array_elements(public.voice_mine('main', '{}', false)) x where x ->> 'said' = 'About the manager') is not null then raise exception 'the manager marked an owner-only post read'; end if;
  perform public.voice_reply((select id from ids where k = 'named'), '{}', false, false, 'Still jams');
  if public.voice_board('main') -> 0 ->> 't' <> 'New printer on trial' then raise exception 'the team board is empty'; end if;
  perform public.voice_takeback((select id from ids where k = 'owner'), '{}', false);

  perform pg_temp.be('owner@test.local');
  d := public.voice_list('main');
  select x into d from jsonb_array_elements(d) x where x ->> 'said' = 'Printer jams';
  if d ->> 'status' <> 'open' or d ->> 'passed' is null or jsonb_array_length(d -> 'thread') <> 2 then raise exception '"not yet" should reopen it for the owner with what was said: %', d; end if;

  perform pg_temp.be('stranger@test.local');
  if jsonb_array_length(public.voice_board('main')) <> 0 then raise exception 'a stranger read the board'; end if;
  bad := true; begin perform public.voice_send('{"kind":"idea","said":"hi"}'); exception when others then bad := false; end;
  if bad then raise exception 'a stranger posted'; end if;
end $$;
reset role;
do $$
begin
  if exists (select 1 from public.team_voice v where v.said = 'No name on this' and (v.by_email is not null or v.by_name is not null or to_jsonb(v)::text like '%desk@test%')) then raise exception 'a post with no name says who sent it'; end if;
  if exists (select 1 from public.team_voice where said = 'From the tablet' and (by_email is not null or by_name <> 'Sol')) then raise exception 'a tablet post should carry the name and not the tablet''s login'; end if;
  if to_regclass('public.audit_log') is not null and exists (select 1 from public.audit_log where tbl = 'team_voice') then raise exception 'the change log recorded Team voice posts'; end if;
end $$;
rollback;
select 'PASS team voice: private to the writer, manager and owner; no-name posts hold no name' as result;
