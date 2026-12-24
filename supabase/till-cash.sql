-- Cash drawer: the cash Shopify POS took in during one person's shift, so the count-out box fills itself (Dec 9 2026).
-- Christian asked "How does the app do this? Is it synced with Shopify?" about "The app does the math".
-- Staff can't read shopify_orders (manager and owner only), so this hands back only one total for a time window:
-- cash taken minus change given and cash refunds on POS orders in that window. No orders, names or items.
begin;
create or replace function public.till_cash(p_from timestamptz, p_to timestamptz default now())
returns json language sql stable security definer set search_path = public as $$
  select case when public.my_role() is null then null else json_build_object(
    'cash', coalesce(sum((p->>'amount')::numeric), 0),
    'orders', count(distinct o.order_id),
    'synced_to', (select max(at) from public.shopify_orders))
  end
  from public.shopify_orders o, jsonb_array_elements(o.payments) p
  where o.at >= p_from and o.at <= coalesce(p_to, now()) and not o.cancelled
    and coalesce(o.source, '') = 'pos' and p->>'method' = 'Cash'
    and p_to - p_from <= interval '2 days';
$$;
revoke all on function public.till_cash(timestamptz, timestamptz) from public, anon;
grant execute on function public.till_cash(timestamptz, timestamptz) to authenticated;
commit;
