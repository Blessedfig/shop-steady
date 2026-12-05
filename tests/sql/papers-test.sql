-- Checks papers.sql on the throwaway test database (run by tests/sql-apply.sh): business papers are owner only,
-- in the table and in the private storage bucket.
\set ON_ERROR_STOP 1
begin;
insert into public.desk_members (email, role) values ('owner@test.local','owner'), ('mgr@test.local','manager') on conflict (email) do update set role = excluded.role;
-- Supabase grants these on storage.objects; the test stub does not.
grant select, insert, update, delete on storage.objects to authenticated;
set local role authenticated;
select set_config('request.jwt.claims', '{"email":"owner@test.local","sub":"00000000-0000-0000-0000-000000000009"}', true);
insert into public.business_papers (paper, vendor, status, path, file_name) values ('s211','Lunar','file','papers/s211/1-s211.pdf','s211.pdf');
insert into storage.objects (bucket_id, name) values ('business-papers','papers/s211/1-s211.pdf');
do $$ begin
  if (select count(*) from public.business_papers) <> 1 then raise exception 'owner should see the paper'; end if;
  if (select count(*) from storage.objects where bucket_id = 'business-papers') <> 1 then raise exception 'owner should see the file'; end if;
end $$;
select set_config('request.jwt.claims', '{"email":"mgr@test.local","sub":"00000000-0000-0000-0000-000000000008"}', true);
do $$ declare n int; begin
  if (select count(*) from public.business_papers) <> 0 then raise exception 'manager read business papers'; end if;
  if (select count(*) from storage.objects where bucket_id = 'business-papers') <> 0 then raise exception 'manager listed paper files'; end if;
  begin insert into public.business_papers (paper, status) values ('ein','paper'); raise exception 'manager added a paper';
  exception when insufficient_privilege then null; end;
  begin insert into storage.objects (bucket_id, name) values ('business-papers','papers/ein/x.pdf'); raise exception 'manager uploaded a paper file';
  exception when insufficient_privilege then null; end;
end $$;
rollback;
\echo Papers check passed: only the owner can read, add or open business papers.
