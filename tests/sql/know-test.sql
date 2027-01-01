-- Teach your store (area 'knowhow': how-tos, asks and their answers, lessons) after each level's save (Jan 1 2027), on the
-- throwaway test database (run by tests/sql-apply.sh). Made-up people; rolled back at the end.
\set ON_ERROR_STOP 1
\set QUIET 1
\pset tuples_only on
\o /dev/null
begin;
create function public.t_be(who text) returns void language plpgsql as $$ begin
  reset role; perform set_config('request.jwt.claims', case when who = '' then '' else jsonb_build_object('email', who || '@test.local', 'role', 'authenticated', 'sub', '00000000-0000-0000-0000-0000000000a9')::text end, true);
  if who <> '' then set local role authenticated; end if; end $$;
create function public.t_is(got anyelement, want anyelement, msg text) returns void language plpgsql as $$ begin
  if got is distinct from want then raise exception '%: got %, wanted %', msg, got, want; end if; end $$;
create function public.t_doc(k text, p text default '{}') returns jsonb language sql security definer as $$ select data #> p::text[] from public.app_docs where key = k $$;
create function public.t_ver(k text) returns bigint language sql security definer as $$ select coalesce((select version from public.app_docs where key = k), 0) $$;
-- a save like the app's: read what this person sees, change it at p (null: take it out), send the whole area
create function public.t_set(who text, k text, p text, v jsonb) returns void language plpgsql as $$ declare d jsonb; begin
  perform public.t_be(who); select data into d from public.read_docs(array[k]);
  perform public.save_doc(k, case when v is null then d #- p::text[] else jsonb_set(d, p::text[], v) end, public.t_ver(k)); end $$;
create function public.t_save(who text, k text, d jsonb) returns void language plpgsql as $$ begin
  perform public.t_be(who); perform public.save_doc(k, d, public.t_ver(k)); end $$;
create function public.t_put(k text, d jsonb) returns void language plpgsql security definer as $$ begin
  perform set_config('request.jwt.claims', '', true); perform set_config('stube.allow_delete', 'on', true); delete from public.app_docs where key = k; perform set_config('stube.allow_delete', '', true); insert into public.app_docs (key, data) values (k, d); end $$;
create function public.t_ago(m numeric) returns text language sql as $$ select to_char((now() - m * interval '1 minute') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') $$;
create function public.t_row(l jsonb, i text) returns jsonb language sql as $$ select x.value from jsonb_array_elements(l) x where x.value ->> 'id' = i $$;
create function public.t_ask(id text) returns jsonb language sql security definer as $$ select public.t_row(public.t_doc('knowhow', '{asks}'), id) $$;
-- one ask changed the way the app does it, and one more ask
create function public.t_up(who text, ak text, v jsonb) returns void language plpgsql as $$ declare d jsonb; n int; begin
  perform public.t_be(who); select data into d from public.read_docs(array['knowhow']);
  select x.i::int - 1 into n from jsonb_array_elements(d -> 'asks') with ordinality x(value, i) where x.value ->> 'id' = ak;
  perform public.save_doc('knowhow', jsonb_set(d, array['asks', n::text], jsonb_strip_nulls((d #> array['asks', n::text]) || v)), public.t_ver('knowhow')); end $$;
create function public.t_new(who text, v jsonb) returns void language plpgsql as $$ declare d jsonb; begin
  perform public.t_be(who); select data into d from public.read_docs(array['knowhow']);
  perform public.save_doc('knowhow', jsonb_set(d, '{asks}', jsonb_build_array('{"site":"main"}'::jsonb || jsonb_build_object('at', public.t_ago(0)) || v) || (d -> 'asks')), public.t_ver('knowhow')); end $$;
create function public.t_ans(i text) returns text language sql security definer as $$ select concat_ws('|', a ->> 'done', a ->> 'reply', a ->> 'repliedBy', a ->> 'ansRank') from public.t_ask(i) a $$;

delete from public.desk_members;
insert into public.desk_members (email, role, name) values ('owner@test.local','owner','Olive'), ('mgr@test.local','manager','Max'), ('lead@test.local','lead','Lou'), ('kay@test.local','staff','Kay'), ('desk@test.local','staff','Front desk');
select public.t_put('pay', '{"people":{"p1":{"email":"kay@test.local"},"m1":{"email":"mgr@test.local"}}}');
select public.t_put('shifts', '{"v":1,"team":{"main":[{"id":"o1","n":"Olive","tier":"owner"},{"id":"m1","n":"Max","tier":"manager"},{"id":"p1","n":"Kay","tier":"staff"},{"id":"p2","n":"Sam","tier":"staff"}]}}');
select public.t_put('knowhow', jsonb_build_object('items', '[{"id":"k1","t":"Open up","steps":["Unlock"],"status":"ready"}]'::jsonb, 'places', '{}'::jsonb, 'skip', '{}'::jsonb, 'learn', '{"Kay":{"k1":{"lvl":4,"by":"Max"}},"Sam":{"k1":{"lvl":2,"by":"Sam"}}}'::jsonb,
  'asks', jsonb_build_array(jsonb_build_object('id','old','site','main','q','Old one?','by','Kay','at',public.t_ago(90000),'done','reply','reply','Yes','repliedBy','Olive','repliedAt',public.t_ago(89000)))));

-- ---------- asks and answers ----------
do $$ declare w text; was jsonb; begin
  perform public.t_new('kay', '{"id":"a1","q":"TODAY: Refund: $64.00 asked","by":"Kay","done":"reply","reply":"Yes, go ahead","repliedBy":"Olive","ansRank":4}');
  perform public.t_is(public.t_ans('a1'), 'reply|Yes, go ahead|Kay|1', 'an answer sent with the ask is not the owner''s');
  perform public.t_new('kay', '{"id":"a2","q":"Refund: $30.00 asked","by":"Kay"}'); perform public.t_is(public.t_ans('a2'), '', 'an ask');
  foreach w in array array['kay','desk','lead'] loop
    perform public.t_up(w, 'a2', '{"done":"closed","repliedBy":"Olive"}'); perform public.t_up(w, 'a2', '{"q":"Refund: $900.00 asked","by":"Zed"}'); perform public.t_up(w, 'a2', '{"ansRank":4}');
    perform public.t_is(concat_ws(' ', public.t_ask('a2') ->> 'q', public.t_ask('a2') ->> 'by', '[' || public.t_ans('a2') || ']'), 'Refund: $30.00 asked Kay []', w || ' changed an ask');
    perform public.t_up(w, 'a2', '{"done":"reply","reply":"Yes","repliedBy":"Olive","ansRank":4}');
    perform public.t_is(public.t_ans('a2'), 'reply|Yes|' || case w when 'kay' then 'Kay' when 'desk' then 'Front desk' else 'Lou' end || '|1', w || ' answered in the owner''s name');
    perform public.t_up(w, 'a2', '{"done":null,"reply":null,"repliedBy":null,"repliedAt":null}'); perform public.t_is(public.t_ans('a2'), '', w || ' undoes it');
  end loop;
  -- "Solved it myself" on the store tablet keeps the name of who tapped it
  perform public.t_up('desk', 'a2', '{"done":"reply","reply":"Solved it myself. Nothing to do.","repliedBy":"Kay"}'); perform public.t_is(public.t_ans('a2'), 'reply|Solved it myself. Nothing to do.|Kay|1', 'solved it myself');
  -- a manager answers as themselves, also over that; then the owner; a manager can't change the owner's
  perform public.t_up('mgr', 'a2', '{"done":"reply","reply":"No","repliedBy":"Olive","ansRank":4}'); perform public.t_is(public.t_ans('a2'), 'reply|No|Max|3', 'a manager''s answer');
  perform public.t_up('kay', 'a2', '{"reply":"Yes"}'); perform public.t_up('kay', 'a2', '{"done":null,"reply":null}'); perform public.t_is(public.t_ans('a2'), 'reply|No|Max|3', 'an answer changed below manager');
  perform public.t_up('owner', 'a2', '{"reply":"Yes, $30","repliedBy":"Olive"}'); perform public.t_is(public.t_ans('a2'), 'reply|Yes, $30|Olive|4', 'the owner''s answer');
  foreach w in array array['kay','desk','lead','mgr'] loop
    perform public.t_up(w, 'a2', '{"reply":"No"}'); perform public.t_up(w, 'a2', '{"done":null,"reply":null}'); perform public.t_up(w, 'a2', '{"q":"Refund: $900.00 asked"}'); perform public.t_set(w, 'knowhow', '{asks}', '[]');
    perform public.t_is(public.t_ask('a2') ->> 'q' || ' ' || public.t_ans('a2'), 'Refund: $30.00 asked reply|Yes, $30|Olive|4', w || ' changed the owner''s answer');
  end loop;
  perform public.t_is(public.t_ask('old'), null, 'an answered ask over 30 days old goes when the app leaves it out');
  -- the owner's other saves leave a manager's answer a manager's
  perform public.t_new('kay', '{"id":"a3","q":"Bags?","by":"Kay"}'); perform public.t_up('mgr', 'a3', '{"done":"closed","repliedBy":"Max"}');
  perform public.t_set('owner', 'knowhow', '{places}', '{"main":[{"id":"x","name":"Back"}]}'); perform public.t_is(public.t_ans('a3'), 'closed|Max|3', 'the owner saves something else');
end $$;

-- ---------- taking back, time fixes, late phones ----------
do $$ begin
  perform public.t_new('kay', '{"id":"b1","q":"Discount?","by":"Kay"}'); perform public.t_new('desk', '{"id":"b2","q":"Discount?","by":"Sam"}');
  perform public.t_up('kay', 'b2', '{"back":"x","done":"back"}'); perform public.t_is(public.t_ans('b2'), '', 'someone else''s ask taken back');
  perform public.t_up('kay', 'b1', '{"back":"2027-01-01","done":"back"}'); perform public.t_is(public.t_ask('b1') ->> 'back' || public.t_ans('b1'), '2027-01-01back', 'my own ask taken back');
  perform public.t_up('desk', 'b2', '{"back":"2027-01-01","done":"back"}'); perform public.t_is(public.t_ans('b2'), 'back', 'on the store tablet');
  -- a phone that was offline: the ask and its take-back come in one save
  perform public.t_new('kay', '{"id":"b3","q":"Late one","by":"Kay","back":"2027-01-01","done":"back"}'); perform public.t_is(public.t_ans('b3'), 'back', 'asked and taken back offline');
  -- a time fix: its person adds to it while it waits; only someone else, a manager or the owner, closes it
  perform public.t_new('kay', '{"id":"t1","q":"TIME FIX: I started at 9:00 AM","by":"Kay"}'); perform public.t_up('kay', 't1', '{"q":"TIME FIX: I stopped at 5:00 PM. Earlier I wrote: I started at 9:00 AM","joined":1}');
  perform public.t_up('kay', 't1', '{"done":"reply","reply":"Fixed","repliedBy":"Kay"}'); perform public.t_is(public.t_ask('t1') ->> 'q' || public.t_ans('t1'), 'TIME FIX: I stopped at 5:00 PM. Earlier I wrote: I started at 9:00 AM', 'my time fix');
  perform public.t_up('mgr', 't1', '{"done":"reply","reply":"Fixed","repliedBy":"Max"}'); perform public.t_is(public.t_ans('t1'), 'reply|Fixed|Max|3', 'a manager fixes it');
  perform public.t_new('mgr', '{"id":"t2","q":"TIME OFF: Max","by":"Max","off":"2027-02-01"}'); perform public.t_up('mgr', 't2', '{"done":"reply","reply":"Approved","repliedBy":"Max","offOk":true}'); perform public.t_is(public.t_ans('t2'), '', 'their own day off');
  perform public.t_new('kay', '{"id":"t3","q":"TIME OFF: Kay","by":"Kay","off":"2027-02-01","offOk":true}'); perform public.t_up('mgr', 't3', '{"done":"reply","reply":"Approved","offOk":true}'); perform public.t_is(public.t_ans('t3') || (public.t_ask('t3') ->> 'offOk'), 'reply|Approved|Max|3true', 'a day off');
end $$;

-- ---------- how-tos and lessons ----------
do $$ declare w text; was jsonb := public.t_doc('knowhow', '{items}'); begin
  foreach w in array array['kay','desk','lead'] loop
    perform public.t_set(w, 'knowhow', '{items,0,steps}', '["Leave it open"]'); perform public.t_set(w, 'knowhow', '{items}', '[]'); perform public.t_set(w, 'knowhow', '{places}', '{}');
    perform public.t_is(public.t_doc('knowhow', '{items}'), was, w || ' changed a how-to'); perform public.t_is(public.t_doc('knowhow', '{places,main,0,name}'), '"Back"'::jsonb, w || ' changed the places');
    perform public.t_set(w, 'knowhow', '{learn,Kay,k1}', '{"lvl":1}'); perform public.t_set(w, 'knowhow', '{learn,Kay}', null); perform public.t_set(w, 'knowhow', '{learn,Sam,k1}', '{"lvl":4,"by":"Max"}');
    perform public.t_is(concat_ws(' ', public.t_doc('knowhow', '{learn,Kay,k1,lvl}'), public.t_doc('knowhow', '{learn,Sam,k1,lvl}')), '4 2', w || ' changed a sign-off');
  end loop;
  perform public.t_set('kay', 'knowhow', '{learn,Kay,k2}', '{"lvl":2,"by":"Kay"}'); perform public.t_set('kay', 'knowhow', '{learn,Sam,k1}', '{"lvl":3,"by":"Kay"}'); perform public.t_set('desk', 'knowhow', '{learn,Sam,k2}', '{"lvl":1,"by":"Sam"}');
  perform public.t_is(concat_ws(' ', public.t_doc('knowhow', '{learn,Kay,k2,lvl}'), public.t_doc('knowhow', '{learn,Sam,k1,lvl}'), public.t_doc('knowhow', '{learn,Sam,k2,lvl}')), '2 2 1', 'ticking my own lessons');
  perform public.t_set('mgr', 'knowhow', '{learn,Sam,k1}', '{"lvl":4,"by":"Max"}'); perform public.t_set('mgr', 'knowhow', '{items,0,t}', '"Open the store"');
  perform public.t_is(concat_ws(' ', public.t_doc('knowhow', '{learn,Sam,k1,lvl}'), public.t_doc('knowhow', '{items,0,t}')), '4 "Open the store"', 'a manager signs off and edits');
end $$;
rollback;
\o
\echo 'Know check passed: asks and who answered, taking back, time fixes, how-tos, lessons.'
