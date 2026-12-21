-- Customer memory (app/custmem.js), Dec 4 2026. Run after secure.sql: Supabase > SQL Editor > New query > paste > Run.
-- Running it again is safe.
--
-- 1. Customer memory is private. The app keeps each customer's notes, likes, notify-me list, "not paid yet" list and
--    groups in the shared area 'custmem'. Only a store manager or the owner can read or save it, so staff and shift lead
--    phones never receive it. (secure.sql has the same list; this file makes sure 'custmem' is on it.) The app shares
--    customer memory only after this has run; until then it stays on the device where it was typed.
-- 2. Shopify customers come into the app. With the read_customers permission (and Shopify's protected customer data
--    approval), each sync copies Shopify's customer list here: name, email, phone, tags, number of orders and total
--    spent. Shopify stays the home for contacts and purchase history; the app adds the counter memory on top.
--    Shopify's own customer note is NOT copied, and the app's private notes are never sent to Shopify.
-- 3. Each sale keeps its Shopify customer id, so "What they bought" finds the right person even with a common name.

begin;

create or replace function public.private_doc(k text) returns boolean language sql immutable as $$
  select k in ('pay','trips','writeoffs','costs','safe','staffnotes','hr','decisions','payroll','opps','handmoney','exp','cashflow','custmem','compare','checkup','stays','household','bizplan','building','loanready') $$;
grant execute on function public.private_doc(text) to authenticated;

create table if not exists public.shopify_customers (
  id          bigint primary key,          -- Shopify's customer id
  name        text,                        -- display name
  first_name  text,
  last_name   text,
  email       text,
  phone       text,
  tags        text[] not null default '{}',
  orders      int not null default 0,
  spent       numeric not null default 0,
  created_at  timestamptz,
  updated_at  timestamptz
);
create index if not exists shopify_customers_email on public.shopify_customers (lower(email));
alter table public.shopify_customers enable row level security;
revoke all on public.shopify_customers from anon;
revoke insert, update, delete on public.shopify_customers from authenticated;
grant select on public.shopify_customers to authenticated;
drop policy if exists "managers read customers" on public.shopify_customers;
create policy "managers read customers" on public.shopify_customers for select to authenticated using (public.role_rank(public.my_role()) >= 3);

alter table public.shopify_conn add column if not exists customers_at timestamptz;
alter table public.shopify_orders add column if not exists customer_id bigint;
create index if not exists shopify_orders_customer on public.shopify_orders (customer_id);

commit;
