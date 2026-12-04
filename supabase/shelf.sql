-- shelf.sql
-- Shelf count (app/shelf.js): counts read from shelf photos, set in Shopify only after a manager or the owner confirms.
-- Run after order-watch.sql (it is also inside go-live.sql). Supabase > SQL Editor > New query > paste > Run.
-- Running it again is safe. Also run secure.sql again once, so the shelf reader gets its own daily limit (250 photos).
--
-- How it works
--   1. A photo of one shelf goes to the doc-import Edge Function (mode "shelf"). The AI only lists the spines it can
--      read and the ones it can't. Nothing is saved on the server and the photo is not kept.
--   2. The app matches the spines to Shopify titles and shows count differences, gaps, books out of place and the
--      spines to scan by hand. A person fixes anything wrong.
--   3. "Set these counts in Shopify" (shopify-sync action "count", manager or owner) sets each ticked title's on-hand
--      count to what was counted. Each title is logged here once per count, so pressing twice never changes it twice,
--      and a title that sold since the photo is skipped and flagged for a recount.

create table if not exists public.stock_counts (
  key         text primary key check (length(key) <= 200),         -- 'shelf:<count id>:<ISBN or SKU>'
  item_key    text not null check (length(item_key) <= 80),
  section     text check (length(section) <= 80),
  counted     int not null check (counted between 0 and 9999),
  before_qty  int,                                                  -- Shopify on hand just before the change
  variant_id  bigint,
  ok          boolean not null default false,
  note        text check (length(note) <= 300),
  by_email    text default lower(auth.jwt() ->> 'email'),
  at          timestamptz not null default now()
);
alter table public.stock_counts enable row level security;
revoke all on public.stock_counts from anon, authenticated;
grant select on public.stock_counts to authenticated;
drop policy if exists "managers read stock counts" on public.stock_counts;
create policy "managers read stock counts" on public.stock_counts for select to authenticated using (public.role_rank(public.my_role()) >= 3);
