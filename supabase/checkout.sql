-- Checkout: every Shopify POS (and online) sale as a receipt, for the Checkout screen in Downtown Stube.
-- Run after shopify.sql: Supabase > SQL Editor > New query > paste > Run. Running it again is safe.
--
--   shopify_orders : one row per order: when, where (POS location), customer (when the app may read customers),
--                    items, sales after discounts, discounts, tax, tips, total, refunds, and how it was paid
--                    (cash, card, gift card, ...) net of change given and refunds. Store manager and owner only.
--   The line items stay in shopify_order_lines (shopify.sql), joined by order_id.
-- Payments stay in Shopify. This is a read-only copy; nothing here charges a card or changes an order.
-- The first sync after this runs goes back 59 days (Shopify's limit) to fill in receipts, a few hundred orders a run.
-- It also moves the Shopify timer from every 15 to every 5 minutes, so the screen is never far behind.

create table if not exists public.shopify_orders (
  order_id   bigint primary key,
  name       text,                         -- #1234
  day        date not null,                -- the store's local day
  at         timestamptz not null,
  updated_at timestamptz,
  source     text,                         -- pos, web, shopify_draft_order, ...
  location   text,                         -- the POS location
  customer   text,
  items      int not null default 0,
  sales      numeric not null default 0,   -- after discounts, before tax and tips (current, after returns)
  discounts  numeric not null default 0,
  tax        numeric not null default 0,
  tips       numeric not null default 0,
  shipping   numeric not null default 0,
  total      numeric not null default 0,   -- what the customer paid in the end
  refunded   numeric not null default 0,
  status     text,                         -- PAID, REFUNDED, PARTIALLY_REFUNDED, PENDING, ...
  cancelled  boolean not null default false,
  payments   jsonb not null default '[]',  -- [{"method":"Cash","amount":12.50}, ...] after change and refunds
  codes      text[] not null default '{}'  -- discount codes used
);
create index if not exists shopify_orders_day on public.shopify_orders (day);
create index if not exists shopify_orders_at on public.shopify_orders (at desc);

alter table public.shopify_orders enable row level security;
revoke all on public.shopify_orders from anon;
revoke insert, update, delete on public.shopify_orders from authenticated;
grant select on public.shopify_orders to authenticated;
drop policy if exists "managers read orders" on public.shopify_orders;
create policy "managers read orders" on public.shopify_orders for select to authenticated using (public.role_rank(public.my_role()) >= 3);

-- null = receipts not filled in yet: the next sync goes back 59 days once, then sets this.
alter table public.shopify_conn add column if not exists checkout_from timestamptz;

-- Every 5 minutes (was 15). Products still refresh hourly; only sales are checked this often.
select cron.unschedule(jobid) from cron.job where jobname = 'shopify-sync';
select cron.schedule('shopify-sync', '*/5 * * * *', 'select public.shopify_tick()');
