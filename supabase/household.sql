-- Household money (#/household) for Downtown Stube (Supabase project "shop-steady").
-- Supabase > SQL Editor > New query > paste > Run. Running it again is safe. Already in go-live-everything.sql.
--
--   household : the owner's own money: bare-minimum costs, income, a partner's side, life events.
--               OWNER ONLY: store managers and staff can never read or save it.
--   bizplan, building, loanready : the Business plan, Your building and Get loan-ready answers (Dec 20, round 54:
--               owners lost them on a new device). OWNER ONLY, like household.
--   compare, checkup : back in the list (rentals.sql had dropped them, so they never left the device).
-- The app only shares these areas once this file has run (it asks the database first); until then it stays on the
-- owner's device. The read policy and save_doc already check these two lists, so nothing else changes.

create or replace function public.private_doc(k text) returns boolean language sql immutable as $$
  select k in ('pay','trips','writeoffs','costs','safe','staffnotes','hr','decisions','payroll','opps','handmoney','exp','cashflow','custmem','compare','checkup','stays','household','bizplan','building','loanready') $$;
grant execute on function public.private_doc(text) to authenticated;

create or replace function public.owner_doc(k text) returns boolean language sql immutable as $$
  select k in ('payroll','duties','household','bizplan','building','loanready') $$;
grant execute on function public.owner_doc(text) to authenticated;

select public.owner_doc('household') as household_owner_only;
