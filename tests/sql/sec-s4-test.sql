-- Used-book cash per day, used-book payouts on the drawer, events and sign-ups, owner draws (Jan 1 2027), on the throwaway test
-- database (run by tests/sql-apply.sh). Each part does the everyday thing first, then checks what stays. Made-up people and
-- numbers; rolled back at the end.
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
-- one more cash visit, the way the app saves it
create function public.t_visit(who text, id text, cash numeric) returns void language plpgsql as $$ declare d jsonb; begin
  perform public.t_be(who); select data into d from public.read_docs(array['usedin']);
  perform public.save_doc('usedin', jsonb_set(d, '{main,visits}', jsonb_build_array(jsonb_build_object('id', id, 'at', public.t_ago(0), 'deal', 'cash', 'status', 'done', 'by', who, 'cost', jsonb_build_object('seller', 'Sue Seller', 'cash', cash))) || coalesce(d #> '{main,visits}', '[]')), public.t_ver('usedin')); end $$;
create function public.t_vst(id text) returns text language sql security definer as $$ select public.t_row(public.t_doc('usedin', '{main,visits}'), id) ->> 'status' $$;

delete from public.desk_members;
insert into public.desk_members (email, role, name) values ('owner@test.local','owner','Olive'), ('mgr@test.local','manager','Max'), ('lead@test.local','lead','Lou'), ('kay@test.local','staff','Kay'), ('desk@test.local','staff','Front desk');
select public.t_put('shifts', '{"v":1,"team":{"main":[{"id":"o1","n":"Olive","tier":"owner"},{"id":"m1","n":"Max","tier":"manager"},{"id":"p1","n":"Kay","tier":"staff"}]}}');

-- ---------- 1. cash for used books, per visit and per day ----------
do $$ begin
  perform public.t_put('usedin', '{"main":{"set":{"buyMax":25},"lines":[],"visits":[{"id":"old","at":"2026-06-01T15:00:00.000Z","deal":"cash","status":"done","by":"Kay","lg":"Kay","cost":{"seller":"Old Seller","cash":25}}]}}');
  perform public.t_visit('kay', 'k1', 20); perform public.t_visit('kay', 'k2', 20);
  perform public.t_is(concat_ws(' ', public.t_vst('k1'), public.t_vst('k2')), 'done done', 'two small buys');
  perform public.t_visit('kay', 'k3', 20); perform public.t_is(public.t_vst('k3'), 'ask', 'a third that takes the day over twice the visit limit');
  perform public.t_visit('desk', 'd1', 20); perform public.t_is(public.t_vst('d1'), 'done', 'another login has its own day');
  perform public.t_visit('kay', 'k4', 30); perform public.t_is(public.t_vst('k4'), 'ask', 'over the visit limit');
  -- the day limit is the owner's
  perform public.t_set('kay', 'usedin', '{main,set,dayMax}', '900'); perform public.t_set('mgr', 'usedin', '{main,set,dayMax}', '900');
  perform public.t_is(public.t_doc('usedin', '{main,set,dayMax}'), null, 'staff or a manager set the day limit');
  perform public.t_set('owner', 'usedin', '{main,set,dayMax}', '100'); perform public.t_is(public.t_doc('usedin', '{main,set,dayMax}'), '100'::jsonb, 'the owner sets it');
  perform public.t_visit('kay', 'k5', 20); perform public.t_is(public.t_vst('k5'), 'done', 'inside the owner''s day limit');
  -- an amount below zero, or left off a cash buy, waits for the owner and makes no room for more
  perform public.t_visit('desk', 'd2', -500); perform public.t_visit('desk', 'd3', 20); perform public.t_visit('desk', 'd4', 20);
  perform public.t_is(concat_ws(' ', public.t_vst('d2'), public.t_vst('d3'), public.t_vst('d4')), 'ask done done', 'an amount below zero');
  perform public.t_visit('desk', 'd5', 25); perform public.t_visit('desk', 'd6', null); perform public.t_visit('desk', 'd7', 20);
  perform public.t_is(concat_ws(' ', public.t_vst('d5'), public.t_vst('d6'), public.t_vst('d7')), 'done ask ask', 'the day limit counts on');
end $$;

-- ---------- 1b. the owner's rules for a set time (a trade-in week, Jan 1 2027) ----------
do $$ declare d text := to_char(now() at time zone 'America/Chicago', 'YYYY-MM-DD'); begin
  perform public.t_put('usedin', '{"main":{"set":{"buyMax":25},"lines":[],"visits":[]}}');
  perform public.t_set('mgr', 'usedin', '{main,set,tmp}', jsonb_build_object('from', d, 'to', d, 'buyMax', 900));
  perform public.t_is(public.t_doc('usedin', '{main,set,tmp}'), null, 'a manager set rules for a set time');
  perform public.t_set('owner', 'usedin', '{main,set,tmp}', jsonb_build_object('from', d, 'to', d, 'buyMax', 50));
  perform public.t_visit('kay', 't1', 40); perform public.t_is(public.t_vst('t1'), 'done', 'inside the owner''s limit for this week');
  perform public.t_set('owner', 'usedin', '{main,set,tmp}', jsonb_build_object('from', d, 'to', d, 'buyMax', 0, 'dayMax', 0));
  perform public.t_visit('kay', 't2', 5); perform public.t_is(public.t_vst('t2'), 'ask', 'store credit only this week: cash asks the owner');
  perform public.t_set('owner', 'usedin', '{main,set,tmp}', '{"from":"2026-01-01","to":"2026-01-07","buyMax":0,"dayMax":0}');
  perform public.t_visit('kay', 't3', 5); perform public.t_is(public.t_vst('t3'), 'done', 'after the last day the usual limit is back');
end $$;

-- ---------- 1c. fixp10: the store's day is the store's own time zone (phone_settings.tz), else America/Chicago ----------
do $$ declare z text; d text; begin
  perform public.t_be('');
  -- one of these two is on another day than Chicago at any hour
  z := case when to_char(now() at time zone 'Pacific/Kiritimati', 'YYYY-MM-DD') <> to_char(now() at time zone 'America/Chicago', 'YYYY-MM-DD') then 'Pacific/Kiritimati' else 'Pacific/Pago_Pago' end;
  d := to_char(now() at time zone z, 'YYYY-MM-DD');
  perform public.t_is(public.store_tz('main'), 'America/Chicago', 'no phone line settings: Chicago');
  insert into public.phone_settings (site, tz) values ('main', z) on conflict (site) do update set tz = excluded.tz;
  perform public.t_is(public.store_tz('main'), z, 'the store''s own time zone');
  perform public.t_put('usedin', '{"main":{"set":{"buyMax":25},"lines":[],"visits":[]}}');
  perform public.t_set('owner', 'usedin', '{main,set,tmp}', jsonb_build_object('from', d, 'to', d, 'buyMax', 50));
  perform public.t_visit('kay', 'z1', 40); perform public.t_is(public.t_vst('z1'), 'done', 'a set time on the store''s own day (' || z || ')');
  perform public.t_be(''); update public.phone_settings set tz = 'Nowhere/Made_Up' where site = 'main';
  perform public.t_is(public.store_tz('main'), 'America/Chicago', 'a zone Postgres doesn''t know: Chicago');
  perform public.t_visit('kay', 'z2', 40); perform public.t_is(public.t_vst('z2'), 'ask', 'back on Chicago''s day the set time is over');
  perform public.t_be(''); delete from public.phone_settings where site = 'main';
end $$;

-- ---------- 2. cash paid out for used books, with Quick close ----------
do $$ declare t jsonb; s jsonb; begin
  perform public.t_put('usedin', '{"main":{"set":{"buyMax":25},"visits":[{"id":"v1","status":"done","deal":"cash","cost":{"cash":10}}]}}');
  perform public.t_put('till', jsonb_build_object('sites', jsonb_build_object('main', jsonb_build_object('mode', 'quick', 'float', 150, 'sessions', '[]'::jsonb,
    'outLater', jsonb_build_array(jsonb_build_object('id', 'o1', 'k', 'payout', 'amt', 10, 'visit', 'v1', 'by', 'Kay', 'at', public.t_ago(30)), jsonb_build_object('id', 'o3', 'k', 'payout', 'amt', 5, 'visit', 'v1', 'by', 'Kay', 'at', public.t_ago(20)))))));
  -- a waiting payout can't be dropped or made smaller
  perform public.t_set('kay', 'till', '{sites,main,outLater}', '[]'); perform public.t_set('kay', 'till', '{sites,main,outLater,0,amt}', '1');
  perform public.t_is(jsonb_array_length(public.t_doc('till', '{sites,main,outLater}')), 2, 'a waiting payout dropped'); perform public.t_is(public.t_doc('till', '{sites,main,outLater,0,amt}'), '10'::jsonb, 'a waiting payout changed');
  -- one more that matches no visit, then the close takes in o1 (sent as $50) and the new one, and leaves o3 out
  perform public.t_set('kay', 'till', '{sites,main,outLater,2}', jsonb_build_object('id', 'o2', 'k', 'payout', 'amt', 30, 'visit', 'nope', 'by', 'Kay', 'at', public.t_ago(0), 'chk', 'none'));
  perform public.t_is(public.t_row(public.t_doc('till', '{sites,main,outLater}'), 'o2') ? 'chk', false, 'a mark sent from the device');
  perform public.t_be('kay'); select data into t from public.read_docs(array['till']);
  s := jsonb_build_object('id', 'q1', 'site', 'main', 'who', 'Kay', 'quick', true, 'inAt', public.t_ago(60), 'inTotal', 150, 'inWant', 150, 'sales', 100, 'refunds', 0, 'outTotal', 190, 'left', 150, 'toSafe', 40, 'closeAt', public.t_ago(0), 'closedBy', 'Kay',
    'expected', 190, 'diff', 0, 'events', jsonb_build_array(public.t_row(t #> '{sites,main,outLater}', 'o1') || '{"amt":50}', public.t_row(t #> '{sites,main,outLater}', 'o2')));
  perform public.save_doc('till', jsonb_set(jsonb_set(t, '{sites,main,sessions}', (t #> '{sites,main,sessions}') || jsonb_build_array(s)), '{sites,main,outLater}', '[]'), public.t_ver('till'));
  s := public.t_row(public.t_doc('till', '{sites,main,sessions}'), 'q1');
  perform public.t_is(concat_ws(' ', public.t_row(s -> 'events', 'o1') ->> 'amt', public.t_row(s -> 'events', 'o1') ->> 'chk', public.t_row(s -> 'events', 'o2') ->> 'chk'), '10 visit', 'the payouts as kept');
  perform public.t_is(concat_ws(' ', s ->> 'expected', s ->> 'diff'), '210.00 -20.00', 'the expected cash follows them');
  perform public.t_is((select string_agg(x.value ->> 'id', ',') from jsonb_array_elements(public.t_doc('till', '{sites,main,outLater}')) x), 'o3', 'what the close left waiting');
  -- the same visit paid again is marked too
  perform public.t_be('kay'); select data into t from public.read_docs(array['till']);
  s := jsonb_build_object('id', 'q2', 'who', 'Kay', 'inAt', public.t_ago(5), 'inTotal', 150, 'outTotal', 140, 'closeAt', public.t_ago(0), 'expected', 140, 'diff', 0, 'events', '[{"id":"o5","k":"payout","amt":10,"visit":"v1"}]'::jsonb);
  perform public.save_doc('till', jsonb_set(t, '{sites,main,sessions}', (t #> '{sites,main,sessions}') || jsonb_build_array(s)), public.t_ver('till'));
  perform public.t_is(public.t_doc('till', '{sites,main,sessions,1,events,0,chk}'), '"visit"'::jsonb, 'one visit paid twice');
  -- cash paid out before the count-in stays as it was until a drawer has it
  perform public.t_set('kay', 'till', '{sites,main,held}', jsonb_build_array(jsonb_build_object('id', 'h1', 'k', 'payout', 'amt', 10, 'visit', 'v1', 'held', true)));
  perform public.t_set('kay', 'till', '{sites,main,held,0,amt}', '1'); perform public.t_set('desk', 'till', '{sites,main,held}', null);
  perform public.t_is(public.t_doc('till', '{sites,main,held,0,amt}'), '10'::jsonb, 'held cash dropped or changed');
  perform public.t_be('kay'); select data into t from public.read_docs(array['till']);
  perform public.save_doc('till', jsonb_set(t, '{sites,main,sessions}', (t #> '{sites,main,sessions}') || jsonb_build_array(jsonb_build_object('id', 'q3', 'who', 'Kay', 'inAt', public.t_ago(0), 'inTotal', 150, 'events', t #> '{sites,main,held}'))) #- '{sites,main,held}', public.t_ver('till'));
  perform public.t_is(concat_ws(' ', public.t_doc('till', '{sites,main,held}'), public.t_doc('till', '{sites,main,sessions,2,events,0,amt}')), '10', 'the count-in takes it');
end $$;

-- ---------- 3. events and sign-ups ----------
do $$ declare w text; was jsonb; e jsonb; begin
  perform public.t_put('events', '[{"id":"e1","site":"main","plan":true,"title":"Story time","date":"2027-01-09","signups":[{"id":"s1","n":"Ann"},{"id":"s2","n":"Bo","paid":"no"}]},{"id":"e2","site":"main","title":"Book club","date":"2026-12-01"}]');
  foreach w in array array['kay','desk','lead'] loop
    was := public.t_doc('events');
    perform public.t_save(w, 'events', '[]'); perform public.t_set(w, 'events', '{1}', null); perform public.t_set(w, 'events', '{0,signups}', '[]'); perform public.t_set(w, 'events', '{0,signups,0}', null);
    perform public.t_set(w, 'events', '{0,gone}', '{"by":"x"}'); perform public.t_set(w, 'events', '{0,site}', '""');
    perform public.t_is(public.t_doc('events'), was, w || ' took an event or a sign-up off');
  end loop;
  -- Front desk adds a sign-up and marks one paid; the name stays as it was
  perform public.t_set('kay', 'events', '{0,signups,2}', '{"id":"s3","n":"Cy"}'); perform public.t_set('kay', 'events', '{0,signups,1,paid}', '"yes"'); perform public.t_set('kay', 'events', '{0,signups,1,n}', '"Zed"');
  e := public.t_doc('events', '{0}');
  perform public.t_is(concat_ws(' ', public.t_row(e -> 'signups', 's3') ->> 'n', public.t_row(e -> 'signups', 's2') ->> 'paid', public.t_row(e -> 'signups', 's2') ->> 'n'), 'Cy yes Bo', 'Front desk at the counter');
  -- pass 8 (p20): Front desk ticks "Here" and adds walk-ins at the door; a walk-in stays as it was saved, with no phone
  perform public.t_set('kay', 'events', '{0,signups,1,here}', 'true'); perform public.t_set('kay', 'events', '{0,walk}', '[{"id":"w1","n":"Mo","qty":2,"ph":"555-0100","by":"Kay"}]');
  perform public.t_set('desk', 'events', '{0,walk,1}', '{"id":"w2","qty":1}');
  perform public.t_save('kay', 'events', '[]'); perform public.t_set('kay', 'events', '{0,walk}', '[]'); perform public.t_set('kay', 'events', '{0,walk,0,qty}', '9'); perform public.t_set('kay', 'events', '{0,signups,1,n}', '"Zed"');
  e := public.t_doc('events', '{0}');
  perform public.t_is(concat_ws(' ', public.t_row(e -> 'signups', 's2') ->> 'here', public.t_row(e -> 'signups', 's2') ->> 'n', jsonb_array_length(e -> 'walk'), public.t_row(e -> 'walk', 'w1') ->> 'qty', public.t_row(e -> 'walk', 'w1') ? 'ph'), 'true Bo 2 2 f', 'Here and walk-ins at the door');
  -- "Here" is a tick and the copies wanted a number; a list sent with a sign-up twice, or with one that has no id, gets no longer
  perform public.t_set('kay', 'events', '{0,signups,1,want}', '1'); perform public.t_set('kay', 'events', '{0,signups,0,here}', to_jsonb(repeat('x', 500)));
  e := public.t_doc('events', '{0,signups}'); perform public.t_is(concat_ws(' ', e #>> '{1,want}', e #>> '{0,here}'), '1', 'what a tick holds');
  perform public.t_set('kay', 'events', '{0,signups}', e || e); perform public.t_set('kay', 'events', '{0,signups}', e || e);
  perform public.t_is(jsonb_array_length(public.t_doc('events', '{0,signups}')), 3, 'a list sent twice');
  perform public.t_set('kay', 'events', '{0,signups}', e || '[{"n":"Di"}]'); perform public.t_set('kay', 'events', '{0,title}', '"x"'); perform public.t_set('desk', 'events', '{0,signups,0,paid}', '"no"');
  perform public.t_is(jsonb_array_length(public.t_doc('events', '{0,signups}')), 4, 'a sign-up with no id');
  perform public.t_put('events', jsonb_set(public.t_doc('events'), '{0,signups}', e));
  -- the head count (v461): front desk changes it on a sign-up they took, or at an event they run, never on another's
  perform public.t_put('events', jsonb_set(jsonb_set(public.t_doc('events'), '{0,signups,0,by}', '"Kay"'), '{0,signups,1,by}', '"Lee"'));
  perform public.t_set('kay', 'events', '{0,signups,0,qty}', '3'); perform public.t_set('kay', 'events', '{0,signups,1,qty}', '4');
  perform public.t_is(concat_ws(' ', public.t_doc('events', '{0,signups,0,qty}') #>> '{}', coalesce(public.t_doc('events', '{0,signups,1,qty}') #>> '{}', '-')), '3 -', 'the head count on their own sign-up only');
  perform public.t_set('kay', 'events', '{0,signups,0,qty}', '-2'); perform public.t_set('kay', 'events', '{0,signups,0,qty}', '"9"');
  perform public.t_is(public.t_doc('events', '{0,signups,0,qty}') #>> '{}', '3', 'a head count that is not a plain number');
  perform public.t_put('events', jsonb_set(public.t_doc('events'), '{0,run}', '"Kay"')); perform public.t_set('kay', 'events', '{0,signups,1,qty}', '4');
  perform public.t_is(public.t_doc('events', '{0,signups,1,qty}') #>> '{}', '4', 'the head count at an event they run');
  perform public.t_put('events', jsonb_set(public.t_doc('events') #- '{0,run}', '{0,signups}', e));
  -- how it went: only from the person who runs it, and only its own boxes
  perform public.t_set('kay', 'events', '{0}', public.t_doc('events', '{0}') || '{"plan":false,"people":9}');
  perform public.t_is(concat_ws(' ', public.t_doc('events', '{0,plan}'), public.t_doc('events', '{0,people}')), 'true', 'Front desk logged an event someone else runs');
  perform public.t_set('lead', 'events', '{0,run}', '"Kay"');
  perform public.t_set('desk', 'events', '{0}', public.t_doc('events', '{0}') || '{"plan":false,"people":9}');
  perform public.t_is(public.t_doc('events', '{0,plan}'), 'true'::jsonb, 'another Front desk login logged Kay''s event');
  perform public.t_set('kay', 'events', '{0}', public.t_doc('events', '{0}') || '{"plan":false,"people":9,"note":"Full room","title":"Mine","date":"2027-02-01","run":"Zed"}');
  e := public.t_doc('events', '{0}');
  perform public.t_is(concat_ws(' ', e ->> 'plan', e ->> 'people', e ->> 'note', e ->> 'title', e ->> 'date', e ->> 'run'), 'false 9 Full room Story time 2027-01-09 Kay', 'the one who runs it logs how it went');
  perform public.t_set('lead', 'events', '{0,plan}', 'true');
  perform public.t_set('lead', 'events', '{0,title}', '"Story hour"'); perform public.t_is(public.t_doc('events', '{0,title}'), '"Story hour"'::jsonb, 'a lead changes the plan');
  -- a manager takes off a sign-up and an event: both stay as marks
  perform public.t_set('mgr', 'events', '{0,signups,0}', null);
  perform public.t_is(concat_ws(' ', public.t_doc('events', '{0,out,0,id}') #>> '{}', public.t_doc('events', '{0,out,0,gone,by}') #>> '{}', jsonb_array_length(public.t_doc('events', '{0,signups}'))), 's1 Max 2', 'a sign-up taken off');
  perform public.t_set('mgr', 'events', '{1}', null);
  e := public.t_row(public.t_doc('events'), 'e2');
  perform public.t_is(concat_ws(' ', e ->> 'site', e #>> '{gone,by}', e #>> '{was,title}'), 'Max Book club', 'an event taken off');
  -- marks stay as they are
  was := public.t_doc('events');
  perform public.t_set('mgr', 'events', '{1}', null); perform public.t_set('mgr', 'events', '{0,out}', '[]'); perform public.t_save('kay', 'events', '[]');
  perform public.t_is(public.t_doc('events'), was, 'a mark taken off');
  -- the owner's own save is not limited
  perform public.t_set('owner', 'events', '{1}', null); perform public.t_is(jsonb_array_length(public.t_doc('events')), 1, 'the owner');
  -- fixp10 (security read v453): a removed event's "was" keeps what it was and its counts, no names or contacts; an older
  -- mark that kept the whole event is cut down the same way at the next save
  perform public.t_put('events', public.t_doc('events') || '[{"id":"e3","site":"main","plan":true,"title":"Poetry night","date":"2027-01-20","kind":"reading","run":"Zed","by":"Lee","note":"call Ann back","cap":20,"people":0,"signups":[{"id":"s9","n":"Ann","ph":"555-0101"}],"walk":[{"id":"w9","n":"Mo","qty":2}]},{"id":"e4","gone":{"by":"Max","at":"x"},"was":{"id":"e4","title":"Old club","run":"Zed","signups":[{"id":"s8","n":"Bo","email":"bo@test.local"}]}}]');
  perform public.t_set('mgr', 'events', '{1}', null);
  e := public.t_row(public.t_doc('events'), 'e3');
  perform public.t_is(e, '{"id":"e3","gone":{"by":"Max"},"was":{"id":"e3","title":"Poetry night","date":"2027-01-20","kind":"reading","people":0,"cap":20,"nSign":1,"nWalk":1}}'::jsonb || jsonb_build_object('gone', e -> 'gone'), 'a removed event keeps only what it was and its counts');
  perform public.t_is(concat_ws(' ', e #>> '{gone,by}', e::text like '%Ann%' or e::text like '%555%' or e::text like '%Zed%' or e::text like '%Lee%'), 'Max f', 'no names or contacts in a removed event');
  perform public.t_is(public.t_row(public.t_doc('events'), 'e4'), '{"id":"e4","gone":{"by":"Max","at":"x"},"was":{"id":"e4","title":"Old club","nSign":1}}'::jsonb, 'an older mark is cut down');
end $$;

-- ---------- 4. owner draws ----------
do $$ declare d jsonb; begin
  perform public.t_put('exp', '[{"id":"x1","cat":"Rent","amt":100},{"id":"x2","cat":"Owner draw or personal","amt":500}]');
  perform public.t_be('mgr'); select data into d from public.read_docs(array['exp']);
  perform public.t_is(d::text like '%Owner draw%', false, 'a manager got a draw'); perform public.t_is(jsonb_array_length(d), 1, 'a manager''s expenses');
  perform public.t_is((select count(*) from public.app_docs where key = 'exp'), 0::bigint, 'a manager read the table around the mask');
  perform public.t_set('mgr', 'exp', '{1}', '{"id":"x3","cat":"Supplies","amt":20}'); perform public.t_set('mgr', 'exp', '{2}', '{"id":"x2","cat":"Rent","amt":1}');
  perform public.t_is(concat_ws(' ', jsonb_array_length(public.t_doc('exp')), public.t_row(public.t_doc('exp'), 'x2') ->> 'amt', public.t_row(public.t_doc('exp'), 'x3') ->> 'amt'), '3 500 20', 'a manager''s saves');
  perform public.t_is(concat_ws(' ', coalesce(public.t_row(public.t_doc('exp'), 'x1') ->> 'by', '-'), (public.t_row(public.t_doc('exp'), 'x3') ->> 'by') <> ''), '- t', 'the owner''s expense stays without a name, a manager''s gets theirs');
  perform public.t_save('mgr', 'exp', (select jsonb_agg(x.value - 'by') from jsonb_array_elements(public.t_doc('exp')) x)); perform public.t_is((public.t_row(public.t_doc('exp'), 'x3') ->> 'by') <> '', true, 'a name taken off an expense comes back');
  perform public.t_put('exp', public.t_doc('exp') || '[{"cat":"Owner draw or personal","amt":7}]'); perform public.t_save('mgr', 'exp', public.t_doc('exp'));
  perform public.t_is(jsonb_array_length(public.t_doc('exp')), 4, 'a draw with no id, sent back by an older phone');
  perform public.t_save('mgr', 'exp', '[]'); perform public.t_is(public.t_doc('exp')::text like '%Owner draw%', true, 'a manager''s empty list');
  perform public.t_be('owner'); select data into d from public.read_docs(array['exp']); perform public.t_is(d::text like '%Owner draw%', true, 'the owner sees the draw');
end $$;
rollback;
\o
\echo 'Sec s4 check passed: used-book cash per day, payouts at Quick close, events and sign-ups, owner draws.'
