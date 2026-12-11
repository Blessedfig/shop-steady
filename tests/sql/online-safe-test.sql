-- Checks online-safe.sql (run by tests/sql-apply.sh): the count-age rule, the Online shelf tag, the pull list and
-- who may mark pulls.
\set ON_ERROR_STOP 1
begin;
insert into public.desk_members (email, role) values ('owner@test.local','owner'), ('desk@test.local','staff')
  on conflict (email) do update set role = excluded.role;
-- four books: plenty and counted, plenty never counted, one copy on the Online shelf counted, one copy untagged
insert into public.shopify_variants (variant_id, product_id, product_title, barcode, product_type, status, price, tracked, available, tags, has_photo, online) values
  (901, 9001, 'Counted book', '9780000000011', 'Book', 'ACTIVE', 15, true, 3, '', true, true),
  (902, 9002, 'Never counted', '9780000000028', 'Book', 'ACTIVE', 15, true, 4, '', true, true),
  (903, 9003, 'Rare single', '9780000000035', 'Book', 'ACTIVE', 40, true, 1, 'online-shelf', true, false),
  (904, 9004, 'Last copy', '9780000000042', 'Book', 'ACTIVE', 15, true, 1, '', true, true);
insert into public.stock_counts (key, item_key, counted, variant_id, ok, at) values
  ('shelf:t:901', '9780000000011', 3, 901, true, now() - interval '5 days'),
  ('shelf:t:903', '9780000000035', 1, 903, true, now() - interval '5 days');
insert into public.shopify_order_lines (line_id, order_id, order_name, day, at, variant_id, title, qty, source) values
  (7001, 70, '#7001', current_date, now(), 901, 'Counted book', 1, 'web'),
  (7002, 71, '#7002', current_date, now(), 902, 'Never counted', 1, 'pos');
do $$ declare r record; begin
  -- count rule off: never-counted passes, single passes, last copy fails
  for r in select * from public.online_plan_rows() where product_id in (9001,9002,9003,9004) loop
    if r.product_id in (9001,9002,9003) and not r.want then raise exception 'should pass with the count rule off: % (%)', r.title, r.reason; end if;
    if r.product_id = 9004 and r.want then raise exception 'last copy without the tag should stay off'; end if;
  end loop;
  update public.online_rules set count_days = 60 where id = 1;
  for r in select * from public.online_plan_rows() where product_id in (9001,9002,9003) loop
    if r.product_id = 9002 and (r.want or r.reason !~ 'Not counted') then raise exception 'never-counted book should hide: %', r.reason; end if;
    if r.product_id in (9001,9003) and not r.want then raise exception 'counted book should pass: % (%)', r.title, r.reason; end if;
  end loop;
end $$;
set local role authenticated;
select set_config('request.jwt.claims', '{"email":"desk@test.local","sub":"00000000-0000-0000-0000-000000000005"}', true);
do $$ declare l jsonb; begin
  l := public.online_pull_list();
  if jsonb_array_length(l->'orders') <> 1 or (l->'orders'->0->>'line_id')::bigint <> 7001 then raise exception 'pull list should hold only the web line: %', l->'orders'; end if;
  perform public.online_pull_mark('{"line_id":7001,"order_name":"#7001","product_id":9001,"variant_id":901,"title":"Counted book","found":false,"note":"not on shelf"}');
  perform public.online_pull_mark('{"line_id":7001,"order_name":"#7001","product_id":9001,"variant_id":901,"title":"Counted book","found":false}');
  l := public.online_pull_list();
  if jsonb_array_length(l->'orders') <> 0 then raise exception 'marked line should leave the list'; end if;
  if public.online_miss_rate() is not null then raise exception 'staff should not see the miss rate'; end if;
  begin perform public.online_save_safety('{"count_days":10}'); raise exception 'staff changed the rules'; exception when others then if sqlerrm !~ 'owner-only' then raise; end if; end;
end $$;
select set_config('request.jwt.claims', '{"email":"owner@test.local","sub":"00000000-0000-0000-0000-000000000002"}', true);
do $$ declare m jsonb; begin
  m := public.online_miss_rate();
  if (m->>'misses')::int <> 1 or (m->>'pulled')::int <> 1 then raise exception 'miss rate wrong: %', m; end if;
  perform public.online_save_safety('{"count_days":30,"single_tag":"online-shelf"}');
end $$;
rollback;
\echo Online-safe check passed: count-age rule, Online shelf tag, pull list, miss rate, owner-only rules.
