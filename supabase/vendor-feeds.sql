-- vendor-feeds.sql
-- Feed inbox: vendor files that arrive on their own (Penguin Random House's daily ONIX title file and in-stock file).
-- Run after catalog.sql (it is also inside go-live.sql). Supabase > SQL Editor > New query > paste > Run. Running it again is safe.
--
-- How it works
--   A private storage bucket 'vendor-feeds', one folder per vendor (prh/, faire/ ...). The vendor delivers into it through
--   Supabase Storage's S3 connection, with an access key the owner creates (Project Settings > Storage > S3 connection).
--   No vendor password is stored anywhere. When a manager or the owner opens the app, new files load into Title search
--   (app/catalog.js, "Feed inbox"), and each file is remembered by its path so it loads once.
--   Free Supabase projects cap one upload at 50 MB; ask the vendor for daily changes (a "delta" feed) rather than the full list.

insert into storage.buckets (id, name, public)
values ('vendor-feeds', 'vendor-feeds', false)
on conflict (id) do nothing;

drop policy if exists "vendor feeds: managers read" on storage.objects;
create policy "vendor feeds: managers read" on storage.objects for select to authenticated
  using (bucket_id = 'vendor-feeds' and public.role_rank(public.my_role()) >= 3);
drop policy if exists "vendor feeds: managers add" on storage.objects;
create policy "vendor feeds: managers add" on storage.objects for insert to authenticated
  with check (bucket_id = 'vendor-feeds' and public.role_rank(public.my_role()) >= 3);

alter table public.catalog_imports add column if not exists feed_path text;
do $$ begin
  alter table public.catalog_imports add constraint catalog_imports_feed_path_len check (feed_path is null or length(feed_path) <= 300);
exception when duplicate_object then null; end $$;
create unique index if not exists catalog_imports_feed_path_key on public.catalog_imports (feed_path) where feed_path is not null;

-- After a feed file has loaded, remember its path so it is not loaded again.
create or replace function public.mark_feed_import(p_import uuid, p_path text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.role_rank(public.my_role()) < 3 then raise exception 'manager-only'; end if;
  update public.catalog_imports set feed_path = null where feed_path = left(p_path, 300) and id <> p_import;
  update public.catalog_imports set feed_path = left(p_path, 300) where id = p_import;
end $$;
revoke all on function public.mark_feed_import(uuid, text) from public, anon;
grant execute on function public.mark_feed_import(uuid, text) to authenticated;
