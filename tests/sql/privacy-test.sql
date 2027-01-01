-- Checks secure.sql part 6 on the throwaway test database (run by tests/sql-apply.sh after every file has applied).
-- A Front desk login must not read other people's finished punches, item costs or expenses, and its saves must
-- keep what it couldn't see.
-- The team list uses the app's real shape (one list per location); Dec 8: a flat list here hid a bug that made every
-- Front desk read fail.
\set ON_ERROR_STOP 1
begin;
insert into public.desk_members (email, role) values ('owner@test.local','owner'), ('desk@test.local','staff') on conflict (email) do update set role = excluded.role;
delete from public.app_docs where key in ('shifts','inv','exp','pay','stays');
insert into public.app_docs (key, data, version) values
 ('pay',    '{"people":{"p1":{"rate":15,"email":"desk@test.local"},"p2":{"rate":18,"email":"other@test.local"}}}', 1),
 ('shifts', '{"v":1,"team":{"main":[{"id":"p1","n":"Dee"},{"id":"p2","n":"Ollie"}]},"punches":{"main":[
     {"id":"a","pid":"p1","who":"Dee","in":"2026-12-01T15:00:00Z","out":"2026-12-01T20:00:00Z"},
     {"id":"b","pid":"p2","who":"Ollie","in":"2026-12-01T15:00:00Z","out":"2026-12-01T21:00:00Z"},
     {"id":"c","pid":"p2","who":"Ollie","in":"2026-12-02T15:00:00Z","out":null}]}}', 1),
 ('inv',    '{"main":[{"isbn":"9780000000101","t":"Novel","cost":10.8,"price":18,"have":2}]}', 1),
 ('exp',    '[{"id":"e1","amt":40}]', 1),
 ('stays',  '{"stays":{"inc":[{"id":"s1","guest":"Pat","payout":242.5}]}}', 1);

-- as the Front desk login
set local role authenticated;
select set_config('request.jwt.claims', '{"email":"desk@test.local","sub":"00000000-0000-0000-0000-000000000001"}', true);
do $$
declare d jsonb; n int;
begin
  select data into d from public.read_docs(array['shifts']);
  if jsonb_array_length(d -> 'punches' -> 'main') <> 2 then raise exception 'staff should see 2 punches (own + open), saw %', d -> 'punches'; end if;
  if exists (select 1 from jsonb_array_elements(d -> 'punches' -> 'main') p where p ->> 'id' = 'b') then raise exception 'staff saw another person''s finished punch'; end if;
  select data into d from public.read_docs(array['inv']);
  if d::text like '%cost%' then raise exception 'staff saw item costs: %', d; end if;
  select count(*) into n from public.read_docs(array['exp']);
  if n <> 0 then raise exception 'staff read expenses'; end if;
  select count(*) into n from public.read_docs(array['stays']);
  if n <> 0 then raise exception 'staff read rental money'; end if;
  -- the 30-second check (read_new_docs) follows the same rules, and leaves the contents out when the version is the same
  select data into d from public.read_new_docs('{"inv":null}');
  if d is null or d::text like '%cost%' then raise exception 'read_new_docs: staff should get inv without costs, got %', d; end if;
  if d is distinct from (select r.data from public.read_docs(array['inv']) r) then raise exception 'read_new_docs and read_docs differ'; end if;
  select count(*) into n from public.read_new_docs('{"exp":null,"stays":7,"shifts":1}');
  if n <> 1 then raise exception 'read_new_docs: staff should get shifts only, got % areas', n; end if;
  if (select data from public.read_new_docs('{"shifts":1}')) is not null then raise exception 'read_new_docs sent an area that did not change'; end if;
  if (select version from public.read_new_docs('{"shifts":1}')) <> 1 then raise exception 'read_new_docs: wrong version'; end if;
  select count(*) into n from public.app_docs where key in ('shifts','inv','exp');
  if n <> 0 then raise exception 'staff read masked areas straight from the table (% rows)', n; end if;
  -- saves keep what staff couldn't see
  perform public.save_doc('inv', '{"main":[{"isbn":"9780000000101","t":"Novel","price":18,"have":1}]}', 1);
  select data into d from public.read_docs(array['shifts']);
  perform public.save_doc('shifts', d, 1);
end $$;
reset role;
do $$
declare d jsonb;
begin
  select data into d from public.app_docs where key = 'inv';
  if (d -> 'main' -> 0 ->> 'cost') is distinct from '10.8' or (d -> 'main' -> 0 ->> 'have') <> '1' then raise exception 'inv save lost the cost or the change: %', d; end if;
  select data into d from public.app_docs where key = 'shifts';
  if jsonb_array_length(d -> 'punches' -> 'main') <> 3 then raise exception 'shifts save lost punches: %', d -> 'punches'; end if;
end $$;
-- phone alerts: nobody signed in reads the push key; each person sees only their own devices
reset role;
insert into public.push_keys (id, public_key, private_key) values (1, 'pub', 'secret') on conflict (id) do nothing;
insert into public.push_subs (email, endpoint, p256dh, auth) values ('owner@test.local', 'https://push.test/owner', 'k', 'a') on conflict do nothing;
set local role authenticated;
select set_config('request.jwt.claims', '{"email":"desk@test.local","sub":"00000000-0000-0000-0000-000000000001"}', true);
do $$
declare n int;
begin
  begin perform 1 from public.push_keys; raise exception 'staff could read the push key';
  exception when insufficient_privilege then null; end;
  select count(*) into n from public.push_subs; if n <> 0 then raise exception 'staff saw someone else''s alert devices'; end if;
  insert into public.push_subs (endpoint, p256dh, auth) values ('https://push.test/desk', 'k', 'a');
  select count(*) into n from public.push_subs; if n <> 1 then raise exception 'staff should see only their own device, saw %', n; end if;
end $$;
-- Dec 25 (wave 10): a manager's save can't change the owner's Need a decision? settings, but the rest of the save stands
reset role;
select set_config('request.jwt.claims', '{"email":"owner@test.local","sub":"00000000-0000-0000-0000-000000000002"}', true);
insert into public.desk_members (email, role) values ('mgr@test.local','manager') on conflict (email) do update set role = excluded.role;
delete from public.app_docs where key = 'handbook';
insert into public.app_docs (key, data, version) values ('handbook', '{"main":{"away":{"on":false,"lim":{"refund":25}},"awayLog":[]}}', 1);
set local role authenticated;
select set_config('request.jwt.claims', '{"email":"mgr@test.local","sub":"00000000-0000-0000-0000-000000000003"}', true);
do $$
declare d jsonb;
begin
  perform public.save_doc('handbook', '{"main":{"away":{"on":true,"charge":"Mo","lim":{"refund":500}},"awayLog":[{"id":"w1"}]},"b":{"away":{"on":true}}}', 1);
  select data into d from public.read_docs(array['handbook']);
  if (d -> 'main' -> 'away' -> 'lim' ->> 'refund') is distinct from '25' or (d -> 'main' -> 'away' ->> 'on')::boolean then raise exception 'a manager changed the owner''s settings: %', d; end if;
  if jsonb_array_length(d -> 'main' -> 'awayLog') is distinct from 1 then raise exception 'a manager''s decision log was lost: %', d; end if;
  if d -> 'b' ? 'away' then raise exception 'a manager added owner settings for a new location: %', d; end if;
  perform public.save_doc('handbook', '{"b":{"awayLog":[]}}', (select version from public.read_docs(array['handbook'])));
  select data into d from public.read_docs(array['handbook']);
  if (d -> 'main' -> 'away' -> 'lim' ->> 'refund') is distinct from '25' then raise exception 'a manager dropped the owner''s settings by leaving the location out: %', d; end if;
end $$;
-- the owner still sees everything
set local role authenticated;
select set_config('request.jwt.claims', '{"email":"owner@test.local","sub":"00000000-0000-0000-0000-000000000002"}', true);
do $$
declare d jsonb;
begin
  select data into d from public.read_docs(array['inv']);
  if d::text not like '%cost%' then raise exception 'owner lost costs'; end if;
  select data into d from public.read_docs(array['shifts']);
  if jsonb_array_length(d -> 'punches' -> 'main') <> 3 then raise exception 'owner should see all punches'; end if;
end $$;
-- Round 54 (Dec 20): Business plan, Your building and Get loan-ready are owner-only shared areas; compare and checkup
-- stay manager-and-owner (rentals.sql used to drop them from the list).
do $$
begin
  if not (public.owner_doc('bizplan') and public.owner_doc('building') and public.owner_doc('loanready') and public.owner_doc('household')) then raise exception 'plan areas must be owner only'; end if;
  if not (public.private_doc('bizplan') and public.private_doc('building') and public.private_doc('loanready')) then raise exception 'plan areas must be private'; end if;
  if not (public.private_doc('compare') and public.private_doc('checkup') and public.private_doc('stays')) then raise exception 'compare, checkup and stays must stay private'; end if;
end $$;
-- Jan 2 2027 (fixp12): a customer's phone on a refund ask. A Front desk login adds it to customer memory under the ask's id
-- (cust_phone_add), can't read it back, can't change one that is there, and can't write under a gift card's id.
reset role;
delete from public.app_docs where key = 'custmem';
insert into public.app_docs (key, data, version) values ('custmem', '{"main":{"gcc":{"gc1":{"n":"Pat"},"wold1":{"ph":"555-0100"}},"notes":{"x":1}}}', 3);
set local role authenticated;
select set_config('request.jwt.claims', '{"email":"desk@test.local","sub":"00000000-0000-0000-0000-000000000001"}', true);
do $$
declare n int;
begin
  if not public.cust_phone_add('main', 'wab12cd', '(608) 555-0142') then raise exception 'front desk could not add an ask''s phone'; end if;
  if not public.cust_phone_add('main', 'wab12cd', '(608) 555-0142') then raise exception 'a phone sent twice was called lost'; end if;
  if public.cust_phone_add('main', 'wab12cd', '608-555-0199') then raise exception 'front desk changed a phone already kept'; end if;
  if public.cust_phone_add('main', 'wold1', '608-555-0199') then raise exception 'front desk replaced an older phone'; end if;
  if public.cust_phone_add('main', 'gc1', '608-555-0199') then raise exception 'front desk wrote under a gift card'; end if;
  if public.cust_phone_add('main', 'wxyz1', 'call me') or public.cust_phone_add('main', 'wxyz2', '12') then raise exception 'front desk kept something that is not a phone'; end if;
  if public.cust_phone_add('../x', 'wxyz3', '608-555-0199') then raise exception 'odd location name accepted'; end if;
  select count(*) into n from public.read_docs(array['custmem']);
  if n <> 0 then raise exception 'front desk read customer memory'; end if;
  select count(*) into n from public.app_docs where key = 'custmem';
  if n <> 0 then raise exception 'front desk read customer memory from the table'; end if;
end $$;
reset role;
do $$
declare d jsonb;
begin
  select data into d from public.app_docs where key = 'custmem';
  if d #>> '{main,gcc,wab12cd,ph}' is distinct from '(608) 555-0142' then raise exception 'the phone was not kept: %', d; end if;
  if d #>> '{main,gcc,wold1,ph}' is distinct from '555-0100' or d #>> '{main,gcc,gc1,n}' is distinct from 'Pat' or d #>> '{main,notes,x}' is distinct from '1' then raise exception 'customer memory lost something: %', d; end if;
  if (select version from public.app_docs where key = 'custmem') <> 4 then raise exception 'custmem version did not move once'; end if;
end $$;
-- Jan 2 2027 (fixp13, p30): a store manager's login doesn't get the owner's own HR file, "Owner only" notes, reviews and
-- coaching about themselves the owner hasn't shared, notes about themselves, the owner's "If I can't run the store" plan,
-- or the right to set their own stock money. Their saves keep all of it. Below manager: no rules marked for managers.
reset role;
insert into public.desk_members (email, role) values ('mgr@test.local','manager'), ('lead@test.local','lead') on conflict (email) do update set role = excluded.role;
select set_config('request.jwt.claims', '{"email":"owner@test.local","sub":"00000000-0000-0000-0000-000000000002"}', true);
select set_config('stube.allow_delete', 'on', true);
delete from public.app_docs where key in ('hr','staffnotes','handmoney','handbook','cashflow','pay','shifts');
select set_config('stube.allow_delete', 'off', true);
insert into public.app_docs (key, data, version) values
 ('pay', '{"people":{"pm":{"rate":18,"email":"mgr@test.local"},"po":{"email":"owner@test.local"},"pk":{"rate":15}}}', 1),
 ('shifts', '{"team":{"main":[{"id":"pm","n":"Max","tier":"manager"},{"id":"po","n":"Iris","tier":"owner"},{"id":"pk","n":"Kay","tier":"staff"}]}}', 1),
 ('hr', '{"people":{"po":{"phone":"555-0101","reviews":[{"id":"ro","grow":"owner stuff"}]},
   "pm":{"phone":"555-0102","reviews":[{"id":"r1","grow":"not ready for money","at":"2026-12-01"},{"id":"r2","grow":"good year","shared":true}],
         "actions":[{"id":"a1","what":"private coaching"}],"fair":[{"v":"x"}],"onotes":[{"id":"n1","text":"raise after 90 days"}]},
   "pk":{"reviews":[{"id":"r3","grow":"speed"}],"onotes":[{"id":"n2","text":"owner only about Kay"}]}},
   "calls":[{"id":"c1","pid":"pm","kind":"raiseno"},{"id":"c2","pid":"pm","told":"2026-12-02"},{"id":"c3","pid":"pk"}]}', 1),
 ('staffnotes', '[{"id":"s1","about":"Max","text":"about max"},{"id":"s2","about":"Kay","text":"about kay"},{"id":"s3","about":"Iris","text":"about the owner"}]', 1),
 ('handmoney', '{"main":{"access":{"items":[{"id":"i1","name":"Shopify admin"}],"plan":{"successor":"Pat 555-0103","willAt":"home box"}},"money":{"x":1}}}', 1),
 ('handbook', '{"main":{"rules":[{"id":"u1","rule":"Everyone"},{"id":"u2","rule":"Max decides alone up to $500","mgr":true}],"away":{"on":false}}}', 1),
 ('cashflow', '{"main":{"stockMoney":{"amt":500,"by":"Iris"},"bank":10}}', 1);
set local role authenticated;
select set_config('request.jwt.claims', '{"email":"mgr@test.local","sub":"00000000-0000-0000-0000-000000000003"}', true);
do $$
declare d jsonb; n int;
begin
  select data into d from public.read_docs(array['hr']);
  if d -> 'people' ? 'po' then raise exception 'manager read the owner''s HR file: %', d; end if;
  if d::text like '%not ready%' or d::text like '%private coaching%' or d::text like '%raise after%' or d::text like '%owner only about%' or d -> 'people' -> 'pm' ? 'fair' then raise exception 'manager read private notes: %', d; end if;
  if d::text not like '%good year%' or d::text not like '%speed%' or d -> 'people' -> 'pm' ->> 'phone' is distinct from '555-0102' then raise exception 'manager lost what is theirs to see: %', d; end if;
  if (select count(*) from jsonb_array_elements(d -> 'calls')) <> 2 or d::text like '%"c1"%' then raise exception 'manager calls wrong: %', d -> 'calls'; end if;
  select count(*) into n from public.app_docs where key in ('hr','staffnotes','handmoney');
  if n <> 0 then raise exception 'manager read owner-only parts straight from the table'; end if;
  select data into d from public.read_docs(array['staffnotes']);
  if d::text like '%about max%' or d::text like '%about the owner%' or d::text not like '%about kay%' then raise exception 'manager staff notes wrong: %', d; end if;
  select data into d from public.read_docs(array['handmoney']);
  if d::text like '%home box%' or d -> 'main' -> 'access' ? 'plan' or d::text not like '%Shopify admin%' then raise exception 'manager read the owner''s plan: %', d; end if;
  select data into d from public.read_docs(array['handbook']);
  if d::text not like '%decides alone%' then raise exception 'manager should read manager rules: %', d; end if;
  -- saves: what they weren't shown stays; what they change stands; what they may not set is put back
  select data into d from public.read_docs(array['hr']);
  d := jsonb_set(d, '{people,pm,phone}', '"555-0199"');
  d := jsonb_set(d, '{people,pm,reviews}', (d -> 'people' -> 'pm' -> 'reviews') || '[{"id":"r1","grow":"I am ready"},{"id":"r9","grow":"self"}]');
  d := jsonb_set(d, '{people,pm,reviews,0,grow}', '"the best year"'); -- and rewriting the one they were shown
  d := jsonb_set(d, '{people,pk,onotes}', '[]') || jsonb_build_object('people', (d -> 'people') || '{"po":{"phone":"1"}}');
  d := jsonb_set(d, '{people,pk,reviews}', '[]');
  perform public.save_doc('hr', d, 1);
  perform public.save_doc('staffnotes', '[{"id":"s2","about":"Kay","text":"about kay, changed"},{"id":"s1","about":"Max","text":"wiped"}]', 1);
  select data into d from public.read_docs(array['handmoney']);
  perform public.save_doc('handmoney', jsonb_set(d, '{main,access,plan}', '{"successor":"Max"}'), 1);
  perform public.save_doc('cashflow', '{"main":{"stockMoney":{"amt":9000,"by":"Max"},"bank":20}}', 1);
end $$;
reset role;
do $$
declare d jsonb;
begin
  select data into d from public.app_docs where key = 'hr';
  if d -> 'people' -> 'po' ->> 'phone' is distinct from '555-0101' or d::text not like '%owner stuff%' then raise exception 'the owner''s file changed: %', d; end if;
  if d -> 'people' -> 'pm' ->> 'phone' is distinct from '555-0199' then raise exception 'the manager''s change was lost: %', d; end if;
  if d::text not like '%not ready for money%' or d::text like '%I am ready%' or d::text like '%"r9"%' or d::text not like '%good year%' or d::text not like '%private coaching%' or d -> 'people' -> 'pm' -> 'fair' is null then raise exception 'their own file is not as the owner had it: %', d; end if;
  if d::text not like '%raise after%' or d::text not like '%owner only about%' or d::text not like '%"c1"%' then raise exception 'owner-only notes or calls lost: %', d; end if;
  if jsonb_array_length(d -> 'people' -> 'pk' -> 'reviews') <> 0 then raise exception 'a manager''s delete of a review they see was undone: %', d; end if;
  select data into d from public.app_docs where key = 'staffnotes';
  if d::text not like '%about max%' or d::text like '%wiped%' or d::text not like '%about the owner%' or d::text not like '%kay, changed%' then raise exception 'staff notes save wrong: %', d; end if;
  select data into d from public.app_docs where key = 'handmoney';
  if d -> 'main' -> 'access' -> 'plan' ->> 'successor' is distinct from 'Pat 555-0103' then raise exception 'a manager changed the owner''s plan: %', d; end if;
  select data into d from public.app_docs where key = 'cashflow';
  if d -> 'main' -> 'stockMoney' ->> 'amt' is distinct from '500' or d -> 'main' ->> 'bank' is distinct from '20' then raise exception 'cashflow save wrong: %', d; end if;
end $$;
-- two managers (security read v465): one can't tick "shared" on the other's file, and a manager's login the team list can't
-- place reads no manager's private reviews
insert into public.desk_members (email, role) values ('mgr2@test.local','manager') on conflict (email) do update set role = excluded.role;
set local role authenticated;
select set_config('request.jwt.claims', '{"email":"mgr2@test.local","sub":"00000000-0000-0000-0000-000000000005"}', true);
do $$
declare d jsonb;
begin
  select data into d from public.read_docs(array['hr']);
  if d::text like '%not ready%' or d::text like '%private coaching%' then raise exception 'an unknown manager login read a manager''s private reviews: %', d; end if;
  select data into d from public.read_docs(array['staffnotes']);
  if d::text like '%about max%' then raise exception 'an unknown manager login read notes about a manager: %', d; end if;
end $$;
reset role;
select set_config('request.jwt.claims', '{"email":"owner@test.local","sub":"00000000-0000-0000-0000-000000000002"}', true);
update public.app_docs set data = jsonb_set(data, '{team,main}', (data #> '{team,main}') || '[{"id":"p2","n":"Uma","tier":"manager"}]'), version = version + 1 where key = 'shifts';
update public.app_docs set data = jsonb_set(data, '{people,p2}', '{"email":"mgr2@test.local"}'), version = version + 1 where key = 'pay';
set local role authenticated;
select set_config('request.jwt.claims', '{"email":"mgr2@test.local","sub":"00000000-0000-0000-0000-000000000005"}', true);
do $$
declare d jsonb; v bigint;
begin
  select data, version into d, v from public.read_docs(array['hr']);
  if d::text not like '%not ready%' then raise exception 'another manager should read it: %', d; end if;
  d := jsonb_set(d, '{people,pm,reviews}', (select jsonb_agg(x || '{"shared":true}') from jsonb_array_elements(d #> '{people,pm,reviews}') x));
  d := jsonb_set(d, '{people,pk,reviews}', '[{"id":"r7","grow":"new one","shared":true}]');
  perform public.save_doc('hr', d, v);
end $$;
reset role;
do $$
declare d jsonb;
begin
  select data into d from public.app_docs where key = 'hr';
  if exists (select 1 from jsonb_array_elements(d #> '{people,pm,reviews}') x where x.value ->> 'id' = 'r1' and x.value ? 'shared') or not exists (select 1 from jsonb_array_elements(d #> '{people,pm,reviews}') x where x.value ->> 'id' = 'r2' and x.value ->> 'shared' = 'true') or exists (select 1 from jsonb_array_elements(d #> '{people,pk,reviews}') x where x.value ? 'shared') or d::text not like '%new one%' then raise exception 'a manager changed who a review is shared with: %', d; end if;
end $$;
-- a shift lead doesn't read rules for managers, and its save keeps them; the owner still reads everything
set local role authenticated;
select set_config('request.jwt.claims', '{"email":"lead@test.local","sub":"00000000-0000-0000-0000-000000000004"}', true);
do $$
declare d jsonb;
begin
  select data into d from public.read_docs(array['handbook']);
  if d::text like '%decides alone%' or d::text not like '%Everyone%' then raise exception 'lead read a manager rule: %', d; end if;
  perform public.save_doc('handbook', jsonb_set(d, '{main,rules}', (d -> 'main' -> 'rules') || '[{"id":"u3","rule":"new"}]'), (select version from public.read_docs(array['handbook'])));
end $$;
select set_config('request.jwt.claims', '{"email":"owner@test.local","sub":"00000000-0000-0000-0000-000000000002"}', true);
do $$
declare d jsonb;
begin
  select data into d from public.read_docs(array['handbook']);
  if d::text not like '%decides alone%' or d::text not like '%"u3"%' then raise exception 'manager rule lost on a lead''s save: %', d; end if;
  select data into d from public.read_docs(array['hr']);
  if d::text not like '%not ready%' or not d -> 'people' ? 'po' then raise exception 'owner lost HR notes: %', d; end if;
  select data into d from public.read_docs(array['handmoney']);
  if d::text not like '%home box%' then raise exception 'owner lost the plan'; end if;
end $$;
rollback;
\echo 'Privacy check passed: Front desk sees no costs, expenses or other people''s hours, and its saves keep them.'
