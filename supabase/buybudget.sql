-- Buying budget (Dec 10 2026): what sold at the register in the last N days, per item, with its cost and what is left,
-- so the app can hand back a reorder list from what got scanned out and work out the month's buying money.
-- Christian: "give me back a reorder list based on what gets scanned out or a budget for rebuying".
-- Manager and owner only (sales and costs are private); everyone else gets no rows. Running it again is safe.
begin;
create or replace function public.buying_sold(p_days int default 30)
returns table (variant_id bigint, title text, barcode text, sku text, vendor text, product_type text,
               qty bigint, net numeric, available int, cost numeric, price numeric, last_sold date)
language sql stable security definer set search_path = public as $$
  select l.variant_id, max(coalesce(nullif(v.product_title, ''), l.title)) as title, max(v.barcode), max(v.sku), max(v.vendor),
         max(v.product_type), sum(l.qty)::bigint, round(sum(l.net), 2), max(v.available), max(c.cost), max(v.price), max(l.day)
  from public.shopify_order_lines l
  left join public.shopify_variants v on v.variant_id = l.variant_id
  left join public.shopify_costs c on c.inventory_item_id = v.inventory_item_id
  where public.role_rank(public.my_role()) >= 3
    and l.day >= current_date - least(greatest(coalesce(p_days, 30), 1), 120)
    and not l.cancelled and l.variant_id is not null and l.qty > 0
  group by l.variant_id
$$;
revoke all on function public.buying_sold(int) from public, anon;
grant execute on function public.buying_sold(int) to authenticated;
commit;
