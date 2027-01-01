-- "Was this an order?" (Dec 24 2026, app/sale-ask.js): register sales typed in by hand in the last days, so the app can
-- ask about the ones that match no customer order. Whoever rang it up is the one who remembers, so every signed-in
-- member may see these few lines, without the customer's name or the order's total; all other sales stay manager and
-- owner only.
-- No new timer and no call from the register: the lines come from the Shopify sync that already runs.
begin;
create or replace function public.custom_sales(p_days int default 14)
returns table (order_id text, receipt text, at timestamptz, day date, title text, net numeric, qty int, customer text,
  total numeric, only_custom boolean)
language sql stable security definer set search_path = public as $$
  select l.order_id::text, l.order_name, l.at, l.day, l.title, l.net, l.qty,
    -- who bought it and the whole order's total are for managers, like every other sale
    case when public.is_manager() then o.customer end, case when public.is_manager() then o.total end,
    not exists (select 1 from public.shopify_order_lines x where x.order_id = l.order_id and x.variant_id is not null and x.qty > 0)
  from public.shopify_order_lines l left join public.shopify_orders o on o.order_id = l.order_id
  where public.my_role() is not null
    and l.variant_id is null and not l.cancelled and l.qty > 0 and l.net > 0 and coalesce(l.source, '') = 'pos'
    and l.day >= current_date - least(greatest(coalesce(p_days, 14), 1), 31)
  order by l.at desc limit 500;
$$;
revoke all on function public.custom_sales(int) from public, anon;
grant execute on function public.custom_sales(int) to authenticated;
commit;
