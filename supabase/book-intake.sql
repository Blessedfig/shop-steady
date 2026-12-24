-- Old and rare books (Book Intake, app/intake.js). Run after go-live.sql (needs is_desk_member(), is_owner(), my_role()).
-- Running it again is safe.
--   storage bucket book-intake : PRIVATE.
--     photos/<book id>/<slot>-<time>.jpg  the photos staff take of a book (cover, spine, title page, copyright page,
--                                         signature...). Anyone on the team can add and look at them; only the person who
--                                         added one, a manager or the owner can remove it. The app opens a photo with a
--                                         10-minute signed link, never a public address. Shopify gets its copy the same
--                                         way, through shopify-sync (action intake-draft), when the owner sends the book.
--     reference/book-reference.json       the store's knowledge database packed for the optional AI (tools/build-book-intake.py).
--                                         Owner only: it is the store's own research and stays out of the public repo.
--                                         The book-ai function reads it with the service key.
-- The book records themselves live in the app's shared data (app_docs area 'intake'), like the other screens.
begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('book-intake', 'book-intake', false, 8388608, array['image/jpeg','image/png','image/webp','application/json'])
on conflict (id) do update set public = false, file_size_limit = 8388608, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "book intake: team reads photos" on storage.objects;
create policy "book intake: team reads photos" on storage.objects for select to authenticated
  using (bucket_id = 'book-intake' and name like 'photos/%' and public.is_desk_member());
drop policy if exists "book intake: team adds photos" on storage.objects;
create policy "book intake: team adds photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'book-intake' and name ~ '^photos/[A-Za-z0-9_-]{1,40}/[A-Za-z0-9._-]{1,80}$' and public.is_desk_member());
drop policy if exists "book intake: remove own photos, managers any" on storage.objects;
create policy "book intake: remove own photos, managers any" on storage.objects for delete to authenticated
  using (bucket_id = 'book-intake' and name like 'photos/%' and (owner = auth.uid() or public.my_role() in ('manager','owner')));

drop policy if exists "book intake: owner reads reference" on storage.objects;
create policy "book intake: owner reads reference" on storage.objects for select to authenticated
  using (bucket_id = 'book-intake' and name like 'reference/%' and public.is_owner());
drop policy if exists "book intake: owner adds reference" on storage.objects;
create policy "book intake: owner adds reference" on storage.objects for insert to authenticated
  with check (bucket_id = 'book-intake' and name = 'reference/book-reference.json' and public.is_owner());
drop policy if exists "book intake: owner replaces reference" on storage.objects;
create policy "book intake: owner replaces reference" on storage.objects for update to authenticated
  using (bucket_id = 'book-intake' and name = 'reference/book-reference.json' and public.is_owner())
  with check (bucket_id = 'book-intake' and name = 'reference/book-reference.json' and public.is_owner());

commit;
