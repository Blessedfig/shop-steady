-- Checks safekeep.sql on the throwaway test database (run by tests/sql-apply.sh): change log, delete and
-- empty-table guards, longer undo, owner-only reads.
\set ON_ERROR_STOP 1
begin;
insert into public.desk_members (email, role) values ('owner@test.local','owner'), ('mgr@test.local','manager'), ('staff@test.local','staff')
  on conflict (email) do update set role = excluded.role;
set local role authenticated;
-- the manager saves an area twice, the second time removing most of it
select set_config('request.jwt.claims', '{"email":"mgr@test.local","sub":"00000000-0000-0000-0000-000000000008","role":"authenticated"}', true);
select public.save_doc('training', jsonb_build_object('big', repeat('x', 9000)), coalesce((select version from public.app_docs where key = 'training'), 0));
select public.save_doc('training', '{"big":"gone"}'::jsonb, (select version from public.app_docs where key = 'training'));
do $$ begin
  -- nobody reads the log or the backup record from the table
  begin perform 1 from public.audit_log limit 1; raise exception 'manager read the change log';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.backup_runs limit 1; raise exception 'manager read backup runs';
  exception when insufficient_privilege then null; end;
  if (select count(*) from public.audit_recent(10)) <> 0 then raise exception 'manager read the change log through the function'; end if;
  if public.safekeep_status() is not null then raise exception 'manager read safekeep status'; end if;
  begin perform public.doc_copies('training'); if (select count(*) from public.doc_copies('training')) <> 0 then raise exception 'manager listed undo copies'; end if; end;
end $$;
-- the owner sees who did what, can find the big removal, and put it back
select set_config('request.jwt.claims', '{"email":"owner@test.local","sub":"00000000-0000-0000-0000-000000000009","role":"authenticated"}', true);
do $$ declare id_big bigint; begin
  if not exists (select 1 from public.audit_recent(50, 'app_docs', 'training') where actor = 'mgr@test.local' and note = 'big removal' and size_after < size_before)
    then raise exception 'big removal not in the change log'; end if;
  select id into id_big from public.doc_copies('training') where pinned order by id desc limit 1;
  if id_big is null then raise exception 'big removal copy was not kept'; end if;
  if not exists (select 1 from public.doc_history_keys() where key = 'training') then raise exception 'undo picker misses the area'; end if;
  perform public.restore_doc(id_big);
  if (select length(data::text) from public.app_docs where key = 'training') < 9000 then raise exception 'restore did not put it back'; end if;
  if not exists (select 1 from public.audit_recent(5, 'app_docs', 'training') where op = 'restore') then raise exception 'restore not logged'; end if;
  if (public.safekeep_status() ->> 'audit')::boolean is not true then raise exception 'status says no audit'; end if;
end $$;
-- wave 10 (zv335): the log says how many records and dollars; copies say what they hold; a restore keeps what was there
select public.save_doc('exp', jsonb_build_array(jsonb_build_object('id','e1','amt',12.5), jsonb_build_object('id','e2','amt',800), jsonb_build_object('id','e3','amt',20)),
  coalesce((select version from public.app_docs where key = 'exp'), 0));
select public.save_doc('exp', jsonb_build_array(jsonb_build_object('id','e1','amt',12.5)), (select version from public.app_docs where key = 'exp'));
do $$ declare c record; now_n int; begin
  if not exists (select 1 from public.audit_recent(5, 'app_docs', 'exp') where n_before = 3 and n_after = 1 and amt_before = 832.5 and amt_after = 12.5)
    then raise exception 'change log does not count records and dollars'; end if;
  select * into c from public.doc_copies('exp') order by id desc limit 1;
  if c.records <> 3 or c.amt <> 832.5 then raise exception 'copy list does not say what a copy holds'; end if;
  if jsonb_array_length(public.doc_peek('exp', c.id)) <> 3 or jsonb_array_length(public.doc_peek('exp')) <> 1 then raise exception 'peek wrong'; end if;
  if (public.doc_tally('{"main":[{"amt":1},{"amt":2,"orders":[{"amt":5}]}],"x":"y"}') ->> 'n')::int <> 2 then raise exception 'tally counts nested lists'; end if;
  perform public.restore_doc(c.id);
  if not exists (select 1 from public.doc_copies('exp') where why = 'restore' and pinned and records = 1) then raise exception 'restore did not keep what was there'; end if;
end $$;
select set_config('request.jwt.claims', '{"email":"mgr@test.local","role":"authenticated"}', true);
do $$ begin if public.doc_peek('exp') is not null then raise exception 'manager peeked'; end if; end $$;
-- a level change is logged with old -> new, without values of anything else
reset role;
select set_config('request.jwt.claims', '{"email":"owner@test.local","role":"authenticated"}', true);
select public.set_member('staff@test.local', 'lead', null);
set local role authenticated;
do $$ begin
  if not exists (select 1 from public.audit_recent(20, 'desk_members') where ref = 'staff@test.local' and note = 'staff -> lead') then raise exception 'level change not logged'; end if;
end $$;
reset role;
-- even the database's own user can't delete areas or empty core tables without saying so on purpose
select set_config('request.jwt.claims', '', true);
do $$ begin
  begin delete from public.app_docs where key = 'training'; raise exception 'deleted an area';
  exception when raise_exception then if sqlerrm not like 'protected:%' then raise; end if; end;
  begin truncate public.store_facts; raise exception 'emptied store facts';
  exception when raise_exception then if sqlerrm not like 'protected:%' then raise; end if; end;
  begin delete from public.audit_log; raise exception 'deleted the change log';
  exception when raise_exception then if sqlerrm not like 'protected:%' then raise; end if; end;
end $$;
select set_config('stube.allow_delete', 'on', true);
delete from public.app_docs where key = 'training';
rollback;
\echo Safekeep check passed: change log (owner only), big removals kept and undoable, delete and empty-table guards.
