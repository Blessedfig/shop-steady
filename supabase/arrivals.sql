-- arrivals.sql
-- "Are my orders all in?": each vendor's claim window, so the app can say "claim by <date>" for anything short or damaged.
-- Run after catalog.sql (it is also inside go-live.sql). Supabase > SQL Editor > New query > paste > Run. Running it again is safe.
--   claim_days : days the vendor gives you to report short or damaged books (counted from claim_from).
--   claim_from : 'receipt' (the day the box arrived) or 'invoice' (the invoice date).
--   claim_how  : one or two lines on where and how to file, shown next to the date.
-- The ship notices themselves stay in the store's own app data ('arrivals'); they carry no prices.

alter table public.vendors add column if not exists claim_days int;
alter table public.vendors add column if not exists claim_from text not null default 'receipt';
alter table public.vendors add column if not exists claim_how text;
do $$ begin
  alter table public.vendors add constraint vendors_claim_days_ck check (claim_days is null or claim_days between 1 and 365);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.vendors add constraint vendors_claim_from_ck check (claim_from in ('receipt','invoice'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.vendors add constraint vendors_claim_how_ck check (claim_how is null or length(claim_how) <= 400);
exception when duplicate_object then null; end $$;

-- Penguin Random House: their order confirmations say 30 days after the books arrive, but older terms said 10.
-- Remind at 10 to be safe; the note keeps the 30 in view. Only fills it in if nobody has set it yet.
update public.vendors
   set claim_days = 10,
       claim_how = 'Report within 10 days to be safe (PRH confirmations say 30 days after the books arrive). In PRH Self-Service open the invoice and click Place Claim at the top; tick Replacement on each line you want resent, no tick means a refund. Help: https://selfservice-help.penguinrandomhouse.biz/invoices-credits-and-claims/'
 where name ilike '%penguin%' and claim_days is null;

-- Staff screens read vendors through vendor_directory; add the claim window (not secret, so everyone signed in sees it).
drop view if exists public.vendor_directory;
create view public.vendor_directory as
  select id, name, kind, status, covers, how_to_order, website, stock_check_url, contact, email, phone,
         min_order, lead_days, notes,
         case when public.role_rank(public.my_role()) >= 3 then terms end as terms,
         case when public.role_rank(public.my_role()) >= 3 then default_discount end as default_discount,
         returnable, free_freight_over, updated_at, order_method, order_url,
         claim_days, claim_from, claim_how
  from public.vendors where public.is_desk_member();
-- Read only. Supabase gives new views every right, and a write to this view would land in vendors as its owner.
revoke all on public.vendor_directory from anon, authenticated;
grant select on public.vendor_directory to authenticated;
