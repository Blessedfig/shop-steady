-- Fast book lookup + customer pay links (Dec 11 2026). Christian: "This needs to be something we can offer easy and cheap"
-- and "can the app do it faster and specialized?"
--   book_lookup_cache: what the book-lookup function got back from Google Books / Open Library / ISBNdb for one search,
--     kept 3 days, so the same ask (or the same ISBN) answers instantly and the free daily limits last. Book facts only,
--     no customer data. Only the function (service role) reads or writes it.
--   pay_links: every Shopify checkout link made for a customer's special order (who made it, book, price, Shopify draft
--     number), so the owner can see them. Desk members read their store's list; only the function writes.
-- Running it again is safe.
begin;
create table if not exists public.book_lookup_cache (
  key text primary key,
  data jsonb not null,
  at timestamptz not null default now()
);
alter table public.book_lookup_cache enable row level security;
revoke all on public.book_lookup_cache from anon, authenticated;

create table if not exists public.pay_links (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  by_email text not null,
  title text not null,
  isbn text,
  price numeric(10,2) not null check (price > 0 and price < 1000),
  draft_name text,
  draft_id text,
  url text,
  note text,
  paid_at timestamptz,
  order_name text
);
alter table public.pay_links add column if not exists paid_at timestamptz;
alter table public.pay_links add column if not exists order_name text;
alter table public.pay_links enable row level security;
drop policy if exists pay_links_read on public.pay_links;
create policy pay_links_read on public.pay_links for select to authenticated using (public.is_desk_member());
revoke all on public.pay_links from anon, authenticated;
grant select on public.pay_links to authenticated;
commit;
