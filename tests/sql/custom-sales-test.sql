-- Checks custom-sales.sql on the throwaway test database (run by tests/sql-apply.sh): staff see only the recent
-- hand-typed register sales, never product sales, online sales or old ones, and nobody signed out sees any.
\set ON_ERROR_STOP 1
begin;
insert into public.desk_members (email, role) values ('desk@test.local','staff'), ('mgr@test.local','manager') on conflict (email) do update set role = excluded.role;
delete from public.shopify_order_lines; delete from public.shopify_orders;
insert into public.shopify_orders (order_id, name, at, day, customer, total) values
  (71, '#71', now(), current_date, 'Robin Example', 21.10), (72, '#72', now(), current_date, null, 30);
insert into public.shopify_order_lines (line_id, order_id, order_name, day, at, variant_id, title, qty, net, source, cancelled) values
  (1, 71, '#71', current_date, now(), null, 'Custom sale', 1, 20, 'pos', false),
  (2, 72, '#72', current_date, now(), null, 'Custom sale', 1, 12, 'pos', false),
  (3, 72, '#72', current_date, now(), 5, 'On the shelf', 1, 18, 'pos', false),
  (4, 73, '#73', current_date, now(), null, 'Online', 1, 9, 'web', false),
  (5, 74, '#74', current_date, now(), null, 'Voided', 1, 9, 'pos', true),
  (6, 75, '#75', current_date - 40, now() - interval '40 days', null, 'Old', 1, 9, 'pos', false);
set local role authenticated;
select set_config('request.jwt.claims', '{"email":"desk@test.local"}', true);
do $$ declare n int; begin
  select count(*) into n from public.custom_sales(14);
  if n <> 2 then raise exception 'staff should see 2 hand-typed sales, got %', n; end if;
  if not (select only_custom and title = 'Custom sale' and net = 20 from public.custom_sales(14) where order_id = '71')
    then raise exception 'receipt 71 is wrong'; end if;
  if exists (select 1 from public.custom_sales(14) where customer is not null or total is not null) then raise exception 'staff see who bought it or the order total'; end if;
  if (select only_custom from public.custom_sales(14) where order_id = '72') then raise exception '72 also has a product on it'; end if;
  if exists (select 1 from public.shopify_order_lines) then raise exception 'staff can read the sales table'; end if;
end $$;
select set_config('request.jwt.claims', '{"email":"mgr@test.local"}', true);
do $$ begin
  if not (select customer = 'Robin Example' and total = 21.10 from public.custom_sales(14) where order_id = '71') then raise exception 'a manager should see the customer and the total'; end if;
end $$;
select set_config('request.jwt.claims', '{"email":"stranger@test.local"}', true);
do $$ begin
  if exists (select 1 from public.custom_sales(14)) then raise exception 'someone not on the staff list sees sales'; end if;
end $$;
reset role;
rollback;
\echo Custom sales check passed: staff see only recent hand-typed register sales, without names or totals; strangers see none.
