-- Safekeeping for the store's core records (Dec 6 2026). Part of go-live-everything.sql (tools/build-one-paste.sh).
-- Running it again is safe. Nothing here changes what anyone can see or save in the app.
--
-- What it adds on top of lockdown.sql (undo copies) and secure.sql (no wipe-outs by staff):
--   1. A change log (audit_log) of who changed what and when: every shared-area save, every login or level change,
--      every change to store facts, books, papers, vendors, receipts and connections. It records WHICH record and
--      WHICH fields changed, never the contents (no pay amounts, notes or tokens are copied into it). For a shared area
--      it keeps the size and, since Dec 25 2026, how many records it held and their dollar total, before and after.
--      Nobody can edit or remove log rows from the app; only the owner can read it (audit_recent()).
--   2. Delete and empty-table guards: shared areas, their undo copies and the change log can't be deleted, and the
--      core tables can't be emptied (TRUNCATE), not even with the server key or from the SQL Editor by accident.
--      On purpose, in the SQL Editor:  select set_config('stube.allow_delete', 'on', false);  then do it.
--   3. Longer undo: the newest 15 copies of each area as before, plus the last copy of each day for 14 days, plus any
--      copy that a big removal replaced (kept 60 days), so a wipe found days later can still be undone. Also for 60 days
--      the first copy replaced each day and each person's last copy, so many junk saves can't push out the last good one.
--   4. backup_runs: the nightly backup job records each run here, so the app can say when the last good backup was.
--   5. safekeep_status(): what of the above is on, and the last backup (owner only, shown on Sign-in safety).

-- 0. Who did it: the signed-in email, or 'server' for Edge Functions and timers, or the database user (SQL Editor).
create or replace function public.actor() returns text language sql stable set search_path = public as $$
  select coalesce(nullif(lower(auth.jwt() ->> 'email'), ''),
                  case when auth.role() = 'service_role' then 'server' end,
                  'db:' || current_user) $$;
revoke all on function public.actor() from public, anon;

-- 1. Change log ------------------------------------------------------------------------------------------------------
create table if not exists public.audit_log (
  id      bigint generated always as identity primary key,
  at      timestamptz not null default now(),
  actor   text not null,
  role    text,
  tbl     text not null,
  op      text not null check (op in ('insert','update','delete','restore')),
  ref     text,               -- which record: area name, id, email or site:key
  fields  text[],             -- which fields changed (update only); never their values
  size_before int,            -- shared areas: size before and after, so a big removal stands out
  size_after  int,
  note    text
);
-- Wave 10 (zv335): "a lot was taken out" did not say what. Records and dollars before and after (counts, never contents).
alter table public.audit_log add column if not exists n_before int;
alter table public.audit_log add column if not exists n_after int;
alter table public.audit_log add column if not exists amt_before numeric;
alter table public.audit_log add column if not exists amt_after numeric;
create index if not exists audit_log_at on public.audit_log (at desc);
create index if not exists audit_log_tbl on public.audit_log (tbl, at desc);
alter table public.audit_log enable row level security;
revoke all on public.audit_log from anon, authenticated;
-- no policies, no grants: written only by the triggers below, read only through audit_recent()

create or replace function public.audit_write(p_tbl text, p_op text, p_ref text, p_fields text[], p_before int, p_after int, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare was text := coalesce(current_setting('stube.allow_delete', true), '');
begin
  insert into public.audit_log (actor, role, tbl, op, ref, fields, size_before, size_after, note)
  values (public.actor(), public.my_role(), p_tbl, p_op, left(p_ref, 200), p_fields, p_before, p_after, left(p_note, 200));
  -- keep about 13 months; tidy up now and then rather than on every write
  if random() < 0.002 then
    perform set_config('stube.allow_delete', 'on', true);
    delete from public.audit_log where at < now() - interval '400 days';
    perform set_config('stube.allow_delete', was, true);
  end if;
end $$;
revoke all on function public.audit_write(text,text,text,text[],int,int,text) from public, anon, authenticated;

-- How many records a shared area holds, and their dollar total: {"n":61,"amt":19950.5}. A record is an object in a
-- list; lists inside a record are part of it (a customer's orders). Folders ({"main":[...]}) are looked into, 5 deep.
-- The app counts the same way (safety.js tally()).
create or replace function public.doc_tally(d jsonb, depth int default 0) returns jsonb
language plpgsql immutable set search_path = public as $$
declare n bigint := 0; amt numeric := 0; x jsonb; sub jsonb;
begin
  if d is null or depth > 5 then return jsonb_build_object('n', 0, 'amt', 0); end if;
  if jsonb_typeof(d) = 'array' then
    select count(*) filter (where jsonb_typeof(e) = 'object'),
           coalesce(sum(case when jsonb_typeof(e -> 'amt') = 'number' then (e ->> 'amt')::numeric
                             when jsonb_typeof(e -> 'amount') = 'number' then (e ->> 'amount')::numeric end), 0)
      into n, amt from jsonb_array_elements(d) e;
    for x in select e from jsonb_array_elements(d) e where jsonb_typeof(e) = 'array' loop
      sub := public.doc_tally(x, depth + 1); n := n + (sub ->> 'n')::bigint; amt := amt + (sub ->> 'amt')::numeric;
    end loop;
  elsif jsonb_typeof(d) = 'object' then
    for x in select v from jsonb_each(d) t(k, v) where jsonb_typeof(v) in ('array', 'object') loop
      sub := public.doc_tally(x, depth + 1); n := n + (sub ->> 'n')::bigint; amt := amt + (sub ->> 'amt')::numeric;
    end loop;
  end if;
  return jsonb_build_object('n', n, 'amt', amt);
end $$;
revoke all on function public.doc_tally(jsonb, int) from public, anon;

-- shared areas (app_docs): one line per save, with the size, records and dollars before and after
create or replace function public.audit_app_docs() returns trigger
language plpgsql security definer set search_path = public as $$
declare b int; a int; why text; tb jsonb; ta jsonb;
begin
  if tg_op = 'UPDATE' and old.data is not distinct from new.data then return null; end if;
  b := case when tg_op = 'INSERT' then null else length(old.data::text) end;
  a := length(new.data::text);
  tb := case when tg_op = 'INSERT' then null else public.doc_tally(old.data) end;
  ta := public.doc_tally(new.data);
  if b > 4000 and a < b / 2 then why := 'big removal'; end if;
  if current_setting('stube.restoring', true) = 'on' then why := 'put back an earlier copy'; end if;
  insert into public.audit_log (actor, role, tbl, op, ref, size_before, size_after, note, n_before, n_after, amt_before, amt_after)
  values (public.actor(), public.my_role(), 'app_docs', case when current_setting('stube.restoring', true) = 'on' then 'restore' else lower(tg_op) end,
          left(new.key, 200), b, a, why, (tb ->> 'n')::int, (ta ->> 'n')::int, (tb ->> 'amt')::numeric, (ta ->> 'amt')::numeric);
  return null;
end $$;
drop trigger if exists zz_audit on public.app_docs;
create trigger zz_audit after insert or update on public.app_docs for each row execute function public.audit_app_docs();

-- any other table: which record, which fields. Secrets tables log only that something changed.
create or replace function public.audit_row() returns trigger
language plpgsql security definer set search_path = public as $$
declare o jsonb; n jsonb; j jsonb; ref text; f text[];
begin
  o := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  n := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  j := coalesce(n, o);
  ref := coalesce(j ->> 'id', nullif(concat_ws(':', j ->> 'site', j ->> 'key'), ''), j ->> 'email', j ->> 'paper', j ->> 'shop', j ->> 'name');
  if tg_table_name in ('desk_members') then ref := j ->> 'email'; end if;
  if tg_op = 'UPDATE' then
    select array_agg(k order by k) into f from jsonb_object_keys(n) k
     where k not in ('updated_at','updated_by','version','last_sync','synced_at') and (o -> k) is distinct from (n -> k);
    if f is null then return null; end if;   -- only timestamps moved
  end if;
  perform public.audit_write(tg_table_name, lower(tg_op), ref, f, null, null,
    case when tg_table_name = 'desk_members' and tg_op <> 'DELETE' and (o ->> 'role') is distinct from (n ->> 'role')
         then coalesce(o ->> 'role', 'new') || ' -> ' || (n ->> 'role') end);
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array[
    'desk_members','desk_pins','security_settings',                                     -- who can get in
    'store_facts','store_spaces','store_routines','business_profile','business_papers',  -- the store's own facts
    'books_years','books_assets','books_inventory','books_loans','books_loan_payments',  -- the books
    'receipts','owner_records','shopify_capital_txns',
    'vendors','vendor_discounts','vendor_aliases','vendor_docs','purchase_orders',       -- buying
    'online_rules','product_fix_rules','rewards_program','jot_links',                    -- settings that act on their own
    'shopify_conn','social_accounts','phone_settings']                                   -- connections (values never logged)
  loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists zz_audit on public.%I', t);
      execute format('create trigger zz_audit after insert or update or delete on public.%I for each row execute function public.audit_row()', t);
    end if;
  end loop;
end $$;

-- The owner reads the log (newest first), optionally for one table or area.
drop function if exists public.audit_recent(int,text,text);
create or replace function public.audit_recent(p_limit int default 100, p_tbl text default null, p_ref text default null)
returns table (at timestamptz, actor text, role text, tbl text, op text, ref text, fields text[], size_before int, size_after int, note text,
               n_before int, n_after int, amt_before numeric, amt_after numeric)
language sql stable security definer set search_path = public as $$
  select l.at, l.actor, l.role, l.tbl, l.op, l.ref, l.fields, l.size_before, l.size_after, l.note, l.n_before, l.n_after, l.amt_before, l.amt_after
    from public.audit_log l
   where public.my_role() = 'owner'
     and (p_tbl is null or l.tbl = p_tbl) and (p_ref is null or l.ref = p_ref)
   order by l.id desc
   limit least(greatest(coalesce(p_limit, 100), 1), 500) $$;
revoke all on function public.audit_recent(int,text,text) from public, anon;
grant execute on function public.audit_recent(int,text,text) to authenticated;

-- 2. Delete and empty-table guards -----------------------------------------------------------------------------------
create or replace function public.no_delete() returns trigger language plpgsql set search_path = public as $$
begin
  if current_setting('stube.allow_delete', true) = 'on' then return coalesce(old, new); end if;
  raise exception 'protected: % rows are not deleted. To do it on purpose in the SQL Editor, first run: select set_config(''stube.allow_delete'', ''on'', false);', tg_table_name;
end $$;

do $$
declare t text;
begin
  -- rows that are never removed one by one
  foreach t in array array['app_docs','app_docs_history','audit_log','backup_runs'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists a_no_delete on public.%I', t);
      execute format('create trigger a_no_delete before delete on public.%I for each row execute function public.no_delete()', t);
    end if;
  end loop;
  -- tables that are never emptied in one go
  foreach t in array array['app_docs','app_docs_history','audit_log','desk_members','desk_pins','security_settings',
    'store_facts','store_spaces','store_routines','business_profile','business_papers',
    'books_years','books_assets','books_inventory','books_loans','books_loan_payments','receipts','owner_records',
    'vendors','vendor_discounts','purchase_orders','purchase_order_lines','catalog_titles',
    'rewards_members','rewards_ledger','shopify_customers','shopify_orders','shopify_order_lines','shopify_costs'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists a_no_truncate on public.%I', t);
      execute format('create trigger a_no_truncate before truncate on public.%I for each statement execute function public.no_delete()', t);
    end if;
  end loop;
end $$;

-- 3. Longer undo -----------------------------------------------------------------------------------------------------
alter table public.app_docs_history add column if not exists pinned boolean not null default false;
-- why a copy is kept longer: 'big removal' (it was replaced by a much smaller save) or 'restore' (it was there before
-- the owner put back an earlier copy). Wave 10 (zv335).
alter table public.app_docs_history add column if not exists why text;

create or replace function public.app_docs_keep()
returns trigger language plpgsql security definer set search_path = public as $$
declare big boolean; was text := coalesce(current_setting('stube.allow_delete', true), '');
begin
  if old.data is distinct from new.data then
    big := length(old.data::text) > 4000 and length(new.data::text) < length(old.data::text) / 2;
    insert into public.app_docs_history (key, version, data, saved_at, saved_by, replaced_by, pinned, why)
    values (old.key, old.version, old.data, old.updated_at, old.updated_by, public.actor(), big,
            case when current_setting('stube.restoring', true) = 'on' then 'restore' when big then 'big removal' end);
    perform set_config('stube.allow_delete', 'on', true);
    -- keep: the newest 15; for 14 days the first and the last copy replaced each day; big-removal copies for 60 days.
    -- And so nobody can push the good copies out by saving junk over and over (Dec 24 2026): for 60 days the first copy
    -- replaced each day and the last copy each person made. Those older than 14 days go, oldest first, once an area's
    -- copies take more than 25 MB; the last copy made by someone other than whoever is saving now always stays.
    with h as (select id, saved_by, replaced_at, pinned, pg_column_size(data)::bigint sz,
                      row_number() over (order by id desc) nth,
                      row_number() over (partition by replaced_at::date order by id) first_day,
                      row_number() over (partition by replaced_at::date order by id desc) last_day,
                      row_number() over (partition by coalesce(saved_by, '') order by id desc) by_person
                 from public.app_docs_history where key = old.key),
         k as (select h.*, nth <= 15 or (pinned and replaced_at > now() - interval '60 days')
                      or (replaced_at > now() - interval '14 days' and (first_day = 1 or last_day = 1 or by_person = 1))
                      or id = (select max(x.id) from h x where x.saved_by is distinct from new.updated_by and x.replaced_at > now() - interval '60 days') must,
                      replaced_at > now() - interval '60 days' and (first_day = 1 or by_person = 1) nice from h),
         z as (select id, must, nice, sum(sz) over (order by must desc, id desc) total from k where must or nice)
    delete from public.app_docs_history d
     where d.key = old.key and not exists (select 1 from z where z.id = d.id and (z.must or z.total <= 25000000));
    perform set_config('stube.allow_delete', was, true);
  end if;
  return new;
end $$;

-- the owner's list of copies, also saying which ones a big removal replaced (doc_history() stays as it was), how many
-- records each holds and their dollar total, so an empty copy never looks like the good one (zv335)
drop function if exists public.doc_copies(text);
create or replace function public.doc_copies(p_key text)
returns table (id bigint, version bigint, saved_at timestamptz, saved_by text, replaced_at timestamptz, replaced_by text, size int, pinned boolean,
               why text, records int, amt numeric)
language sql stable security definer set search_path = public as $$
  select h.id, h.version, h.saved_at, h.saved_by, h.replaced_at, h.replaced_by, pg_column_size(h.data), h.pinned,
         h.why, (t ->> 'n')::int, (t ->> 'amt')::numeric
    from public.app_docs_history h, lateral public.doc_tally(h.data) t
   where h.key = p_key and public.my_role() = 'owner'
   order by h.id desc $$;
revoke all on function public.doc_copies(text) from public, anon;
grant execute on function public.doc_copies(text) to authenticated;

-- one copy's contents (p_id), or the area as it is now (p_id null), for the owner's "See it" before putting one back
create or replace function public.doc_peek(p_key text, p_id bigint default null) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.my_role() is distinct from 'owner' then null
              when p_id is null then (select d.data from public.app_docs d where d.key = p_key)
              else (select h.data from public.app_docs_history h where h.id = p_id and h.key = p_key) end $$;
revoke all on function public.doc_peek(text, bigint) from public, anon;
grant execute on function public.doc_peek(text, bigint) to authenticated;

-- which areas have copies (for the owner's Undo picker)
create or replace function public.doc_history_keys()
returns table (key text, copies int, newest timestamptz)
language sql stable security definer set search_path = public as $$
  select h.key, count(*)::int, max(h.replaced_at) from public.app_docs_history h
   where public.my_role() = 'owner' group by h.key order by h.key $$;
revoke all on function public.doc_history_keys() from public, anon;
grant execute on function public.doc_history_keys() to authenticated;

-- restore marks itself in the change log; the copy it replaces is kept (for 60 days, marked 'restore'), so a restore
-- can be undone too
create or replace function public.restore_doc(p_id bigint) returns bigint
language plpgsql security definer set search_path = public as $$
declare h public.app_docs_history; v bigint;
begin
  if public.my_role() is distinct from 'owner' then raise exception 'owner-only'; end if;
  select * into h from public.app_docs_history where id = p_id;
  if not found then raise exception 'not-found'; end if;
  perform set_config('stube.restoring', 'on', true);
  update public.app_docs set data = h.data, version = version + 1, updated_at = now(), updated_by = public.actor()
   where key = h.key returning version into v;
  update public.app_docs_history set pinned = true
   where id = (select max(x.id) from public.app_docs_history x where x.key = h.key and x.why = 'restore');
  perform set_config('stube.restoring', '', true);
  return v;
end $$;
revoke all on function public.restore_doc(bigint) from public, anon;
grant execute on function public.restore_doc(bigint) to authenticated;

-- 4. Backup runs -----------------------------------------------------------------------------------------------------
create table if not exists public.backup_runs (
  id      bigint generated always as identity primary key,
  at      timestamptz not null default now(),
  tables  int,
  rows_n  bigint,
  files   int,
  ok      boolean not null default true,
  note    text check (note is null or length(note) <= 500)
);
alter table public.backup_runs enable row level security;
revoke all on public.backup_runs from anon, authenticated;
grant insert, select on public.backup_runs to service_role;
do $$ begin
  if to_regclass('public.backup_runs') is not null then
    execute 'drop trigger if exists a_no_delete on public.backup_runs';
    execute 'create trigger a_no_delete before delete on public.backup_runs for each row execute function public.no_delete()';
  end if;
end $$;

-- 5. Status for the owner's Sign-in safety screen ------------------------------------------------------------------
create or replace function public.safekeep_status() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.my_role() is distinct from 'owner' then null else jsonb_build_object(
    'audit',        exists (select 1 from pg_trigger where tgname = 'zz_audit' and tgrelid = 'public.app_docs'::regclass),
    'audit_rows',   (select count(*) from public.audit_log),
    'no_delete',    exists (select 1 from pg_trigger where tgname = 'a_no_delete' and tgrelid = 'public.app_docs'::regclass),
    'no_truncate',  exists (select 1 from pg_trigger where tgname = 'a_no_truncate' and tgrelid = 'public.app_docs'::regclass),
    'undo_days',    14,
    'last_backup',  (select to_jsonb(b) - 'id' from public.backup_runs b where b.ok order by b.id desc limit 1),
    'last_failed',  (select to_jsonb(b) - 'id' from public.backup_runs b where not b.ok and b.id > coalesce((select max(id) from public.backup_runs where ok), 0) order by b.id desc limit 1),
    'role_changes_30d', (select count(*) from public.audit_log where tbl = 'desk_members' and at > now() - interval '30 days'),
    'big_removals_30d', (select count(*) from public.audit_log where tbl = 'app_docs' and note = 'big removal' and at > now() - interval '30 days')
  ) end $$;
revoke all on function public.safekeep_status() from public, anon;
grant execute on function public.safekeep_status() to authenticated;

-- 6. Vendors: only the owner removes one, and changes can be put back (Dec 31) -----------------------------------------
-- A vendor takes its discounts and price list with it, so removing a vendor or its papers through the web is the owner's.
-- The app has no such button; a manager still removes a single discount line and changes everything else.
create or replace function public.vendor_owner_removes() returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('anon', 'authenticated') and public.my_role() is distinct from 'owner' then
    raise exception 'owner-only' using hint = 'Set the vendor to Not using instead, or ask the owner to remove it.'; end if;
  return old;
end $$;
-- What a vendor, discount, alias, price list or supplier email said before a person changed or removed it, for 90 days
create table if not exists public.vendor_before (
  id  bigint generated always as identity primary key,
  at  timestamptz not null default now(),
  who text not null,
  tbl text not null,
  op  text not null,
  ref text not null,
  was jsonb not null
);
create index if not exists vendor_before_at on public.vendor_before (at);
alter table public.vendor_before enable row level security;
revoke all on public.vendor_before from public, anon, authenticated;
create or replace function public.vendor_keep() returns trigger language plpgsql security definer set search_path = public as $$
declare o jsonb := to_jsonb(old);
begin
  if coalesce(auth.jwt() ->> 'email', '') = '' or (tg_op = 'UPDATE' and o - array['updated_at','updated_by'] = to_jsonb(new) - array['updated_at','updated_by']) then return null; end if;
  insert into public.vendor_before (who, tbl, op, ref, was) values (public.actor(), tg_table_name, lower(tg_op), coalesce(o ->> 'id', o ->> 'shopify_vendor'), o);
  delete from public.vendor_before where at < now() - interval '90 days';
  return null;
end $$;
revoke all on function public.vendor_keep() from public, anon, authenticated;
-- A vendor's price list and emails go with it. They can be long, so they are kept a few thousand lines to a row, only then.
create or replace function public.vendor_keep_list() returns trigger language plpgsql security definer set search_path = public as $$
declare t text;
begin
  if coalesce(auth.jwt() ->> 'email', '') = '' then return old; end if;
  foreach t in array array['vendor_offers','vendor_mail'] loop
    execute format('insert into public.vendor_before (who, tbl, op, ref, was) select public.actor(), %1$L, ''delete'', $1 || '':'' || z.k, jsonb_agg(z.j) from (select to_jsonb(r) j, (row_number() over () - 1) / 5000 k from public.%1$I r where r.vendor_id = $1) z group by z.k', t) using old.id;
  end loop;
  return old;
end $$;
revoke all on function public.vendor_keep_list() from public, anon, authenticated;
drop trigger if exists b_keep_list on public.vendors;
create trigger b_keep_list before delete on public.vendors for each row execute function public.vendor_keep_list();
do $$
declare t text;
begin
  foreach t in array array['vendors','vendor_docs'] loop
    execute format('drop trigger if exists a_owner_removes on public.%I', t);
    execute format('create trigger a_owner_removes before delete on public.%I for each row execute function public.vendor_owner_removes()', t);
  end loop;
  foreach t in array array['vendors','vendor_discounts','vendor_aliases','vendor_docs'] loop
    execute format('drop trigger if exists zz_keep on public.%I', t);
    execute format('create trigger zz_keep after update or delete on public.%I for each row execute function public.vendor_keep()', t);
  end loop;
end $$;

-- 7. Rows put back from a backup exactly as they were saved (Dec 31) -----------------------------------------------------
-- For the restore tool (server key only). Keeps the numbers the database gave, skips columns it works out itself, replaces a
-- row with the same key, then moves the table's counters past the highest number. The table's own triggers rest meanwhile, so
-- no row is re-stamped, no message goes out and no price is worked out again; the change log gets one line per call.
-- Shared areas (app_docs) keep theirs: what was there stays as an undo copy, and the version only goes up, so phones notice.
create or replace function public.restore_rows(p_table text, p_rows jsonb) returns integer
language plpgsql security definer set search_path = public as $$
declare tbl oid; pk text[]; cols text[]; sets text; ks text[]; part jsonb; n int := 0; m int; c record; was text; trg text[] := '{}'; t text; hi bigint; cur bigint; more text;
begin
  select k.oid into tbl from pg_class k where k.relnamespace = 'public'::regnamespace and k.relname = p_table and k.relkind in ('r','p');
  if tbl is null or not has_table_privilege('service_role', tbl, 'INSERT') then raise exception 'unknown-table'; end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or exists (select 1 from jsonb_array_elements(p_rows) x where jsonb_typeof(x.value) <> 'object') then raise exception 'rows-not-a-list'; end if;
  select array_agg(a.attname::text) into pk from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey) where i.indrelid = tbl and i.indisprimary;
  if pk is null then raise exception 'no-key'; end if;
  if p_table = 'app_docs' then was := coalesce(current_setting('stube.restoring', true), ''); perform set_config('stube.restoring', 'on', true);
  else
    select coalesce(array_agg(g.tgname::text), '{}') into trg from pg_trigger g where g.tgrelid = tbl and not g.tgisinternal and g.tgenabled <> 'D';
    foreach t in array trg loop execute format('alter table public.%I disable trigger %I', p_table, t); end loop;
  end if;
  -- rows with the same columns go together; a column a row doesn't have gets its usual value
  for ks, part in select z.k, jsonb_agg(z.v) from (select x.value v, (select array_agg(j order by j) from jsonb_object_keys(x.value) j) k from jsonb_array_elements(p_rows) x) z group by z.k loop
    select array_agg(a.attname::text order by a.attnum) into cols from pg_attribute a where a.attrelid = tbl and a.attnum > 0 and not a.attisdropped and a.attgenerated = '' and a.attname = any(ks);
    if cols is null or not pk <@ cols then raise exception 'key-missing'; end if;
    select string_agg(case when p_table = 'app_docs' and x = 'version' then 'version = greatest(excluded.version, r.version + case when r.data is distinct from excluded.data then 1 else 0 end)' else format('%1$I = excluded.%1$I', x) end, ', ') into sets from unnest(cols) x where not x = any(pk);
    execute format('insert into public.%I as r (%s) overriding system value select %s from jsonb_populate_recordset(null::public.%I, $1) on conflict (%s) do %s', p_table,
      (select string_agg(quote_ident(x), ', ') from unnest(cols) x), (select string_agg(quote_ident(x), ', ') from unnest(cols) x), p_table, (select string_agg(quote_ident(x), ', ') from unnest(pk) x),
      case when sets is null then 'nothing' else 'update set ' || sets end) using part;
    get diagnostics m = row_count; n := n + case when sets is null then jsonb_array_length(part) else m end;
  end loop;
  if p_table = 'app_docs' then
    update public.app_docs_history h set pinned = true where h.why = 'restore' and not h.pinned and h.key in (select x.value ->> 'key' from jsonb_array_elements(p_rows) x)
      and h.id = (select max(y.id) from public.app_docs_history y where y.key = h.key);
    perform set_config('stube.restoring', was, true);
  else
    foreach t in array trg loop execute format('alter table public.%I enable trigger %I', p_table, t); end loop;
  end if;
  -- the counters, never backward
  for c in select a.attname::text col, pg_get_serial_sequence(format('public.%I', p_table), a.attname) sq from pg_attribute a where a.attrelid = tbl and a.attnum > 0 and not a.attisdropped
           union all select 'po_number', 'public.po_number_seq' where p_table = 'purchase_orders' and to_regclass('public.po_number_seq') is not null loop
    if c.sq is null then continue; end if;
    more := case when c.col = 'po_number' then $q$max(substring(po_number from '^PO-(\d{1,15})$')::bigint)$q$ else format('max(%I)', c.col) end;
    execute format('select %s from public.%I', more, p_table) into hi;
    execute format('select case when is_called then last_value else last_value - 1 end from %s', c.sq) into cur;
    if hi > cur then perform setval(c.sq, hi); end if;
  end loop;
  -- last, so a change log put back doesn't share a number with this line
  if p_table <> 'app_docs' then perform public.audit_write(p_table, 'restore', null, null, null, null, n || ' rows put back'); end if;
  return n;
end $$;
revoke all on function public.restore_rows(text, jsonb) from public, anon, authenticated;
grant execute on function public.restore_rows(text, jsonb) to service_role;

-- The owner's list of vendor changes, and putting them back as they were at a time (all, or one vendor, discount or paper).
-- A vendor that was removed comes back with its discounts, price list and supplier emails. What was added since stays. Putting back can itself be put back.
-- changed: each field that differs from what came next (the next change, else what is there now), as {f, was, now}. A long
-- paper, a list and the like are named without their values. A delete has none.
drop function if exists public.vendor_changes(int);
create or replace function public.vendor_changes(p_limit int default 200)
returns table (at timestamptz, who text, tbl text, op text, ref text, name text, changed jsonb) language sql stable security definer set search_path = public as $$
  select b.at, b.who, b.tbl, b.op, b.ref, coalesce(b.was ->> 'name', b.was ->> 'shopify_vendor', b.was ->> 'product_class'),
         case when b.op <> 'delete' and n.v is not null then (
           select jsonb_agg(jsonb_build_object('f', k) || case when k = 'body' or jsonb_typeof(b.was -> k) in ('array', 'object') or jsonb_typeof(n.v -> k) in ('array', 'object') then '{}'::jsonb
                                                              else jsonb_build_object('was', left(b.was ->> k, 200), 'now', left(n.v ->> k, 200)) end order by k)
             from jsonb_object_keys(b.was || n.v) k where b.was -> k is distinct from n.v -> k and k not in ('updated_at', 'updated_by')) end
    from public.vendor_before b
    cross join lateral (select coalesce((select x.was from public.vendor_before x where x.tbl = b.tbl and x.ref = b.ref and x.id > b.id order by x.id limit 1),
      case b.tbl when 'vendors' then (select to_jsonb(r) from public.vendors r where r.id::text = b.ref) when 'vendor_discounts' then (select to_jsonb(r) from public.vendor_discounts r where r.id::text = b.ref)
                 when 'vendor_aliases' then (select to_jsonb(r) from public.vendor_aliases r where r.shopify_vendor = b.ref) when 'vendor_docs' then (select to_jsonb(r) from public.vendor_docs r where r.id::text = b.ref) end) v) n
   where public.my_role() = 'owner' and b.tbl not in ('vendor_offers','vendor_mail') order by b.id desc limit least(greatest(coalesce(p_limit, 200), 1), 1000) $$;
create or replace function public.vendor_put_back(p_since timestamptz, p_ref text default null) returns integer
language plpgsql security definer set search_path = public as $$
declare b record; n int := 0; now_is jsonb;
begin
  if public.my_role() is distinct from 'owner' then raise exception 'owner-only'; end if;
  if p_since is null then raise exception 'say-when'; end if;
  for b in select * from (select distinct on (x.tbl, x.ref) x.* from public.vendor_before x where x.at >= p_since and (p_ref is null or x.ref = p_ref or x.was ->> 'vendor_id' = p_ref or split_part(x.ref, ':', 1) = p_ref) order by x.tbl, x.ref, x.id) y
           order by y.tbl <> 'vendors', y.id loop
    begin
      if b.tbl in ('vendor_offers','vendor_mail') then -- only the lines that are gone; a newer price stays
        execute format('select coalesce(jsonb_agg(x.value), ''[]''::jsonb) from jsonb_array_elements($1) x where not exists (select 1 from public.%I r where %s)', b.tbl,
          case when b.tbl = 'vendor_mail' then 'r.id::text = x.value ->> ''id'' or r.source_id = x.value ->> ''source_id''' else 'r.vendor_id::text = x.value ->> ''vendor_id'' and r.item_key = x.value ->> ''item_key'') and exists (select 1 from public.catalog_titles c where c.item_key = x.value ->> ''item_key''' end) into now_is using b.was;
        if now_is <> '[]'::jsonb then perform public.restore_rows(b.tbl, now_is); end if;
        continue;
      end if;
      execute format('select to_jsonb(r) from public.%I r where r.%I::text = $1', b.tbl, case when b.tbl = 'vendor_aliases' then 'shopify_vendor' else 'id' end) into now_is using b.ref;
      if now_is is not distinct from b.was then continue; end if;
      perform public.restore_rows(b.tbl, jsonb_build_array(b.was));
      if now_is is not null then insert into public.vendor_before (who, tbl, op, ref, was) values (public.actor(), b.tbl, 'put back', b.ref, now_is); end if;
      n := n + 1;
    exception when unique_violation or foreign_key_violation then null; end; -- the name was used again, or its vendor is really gone
  end loop;
  return n;
end $$;
revoke all on function public.vendor_changes(int), public.vendor_put_back(timestamptz, text) from public, anon;
grant execute on function public.vendor_changes(int), public.vendor_put_back(timestamptz, text) to authenticated;

select public.safekeep_status() is null as owner_only_ok;
