-- What a save keeps (Dec 31 2026), on the throwaway test database (run by tests/sql-apply.sh): time off, the schedule, the cash
-- drawer, Need a decision, pay, costs, social posts, logins that were taken away, vendors, and rows put back from a backup.
-- Each part first does the everyday thing, then checks what stays as it was. Made-up people and numbers; rolled back at the end.
\set ON_ERROR_STOP 1
\set QUIET 1
\pset tuples_only on
\o /dev/null
begin;
create function public.t_be(who text) returns void language plpgsql as $$ begin
  reset role; perform set_config('request.jwt.claims', case when who = '' then '' else jsonb_build_object('email', who || '@test.local', 'role', 'authenticated', 'sub', '00000000-0000-0000-0000-0000000000a9')::text end, true);
  if who <> '' then set local role authenticated; end if; end $$;
create function public.t_try(q text) returns text language plpgsql as $$ begin execute q; return 'ok'; exception when others then return sqlerrm; end $$;
create function public.t_is(got anyelement, want anyelement, msg text) returns void language plpgsql as $$ begin
  if got is distinct from want then raise exception '%: got %, wanted %', msg, got, want; end if; end $$;
create function public.t_doc(k text, p text default '{}') returns jsonb language sql security definer as $$ select data #> p::text[] from public.app_docs where key = k $$;
create function public.t_ver(k text) returns bigint language sql security definer as $$ select coalesce((select version from public.app_docs where key = k), 0) $$;
-- a save like the app's: read what this person sees, change it at p, send the whole area
create function public.t_set(who text, k text, p text, v jsonb) returns void language plpgsql as $$ declare d jsonb; begin
  perform public.t_be(who); select data into d from public.read_docs(array[k]);
  perform public.save_doc(k, case when v is null then d #- p::text[] else jsonb_set(d, p::text[], v) end, public.t_ver(k)); end $$;
-- the row with this id in the list at p
create function public.t_row(k text, p text, i text) returns jsonb language sql security definer as $$ select x.value from public.app_docs, jsonb_array_elements(data #> p::text[]) x where key = k and x.value ->> 'id' = i $$;
create function public.t_put(k text, d jsonb) returns void language plpgsql security definer as $$ begin
  perform set_config('request.jwt.claims', '', true); perform set_config('stube.allow_delete', 'on', true); delete from public.app_docs where key = k; perform set_config('stube.allow_delete', '', true); insert into public.app_docs (key, data) values (k, d); end $$;
create function public.t_ago(m numeric) returns text language sql as $$ select to_char((now() - m * interval '1 minute') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') $$;

delete from public.desk_pin_fails; delete from public.desk_pins; delete from public.desk_members;
insert into public.desk_members (email, role, name) values ('owner@test.local','owner','Olive'), ('mgr@test.local','manager','Max'), ('lead@test.local','lead','Lou'), ('kay@test.local','staff','Kay'), ('lee@test.local','staff','Lee'), ('desk@test.local','staff','Front desk');
select public.t_put('pay', '{"people":{"p1":{"rate":15,"email":"kay@test.local"},"p2":{"rate":16,"email":"lee@test.local","hist":[{"rate":14,"from":""},{"rate":16,"from":"2026-01-01"}],"log":[{"at":"L1","by":"Olive","was":14,"now":16}]},"m1":{"rate":20,"email":"mgr@test.local"},"l1":{"rate":17,"email":"lead@test.local"}}}');
select public.t_put('shifts', '{"v":1,"team":{"main":[{"id":"o1","n":"Olive","tier":"owner"},{"id":"m1","n":"Max","tier":"manager"},{"id":"l1","n":"Lou","tier":"lead"},{"id":"p1","n":"Kay","tier":"staff"},{"id":"p2","n":"Lee","tier":"staff"},{"id":"p3","n":"Pat","tier":"staff"},{"id":"p4","n":"Quinn","tier":"staff"}]},
  "sched":{"2026-12-28":{"p1":[{"s":"10:00","e":"14:00"}]}},"closed":{"main":["2026-12-25"]},"openNote":{"main":"Alarm first"},"charge":{"main":{"2026-12-28":{"n":"Lou","pid":"l1"}}},"tell":{},
  "away":{"main":[{"id":"w1","who":"Kay","pid":"p1","date":"2026-12-20","why":"sick","hours":4,"by":"Max"},{"id":"w2","who":"Max","pid":"m1","date":"2026-12-21","why":"off","by":"Max"}]}}');

-- ---------- 1. time off and the schedule ----------
do $$ declare w text; was jsonb := public.t_doc('shifts'); k text; begin
  foreach w in array array['kay','desk','lead'] loop
    perform public.t_set(w, 'shifts', '{away,main}', '[{"id":"w9","who":"Kay","pid":"p1","date":"2026-12-22","why":"sick","hours":40}]'); perform public.t_set(w, 'shifts', '{away}', null);
    perform public.t_set(w, 'shifts', '{sched}', '{"2026-12-28":{"p1":[{"s":"01:00","e":"23:00"}]}}'); perform public.t_set(w, 'shifts', '{closed}', '{"main":[]}'); perform public.t_set(w, 'shifts', '{openNote,main}', '"Never mind"');
    perform public.t_set(w, 'shifts', '{charge,main}', '{"2026-12-28":{"n":"Kay","pid":"p1"}}'); -- naming themselves in charge (Jan 1 2027)
    foreach k in array array['away','sched','closed','openNote','charge'] loop perform public.t_is(public.t_doc('shifts', '{' || k || '}'), was -> k, w || ' changed ' || k); end loop;
    -- the rest of the same save goes in
    perform public.t_set(w, 'shifts', '{tell}', jsonb_build_object(w, 'seen')); perform public.t_is(public.t_doc('shifts', '{tell}'), jsonb_build_object(w, 'seen'), 'a note they had seen was lost');
  end loop;
  -- a manager marks someone sick with paid hours, changes the schedule and takes one off again
  perform public.t_set('mgr', 'shifts', '{away,main}', '[{"id":"w3","who":"Lee","pid":"p2","date":"2026-12-22","why":"sick","hours":6}]' || (was #> '{away,main}')); perform public.t_is(public.t_row('shifts', '{away,main}', 'w3') ->> 'hours', '6', 'a manager gives sick pay');
  perform public.t_set('mgr', 'shifts', '{away,main}', was #> '{away,main}'); perform public.t_is(public.t_row('shifts', '{away,main}', 'w3'), null, 'a manager takes it back');
  perform public.t_set('mgr', 'shifts', '{charge,main}', '{"2026-12-28":{"n":"Kay","pid":"p1"}}'); perform public.t_is(public.t_doc('shifts', '{charge,main,2026-12-28,n}'), '"Kay"'::jsonb, 'a manager names who is in charge today');
  perform public.t_set('mgr', 'shifts', '{closed,main}', '["2026-12-25","2027-01-01"]'); perform public.t_is(jsonb_array_length(public.t_doc('shifts', '{closed,main}')), 2, 'a manager closes a day');
  -- their own paid hours wait for the owner, in every way they could be written; a day off without pay is theirs
  perform public.t_set('mgr', 'shifts', '{away,main}', '[{"id":"n1","who":"Max","pid":"m1","date":"2026-12-23","why":"sick","hours":8},{"id":"n2","who":" max ","date":"2026-12-23","why":"off","hours":8},{"id":"n3","who":"Max","pid":"m1","date":"2026-12-24","why":"off"},{"id":"w1","who":"Max","pid":"m1","date":"2026-12-20","why":"sick","hours":4},{"id":"w2","who":"Max","pid":"m1","date":"2026-12-21","why":"off","hours":8}]');
  perform public.t_is((select string_agg((x.value ->> 'id') || (x.value ->> 'who') || coalesce(x.value ->> 'hours', '-') || coalesce(x.value ->> 'hoursAsk', '-'), ',' order by x.value ->> 'id') from jsonb_array_elements(public.t_doc('shifts', '{away,main}')) x), 'n1Max-8,n2 max -8,n3Max--,w1Kay4-,w2Max-8', 'a manager''s own paid hours');
  -- the owner grants them, and then they stay
  perform public.t_set('owner', 'shifts', '{away,main}', '[{"id":"n1","who":"Max","pid":"m1","date":"2026-12-23","why":"sick","hours":8},{"id":"n3","who":"Max","pid":"m1","date":"2026-12-24","why":"off"}]'); perform public.t_is(public.t_row('shifts', '{away,main}', 'n1') ->> 'hours', '8', 'the owner grants them');
  perform public.t_set('mgr', 'shifts', '{away,main}', '[{"id":"n1","who":"Max","pid":"m1","date":"2026-12-23","why":"sick","hours":80}]'); perform public.t_is(public.t_row('shifts', '{away,main}', 'n1') ->> 'hours', '8', 'a manager changed their own paid hours'); perform public.t_is(public.t_row('shifts', '{away,main}', 'n3'), null, 'a manager''s own unpaid day could not be undone');
end $$;

-- the reply says when the shared copy is not what was sent, with the truth in it
do $$ declare d jsonb; r jsonb; begin
  perform public.t_be('mgr'); d := public.t_doc('shifts'); d := jsonb_set(d, '{openNote,main}', '"Lights first"');
  perform public.t_is(public.save_doc_kept('shifts', d, public.t_ver('shifts')), jsonb_build_object('v', public.t_ver('shifts')), 'saved as sent');
  r := public.save_doc_kept('shifts', jsonb_set(d, '{away,main}', '[{"id":"k1","who":"Max","pid":"m1","date":"2026-12-23","why":"sick","hours":8}]'), public.t_ver('shifts'));
  perform public.t_is(concat_ws(' ', r ->> 'kept', (r #>> '{data,away,main}')::jsonb @> '[{"id":"k1","hoursAsk":8}]', (r ->> 'v')::bigint = public.t_ver('shifts')), 'true t t', 'own paid hours that wait');
  perform public.t_is(public.save_doc_kept('shifts', d, 1), jsonb_build_object('v', -public.t_ver('shifts')), 'someone saved first');
  perform public.t_be('kay'); r := public.save_doc_kept('shifts', jsonb_set((select data from public.read_docs(array['shifts'])), '{openNote,main}', '"Mine"'), public.t_ver('shifts')); perform public.t_is(concat_ws(' ', r ->> 'kept', r #>> '{data,openNote,main}'), 'true Lights first', 'a note that is a manager''s');
  perform public.t_is(public.t_try($q$select public.save_doc_kept('pay', '{}', 0)$q$), 'manager-only', 'an area staff can''t save'); perform public.t_be('stranger'); perform public.t_is(public.t_try($q$select public.save_doc_kept('shifts', '{}', 0)$q$), 'not-member', 'not on the team');
end $$;
-- an answer never holds what this login may not see
select public.t_put('inv', '{"main":[{"id":"i1","t":"Book","price":10,"cost":6}]}');
do $$ declare r jsonb; begin perform public.t_be('kay'); r := public.save_doc_kept('inv', '{"main":[{"id":"i1","t":"Book","price":10,"cost":1}]}', public.t_ver('inv')); perform public.t_is(r - 'v', '{"kept":true,"data":{"main":[{"id":"i1","t":"Book","price":10}]}}'::jsonb, 'a cost in the answer'); end $$;

-- ---------- 2. the cash drawer ----------
select public.t_put('till', jsonb_build_object('trained', '{}'::jsonb, 'vouched', '{"Lee":{"by":"Olive"}}'::jsonb, 'sites', jsonb_build_object('main', jsonb_build_object('float', 150, 'allow', 5, 'cap', 300, 'mode', 'full',
  'sessions', jsonb_build_array(jsonb_build_object('id','s2','who','Kay','inAt',public.t_ago(200),'inTotal',150,'closeAt',public.t_ago(5),'outTotal',240,'expected',250,'diff',-10,'left',150,'toSafe',90),
    jsonb_build_object('id','s1','who','Lee','inAt',public.t_ago(3000),'inTotal',150,'closeAt',public.t_ago(2600),'outTotal',200,'expected',230,'diff',-30,'left',150,'toSafe',50)),
  'missFix', '{"2026-12-01":[{"at":"A1","by":"Max","amt":20,"reviewed":{"by":"Olive"}}]}'::jsonb))));
do $$ declare i int; r jsonb; begin
  -- the closer counts again within a few minutes: it saves, with the first figures from the count itself
  perform public.t_set('kay', 'till', '{sites,main,sessions,0}', public.t_row('till', '{sites,main,sessions}', 's2') || jsonb_build_object('outTotal', 250, 'diff', 0, 'left', 150, 'toSafe', 100, 'recountOut', jsonb_build_object('was', 249, 'at', public.t_ago(1), 'by', 'Kay', 'want', 1)));
  r := public.t_row('till', '{sites,main,sessions}', 's2');
  perform public.t_is(concat_ws(' ', r ->> 'outTotal', r ->> 'diff', r ->> 'toSafe', r #>> '{recountOut,was}', r #>> '{recountOut,want}', r #>> '{recountOut,by}', coalesce(r #>> '{recountOut,afterOut}', '-')), '250.00 0.00 100.00 240 250 Kay -', 'a recount');
  -- once only, and the numbers of a finished count stay
  perform public.t_set('kay', 'till', '{sites,main,sessions,0}', r || '{"outTotal":1,"expected":1,"diff":0,"inTotal":0,"who":"Lee","recountOut":{"was":5},"reviewed":{"by":"Max"},"note":"Reviewed by Max","fixes":[]}');
  perform public.t_is(public.t_row('till', '{sites,main,sessions}', 's2'), r, 'a finished count changed');
  -- a late cash sale and a note are added
  perform public.t_set('lee', 'till', '{sites,main,sessions,1}', public.t_row('till', '{sites,main,sessions}', 's1') || '{"late":[{"amt":12,"at":"B1","by":"Lee"}],"staffNote":"Found a slip"}'); r := public.t_row('till', '{sites,main,sessions}', 's1');
  perform public.t_is((r #>> '{late,0,amt}') || (r ->> 'staffNote') || (r ->> 'diff'), '12Found a slip-30', 'a late sale and a note');
  perform public.t_set('lee', 'till', '{sites,main,sessions,1,late}', '[]'); perform public.t_is(public.t_row('till', '{sites,main,sessions}', 's1'), r, 'a late sale went away');
  -- a recount that comes in hours later is kept for the manager to look at
  perform public.t_set('lee', 'till', '{sites,main,sessions,1}', r || jsonb_build_object('outTotal', 230, 'recountOut', jsonb_build_object('at', public.t_ago(2000), 'by', 'Lee'))); r := public.t_row('till', '{sites,main,sessions}', 's1');
  perform public.t_is((r ->> 'outTotal') || (r ->> 'diff') || (r #> '{recountOut}' ? 'afterOut'), '230.000.00true', 'a recount after the 15 minutes');
  -- a whole shift, sent late in one go; "reviewed" on it is not theirs to say
  perform public.t_set('kay', 'till', '{sites,main,sessions}', jsonb_build_array(jsonb_build_object('id','s3','who','Kay','inAt',public.t_ago(100),'inTotal',150,'closeAt',public.t_ago(9),'outTotal',100,'expected',140,'diff',-40,'reviewed','{"by":"Max"}'::jsonb,'note','Reviewed by Max')) || public.t_doc('till', '{sites,main,sessions}'));
  r := public.t_row('till', '{sites,main,sessions}', 's3'); perform public.t_is((r ->> 'diff') || (r ? 'reviewed') || (r ? 'note'), '-40falsefalse', 'a shift sent late');
  -- the settings, and who was already trained
  foreach i in array array[1,2] loop
    perform public.t_set((array['kay','lead'])[i], 'till', '{sites,main,allow}', '500'); perform public.t_set((array['kay','lead'])[i], 'till', '{sites,main,float}', '0'); perform public.t_set((array['kay','lead'])[i], 'till', '{sites,main,mode}', null); perform public.t_set((array['kay','mgr'])[i], 'till', '{vouched,Kay}', '{"by":"Olive"}');
  end loop;
  perform public.t_is(concat_ws(' ', public.t_doc('till', '{sites,main,allow}'), public.t_doc('till', '{sites,main,float}'), public.t_doc('till', '{sites,main,mode}'), public.t_doc('till', '{vouched}')), '5 150 "full" {"Lee": {"by": "Olive"}}', 'drawer settings');
  perform public.t_set('kay', 'till', '{trained,Kay}', '{"at":"T1"}'); perform public.t_is(public.t_doc('till', '{trained,Kay,at}'), '"T1"'::jsonb, 'passing the quiz');
  -- counts for a missed day: added, never marked or taken off
  perform public.t_set('desk', 'till', '{sites,main,missFix}', '{"2026-12-01":[{"at":"A2","by":"Kay","amt":5,"reviewed":{"by":"Max"}}]}');
  perform public.t_is(public.t_doc('till', '{sites,main,missFix,2026-12-01}'), '[{"at":"A1","by":"Max","amt":20,"reviewed":{"by":"Olive"}},{"at":"A2","by":"Kay","amt":5}]'::jsonb, 'a missed day');
  -- a manager reviews one and changes the settings
  perform public.t_set('mgr', 'till', '{sites,main,sessions,2,reviewed}', '{"by":"Max"}'); perform public.t_set('mgr', 'till', '{sites,main,allow}', '8'); perform public.t_is((public.t_row('till', '{sites,main,sessions}', 's3') #>> '{reviewed,by}') || public.t_doc('till', '{sites,main,allow}'), 'Max8', 'a manager reviews');
end $$;

-- ---------- 3. Need a decision ----------
select public.t_put('handbook', '{"main":{"away":{"lim":25},"stuck":[{"n":"Olive","p":"555-0100"}],"awayLog":[{"id":"a1","at":"1","by":"Kay","sit":"refund","amt":20,"lim":25,"ok":true,"seen":false}]}}');
do $$ declare r jsonb; begin
  perform public.t_set('kay', 'handbook', '{main,awayLog}', '[{"id":"a2","at":"2","by":"Kay","sit":"other","amt":90,"lim":25,"ok":false,"seen":true}]' || public.t_doc('handbook', '{main,awayLog}')); r := public.t_row('handbook', '{main,awayLog}', 'a2');
  perform public.t_is((r ->> 'amt') || (r ->> 'seen'), '90false', 'a new one is for the owner to see');
  perform public.t_set('desk', 'handbook', '{main,awayLog,0}', r || '{"note":"Wants it today","phone":"555-0101","askId":"k1","sent":"3","how":"store credit"}'); r := public.t_row('handbook', '{main,awayLog}', 'a2'); perform public.t_is((r ->> 'note') || (r ->> 'sent') || (r ->> 'how'), 'Wants it today3store credit', 'sent to the owner');
  perform public.t_set('kay', 'handbook', '{main,awayLog,0}', r || '{"amt":1,"ok":true,"lim":500,"by":"Lee","seen":true,"note":"","how":"cash","sent":""}'); perform public.t_is(public.t_row('handbook', '{main,awayLog}', 'a2'), r, 'what was decided changed');
  perform public.t_set('kay', 'handbook', '{main,awayLog,0,undone}', '"4"'); perform public.t_is(public.t_row('handbook', '{main,awayLog}', 'a2') ->> 'undone', '4', 'taking it back');
  r := public.t_doc('handbook', '{main,awayLog}'); perform public.t_set('lead', 'handbook', '{main,awayLog}', '[]'); perform public.t_is(public.t_doc('handbook', '{main,awayLog}'), r, 'decisions were removed'); perform public.t_set('lead', 'handbook', '{main}', null);
  perform public.t_is(public.t_doc('handbook', '{main,awayLog}'), r, 'a location left out of the save'); perform public.t_set('kay', 'handbook', '{main,stuck,0,p}', '"555-0199"'); perform public.t_is(public.t_doc('handbook', '{main,stuck,0,p}'), '"555-0100"'::jsonb, 'who to call');
  perform public.t_set('mgr', 'handbook', '{main,stuck,0,p}', '"555-0102"'); perform public.t_set('owner', 'handbook', '{main,awayLog,0,seen}', 'true'); perform public.t_is(public.t_doc('handbook', '{main,stuck,0,p}')::text || public.t_doc('handbook', '{main,awayLog,0,seen}'), '"555-0102"true', 'a manager and the owner still can');
end $$;

-- 1,000 new ones in one save: 200 go in, and none the owner hasn't looked at yet are pushed out, now or after the next save
do $$ declare a jsonb; i int; begin
  perform public.t_set('owner', 'handbook', '{main,awayLog}', (select jsonb_agg(jsonb_build_object('id', 'o' || g, 'at', '1', 'by', 'Kay', 'sit', 'refund', 'amt', g, 'seen', g > 5)) from generate_series(1, 210) g));
  for i in 1..3 loop perform public.t_set('kay', 'handbook', '{main,awayLog}', (select jsonb_agg(jsonb_build_object('id', 'x' || i || '-' || g, 'by', 'Kay', 'amt', 1)) from generate_series(1, 1000) g) || public.t_doc('handbook', '{main,awayLog}')); end loop;
  a := public.t_doc('handbook', '{main,awayLog}');
  perform public.t_is((select count(*)::int from jsonb_array_elements(a) x where x.value ->> 'id' in ('o1','o2','o3','o4','o5')), 5, 'decisions not looked at were pushed out'); perform public.t_is(jsonb_array_length(a), 605, 'how many are kept');
end $$;

-- ---------- 4. pay changed by a manager ----------
do $$ declare b jsonb; r jsonb; begin
  -- the app's own way: one line, not two
  perform public.t_set('mgr', 'pay', '{people,p1}', '{"rate":17,"email":"kay@test.local","hist":[{"rate":15,"from":""},{"rate":17,"from":"2026-12-31"}],"log":[{"at":"L5","by":"Max","was":15,"now":17,"from":"2026-12-31","mgr":true,"prev":{"rate":15}}]}'); r := public.t_doc('pay', '{people,p1}');
  perform public.t_is(concat_ws(' ', r ->> 'rate', jsonb_array_length(r -> 'log'), r #>> '{log,0,at}', r #>> '{log,0,was}', r #>> '{log,0,now}'), '17 1 L5 15 17', 'a raise by a manager');
  -- Undo puts it back, and the line says so
  perform public.t_set('mgr', 'pay', '{people,p1}', '{"rate":15,"email":"kay@test.local","log":[{"at":"L5","by":"Max","was":15,"now":17,"mgr":true,"undone":{"by":"Max"}}]}'); r := public.t_doc('pay', '{people,p1}'); perform public.t_is(concat_ws(' ', r ->> 'rate', jsonb_array_length(r -> 'log'), r #> '{log,0}' ? 'undone'), '15 1 t', 'undo');
  -- with no line, a wrong one, or one that says it was seen, the owner is still told what it was and what it is
  foreach b in array array['{"rate":30}'::jsonb, '{"rate":31,"log":[{"at":"L9","by":"Olive","was":31,"now":31,"seen":true}]}', '{"rate":16,"hist":[{"rate":14,"from":""},{"rate":32,"from":"2026-02-01"}]}'] loop
    perform public.t_set('mgr', 'pay', '{people,p2}', b || '{"email":"lee@test.local"}'); r := public.t_doc('pay', '{people,p2,log}');
    perform public.t_is((r #>> '{0,by}') || (r #>> '{0,mgr}') || (r #> '{0}' ? 'seen'), 'Maxtruefalse', 'the owner is told'); perform public.t_is(r @> '[{"at":"L1","by":"Olive","was":14,"now":16}]', true, 'an older line went away'); end loop;
  perform public.t_is(jsonb_array_length(r), 4, 'three changes, three new lines'); perform public.t_is(concat_ws(' ', r #>> '{2,was}', r #>> '{2,now}', r #>> '{1,was}', r #>> '{1,now}'), '16 30 30 31', 'the lines say what changed');
  perform public.t_set('mgr', 'pay', '{people,p2,log}', '[]'); perform public.t_is(public.t_doc('pay', '{people,p2,log}'), r, 'the record was emptied');
  perform public.t_set('mgr', 'pay', '{people,l1}', null); perform public.t_is(public.t_doc('pay', '{people,l1,rate}'), '17'::jsonb, 'someone fell off the list');
  perform public.t_set('mgr', 'pay', '{people,p3}', '{"rate":13}'); perform public.t_is(public.t_doc('pay', '{people,p3}'), '{"rate":13}'::jsonb, 'a first rate');
  perform public.t_set('owner', 'pay', '{people,p3}', '{"rate":14}'); perform public.t_is(public.t_doc('pay', '{people,p3}'), '{"rate":14}'::jsonb, 'the owner''s own change');
end $$;

select public.t_put('pay', '{"people":{"p1":{"rate":16,"email":"kay@test.local"},"p2":{"rate":15,"email":"lee@test.local"},"p4":{"rate":16,"hist":[{"rate":14,"from":""},{"rate":16,"from":"2026-01-01"}]},"m1":{"rate":20,"email":"mgr@test.local"}}}');
do $$ declare r jsonb; begin
  -- a line with nothing changed can't make the next change look like an undo
  perform public.t_set('mgr', 'pay', '{people,p1,log}', '[{"at":"X1","by":"Max","was":40,"now":16,"mgr":true,"prev":{"rate":40}}]'); perform public.t_set('mgr', 'pay', '{people,p1,rate}', '40'); r := public.t_doc('pay', '{people,p1,log,0}');
  perform public.t_is(concat_ws(' ', r ->> 'was', r ->> 'now', r ->> 'mgr', r ? 'undone'), '16 40 true f', 'told about 16 to 40');
  -- a rate that was cleared and then set again is a change too
  perform public.t_set('mgr', 'pay', '{people,p2,rate}', null); perform public.t_set('mgr', 'pay', '{people,p2,rate}', '99'); r := public.t_doc('pay', '{people,p2,log}');
  perform public.t_is(concat_ws(' ', r #>> '{0,was}', r #>> '{0,now}', r #>> '{1,was}', r #>> '{1,now}'), '0 99 15 0', 'told about the new rate');
  -- the history is what pay goes by, so the line says that rate
  perform public.t_set('mgr', 'pay', '{people,p4,hist}', '[{"rate":14,"from":""},{"rate":16,"from":"2026-01-01"},{"rate":50,"from":"2026-02-01"}]'); r := public.t_doc('pay', '{people,p4,log,0}'); perform public.t_is(concat_ws(' ', r ->> 'was', r ->> 'now', r ->> 'from'), '16 50 2026-02-01', 'told about the history');
  perform public.t_set('mgr', 'pay', '{people,p4,hist}', '[{"rate":14,"from":""},{"rate":16,"from":"2026-01-01"}]'); perform public.t_is(public.t_doc('pay', '{people,p4,log}') #> '{0}' ? 'undone', true, 'put back');
  perform public.t_set('mgr', 'pay', '{people,p4,hist}', '[{"rate":16,"from":""}]'); r := public.t_doc('pay', '{people,p4,log,0}'); perform public.t_is(concat_ws(' ', r ->> 'was', r ->> 'now'), '14 16', 'the higher rate from the start');
end $$;
-- a manager's own pay, another manager's and the owner's stay the owner's to set (Jan 2 2027, p30): rate, history and tips
do $$ declare sh jsonb := public.t_doc('shifts'); py jsonb := public.t_doc('pay'); was jsonb; begin
  perform public.t_put('shifts', jsonb_set(sh, '{team,main}', (sh #> '{team,main}') || '[{"id":"m2","n":"Mo","tier":"manager"}]'));
  perform public.t_put('pay', '{"people":{"p1":{"rate":16,"email":"kay@test.local"},"m1":{"rate":20,"email":"mgr@test.local"},"m2":{"rate":21},"o1":{"rate":30,"email":"owner@test.local"}}}'); was := public.t_doc('pay', '{people}');
  perform public.t_set('mgr', 'pay', '{people,m1}', '{"rate":25,"email":"mgr@test.local","tipped":true,"hist":[{"rate":20,"from":""},{"rate":25,"from":"2027-01-02"}]}');
  perform public.t_set('mgr', 'pay', '{people,m2}', '{"rate":40,"hist":[{"rate":21,"from":""},{"rate":40,"from":"2027-01-02"}]}');
  perform public.t_set('mgr', 'pay', '{people,o1,rate}', '5'); perform public.t_set('mgr', 'pay', '{people,o1,hist}', '[{"rate":5,"from":""}]');
  perform public.t_set('mgr', 'pay', '{people,m2}', null);
  perform public.t_is(public.t_doc('pay', '{people}') - 'p1', was - 'p1', 'a manager''s or the owner''s pay changed');
  perform public.t_set('mgr', 'pay', '{people,m2,wasEmail}', '"mo@test.local"'); perform public.t_is(public.t_doc('pay', '{people,m2}'), '{"rate":21,"wasEmail":"mo@test.local"}'::jsonb, 'a leaving manager''s login line');
  perform public.t_set('mgr', 'pay', '{people,m2,email}', '"lee@test.local"'); perform public.t_set('mgr', 'pay', '{people,m2,rate}', '40'); perform public.t_is(public.t_doc('pay', '{people,m2,rate}'), '21'::jsonb, 'a manager linked to a clerk''s login first');
  perform public.t_set('mgr', 'pay', '{people,p1,rate}', '17'); perform public.t_is(public.t_doc('pay', '{people,p1,rate}'), '17'::jsonb, 'a manager still sets staff pay');
  perform public.t_set('owner', 'pay', '{people,m2,rate}', '22'); perform public.t_is(public.t_doc('pay', '{people,m2,rate}'), '22'::jsonb, 'the owner sets a manager''s pay');
  perform public.t_put('shifts', sh); perform public.t_put('pay', py);
end $$;

-- ---------- 5. costs not shown, and social posts ----------
select public.t_put('inv', '{"main":[{"id":"i1","t":"Book","price":10,"cost":6},{"id":"i2","t":"Mug","price":8,"cost":null}]}');
do $$ begin
  perform public.t_set('kay', 'inv', '{main,0}', '{"id":"i1","t":"Book, signed","price":12,"cost":1}'); perform public.t_set('kay', 'inv', '{main,1,cost}', '3'); perform public.t_set('kay', 'inv', '{main,2}', '{"id":"i3","t":"New","cost":2}');
  perform public.t_is((select string_agg((x.value ->> 't') || (x.value ->> 'cost'), ' ' order by x.value ->> 'id') from jsonb_array_elements(public.t_doc('inv', '{main}')) x), 'Book, signed6 Mug3 New2', 'a cost they are not shown');
  -- a second copy, put in front of the first: each keeps its own cost
  perform public.t_put('inv', '{"main":[{"isbn":"9780306406157","t":"Copy","price":10,"cost":6}]}'); perform public.t_set('kay', 'inv', '{main}', '[{"isbn":"9780306406157","t":"Copy","price":7,"cost":3},{"isbn":"9780306406157","t":"Copy","price":10}]');
  perform public.t_is(public.t_doc('inv', '{main}'), '[{"isbn":"9780306406157","t":"Copy","price":7,"cost":3},{"isbn":"9780306406157","t":"Copy","price":10,"cost":6}]'::jsonb, 'two copies');
  perform public.t_set('mgr', 'inv', '{main,0,cost}', '5'); perform public.t_is(public.t_doc('inv', '{main,0,cost}'), '5'::jsonb, 'a manager changes a cost');
end $$;
select public.t_put('social', '{"settings":{"main":{"approve":true,"signoff":"Thanks","hub":{"on":true,"team":[{"who":"Lee","email":"lee@test.local","post":true,"reply":true},{"who":"Kay","email":"kay@test.local","post":false,"reply":true}],"done":[]}}},"posts":[{"id":"s1","site":"main","by":"Kay","status":"approved","caption":"Sale","okBy":"Max","okAt":"1"},{"id":"s2","site":"main","by":"Kay","status":"changes","caption":"Hm","note":"Shorter"}]}');
do $$ begin
  perform public.t_set('kay', 'social', '{settings,main,approve}', 'false'); perform public.t_set('kay', 'social', '{settings,main,hub,team,1,post}', 'true'); perform public.t_set('kay', 'social', '{settings,main,hub,done}', '["c1"]');
  perform public.t_is(concat_ws(' ', public.t_doc('social', '{settings,main,approve}'), public.t_doc('social', '{settings,main,hub,team,1,post}'), public.t_doc('social', '{settings,main,hub,done}')), 'true false ["c1"]', 'the owner''s social settings');
  perform public.t_set('kay', 'social', '{posts,2}', '{"id":"s3","site":"main","by":"Kay","status":"approved","okBy":"Max","caption":"Hi"}'); perform public.t_is(concat_ws(' ', public.t_row('social', '{posts}', 's3') ->> 'status', public.t_row('social', '{posts}', 's3') ? 'okBy'), 'waiting f', 'a post that needs an OK');
  perform public.t_set('kay', 'social', '{posts,1}', '{"id":"s2","site":"main","by":"Kay","status":"waiting","caption":"Short","note":""}'); perform public.t_is(public.t_doc('social', '{posts,1,status}'), '"waiting"'::jsonb, 'sent again');
  perform public.t_set('kay', 'social', '{posts,1,status}', '"approved"'); perform public.t_is(public.t_doc('social', '{posts,1,status}'), '"waiting"'::jsonb, 'an OK by staff');
  perform public.t_set('kay', 'social', '{posts,0,status}', '"posted"'); perform public.t_is(public.t_doc('social', '{posts,0}') ->> 'status', 'posted', 'marked as posted');
  perform public.t_set('kay', 'social', '{posts,0,caption}', '"Free books"'); perform public.t_is(public.t_doc('social', '{posts,0}') ->> 'status', 'waiting', 'words changed after the OK');
  perform public.t_set('lee', 'social', '{posts,3}', '{"id":"s4","site":"main","by":"Lee","status":"approved","okBy":"Lee (no OK needed)","caption":"Hi"}'); perform public.t_is(concat_ws(' ', public.t_row('social', '{posts}', 's4') ->> 'status', public.t_row('social', '{posts}', 's4') ->> 'okBy'), 'approved Lee (no OK needed)', 'someone the owner lets post');
  -- moved to a store where they may not post without an OK: it waits; at their own store they can reword it, in their own name
  perform public.t_set('lee', 'social', '{posts,3}', '{"id":"s4","site":"stays","by":"Lee","status":"approved","okBy":"Lee (no OK needed)","caption":"New words"}'); perform public.t_is(concat_ws(' ', public.t_row('social', '{posts}', 's4') ->> 'status', public.t_row('social', '{posts}', 's4') ->> 'site'), 'waiting stays', 'moved to another store');
  perform public.t_set('lee', 'social', '{posts,4}', '{"id":"s5","site":"main","by":"Max","status":"approved","okBy":"Max","caption":"Hi"}'); perform public.t_is(public.t_row('social', '{posts}', 's5') ->> 'okBy', 'Lee (no OK needed)', 'who said it was fine');
  perform public.t_set('mgr', 'social', '{posts,1,status}', '"approved"'); perform public.t_is(public.t_doc('social', '{posts,1,status}'), '"approved"'::jsonb, 'a manager OKs it');
end $$;

-- ---------- 6. a login that was taken away ----------
do $$ begin
  perform public.t_be('owner'); perform public.set_pin('main', 'p1', '7391'); perform public.set_pin('main', 'p2', '6284'); perform public.set_pin('main', 'p4', '5826');
  perform public.door_save('main', 'front', 'Front door', 'door', 'TEST-1', '', 'staff', '{}'); perform public.remove_member('lee@test.local');
  perform public.t_be('desk');
  perform public.t_is(concat_ws(' ', public.check_pin_level('main', 'p1'), coalesce(public.check_pin_level('main', 'p2'), '-'), public.check_pin_level('main', 'p4')), 'staff - staff', 'who still works on the tablet');
  perform public.t_is(public.pins_who('main'), '{"p1":true,"p4":true}'::jsonb, 'their PIN went too'); perform public.t_is(public.door_show('main', 'front', 'p4', '5826') ->> 'code', 'TEST-1', 'someone who never had a login'); perform public.t_is(public.door_show('main', 'front', 'p2', '6284') ? 'code', false, 'a door code after the login went');
  -- moved to wasEmail by the app: still the same; a manager's new PIN says they still work here
  perform public.t_set('owner', 'pay', '{people,p2}', '{"rate":16,"email":"","wasEmail":"lee@test.local"}'); perform public.t_set('owner', 'shifts', '{team,main,4,loginOff}', '"2026-12-31"'); perform public.t_be('desk'); perform public.t_is(public.check_pin_level('main', 'p2'), null, 'after the app tidied up');
  perform public.t_be('mgr'); perform public.t_is(public.set_pin('main', 'p2', '4917'), 'ok', 'a new PIN'); perform public.t_be('desk'); perform public.t_is(public.check_pin_level('main', 'p2'), 'staff', 'back on the tablet with a new PIN');
  -- a login that is linked before the owner makes it, and one that comes back
  perform public.t_set('mgr', 'pay', '{people,p4,email}', null); perform public.t_set('mgr', 'pay', '{people,p4}', '{"email":"quinn@test.local"}'); perform public.t_be('desk'); perform public.t_is(public.check_pin_level('main', 'p4'), 'staff', 'linked before the login was made');
  perform public.t_be('owner'); perform public.remove_member('kay@test.local'); perform public.set_member('kay@test.local', 'lead', 'Kay'); perform public.t_be('desk'); perform public.t_is(public.check_pin_level('main', 'p1'), 'lead', 'a login that came back');
end $$;

-- ---------- 7. vendors ----------
select public.t_be('');
insert into public.vendors (id, name, notes) values ('00000000-0000-0000-0000-0000000000b1', 'Test Books', 'Call on Mondays'), ('00000000-0000-0000-0000-0000000000b2', 'Test Gifts', null);
insert into public.vendor_discounts (vendor_id, product_class, discount) values ('00000000-0000-0000-0000-0000000000b1', 'trade', 0.4), ('00000000-0000-0000-0000-0000000000b1', 'manga', 0.45);
insert into public.catalog_titles (item_key, title) values ('sku:t1', 'One'), ('sku:t2', 'Two'), ('sku:t3', 'Three');
insert into public.vendor_offers (vendor_id, item_key, unit_cost) select '00000000-0000-0000-0000-0000000000b1', x, 4.5 from unnest(array['sku:t1','sku:t2','sku:t3']) x; insert into public.vendor_mail (source_id, vendor_id, kind, received_at) values ('t-mail', '00000000-0000-0000-0000-0000000000b1', 'reply', now());
insert into public.vendor_docs (name, body, vendor_ids) values ('Terms', 'Net 30', '{00000000-0000-0000-0000-0000000000b1}');
do $$ declare t0 timestamptz := now(); begin
  perform public.t_be('mgr');
  perform public.t_is(public.t_try($q$delete from public.vendors$q$), 'owner-only', 'a manager removed vendors'); perform public.t_is(public.t_try($q$delete from public.vendor_docs$q$), 'owner-only', 'a manager removed vendor papers');
  delete from public.vendor_discounts where product_class = 'manga'; update public.vendors set notes = null, status = 'Not using'; delete from public.vendor_discounts;
  perform public.t_is((select count(*)::int from public.vendor_discounts where vendor_id = '00000000-0000-0000-0000-0000000000b1'), 0, 'a manager removes a discount');
  perform public.t_is(public.t_try('select public.vendor_put_back(now())'), 'owner-only', 'a manager put vendors back'); perform public.t_is((select count(*)::int from public.vendor_changes()), 0, 'a manager read the list'); perform public.t_is(public.t_try('select 1 from public.vendor_before') like '%permission denied%', true, 'a manager read the table');
  perform public.t_be('owner'); perform public.t_is((select count(*)::int from public.vendor_changes()) >= 4, true, 'the owner sees what changed');
  perform public.t_is((select changed::text from public.vendor_changes() where tbl = 'vendors' and name = 'Test Books'), '[{"f": "notes", "now": null, "was": "Call on Mondays"}, {"f": "status", "now": "Not using", "was": "Applying"}]', 'and which fields, before and after');
  delete from public.vendors where name = 'Test Books';
  perform public.t_is(public.vendor_put_back(t0) >= 4, true, 'the owner puts them back');
  perform public.t_is((select v.notes || v.status || (select string_agg(d.product_class || d.discount, ' ' order by d.product_class) from public.vendor_discounts d where d.vendor_id = v.id) from public.vendors v where v.name = 'Test Books'), 'Call on MondaysApplyingmanga0.4500 trade0.4000', 'as they were');
  perform public.t_be(''); perform public.t_is((select count(*) || ' ' || sum(unit_cost) from public.vendor_offers where vendor_id = '00000000-0000-0000-0000-0000000000b1') || ' ' || (select count(*) from public.vendor_mail where source_id = 't-mail'), '3 13.50 1', 'its price list and emails too');
  -- putting back once more leaves a newer price alone
  update public.vendor_offers set unit_cost = 5 where item_key = 'sku:t1'; perform public.t_be('owner'); perform public.vendor_put_back(t0); perform public.t_is((select count(*)::int from public.vendor_changes(1000) where tbl in ('vendor_offers','vendor_mail')), 0, 'one line per vendor in the list');
  perform public.t_be(''); perform public.t_is((select unit_cost from public.vendor_offers where item_key = 'sku:t1' and vendor_id = '00000000-0000-0000-0000-0000000000b1'), 5.00, 'a newer price');
end $$;

-- ---------- 8. rows put back from a backup ----------
select public.t_be('');
create temp table t_b on commit drop as select 'purchase_orders'::text t, '[{"id":"00000000-0000-0000-0000-0000000000c1","po_number":"PO-7001","vendor_id":"00000000-0000-0000-0000-0000000000b1","status":"sent","created_at":"2026-01-02T03:04:05+00:00"},{"id":"00000000-0000-0000-0000-0000000000c2","po_number":"Phone order 9","vendor_id":"00000000-0000-0000-0000-0000000000b1","status":"received"}]'::jsonb d;
grant select on t_b to service_role;
do $$ declare w text; r jsonb; n bigint; begin
  foreach w in array array['kay','mgr','owner'] loop perform public.t_be(w); perform public.t_is(public.t_try($q$select public.restore_rows('vendors', '[]')$q$) like '%permission denied%', true, w || ' used the restore'); end loop;
  reset role; perform set_config('request.jwt.claims', '{"role":"service_role"}', true); set local role service_role;
  perform public.t_is(public.restore_rows('purchase_orders', (select d from t_b)), 2, 'orders put back'); perform public.t_is(public.restore_rows('purchase_orders', (select d from t_b)), 2, 'twice is the same');
  reset role; insert into public.purchase_orders (vendor_id) values ('00000000-0000-0000-0000-0000000000b1'); perform public.t_is((select substr(po_number, 4)::int > 7001 from public.purchase_orders where status = 'draft' and vendor_id = '00000000-0000-0000-0000-0000000000b1'), true, 'the next order number'); set local role service_role;
  -- numbers the database gives are kept, and counting goes on after them; a row already there is replaced
  perform public.restore_rows('backup_runs', '[{"id":9001,"at":"2026-01-02T03:04:05+00:00","ok":true,"note":"one"},{"id":9002,"ok":false}]'); perform public.restore_rows('backup_runs', '[{"id":9001,"at":"2026-01-02T03:04:05+00:00","ok":true,"note":"two"}]');
  reset role; insert into public.backup_runs (note) values ('next') returning id into n; perform public.t_is(n > 9002, true, 'the next number'); perform public.t_is((select note || (at at time zone 'UTC')::text from public.backup_runs where id = 9001), 'two2026-01-02 03:04:05', 'the row as saved'); set local role service_role;
  -- a column the database works out itself is skipped, and stamps stay as they were
  perform public.restore_rows('catalog_titles', '[{"item_key":"9780306406157","isbn13":"x","title":"T","search":"x"}]'); perform public.restore_rows('desk_items', (select jsonb_agg(to_jsonb(x)) from public.desk_items x)) where exists (select 1 from public.desk_items);
  perform public.restore_rows('store_facts', '[{"site":"main","key":"business.store_type","val":"9 to 5","updated_at":"2026-01-02T03:04:05+00:00","updated_by":"owner@test.local"}]');
  reset role; perform public.t_is((select isbn13 from public.catalog_titles where item_key = '9780306406157'), '9780306406157', 'a worked-out column'); perform public.t_is((select (updated_at at time zone 'UTC')::date::text from public.store_facts where key = 'business.store_type'), '2026-01-02', 'the date it was saved');
  perform public.t_is((select count(*)::int from pg_trigger where not tgisinternal and tgenabled = 'D' and tgrelid in ('public.store_facts'::regclass, 'public.purchase_orders'::regclass, 'public.vendors'::regclass)), 0, 'the triggers are back on'); set local role service_role;
  -- a shared area: what was there stays as an undo copy, and the version goes up
  n := public.t_ver('inv'); perform public.restore_rows('app_docs', '[{"key":"inv","data":{"main":[]},"version":1,"updated_by":"owner@test.local"}]'); reset role;
  perform public.t_is(public.t_doc('inv')::text || (public.t_ver('inv') > n), '{"main": []}true', 'a shared area'); perform public.t_is((select why || pinned from public.app_docs_history where key = 'inv' order by id desc limit 1), 'restoretrue', 'its undo copy');
  set local role service_role; perform public.restore_rows('audit_log', '[{"id":9000001,"actor":"server","tbl":"vendors","op":"insert"}]'); reset role; perform public.t_is((select count(*)::int from public.audit_log where id > 9000000 and op = 'restore'), 1, 'the change log put back, and the line about it');
  foreach w in array array['nope','pg_class','vendor_directory','store_doors','vendors; drop table x'] loop perform public.t_is(public.t_try(format('select public.restore_rows(%L, %L)', w, '[]')), 'unknown-table', w); end loop;
  perform public.t_is(public.t_try($q$select public.restore_rows('vendors', '[{"name":"No key"}]')$q$), 'key-missing', 'a row without its key'); perform public.t_is(public.restore_rows('vendors', '[]'), 0, 'no rows');
end $$;
-- ---------- fixp14 (p29): a call-out marked by the person in charge today or a shift lead ----------
do $$ declare d text := to_char(now() at time zone 'America/Chicago', 'YYYY-MM-DD'); tm text; was jsonb; sh jsonb; w text;
  mk jsonb; one jsonb;
begin
  tm := to_char((now() at time zone 'America/Chicago')::date + 1, 'YYYY-MM-DD');
  reset role; update public.desk_members set role = 'staff' where email = 'kay@test.local'; -- a lead again since part 9
  perform public.t_put('shifts', jsonb_build_object('v', 1, 'team', public.t_doc('shifts', '{team}'), 'charge', jsonb_build_object('main', jsonb_build_object(d, '{"n":"Max","pid":"m1"}'::jsonb)),
    'sched', jsonb_build_object('main', jsonb_build_array(
      jsonb_build_object('id', 's1', 'date', d, 'start', '09:00', 'end', '17:00', 'who', 'Max'), jsonb_build_object('id', 's2', 'date', d, 'start', '12:00', 'end', '18:00', 'who', 'Lee'),
      jsonb_build_object('id', 's3', 'date', d, 'start', '09:00', 'end', '17:00', 'who', 'Kay'), jsonb_build_object('id', 's4', 'date', tm, 'start', '09:00', 'end', '17:00', 'who', 'Lee'))),
    'away', '{"main":[]}'::jsonb));
  was := public.t_doc('shifts');
  -- what the app sends: the shift stays, open, with who called out; and that day's record (hours are never kept)
  mk := '{"why":"sick","at":"2020-01-01T00:00:00Z","by":"Someone"}';
  -- not in charge and not a lead: nothing changes
  foreach w in array array['kay','desk'] loop
    perform public.t_set(w, 'shifts', '{sched,main,1}', (was #> '{sched,main,1}') || jsonb_build_object('who', null, 'out', mk || '{"who":"Lee"}'));
    perform public.t_is(public.t_doc('shifts', '{sched}'), was -> 'sched', w || ' marked a call-out'); end loop;
  -- a manager names Kay in charge today (a name alone, with another person's id, is not enough)
  perform public.t_set('mgr', 'shifts', '{charge,main}', jsonb_build_object(d, '{"n":"Kay","pid":"p2"}'::jsonb));
  perform public.t_set('kay', 'shifts', '{sched,main,1}', (was #> '{sched,main,1}') || jsonb_build_object('who', null, 'out', mk || '{"who":"Lee"}'));
  perform public.t_is(public.t_doc('shifts', '{sched}'), was -> 'sched', 'in charge by name only');
  perform public.t_set('mgr', 'shifts', '{charge,main}', jsonb_build_object(d, '{"n":"Kay","pid":"p1"}'::jsonb));
  -- in charge today: Lee called out, with the day's record
  perform public.t_be('kay'); sh := (select data from public.read_docs(array['shifts']));
  sh := jsonb_set(sh, '{sched,main,1}', (sh #> '{sched,main,1}') || jsonb_build_object('who', null, 'out', mk || '{"who":"Lee"}'));
  sh := jsonb_set(sh, '{away,main}', jsonb_build_array(jsonb_build_object('id', 'a1', 'who', 'Lee', 'pid', 'p2', 'date', d, 'why', 'sick', 'hours', 6, 'start', '12:00', 'end', '18:00')));
  perform public.save_doc('shifts', sh, public.t_ver('shifts'));
  one := public.t_doc('shifts', '{sched,main,1}');
  perform public.t_is(concat_ws(' ', one ->> 'who', one #>> '{out,who}', one #>> '{out,why}', one #>> '{out,by}', one #>> '{out,at}' <> '2020-01-01T00:00:00Z'), 'Lee sick Kay t', 'in charge marks a call-out');
  perform public.t_is(concat_ws(' ', public.t_row('shifts', '{away,main}', 'a1') ->> 'who', public.t_row('shifts', '{away,main}', 'a1') ->> 'pid', coalesce(public.t_row('shifts', '{away,main}', 'a1') ->> 'hours', '-'), public.t_row('shifts', '{away,main}', 'a1') ->> 'by'), 'Lee p2 - Kay', 'the day''s record, no paid hours');
  was := public.t_doc('shifts');
  -- never their own shift, another day, a changed time, a reason other than sick or out, or anything else on the schedule
  perform public.t_set('kay', 'shifts', '{sched,main,2}', (was #> '{sched,main,2}') || jsonb_build_object('who', null, 'out', mk || '{"who":"Kay"}'));
  perform public.t_set('kay', 'shifts', '{sched,main,3}', (was #> '{sched,main,3}') || jsonb_build_object('who', null, 'out', mk || '{"who":"Lee"}'));
  perform public.t_set('kay', 'shifts', '{sched,main,0}', (was #> '{sched,main,0}') || jsonb_build_object('who', null, 'end', '12:00', 'out', mk || '{"who":"Max"}'));
  perform public.t_set('kay', 'shifts', '{sched,main,0}', (was #> '{sched,main,0}') || jsonb_build_object('who', null, 'out', mk || '{"who":"Max","why":"off"}'));
  perform public.t_set('kay', 'shifts', '{sched,main,0,start}', '"06:00"');
  perform public.t_set('kay', 'shifts', '{sched,main}', (was #> '{sched,main}') || '[{"id":"s9","date":"2000-01-01","start":"09:00","end":"17:00","who":"Kay"}]'::jsonb);
  perform public.t_is(public.t_doc('shifts', '{sched}'), was -> 'sched', 'in charge changed more than a call-out');
  perform public.t_is(public.t_doc('shifts', '{away}'), was -> 'away', 'in charge changed other time off');
  -- a shift lead may too; Kay can't take back the lead's mark, and her own Undo puts Lee back and takes the record away
  perform public.t_set('lead', 'shifts', '{sched,main,0}', (was #> '{sched,main,0}') || jsonb_build_object('who', null, 'out', mk || '{"who":"Max","why":"other"}'));
  perform public.t_is(public.t_doc('shifts', '{sched,main,0,out,by}'), '"Lou"'::jsonb, 'a shift lead marks a call-out');
  perform public.t_set('kay', 'shifts', '{sched,main,0}', ((was #> '{sched,main,0}') - 'out') || '{"who":"Max"}');
  perform public.t_is(public.t_doc('shifts', '{sched,main,0,who}'), 'null'::jsonb, 'in charge took back the lead''s mark');
  sh := public.t_doc('shifts'); sh := jsonb_set(sh, '{sched,main,1}', ((sh #> '{sched,main,1}') - 'out') || '{"who":"Lee"}'); sh := jsonb_set(sh, '{away,main}', '[]');
  perform public.t_be('kay'); perform public.save_doc('shifts', sh, public.t_ver('shifts'));
  perform public.t_is(concat_ws(' ', public.t_doc('shifts', '{sched,main,1,who}') #>> '{}', public.t_doc('shifts', '{sched,main,1}') ? 'out', jsonb_array_length(public.t_doc('shifts', '{away,main}'))), 'Lee f 0', 'Undo by the one in charge');
end $$;

rollback;
\o
\echo 'Keeps check passed: time off, schedule, drawer counts, decisions, pay lines, costs, posts, logins taken away, vendors, rows put back.'
