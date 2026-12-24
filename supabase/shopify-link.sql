-- Shopify for stores that install the public app (docs/SHOPIFY-HUB.md). Runs in every store's own database.
-- Run after booklookup.sql and ai-connect.sql: Supabase > SQL Editor > New query > paste > Run. Running it again is safe.
--
-- 1. The public app's access lasts one hour and is renewed by shopify-hub, which alone holds the app's secret. These
--    columns keep what a renewal needs. A store connected through its own private app has them empty and works as before.
-- 2. Shopify's privacy requests: when a customer asks a shop what it holds on them, or asks to be deleted, and when a
--    shop removes the app, Shopify tells shopify-hub, which passes it here (functions/shopify-link).
--      privacy_requests          : what was asked, by when, and what was done. The owner reads it.
--      shopify_customer_held()   : everything from Shopify about one customer.
--      shopify_forget_customer() : deletes it, and takes the name off their sales. The sales themselves stay.
--      shopify_forget_shop()     : deletes everything that came from Shopify, after the app was removed.

begin;

alter table public.shopify_conn add column if not exists refresh_token text;
alter table public.shopify_conn add column if not exists token_expires_at timestamptz;
alter table public.shopify_conn add column if not exists refresh_expires_at timestamptz;
alter table public.shopify_conn add column if not exists refreshing_at timestamptz;
alter table public.shopify_conn add column if not exists uninstalled_at timestamptz;

create table if not exists public.privacy_requests (
  id      text primary key check (length(id) <= 100),  -- Shopify's id for the message, so a repeat is not done twice
  kind    text not null check (kind in ('data','erase','shop')),
  who     text,                                        -- data: the customer to answer; emptied when done
  held    jsonb,                                       -- data: what the store holds; emptied when done
  note    text,
  got_at  timestamptz not null default now(),
  due_at  timestamptz not null default now() + interval '30 days',
  done_at timestamptz,
  done_by text
);
alter table public.privacy_requests enable row level security;
revoke all on public.privacy_requests from public, anon, authenticated;
grant select on public.privacy_requests to authenticated;
drop policy if exists "owner reads privacy requests" on public.privacy_requests;
create policy "owner reads privacy requests" on public.privacy_requests for select to authenticated using (public.my_role() = 'owner');

create or replace function public.privacy_done(p_id text) returns void language plpgsql security definer set search_path = public as $$
begin
  if public.my_role() is distinct from 'owner' then raise exception 'owner-only'; end if;
  update public.privacy_requests set done_at = now(), done_by = lower(coalesce(auth.jwt() ->> 'email', '')), who = null, held = null
   where id = p_id and done_at is null;
end $$;
revoke all on function public.privacy_done(text) from public, anon;
grant execute on function public.privacy_done(text) to authenticated;

-- One customer, by any of: Shopify's id, email, phone (last 10 digits), order ids.
create or replace function public.shopify_customer_held(p_id bigint, p_email text, p_phone text, p_orders bigint[]) returns jsonb
language sql stable security definer set search_path = public as $$
  with k as (select lower(nullif(trim(p_email), '')) as em, right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10) as ph),
  o as (select x.* from public.shopify_orders x where x.customer_id = p_id or x.order_id = any(coalesce(p_orders, '{}')))
  select jsonb_build_object(
    'customer', (select jsonb_agg(to_jsonb(c)) from public.shopify_customers c, k where c.id = p_id or lower(c.email) = k.em
                   or (length(k.ph) = 10 and right(regexp_replace(coalesce(c.phone, ''), '\D', '', 'g'), 10) = k.ph)),
    'orders', (select jsonb_agg(jsonb_build_object('order', o.name, 'at', o.at, 'name', o.customer, 'total', o.total, 'location', o.location,
                   'items', (select jsonb_agg(jsonb_build_object('title', l.title, 'qty', l.qty, 'paid', l.net)) from public.shopify_order_lines l where l.order_id = o.order_id))) from o),
    'rewards', (select jsonb_agg(jsonb_build_object('email', m.email, 'name', m.name, 'phone', m.phone, 'birthday', m.birthday, 'member_no', m.member_no, 'joined', m.joined_at))
                  from public.rewards_members m, k where m.shopify_customer_id = p_id or m.email = k.em or (length(k.ph) = 10 and right(m.phone, 10) = k.ph))) $$;

create or replace function public.shopify_forget_customer(p_id bigint, p_email text, p_phone text, p_orders bigint[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare em text := lower(nullif(trim(p_email), '')); ph text := right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10); c int; o int; r int;
begin
  if length(ph) <> 10 then ph := null; end if;
  delete from public.shopify_customers where id = p_id or lower(email) = em or right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 10) = ph;
  get diagnostics c = row_count;
  update public.shopify_orders set customer = null, customer_id = null where customer_id = p_id or order_id = any(coalesce(p_orders, '{}'));
  get diagnostics o = row_count;
  delete from public.rewards_pending where customer_id = p_id or email = em or right(phone, 10) = ph or order_id = any(coalesce(p_orders, '{}'));
  update public.pay_links set note = null, url = null where order_name in (select name from public.shopify_orders where order_id = any(coalesce(p_orders, '{}')));
  update public.ai_drafts set cust_name = null, cust_contact = null, note_text = case when note_text is not null then 'Removed at the customer''s request' end
   where lower(trim(cust_contact)) = em or right(regexp_replace(coalesce(cust_contact, ''), '\D', '', 'g'), 10) = ph;
  -- a rewards account is the customer's own sign-in with the store, so the owner decides; it only stops pointing at Shopify
  select count(*) into r from public.rewards_members where shopify_customer_id = p_id or email = em or right(phone, 10) = ph;
  update public.rewards_members set shopify_customer_id = null where shopify_customer_id = p_id;
  return jsonb_build_object('customers', c, 'orders', o, 'rewards', r);
end $$;

create or replace function public.shopify_forget_shop() returns void language plpgsql security definer set search_path = public as $$
begin
  delete from public.shopify_variants where true;
  delete from public.shopify_costs where true;
  delete from public.shopify_order_lines where true;
  delete from public.shopify_orders where true;
  delete from public.shopify_customers where true;
  delete from public.shopify_changes where true;
  delete from public.shopify_capital_txns where true;
  delete from public.shopify_sync_log where true;
  delete from public.online_changes where true;
  delete from public.product_fixes where true;
  delete from public.rewards_pending where true;
  delete from public.pay_links where true;
  update public.rewards_members set shopify_customer_id = null where shopify_customer_id is not null;
  update public.shopify_conn set shop = null, access_token = null, refresh_token = null, scope = null, installed_at = null, installed_by = null,
    oauth_state = null, state_at = null, bulk_id = null, bulk_started = null, full_at = null, orders_at = null, checkout_from = null,
    customers_at = null, capital_at = null, online_pub_id = null, token_expires_at = null, refresh_expires_at = null, refreshing_at = null, uninstalled_at = null
   where id = 1;
end $$;

revoke all on function public.shopify_customer_held(bigint, text, text, bigint[]), public.shopify_forget_customer(bigint, text, text, bigint[]),
  public.shopify_forget_shop() from public, anon, authenticated;
grant execute on function public.shopify_customer_held(bigint, text, text, bigint[]), public.shopify_forget_customer(bigint, text, text, bigint[]),
  public.shopify_forget_shop() to service_role;

commit;
