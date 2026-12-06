-- Your book mix (Dec 6 2026): what is on the shelf right now, with what the app needs to sort it by category, book age
-- and viewpoint, and new editions for the reorder and reinvest list. Read by the "Your book mix" screen (app/bookmix.js) for its "On the shelf" column.
-- Managers and the owner only (staff see no stock lists here). Read-only: changes nothing. Running it again is safe.
-- The store's aim (percent by category, age, viewpoint) and its book tags are typed fields in the synced 'bookmix' area
-- (app_docs, supabase/sync.sql), worked out by code; no table is needed for them.
begin;

create or replace function public.book_mix_stock() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if public.role_rank(public.my_role()) < 3 then raise exception 'manager-only'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('k', s.k, 'title', s.title, 'ptype', s.ptype, 'qty', s.qty,
             'pub', c.pub_date, 'subjects', c.subjects, 'series', c.series, 'cls', c.product_class))
    from (
      select public.shopify_item_key(sv.barcode, sv.sku) as k, max(sv.product_title) as title, max(sv.product_type) as ptype,
             sum(greatest(coalesce(sv.on_hand, 0), 0))::int as qty
      from public.shopify_variants sv
      where coalesce(sv.status, 'ACTIVE') = 'ACTIVE'
      group by 1
    ) s
    left join public.catalog_titles c on c.item_key = s.k
    where s.k is not null and s.qty > 0), '[]'::jsonb);
end $$;
revoke all on function public.book_mix_stock() from public, anon;
grant execute on function public.book_mix_stock() to authenticated;

-- Reorder and reinvest (Dec 6 2026): new and coming editions from the vendors' title lists (catalog_titles, filled by
-- publisher feeds and catalog imports) in a date window, with the best cost an active vendor offers and what is on hand.
-- The app keeps only those in series the store already carries. Managers and the owner only. Read-only.
create or replace function public.series_releases(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if public.role_rank(public.my_role()) < 3 then raise exception 'manager-only'; end if;
  if p_from is null or p_to is null or p_from > p_to or p_to - p_from > 400 then raise exception 'pick up to 400 days'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('k', c.item_key, 'title', c.title, 'series', c.series, 'publisher', coalesce(c.imprint, c.publisher),
             'pub', c.pub_date, 'list', c.list_price, 'cls', c.product_class, 'cost', best.cost, 'vendor', best.vendor,
             'have', coalesce(st.qty, 0)) order by c.pub_date, c.title)
    from public.catalog_titles c
    left join lateral (
      select oc.cost, v.name as vendor from public.vendor_offers o join public.vendors v on v.id = o.vendor_id
      cross join lateral (select public.offer_cost(o, c, v, 1) as cost) oc
      where o.item_key = c.item_key and v.status = 'Active' and oc.cost is not null
      order by oc.cost limit 1) best on true
    left join lateral (
      select sum(greatest(coalesce(sv.on_hand, 0), 0))::int as qty from public.shopify_variants sv
      where public.shopify_item_key(sv.barcode, sv.sku) = c.item_key) st on true
    where c.pub_date between p_from and p_to and c.item_key ~ '^97[89]'
    limit 5000), '[]'::jsonb);
end $$;
revoke all on function public.series_releases(date, date) from public, anon;
grant execute on function public.series_releases(date, date) to authenticated;

commit;
