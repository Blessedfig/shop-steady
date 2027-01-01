-- Gift cards, store credit and used-book visits (Jan 1 2027), on the throwaway test database (run by tests/sql-apply.sh).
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
-- what came out: number, left, lines, marks
create function public.t_card(i text) returns text language sql security definer as $$ select concat_ws(' ', x.value ->> 'no', public.gift_left(x.value), jsonb_array_length(x.value -> 'hist'), x.value ->> 'chk', (select string_agg(h.value ->> 'chk', ',') from jsonb_array_elements(x.value -> 'hist') h)) from public.app_docs, jsonb_array_elements(data #> '{main,cards}') x where key = 'gift' and x.value ->> 'id' = i $$;
-- one more card, or one more line on a card, the way the app adds them
create function public.t_new(who text, c jsonb) returns void language plpgsql as $$ declare d jsonb; begin
  perform public.t_be(who); select data into d from public.read_docs(array['gift']); d := coalesce(d, '{"main":{}}');
  perform public.save_doc('gift', jsonb_set(d, '{main,cards}', coalesce(d #> '{main,cards}', '[]') || jsonb_build_array('{"kind":"gift","from":"sold","by":"Kay","day":"2027-01-01","hist":[]}'::jsonb || jsonb_build_object('at', public.t_ago(0)) || c)), public.t_ver('gift')); end $$;
create function public.t_line(who text, cid text, l jsonb) returns void language plpgsql as $$ declare d jsonb; begin
  perform public.t_be(who); select data into d from public.read_docs(array['gift']);
  perform public.save_doc('gift', jsonb_set(d, '{main,cards}', (select jsonb_agg(case when x.value ->> 'id' = cid then jsonb_set(x.value, '{hist}', (x.value -> 'hist') || jsonb_build_array(jsonb_build_object('at', public.t_ago(0), 'day', '2027-01-01', 'by', 'Kay') || l)) else x.value end order by x.i)
    from jsonb_array_elements(d #> '{main,cards}') with ordinality x(value, i))), public.t_ver('gift')); end $$;

delete from public.desk_pin_fails; delete from public.desk_pins; delete from public.desk_members; delete from public.desk_pin_oks;
insert into public.desk_members (email, role, name) values ('owner@test.local','owner','Olive'), ('mgr@test.local','manager','Max'), ('mgr2@test.local','manager','Mia'), ('lead@test.local','lead','Lou'), ('kay@test.local','staff','Kay'), ('desk@test.local','staff','Front desk');
select public.t_put('pay', '{"people":{"p1":{"rate":15,"email":"kay@test.local"},"m1":{"rate":20,"email":"mgr@test.local"}}}');
select public.t_put('shifts', '{"v":1,"team":{"main":[{"id":"o1","n":"Olive","tier":"owner"},{"id":"m1","n":"Max","tier":"manager"},{"id":"p1","n":"Kay","tier":"staff"}]}}');
select public.t_put('handbook', '{"main":{"away":{"lim":{"refund":40}},"awayLog":[{"id":"d1","sit":"refund","how":"credit","ok":true,"amt":18.5,"by":"Kay"},{"id":"d2","sit":"refund","how":"credit","ok":true,"amt":300,"by":"Kay"},{"id":"d3","sit":"refund","how":"credit","ok":true,"amt":10,"by":"Kay","undone":"x"}]}}');
select public.t_put('usedin', '{"main":{"set":{"floor":2,"buyMax":25,"offerCash":0.2},"lines":[{"id":"b1","title":"Example","cost":4}],"visits":[{"id":"v1","day":"2026-12-30","by":"Max","deal":"credit","status":"done","taken":3,"cost":{"seller":"Sam Seller","phone":"555-0100","credit":30,"cash":0}},{"id":"v2","day":"2026-12-31","by":"Kay","deal":"cash","status":"ask","taken":9,"cost":{"seller":"Sid Seller","cash":60}}]}}');
select public.t_put('gift', '{"main":{"set":{"useMax":40,"newMax":100},"cards":[{"id":"c1","no":"GC-1111","kind":"gift","who":"Ann Example","amt":80,"day":"2026-12-01","from":"sold","by":"Kay","at":"2026-12-01T15:00:00.000Z","hist":[{"id":"h1","at":"2026-12-02T15:00:00.000Z","day":"2026-12-02","amt":-20,"by":"Kay"},{"id":"h2","at":"2026-12-02T16:00:00.000Z","amt":0,"by":"Max","note":"Name: Ann Example (was Al)"}]},
  {"id":"c2","no":"SC-2222","kind":"credit","amt":30,"day":"2026-12-05","from":"return","by":"Kay","at":"2026-12-05T15:00:00.000Z","hist":[]}]},"two":{"cards":[{"id":"z1","no":"GC-9","amt":5,"hist":[]}]}}');

-- ---------- 1. who sees what ----------
do $$ declare w text; d jsonb; begin
  foreach w in array array['kay','desk','lead'] loop
    perform public.t_be(w); select data into d from public.read_docs(array['gift']);
    perform public.t_is(d #>> '{main,cards,0,no}', 'GC-1111', w || ' finds a card by number'); perform public.t_is(public.gift_left(d #> '{main,cards,0}'), 60.00, w || ' sees what is left');
    perform public.t_is(d::text like '%Example%', false, w || ' got a name');
    perform public.t_is((select count(*) from public.app_docs where key in ('gift','usedin')), 0::bigint, w || ' read the table around the mask');
    select data into d from public.read_docs(array['usedin']); perform public.t_is(d::text like '%Seller%' or d::text like '%555-0100%', false, w || ' got a seller');
    perform public.t_is(d #>> '{main,lines,0,cost}', case when w = 'lead' then '4' end, w || ': the cost of a book');
  end loop;
  perform public.t_be('mgr'); select data into d from public.read_docs(array['gift']); perform public.t_is(d #>> '{main,cards,0,who}', 'Ann Example', 'a manager sees the name');
end $$;

-- ---------- 2. use, undo, and what can't be done ----------
do $$ declare was jsonb; w text; begin
  perform public.t_line('kay', 'c1', '{"id":"u1","amt":-15}'); perform public.t_is(public.t_card('c1'), 'GC-1111 45.00 3', 'a use');
  perform public.t_is(concat_ws('/', public.t_row('gift', '{main,cards}', 'c1') ->> 'who', public.t_row('gift', '{main,cards}', 'c1') #>> '{hist,1,note}', public.t_row('gift', '{main,cards}', 'c1') #>> '{hist,2,lg}'), 'Ann Example/Name: Ann Example (was Al)/Kay', 'the name stays, and the line says which login');
  perform public.t_line('kay', 'c1', '{"id":"u2","amt":15,"undo":"u1"}'); perform public.t_is(public.t_card('c1'), 'GC-1111 60.00 4', 'Undo puts it back');
  was := public.t_doc('gift');
  foreach w in array array['kay','lead'] loop
    perform public.t_line(w, 'c1', '{"id":"x1","amt":15,"undo":"u1"}'); perform public.t_line(w, 'c1', '{"id":"x2","amt":50}'); perform public.t_line(w, 'c1', '{"id":"x3","amt":50,"fix":true}'); perform public.t_line(w, 'c1', '{"id":"x4","amt":5,"undo":"h1"}');
    perform public.t_line(w, 'c1', '{"id":"x5","amt":"40"}'); perform public.t_line(w, 'c1', '{"id":"h1","amt":500}'); perform public.t_line(w, 'c1', '{"id":"x6","amt":0,"note":"Name: Bo"}');
    perform public.t_set(w, 'gift', '{main,cards,0,amt}', '900'); perform public.t_set(w, 'gift', '{main,cards,0,no}', '"GC-7"'); perform public.t_set(w, 'gift', '{main,cards,0,hist,0,amt}', '-1'); perform public.t_set(w, 'gift', '{main,cards,0,hist,0}', null);
    perform public.t_set(w, 'gift', '{main,cards,0}', null); perform public.t_set(w, 'gift', '{two}', null); perform public.t_set(w, 'gift', '{main,set}', '{"useMax":9999,"newMax":9999}');
    perform public.t_is(public.t_doc('gift'), was, w || ' changed a card, a line, the limits or another store');
  end loop;
  -- over the limit: marked, unless a manager's PIN was typed on that login
  perform public.t_line('kay', 'c1', '{"id":"u3","amt":-41,"ok":"Max"}'); perform public.t_is(public.t_card('c1'), 'GC-1111 19.00 5 ok', 'a typed name is not an OK'); perform public.t_line('kay', 'c1', '{"id":"u4","amt":41,"undo":"u3"}');
  perform public.t_be('mgr'); perform public.t_is(public.set_pin('main', 'm1', '7294'), 'ok', 'a PIN'); perform public.t_is(public.set_pin('main', 'p1', '5816'), 'ok', 'a PIN');
  perform public.t_be('kay'); perform public.check_pin('main', '5816', 'p1'); perform public.t_line('kay', 'c1', '{"id":"u5","amt":-41,"ok":"Max"}'); perform public.t_is(public.t_row('gift', '{main,cards}', 'c1') #>> '{hist,-1,chk}', 'ok', 'their own PIN is not an OK'); perform public.t_line('kay', 'c1', '{"id":"u6","amt":41,"undo":"u5"}');
  perform public.t_be('kay'); perform public.check_pin('main', '7294', 'm1'); perform public.t_line('kay', 'c1', '{"id":"u7","amt":-41,"ok":"Max"}'); perform public.t_is(public.t_row('gift', '{main,cards}', 'c1') #>> '{hist,-1,chk}', null, 'a manager''s PIN is');
  perform public.t_line('kay', 'c1', jsonb_build_object('id', 'u8', 'amt', 41, 'undo', 'u7', 'at', to_char((now() + interval '4 minutes') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))); perform public.t_is(public.gift_left(public.t_row('gift', '{main,cards}', 'c1')), 60.00, 'back to 60');
  -- putting back an old one is kept, and marked
  perform public.t_line('kay', 'c1', '{"id":"u9","amt":20,"undo":"h1"}'); perform public.t_is(public.t_row('gift', '{main,cards}', 'c1') #>> '{hist,-1,chk}', 'undo', 'an old use put back');
end $$;

-- ---------- 3. two tablets, and one that was offline ----------
do $$ declare d1 jsonb; v bigint; late text := public.t_ago(300); begin
  perform public.t_be('kay'); select data into d1 from public.read_docs(array['gift']); v := public.t_ver('gift');
  perform public.t_line('desk', 'c2', '{"id":"a1","amt":-30}');
  -- the other one saved on what it had: turned away, so the app gets the newest copy and adds its line to that
  perform public.t_be('kay'); perform public.t_is(public.save_doc('gift', d1, v), -public.t_ver('gift'), 'an older copy never goes over a newer one');
  perform public.t_line('kay', 'c2', jsonb_build_object('id', 'a2', 'amt', -30, 'at', late)); perform public.t_is(public.t_card('c2'), 'SC-2222 -30.00 2 over', 'both uses stay, the second marked');
  perform public.t_is(public.t_row('gift', '{main,cards}', 'c2') #>> '{hist,1,late}' > late, true, 'and when it came in');
  perform public.t_line('kay', 'c2', jsonb_build_object('id', 'a3', 'amt', 30, 'undo', 'a2', 'at', late)); perform public.t_is(public.t_card('c2'), 'SC-2222 0.00 3 over', 'its Undo, sent late, counts');
end $$;

-- ---------- 4. new cards ----------
do $$ declare w text; begin
  perform public.t_new('kay', '{"id":"n1","no":"GC-3001","amt":25,"who":"Cy Example"}'); perform public.t_is(public.t_card('n1') || coalesce(public.t_row('gift', '{main,cards}', 'n1') ->> 'who', ''), 'GC-3001 25.00 0Cy Example', 'a card sold');
  perform public.t_line('kay', 'n1', '{"id":"nv","amt":-25,"void":true}'); perform public.t_is(public.t_card('n1'), 'GC-3001 0.00 1', 'and taken back at once'); perform public.t_line('kay', 'n1', '{"id":"nv2","amt":25,"undo":"nv"}'); perform public.t_is(public.t_card('n1'), 'GC-3001 0.00 1', 'which is for good');
  perform public.t_new('kay', '{"id":"rt-d1","no":"SC-3002","kind":"credit","from":"return","amt":18.5}'); perform public.t_is(public.t_card('rt-d1'), 'SC-3002 18.50 0', 'store credit for a return');
  perform public.t_new('kay', '{"id":"uv-v1","no":"SC-3003","kind":"credit","from":"usedbuy","amt":30}'); perform public.t_is(public.t_card('uv-v1'), 'SC-3003 30.00 0', 'store credit for used books');
  perform public.t_put('usedin', jsonb_set(public.t_doc('usedin'), '{main,visits}', public.t_doc('usedin', '{main,visits}') || '[{"id":"v5","status":"done","cost":{"credit":120}}]')); perform public.t_new('desk', '{"id":"uv-v5","no":"SC-3005","kind":"credit","from":"usedbuy","amt":120}'); perform public.t_is(public.t_card('uv-v5'), 'SC-3005 120.00 0 ok', 'a big one for used books');
  -- what doesn't match is kept and marked
  perform public.t_new('kay', '{"id":"m2","no":"SC-1","kind":"credit","from":"return","amt":20}'); perform public.t_new('kay', '{"id":"rt-d2","no":"SC-2","kind":"credit","from":"return","amt":300}'); perform public.t_new('kay', '{"id":"rt-d3","no":"SC-3","kind":"credit","from":"return","amt":10}');
  perform public.t_new('kay', '{"id":"uv-v9","no":"SC-4","kind":"credit","from":"usedbuy","amt":30}'); perform public.t_new('kay', '{"id":"m3","no":"GC-5","from":"paper","amt":30}'); perform public.t_new('desk', '{"id":"m4","no":"GC-6","amt":150,"ok":"Max"}'); perform public.t_new('kay', '{"id":"m5","no":"gc 1111","amt":5}');
  perform public.t_is(concat_ws(' ', public.t_row('gift', '{main,cards}', 'm2') ->> 'chk', public.t_row('gift', '{main,cards}', 'rt-d2') ->> 'chk', public.t_row('gift', '{main,cards}', 'rt-d3') ->> 'chk', public.t_row('gift', '{main,cards}', 'uv-v9') ->> 'chk', public.t_row('gift', '{main,cards}', 'm3') ->> 'chk', public.t_row('gift', '{main,cards}', 'm4') ->> 'chk', public.t_row('gift', '{main,cards}', 'm5') ->> 'chk'),
    'return return return visit kind ok twice', 'marked cards');
  -- no amount, no card
  foreach w in array array['"50"','-5','null','1e9'] loop perform public.t_new('kay', jsonb_build_object('id', 'bad', 'no', 'GC-8', 'amt', w::jsonb)); perform public.t_is(public.t_card('bad'), null, 'a card with the amount ' || w); end loop;
end $$;

-- ---------- 5. managers ----------
do $$ declare was jsonb; begin
  perform public.t_line('mgr', 'c1', '{"id":"f1","amt":-5,"fix":true,"note":"Balance fixed: miscounted"}'); perform public.t_set('mgr', 'gift', '{main,cards,0,who}', '"Ann Other"'); perform public.t_is(public.t_row('gift', '{main,cards}', 'c1') ->> 'who', 'Ann Other', 'a manager changes the name');
  perform public.t_set('mgr', 'gift', '{main,cards,0,hist,1,note}', '"Name changed"'); perform public.t_is(public.t_doc('gift')::text like '%(was Al)%', false, 'an old name moves out of the line');
  -- a mark is ticked off by a manager, not by the login it came from
  perform public.t_new('lead', '{"id":"s1","no":"GC-41","amt":150}'); perform public.t_set('mgr', 'gift', '{main,cards}', (select jsonb_agg(x.value || case when x.value ? 'chk' then '{"seen":"any"}' else '{}'::jsonb end order by x.i) from jsonb_array_elements(public.t_doc('gift', '{main,cards}')) with ordinality x(value, i)));
  perform public.t_is(public.t_row('gift', '{main,cards}', 's1') ->> 'seen', 'Max', 'ticked off'); perform public.t_is((public.t_row('gift', '{main,cards}', 's1') ->> 'chk'), 'ok', 'the mark itself stays');
  was := public.t_doc('gift');
  perform public.t_set('mgr', 'gift', '{main,cards,0,amt}', '900'); perform public.t_set('mgr', 'gift', '{main,cards,0,hist,0}', null); perform public.t_set('mgr', 'gift', '{main,cards}', '[]'); perform public.t_set('mgr', 'gift', '{main,set,useMax}', '9999'); perform public.t_is(public.t_doc('gift'), was, 'a manager rewrote a card or the limits');
  perform public.t_set('owner', 'gift', '{main,set,useMax}', '75'); perform public.t_is(public.t_doc('gift', '{main,set,useMax}'), '75'::jsonb, 'the owner sets the limits');
end $$;

-- ---------- 6. buying used books ----------
do $$ declare w text; was jsonb; d jsonb; begin
  foreach w in array array['kay','lead','mgr'] loop
    was := public.t_doc('usedin');
    perform public.t_set(w, 'usedin', '{main,set,buyMax}', '900'); perform public.t_set(w, 'usedin', '{main,set,offerCash}', '0.9'); perform public.t_set(w, 'usedin', '{main,visits,1,status}', '"done"'); perform public.t_set(w, 'usedin', '{main,visits,1,okBy}', '"Olive"');
    perform public.t_set(w, 'usedin', '{main,visits,0}', null); perform public.t_set(w, 'usedin', '{main,visits,0,cost}', '{"seller":"Nobody","cash":1}'); perform public.t_is(public.t_doc('usedin'), was, w || ' changed a visit or the owner''s limits');
    perform public.t_set(w, 'usedin', '{main,set,floor}', '3'); perform public.t_is(public.t_doc('usedin', '{main,set,floor}'), '3'::jsonb, w || ': the other settings');
    perform public.t_be(w); select data into d from public.read_docs(array['usedin']);
    perform public.save_doc('usedin', jsonb_set(d, '{main,visits}', jsonb_build_array(jsonb_build_object('id', w || '1', 'at', public.t_ago(0), 'deal', 'cash', 'status', 'done', 'by', w, 'cost', '{"seller":"Sue Seller","cash":12}'::jsonb), jsonb_build_object('id', w || '2', 'at', public.t_ago(0), 'deal', 'cash', 'status', 'done', 'okBy', 'Olive', 'by', w, 'cost', '{"seller":"Sue Seller","cash":80}'::jsonb)) || (d #> '{main,visits}')), public.t_ver('usedin'));
    perform public.t_is(concat_ws(' ', public.t_row('usedin', '{main,visits}', w || '1') ->> 'status', public.t_row('usedin', '{main,visits}', w || '1') #>> '{cost,seller}', public.t_row('usedin', '{main,visits}', w || '2') ->> 'status', public.t_row('usedin', '{main,visits}', w || '2') ->> 'okBy'), 'done Sue Seller ask', w || ': a buy, and one over the limit');
    perform public.t_is(public.t_row('usedin', '{main,visits}', 'v1') #>> '{cost,phone}', '555-0100', w || ': an older visit keeps its seller');
  end loop;
  perform public.t_set('mgr', 'usedin', '{main,visits,0,exp}', '"ubv-1"'); perform public.t_is(public.t_doc('usedin', '{main,visits,0,exp}'), '"ubv-1"'::jsonb, 'a manager adds it to Expenses');
  perform public.t_set('owner', 'usedin', '{main,visits,0,status}', '"no"'); perform public.t_is(public.t_doc('usedin', '{main,visits,0,status}'), '"no"'::jsonb, 'the owner answers');
end $$;

-- ---------- 7. the very first save, and a big list ----------
do $$ declare t timestamptz; begin
  perform public.t_put('gift', '{}'); perform set_config('stube.allow_delete', 'on', true); reset role; delete from public.app_docs where key = 'gift';
  perform public.t_new('kay', '{"id":"n1","no":"GC-1","amt":25}'); perform public.t_is(public.t_card('n1'), 'GC-1 25.00 0', 'the first card ever');
  perform public.t_put('gift', jsonb_build_object('main', jsonb_build_object('cards', (select jsonb_agg(jsonb_build_object('id', 'b' || g, 'no', 'GC-' || g, 'who', 'N' || g, 'amt', 25, 'at', '2026-01-01T00:00:00.000Z', 'hist', (select jsonb_agg(jsonb_build_object('id', 'l' || g || '-' || l, 'amt', -2, 'by', 'Kay', 'at', '2026-02-01T00:00:00.000Z')) from generate_series(1, 5) l))) from generate_series(1, 4000) g))));
  t := clock_timestamp(); perform public.t_line('kay', 'b3999', '{"id":"q","amt":-5}'); perform public.t_is(public.t_card('b3999'), 'GC-3999 10.00 6', 'a use on a long list');
  if clock_timestamp() - t > interval '5 seconds' then raise exception 'a use on 4000 cards took %', clock_timestamp() - t; end if; raise notice 'a use on 4000 cards: %', clock_timestamp() - t;
end $$;
-- ---------- "typed by mistake" and "given as store credit instead" come from a manager; one number written two ways ----------
select public.t_put('gift', '{"main":{"cards":[{"id":"m1","no":"#088","kind":"gift","from":"paper","amt":40,"day":"2026-12-01","hist":[]}]}}');
do $$ declare w text; begin
  foreach w in array array['kay','lead'] loop
    perform public.t_line(w, 'm1', jsonb_build_object('id', 'mk' || w, 'amt', -1, 'mistake', true, 'at', public.t_ago(0)));
    perform public.t_is(public.t_row('gift', '{main,cards}', 'm1') -> 'hist' @> '[{"mistake":true}]', false, w || ' took a card off the list');
  end loop;
  perform public.t_line('mgr', 'm1', jsonb_build_object('id', 'mm', 'amt', -38, 'mistake', true, 'at', public.t_ago(0)));
  perform public.t_is(public.t_row('gift', '{main,cards}', 'm1') -> 'hist' @> '[{"id":"mm","mistake":true}]', true, 'a manager takes one off');
  perform public.t_new('kay', jsonb_build_object('id', 'z1', 'no', '88', 'kind', 'gift', 'from', 'sold', 'amt', 10, 'at', public.t_ago(0), 'hist', '[]'::jsonb));
  perform public.t_new('kay', jsonb_build_object('id', 'z2', 'no', '880', 'kind', 'gift', 'from', 'sold', 'amt', 10, 'at', public.t_ago(0), 'hist', '[]'::jsonb));
  perform public.t_is(concat_ws(' ', public.t_row('gift', '{main,cards}', 'z1') ->> 'chk', coalesce(public.t_row('gift', '{main,cards}', 'z2') ->> 'chk', '-')), 'twice -', 'the same number without its zero');
  perform public.t_put('handbook', '{"main":{"awayLog":[{"id":"w1","sit":"refund","amt":64,"ok":false,"sent":"x","by":"Kay"}]}}');
  perform public.t_set('kay', 'handbook', '{main,awayLog,0}', '{"id":"w1","sit":"refund","amt":64,"ok":false,"sent":"x","by":"Kay","gc":"SC-1","repl":"x","note":"hi"}');
  perform public.t_is(concat_ws(' ', public.t_row('handbook', '{main,awayLog}', 'w1') ->> 'gc', public.t_row('handbook', '{main,awayLog}', 'w1') ->> 'repl', public.t_row('handbook', '{main,awayLog}', 'w1') ->> 'note'), 'hi', 'a refund marked as given another way');
  perform public.t_set('mgr', 'handbook', '{main,awayLog,0,gc}', '"SC-1"'); perform public.t_is(public.t_row('handbook', '{main,awayLog}', 'w1') ->> 'gc', 'SC-1', 'a manager closes it');
end $$;
rollback;
\o
\echo 'Gift check passed: cards, uses, Undo, two tablets, new cards, managers, used-book visits, a long list.'
