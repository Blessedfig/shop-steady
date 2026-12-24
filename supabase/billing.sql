-- Stores that use the app and whether they've paid. Run ONCE, only in the project that takes the payments (today the
-- home store's): Supabase > SQL Editor > paste > Run. Running it again is safe. It is not part of go-live-everything.sql,
-- because the other stores' databases don't need it. How it fits together: docs/BILLING.md.
--
-- One row per store code, made the first time that store's owner opens the app; that is when the free trial starts.
-- Stripe holds the owner's email, the card and the receipts. None of that is kept here.
-- Only the "billing" function can read or change this table. Nobody can reach it from the web, signed in or not.
begin;
create table if not exists public.store_billing (
  code         text primary key check (code ~ '^[a-z0-9][a-z0-9-]{2,23}$' and code <> 'home'),
  billed_by    text not null default 'stripe' check (billed_by in ('stripe', 'shopify', 'free')), -- who charges this store
  trial_ends   timestamptz not null default now() + interval '14 days',
  customer     text unique,         -- Stripe's id for the store (cus_...)
  subscription text,                -- and for its plan (sub_...)
  status       text,                -- Stripe's word for the subscription: active, trialing, past_due, unpaid, canceled (Shopify: active or canceled)
  renews_at    timestamptz,         -- the next charge
  cancel_at    timestamptz,         -- the owner canceled; the app stays open until then
  ended_at     timestamptz,
  unpaid_since timestamptz,         -- the first failed payment that is still open
  created_at   timestamptz not null default now(),
  synced_at    timestamptz,         -- last time this was read from Stripe or Shopify
  shop         text,                -- only for a store Shopify bills: its shop address and Shopify's id for it,
  shop_id      text                 -- as our shopify-hub told us, never as the store did
);
alter table public.store_billing enable row level security;
revoke all on public.store_billing from public, anon, authenticated;
grant select, insert, update on public.store_billing to service_role;
commit;
