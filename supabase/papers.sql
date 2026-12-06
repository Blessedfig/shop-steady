-- Business papers kit (OWNER ONLY). Run after go-live.sql (needs is_owner() from extension.sql). Running it again is safe.
--   business_papers        : one row per paper the owner keeps for vendor applications (EIN letter, seller's permit,
--                            signed S-211 per vendor, signature, storefront photos, lease page, articles, W-9, COI...).
--                            status 'file' = uploaded here, 'paper' = kept on paper in the store, 'skip' = not needed.
--   storage bucket business-papers : PRIVATE. Only the owner can list, add, open or remove files. The app opens a file
--                            with a 5-minute signed link, never a public address.
-- Never kept here: passwords, bank or card numbers (no voided checks or statements), Social Security numbers, photo IDs.
begin;

create table if not exists public.business_papers (
  id         uuid primary key default gen_random_uuid(),
  paper      text not null check (paper ~ '^[a-z0-9_]{1,30}$'),     -- papers-data.js id: ein, permit, s211, signature...
  vendor     text check (length(vendor) <= 80),                     -- for papers kept one per vendor (the S-211)
  status     text not null default 'file' check (status in ('file','paper','skip')),
  path       text check (path is null or (path ~ '^papers/[a-z0-9_]{1,30}/[A-Za-z0-9._-]{1,120}$')), -- object name in the bucket
  file_name  text check (length(file_name) <= 160),
  mime       text check (length(mime) <= 80),
  size       int check (size between 0 and 10485760),
  expires    date,                                                  -- permits, certificates, insurance
  note       text check (length(note) <= 300),
  added_at   timestamptz not null default now(),
  added_by   text not null default lower(coalesce(auth.jwt() ->> 'email',''))
);
comment on table public.business_papers is 'Papers for vendor applications. Owner only. Never bank/card numbers, SSNs or photo IDs.';
create index if not exists business_papers_paper on public.business_papers (paper);
alter table public.business_papers enable row level security;
revoke all on public.business_papers from anon;
grant select, insert, update, delete on public.business_papers to authenticated;
drop policy if exists "owner papers" on public.business_papers;
create policy "owner papers" on public.business_papers for all to authenticated using (public.is_owner()) with check (public.is_owner());

-- Private bucket: PDFs and pictures up to 10 MB.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('business-papers', 'business-papers', false, 10485760, array['application/pdf','image/jpeg','image/png','image/webp','image/heic'])
on conflict (id) do update set public = false;

drop policy if exists "business papers: owner reads" on storage.objects;
create policy "business papers: owner reads" on storage.objects for select to authenticated
  using (bucket_id = 'business-papers' and public.is_owner());
drop policy if exists "business papers: owner adds" on storage.objects;
create policy "business papers: owner adds" on storage.objects for insert to authenticated
  with check (bucket_id = 'business-papers' and public.is_owner());
drop policy if exists "business papers: owner replaces" on storage.objects;
create policy "business papers: owner replaces" on storage.objects for update to authenticated
  using (bucket_id = 'business-papers' and public.is_owner()) with check (bucket_id = 'business-papers' and public.is_owner());
drop policy if exists "business papers: owner removes" on storage.objects;
create policy "business papers: owner removes" on storage.objects for delete to authenticated
  using (bucket_id = 'business-papers' and public.is_owner());

commit;
