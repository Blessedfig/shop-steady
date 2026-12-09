-- Your book mix (Dec 6 2026): what is on the shelf right now, with what the app needs to sort it by category, book age
-- and viewpoint. Read by the "Your book mix" screen (app/bookmix.js) for its "On the shelf" column.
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

commit;
