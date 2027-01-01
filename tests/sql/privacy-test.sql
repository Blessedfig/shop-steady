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
rollback;
\echo 'Privacy check passed: Front desk sees no costs, expenses or other people''s hours, and its saves keep them.'
