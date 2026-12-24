-- Photos taken in the app (receipts on Tax records, damaged-shipment photos, checklist proof, imported paper scans)
-- also kept in the shared database, so they are not only on the phone that took them (Dec 8 2026).
-- Before this file they lived only in that device's browser storage: a lost phone, a cleared browser or a new tablet
-- meant the photo was gone. The app keeps its own copy too and sends any photo still waiting when it is back online.
-- Who can do what:
--   anyone on the team adds the photos they take (staff photograph damage and checklist proof);
--   a store manager or the owner sees every photo; others see the ones they took;
--   only the owner removes one, and safekeep.sql's change log notes it.
-- Running it again is safe.
create table if not exists public.app_photos (
  id         text primary key check (length(id) between 1 and 80),
  data       text not null check (data like 'data:image/%' and length(data) < 3000000),
  taken_by   text not null default lower(coalesce(auth.jwt() ->> 'email', '')),
  created_at timestamptz not null default now()
);
alter table public.app_photos enable row level security;
revoke all on public.app_photos from anon;
grant select, insert, delete on public.app_photos to authenticated;

drop policy if exists "team adds photos" on public.app_photos;
create policy "team adds photos" on public.app_photos for insert to authenticated
  with check (public.is_desk_member() and taken_by = lower(coalesce(auth.jwt() ->> 'email', '')));
drop policy if exists "managers see all photos, others their own" on public.app_photos;
create policy "managers see all photos, others their own" on public.app_photos for select to authenticated
  using (public.is_desk_member() and (public.role_rank(public.my_role()) >= 3 or taken_by = lower(coalesce(auth.jwt() ->> 'email', ''))));
drop policy if exists "owner removes photos" on public.app_photos;
create policy "owner removes photos" on public.app_photos for delete to authenticated
  using (public.is_desk_member() and public.my_role() = 'owner');

-- Two owner screens whose answers used to stay on one device now go to the shared copy, readable by a store
-- manager and the owner only: 'compare' (your own numbers on How you compare) and 'checkup' (What am I missing?).
-- This is the full list of manager-and-owner areas (the one in customers.sql plus these two); a later file that
-- redefines private_doc must keep them.
create or replace function public.private_doc(k text) returns boolean language sql immutable as $$
  select k in ('pay','trips','writeoffs','costs','safe','staffnotes','hr','decisions','payroll','opps','handmoney','exp','cashflow','custmem','compare','checkup','stays','household','bizplan','building','loanready') $$;
grant execute on function public.private_doc(text) to authenticated;

-- Area names may have capitals now (guideDone, guideReports); the old check (lowercase only) turned them away.
alter table public.app_docs drop constraint if exists app_docs_key_check;
alter table public.app_docs add constraint app_docs_key_check check (key ~ '^[A-Za-z]{2,24}$');

select count(*) as photos_saved from public.app_photos;
