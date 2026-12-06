-- Receipt photos for Expenses (store managers and the owner). Run once in Supabase > SQL Editor, after sync.sql.
-- Safe to run again. A photo is shrunk on the phone to about 100 KB before it is saved here, one per expense.
-- Kept out of the shared 'exp' area so the expense list stays small and quick to sync.
create table if not exists public.receipts (
  exp_id     text primary key,
  site       text,
  image      text not null check (image like 'data:image/%' and length(image) < 600000),
  taken_by   text not null default lower(coalesce(auth.jwt() ->> 'email', '')),
  created_at timestamptz not null default now()
);
alter table public.receipts enable row level security;
revoke all on public.receipts from anon;
grant select, insert, update, delete on public.receipts to authenticated;
drop policy if exists "managers and owner read receipts" on public.receipts;
create policy "managers and owner read receipts" on public.receipts for select to authenticated
  using (public.is_desk_member() and public.role_rank(public.my_role()) >= 3);
drop policy if exists "managers and owner add receipts" on public.receipts;
create policy "managers and owner add receipts" on public.receipts for insert to authenticated
  with check (public.is_desk_member() and public.role_rank(public.my_role()) >= 3);
drop policy if exists "managers and owner replace receipts" on public.receipts;
create policy "managers and owner replace receipts" on public.receipts for update to authenticated
  using (public.is_desk_member() and public.role_rank(public.my_role()) >= 3)
  with check (public.is_desk_member() and public.role_rank(public.my_role()) >= 3);
drop policy if exists "owner removes receipts" on public.receipts;
create policy "owner removes receipts" on public.receipts for delete to authenticated
  using (public.is_desk_member() and public.my_role() = 'owner');

select count(*) as receipts_saved from public.receipts;
