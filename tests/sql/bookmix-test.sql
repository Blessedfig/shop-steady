-- Checks bookmix.sql on the throwaway test database (run by tests/sql-apply.sh): a manager gets what is on the shelf
-- with the catalog's publication date; staff are turned away; nothing is changed.
\set ON_ERROR_STOP 1
begin;
insert into public.desk_members (email, role) values ('owner@test.local','owner'), ('mgr@test.local','manager'), ('desk@test.local','staff')
  on conflict (email) do update set role = excluded.role;
insert into public.shopify_variants (variant_id, product_title, barcode, product_type, status, on_hand) values
  (990001, 'Chainsaw Man, Vol. 1', '9781974709939', 'Manga', 'ACTIVE', 3),
  (990002, 'Sold-out book', '9780000000002', 'Fiction', 'ACTIVE', 0),
  (990003, 'Old archived book', '9780000000019', 'Fiction', 'ARCHIVED', 4);
insert into public.catalog_titles (item_key, title, pub_date) values ('9781974709939', 'Chainsaw Man, Vol. 1', '2020-10-06') on conflict (item_key) do update set pub_date = excluded.pub_date;
set local role authenticated;
select set_config('request.jwt.claims', '{"email":"mgr@test.local","sub":"00000000-0000-0000-0000-000000000003"}', true);
do $$ declare r jsonb := public.book_mix_stock(); begin
  if jsonb_array_length(r) <> 1 then raise exception 'only the active book with copies on hand: %', r; end if;
  if r->0->>'k' <> '9781974709939' or (r->0->>'qty')::int <> 3 or r->0->>'ptype' <> 'Manga' or r->0->>'pub' <> '2020-10-06' then raise exception 'wrong row: %', r; end if;
end $$;
select set_config('request.jwt.claims', '{"email":"desk@test.local","sub":"00000000-0000-0000-0000-000000000004"}', true);
do $$ begin
  begin perform public.book_mix_stock(); raise exception 'staff read the stock list'; exception when others then if sqlerrm !~ 'manager-only' then raise; end if; end;
end $$;
rollback;
select 'Book mix check passed: shelf list for managers only, archived and empty items left out.' as ok;
