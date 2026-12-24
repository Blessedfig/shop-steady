-- Checks okay.sql on the throwaway test database (run by tests/sql-apply.sh): the free nightly checks (a reorder
-- draft per vendor, a box that has likely arrived), who sees and decides what, OK with changes putting the lines on
-- the vendor's draft order, Undo taking them back off, an expense draft's OK keeping what the app did, the owner's
-- cap and job switches, the spending tally, and that nobody signed in can write the tables or the nightly functions.
\set ON_ERROR_STOP 1
begin;
insert into public.desk_members (email, role) values ('owner@test.local','owner'), ('mgr@test.local','manager'),
  ('lead@test.local','lead'), ('desk@test.local','staff')
  on conflict (email) do update set role = excluded.role;
delete from public.ok_items; delete from public.ok_log; delete from public.ai_spend;
update public.ok_settings set cap_usd = 25, jobs = '{"arrivals":true,"reorder":true,"receipts":true}' where id = 1;

-- a vendor, two titles that sold and are down to 0 and 1, one plenty on the shelf, and a sent order with a notice
insert into public.vendors (id, name, status) values ('00000000-0000-0000-0000-00000000aa01', 'OK Test Books', 'Active') on conflict (id) do nothing;
insert into public.vendor_aliases (shopify_vendor, vendor_id) values ('OK Test Books', '00000000-0000-0000-0000-00000000aa01') on conflict (shopify_vendor) do nothing;
insert into public.catalog_titles (item_key, title) values ('9780000000101', 'Ok Test One'), ('9780000000118', 'Ok Test Two'), ('9780000000125', 'Ok Test Plenty')
  on conflict (item_key) do nothing;
insert into public.shopify_variants (variant_id, product_title, barcode, vendor, status, tracked, available) values
  (990001, 'Ok Test One', '9780000000101', 'OK Test Books', 'ACTIVE', true, 0),
  (990002, 'Ok Test Two', '9780000000118', 'OK Test Books', 'ACTIVE', true, 1),
  (990003, 'Ok Test Plenty', '9780000000125', 'OK Test Books', 'ACTIVE', true, 9)
  on conflict (variant_id) do update set available = excluded.available;
insert into public.shopify_order_lines (line_id, order_id, day, at, variant_id, qty) values
  (880001, 1, current_date - 2, now(), 990001, 4), (880002, 2, current_date - 5, now(), 990002, 2), (880003, 3, current_date - 1, now(), 990003, 5)
  on conflict (line_id) do nothing;
insert into public.purchase_orders (id, vendor_id, status) values ('00000000-0000-0000-0000-00000000bb01', '00000000-0000-0000-0000-00000000aa01', 'sent')
  on conflict (id) do nothing;
insert into public.purchase_order_lines (po_id, item_key, qty, customer) values ('00000000-0000-0000-0000-00000000bb01', '9780000000125', 1, 'Pat Q')
  on conflict do nothing;
insert into public.shipment_notices (source_id, vendor_name, carrier, tracking, ship_date, po_ids)
  values ('ok-test-1', 'OK Test Books', 'UPS', '{1Z999}', current_date - 4, '{00000000-0000-0000-0000-00000000bb01}') on conflict (source_id) do nothing;

-- the nightly checks (run as the server): one arrival, one reorder draft with the two low titles only; a rerun adds nothing
do $$ declare r jsonb := public.ok_run_jobs(); n int; p jsonb; begin
  if (r ->> 'arrivals')::int <> 1 or (r ->> 'reorder')::int <> 1 then raise exception 'nightly checks: %', r; end if;
  select payload into p from public.ok_items where job = 'reorder';
  if jsonb_array_length(p -> 'lines') <> 2 or p::text like '%Plenty%' then raise exception 'reorder lines wrong: %', p; end if;
  if (select (x ->> 'qty')::int from jsonb_array_elements(p -> 'lines') x where x ->> 'item_key' = '9780000000101') <> 4 then raise exception 'qty should be sold minus left: %', p; end if;
  if (select detail from public.ok_items where job = 'arrivals') not like '%Pat Q%' then raise exception 'arrival should name the special-order customer'; end if;
  r := public.ok_run_jobs(); select count(*) into n from public.ok_items;
  if n <> 2 then raise exception 'a rerun repeated items: %', n; end if;
end $$;

set local role authenticated;
-- the tables and nightly functions are closed to people
select set_config('request.jwt.claims', '{"email":"owner@test.local"}', true);
do $$ begin
  begin perform 1 from public.ok_items; raise exception 'read ok_items directly'; exception when insufficient_privilege then null; end;
  begin insert into public.ai_spend (job) values ('x'); raise exception 'wrote ai_spend'; exception when insufficient_privilege then null; end;
  begin perform public.ok_item_add('{"job":"receipts","ref":"x","title":"x"}'); raise exception 'added an item as a person'; exception when insufficient_privilege then null; end;
  begin perform public.ok_spend_add('x','x',1,1,0); raise exception 'added spending as a person'; exception when insufficient_privilege then null; end;
  begin perform public.ok_run_jobs(); raise exception 'ran the server checks as a person'; exception when insufficient_privilege then null; end;
end $$;

-- front desk: no list. shift lead: the arrival only. manager: both.
select set_config('request.jwt.claims', '{"email":"desk@test.local"}', true);
do $$ begin begin perform public.ok_list(); raise exception 'front desk saw the list'; exception when others then if sqlerrm !~ 'lead-only' then raise; end if; end; end $$;
select set_config('request.jwt.claims', '{"email":"lead@test.local"}', true);
do $$ declare l jsonb := public.ok_list(); rid bigint; begin
  if jsonb_array_length(l -> 'items') <> 1 or l -> 'items' -> 0 ->> 'job' <> 'arrivals' then raise exception 'lead list: %', l; end if;
  select (x ->> 'id')::bigint into rid from jsonb_array_elements(public.ok_list() -> 'items') x;
  perform public.ok_decide(rid, true);
end $$;
do $$ begin
  if public.ok_budget() is not null then raise exception 'a shift lead saw the AI spending'; end if;
end $$;
select set_config('request.jwt.claims', '{"email":"mgr@test.local"}', true);
create temp table t_ok (rid bigint) on commit drop;
grant all on t_ok to authenticated;
do $$ declare l jsonb := public.ok_list(); rid bigint; i jsonb; begin
  if jsonb_array_length(l -> 'items') <> 1 then raise exception 'manager should see the reorder still waiting: %', l; end if;
  rid := (l -> 'items' -> 0 ->> 'id')::bigint; insert into t_ok values (rid);
  -- a fix can't add a title that wasn't in the draft
  begin perform public.ok_decide(rid, true, '{"lines":[{"item_key":"9780000000125","qty":3}]}'); raise exception 'added a title not in the draft';
  exception when others then if sqlerrm !~ 'not-in-draft' then raise; end if; end;
  -- OK with a change: 2 of the first, none of the second
  i := public.ok_decide(rid, true, '{"lines":[{"item_key":"9780000000101","qty":2},{"item_key":"9780000000118","qty":0}]}');
  if i ->> 'status' <> 'ok' then raise exception 'not ok: %', i; end if;
  begin perform public.ok_decide(rid, true); raise exception 'decided twice'; exception when others then if sqlerrm !~ 'already-ok' then raise; end if; end;
end $$;
reset role;
do $$ declare q int; begin
  select l2.qty into q from public.purchase_order_lines l2 join public.purchase_orders po on po.id = l2.po_id
    where po.vendor_id = '00000000-0000-0000-0000-00000000aa01' and po.status = 'draft' and l2.item_key = '9780000000101';
  if q is distinct from 2 then raise exception 'draft order line should be 2: %', q; end if;
  if exists (select 1 from public.purchase_order_lines where item_key = '9780000000118') then raise exception 'qty 0 line was added'; end if;
end $$;
set local role authenticated;
do $$ declare rid bigint := (select rid from t_ok); i jsonb; begin
  -- undo takes it off the draft order and puts the item back in the list
  i := public.ok_undo(rid);
  if i ->> 'status' <> 'waiting' then raise exception 'undo status: %', i; end if;
  -- No
  i := public.ok_decide(rid, false);
  if i ->> 'status' <> 'no' then raise exception 'no: %', i; end if;
  if jsonb_array_length(public.ok_log_list()) < 4 then raise exception 'manager log list'; end if;
  -- the cap and the jobs are the owner's
  begin perform public.ok_settings_set('{"cap":5}'); raise exception 'a manager set the cap'; exception when others then if sqlerrm !~ 'owner-only' then raise; end if; end;
end $$;
reset role;
do $$ begin
  if exists (select 1 from public.purchase_order_lines where item_key = '9780000000101' and po_id <> '00000000-0000-0000-0000-00000000bb01') then raise exception 'undo left the line'; end if;
  if (select count(*) from public.ok_log where action in ('ok','fix','undo','no')) <> 4 then raise exception 'log: %', (select jsonb_agg(action) from public.ok_log); end if;
end $$;

-- an expense draft: the app puts it in Expenses and hands back its id
select public.ok_item_add('{"job":"receipts","ref":"rcp:test1","title":"Menards $42.50","payload":{"amount":42.5,"category":"Supplies","date":"2026-12-18"}}');
select public.ok_spend_add('receipts', 'claude-haiku-5-5', 2000, 150, 0.0003);
set local role authenticated;
select set_config('request.jwt.claims', '{"email":"owner@test.local"}', true);
do $$ declare rid bigint; i jsonb; s jsonb; begin
  select (x ->> 'id')::bigint into rid from jsonb_array_elements(public.ok_list() -> 'items') x where x ->> 'job' = 'receipts';
  i := public.ok_decide(rid, true, '{"amount":40}', '{"exp_id":"abc123"}');
  if i -> 'result' ->> 'exp_id' <> 'abc123' then raise exception 'result not kept: %', i; end if;
  if (select x ->> 'action' from jsonb_array_elements(public.ok_log_list()) x where (x ->> 'item_id')::bigint = rid limit 1) <> 'fix' then raise exception 'an edited OK should log as fix'; end if;
  s := public.ok_settings_set('{"cap":5,"jobs":{"reorder":false,"bogus":true}}');
  if (s ->> 'cap')::numeric <> 5 or (s -> 'jobs' ->> 'reorder')::boolean or s -> 'jobs' ? 'bogus' then raise exception 'settings: %', s; end if;
  if (s -> 'budget' ->> 'spent')::numeric <> 0 or (s -> 'budget' ->> 'calls')::int <> 1 then raise exception 'budget: %', s; end if;
  begin perform public.ok_settings_set('{"cap":9000}'); raise exception 'took a huge cap'; exception when others then if sqlerrm !~ 'bad-cap' then raise; end if; end;
  -- the plan pays for its AI (plan_usd, set by us); the owner can lower the cap but never raise it past the plan
  begin perform public.ok_settings_set('{"cap":16}'); raise exception 'cap above the plan'; exception when others then if sqlerrm !~ 'over-plan' then raise; end if; end;
  if (public.ok_settings_get() ->> 'plan')::numeric <> 15 then raise exception 'plan amount not shown'; end if;
  if (public.ok_run_now() ->> 'reorder')::int <> 0 then raise exception 'reorder ran while switched off'; end if;
end $$;
-- the weekly ad idea: only a title people buy, that we have plenty of, that can pay an ad back; once a week; no repeat
reset role;
insert into public.shopify_variants (variant_id, product_id, inventory_item_id, product_title, status, tracked, available, price) values
  (990011, 7711, 77011, 'Ok Ad Good', 'ACTIVE', true, 8, 18), (990012, 7712, 77012, 'Ok Ad Thin', 'ACTIVE', true, 50, 100),
  (990013, 7713, 77013, 'Ok Ad Cheap', 'ACTIVE', true, 5, 3), (990014, 7714, 77014, 'Ok Ad Few', 'ACTIVE', true, 2, 90);
insert into public.shopify_costs (inventory_item_id, cost) values (77011, 9), (77012, 80), (77013, 1), (77014, 10);
insert into public.shopify_order_lines (line_id, order_id, day, at, variant_id, qty) values
  (880011, 11, current_date - 9, now(), 990011, 3), (880012, 12, current_date - 9, now(), 990012, 30), (880013, 13, current_date - 9, now(), 990013, 30), (880014, 14, current_date - 9, now(), 990014, 30);
do $$ declare i public.ok_items; begin
  if public.ok_job_ads() <> 1 then raise exception 'no ad idea'; end if;
  select * into i from public.ok_items where job = 'ads';
  if i.title not like '%Ok Ad Good%' or i.why not like '%after 3 extra sales%' or i.min_rank <> 3 then raise exception 'ad idea: % %', i.title, i.why; end if;
  if public.ok_job_ads() <> 0 then raise exception 'two ad ideas in a week'; end if;
  update public.ok_items set status = 'no', made_at = now() - interval '10 days' where job = 'ads';
  if public.ok_job_ads() <> 0 then raise exception 'the same title again within 8 weeks'; end if;
end $$;
-- an email answer: OK keeps the changed words in the log as a fix; a kind nobody knows is refused
select public.ok_item_add('{"job":"replies","ref":"rep:t1","title":"Answer Dana (sample)","payload":{"sender":"dana@example.com"}}');
do $$ begin begin perform public.ok_item_add('{"job":"emails","ref":"x1","title":"x"}'); raise exception 'took an unknown kind'; exception when others then if sqlerrm !~ 'bad-item' then raise; end if; end; end $$;
set local role authenticated;
select set_config('request.jwt.claims', '{"email":"mgr@test.local"}', true);
do $$ declare rid bigint; i jsonb; begin
  select (x ->> 'id')::bigint into rid from jsonb_array_elements(public.ok_list() -> 'items') x where x ->> 'job' = 'replies';
  i := public.ok_decide(rid, true, '{"text":"Hi"}', '{"opened":true}');
  if i ->> 'status' <> 'ok' then raise exception 'reply ok: %', i; end if;
  if public.ok_undo(rid) ->> 'status' <> 'waiting' then raise exception 'reply undo'; end if;
  begin perform public.ok_job_ads(); raise exception 'a person ran the ad check'; exception when insufficient_privilege then null; end;
end $$;
-- a smaller plan wins over a bigger owner cap: the meter's "left" uses the lower of the two
reset role;
update public.ok_settings set plan_usd = 3, cap_usd = 25 where id = 1;
do $$ begin
  if (public.ok_budget() ->> 'cap')::numeric <> 3 or (public.ok_budget() ->> 'left')::numeric > 3 then raise exception 'plan not applied: %', public.ok_budget(); end if;
end $$;
select 'okay-test passed' as result;
rollback;
