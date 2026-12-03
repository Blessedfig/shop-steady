-- Security pass, Dec 3 2026, for Downtown Stube (Supabase project "shop-steady").
-- Run LAST, after go-live.sql and every other file: Supabase > SQL Editor > New query > paste > Run.
-- All or nothing, and running it again is safe. If sync.sql is ever run again, run this file again after it
-- (both define my_role()).
--
-- What it adds:
--   1. Two-step sign-in (a 6-digit code from an authenticator app) for the owner and store managers.
--      Anyone can turn it on for their own login under Settings > Sign-in safety. The owner can then REQUIRE it:
--      a manager or owner login that has not finished the second step is treated as Staff by the database
--      (no private areas, money, HR, payroll, business details or owner tools) until it does.
--      The owner can only switch the requirement on or off from a login that has finished two-step sign-in, so the
--      owner can't lock themselves out by accident and a stolen password alone can't switch it off. Locked out anyway (lost phone)? In this SQL Editor run:
--        update public.security_settings set require_mfa = false;
--   2. Staff and shift-lead saves can't wipe out a shared area: a save that throws away more than half of an area
--      bigger than 4 KB is refused (a store manager or the owner can still do big clean-ups, and every earlier copy is
--      kept for the owner under lockdown.sql).
--   3. Time clock records are protected: a staff or shift-lead login can add a punch for right now and clock out or
--      take a break on an open punch, but can't remove, backdate or change a finished punch. Managers still fix
--      punches in the app, and the fix keeps the original times.
--   4. Daily AI limits for "Polish this note" and "Read a document" (doc-import), per person, like Ask.
--   5. security_status(): the owner's checklist in the app shows which protections are live in this database.

begin;

-- 1. Two-step sign-in --------------------------------------------------------------------------------------------
create table if not exists public.security_settings (
  id          int primary key default 1 check (id = 1),
  require_mfa boolean not null default false,
  changed_at  timestamptz,
  changed_by  text
);
insert into public.security_settings (id) values (1) on conflict (id) do nothing;
alter table public.security_settings enable row level security;
revoke all on public.security_settings from anon, authenticated;

-- the role on the access list, whatever the sign-in strength
create or replace function public.listed_role() returns text language sql stable security definer set search_path = public as $$
  select role from public.desk_members where email = lower(coalesce(auth.jwt() ->> 'email', '')) $$;
revoke all on function public.listed_role() from public, anon;

create or replace function public.mfa_done() returns boolean language sql stable as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2' $$;

-- Every check in the database goes through my_role(). With the requirement on, a manager or owner who has not
-- finished the second step counts as staff.
create or replace function public.my_role() returns text language sql stable security definer set search_path = public as $$
  select case
    when r in ('manager','owner') and not public.mfa_done()
         and coalesce((select require_mfa from public.security_settings where id = 1), false) then 'staff'
    else r end
  from (select public.listed_role() as r) x $$;
revoke all on function public.my_role() from public, anon;
grant execute on function public.my_role() to authenticated;

-- what the app shows on Sign-in safety
create or replace function public.mfa_status() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'required', coalesce((select require_mfa from public.security_settings where id = 1), false),
    'listed_role', public.listed_role(),
    'role', public.my_role(),
    'done', public.mfa_done())
  where public.is_desk_member() $$;
revoke all on function public.mfa_status() from public, anon;
grant execute on function public.mfa_status() to authenticated;

create or replace function public.set_require_mfa(p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.listed_role() is distinct from 'owner' then raise exception 'owner-only'; end if;
  -- both ways need a finished second step: a stolen password alone can't switch it off
  if not public.mfa_done() then raise exception 'mfa-first'; end if;
  update public.security_settings set require_mfa = coalesce(p_on, false), changed_at = now(),
         changed_by = lower(coalesce(auth.jwt() ->> 'email', '')) where id = 1;
end $$;
revoke all on function public.set_require_mfa(boolean) from public, anon;
grant execute on function public.set_require_mfa(boolean) to authenticated;

-- 2 and 3. Guards on saves by staff and shift leads ----------------------------------------------------------------
-- Returns null when the punches change is fine, else why not. o and n are data->'punches' ({site: [punch, ...]}).
create or replace function public.punch_guard(o jsonb, n jsonb) returns text language plpgsql stable as $$
declare s text; oldp jsonb; newp jsonb; op jsonb; np jsonb; t timestamptz;
        soon timestamptz := now() + interval '5 minutes';
        arr constant text := 'array';
begin
  o := case when jsonb_typeof(o) = 'object' then o else '{}'::jsonb end;
  n := case when jsonb_typeof(n) = 'object' then n else '{}'::jsonb end;
  -- every punch that was there stays; finished ones exactly as they were
  for s, oldp in select key, value from jsonb_each(o) loop
    if jsonb_typeof(oldp) <> arr then continue; end if;
    newp := case when jsonb_typeof(n -> s) = arr then n -> s else '[]'::jsonb end;
    for op in select value from jsonb_array_elements(oldp) loop
      np := null;
      select value into np from jsonb_array_elements(newp) where value ->> 'id' = op ->> 'id' limit 1;
      if np is null then return 'punch-removed'; end if;
      if op ->> 'out' is not null then
        if np is distinct from op then return 'punch-changed'; end if;
      else
        if (np - array['out','outVia','outBy','breaks']) is distinct from (op - array['out','outVia','outBy','breaks']) then return 'punch-changed'; end if;
        if np ->> 'out' is not null then
          t := (np ->> 'out')::timestamptz;
          if t > soon or t < (op ->> 'in')::timestamptz then return 'punch-time'; end if;
        end if;
      end if;
    end loop;
  end loop;
  -- new punches start now (or up to 16 hours ago, for a phone that was offline) and carry no fixes
  for s, newp in select key, value from jsonb_each(n) loop
    if jsonb_typeof(newp) <> arr then continue; end if;
    for np in select value from jsonb_array_elements(newp) loop
      if jsonb_typeof(o -> s) = arr and exists (select 1 from jsonb_array_elements(o -> s) x where x.value ->> 'id' = np ->> 'id') then continue; end if;
      if np ? 'edits' then return 'punch-changed'; end if;
      t := (np ->> 'in')::timestamptz;
      if t is null or t > soon or t < now() - interval '16 hours' then return 'punch-time'; end if;
      if np ->> 'out' is not null and ((np ->> 'out')::timestamptz > soon or (np ->> 'out')::timestamptz < t) then return 'punch-time'; end if;
    end loop;
  end loop;
  return null;
exception when others then
  return 'punch-time'; -- a time that isn't a time
end $$;

create or replace function public.app_docs_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare r int := public.role_rank(public.my_role()); why text; o int; n int;
begin
  -- only signed-in staff and shift leads; managers, the owner, the add-only note link and timers are not limited here
  if r not in (1, 2) or old.data is not distinct from new.data then return new; end if;
  o := length(old.data::text); n := length(new.data::text);
  if o > 4000 and n < o / 2 then raise exception 'big-removal' using hint = 'Ask a store manager to make big clean-ups.'; end if;
  if new.key = 'shifts' then
    why := public.punch_guard(old.data -> 'punches', new.data -> 'punches');
    if why is not null then raise exception '%', why using hint = 'A store manager fixes clock times on Timesheets.'; end if;
  end if;
  return new;
end $$;
drop trigger if exists app_docs_guard on public.app_docs;
create trigger app_docs_guard before update on public.app_docs for each row execute function public.app_docs_guard();

-- 4. Daily AI limits for note-polish and doc-import -------------------------------------------------------------------
create table if not exists public.ai_usage (
  email text not null,
  day   date not null,
  kind  text not null check (length(kind) <= 30),
  n     int  not null default 0,
  primary key (email, day, kind)
);
alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from anon, authenticated;

-- Counts one use for the signed-in person (store's local day). Owner gets double. Returns {ok, used, limit}.
create or replace function public.ai_take(p_kind text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me text := lower(coalesce(auth.jwt() ->> 'email', '')); d date := (now() at time zone 'America/Chicago')::date;
        lim int; used int;
begin
  if not public.is_desk_member() then raise exception 'not-member'; end if;
  lim := case p_kind when 'note-polish' then 60 when 'doc-import' then 40 else 20 end;
  if public.my_role() = 'owner' then lim := lim * 2; end if;
  select n into used from public.ai_usage where email = me and day = d and kind = p_kind;
  if coalesce(used, 0) >= lim then return jsonb_build_object('ok', false, 'limit', lim, 'used', coalesce(used, 0)); end if;
  insert into public.ai_usage as u (email, day, kind, n) values (me, d, left(p_kind, 30), 1)
  on conflict (email, day, kind) do update set n = u.n + 1 returning n into used;
  delete from public.ai_usage where day < d - 90;
  return jsonb_build_object('ok', true, 'limit', lim, 'used', used);
end $$;
revoke all on function public.ai_take(text) from public, anon;
grant execute on function public.ai_take(text) to authenticated;

-- 5. What is live (owner only) ----------------------------------------------------------------------------------------
create or replace function public.security_status() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare out jsonb;
begin
  if public.listed_role() is distinct from 'owner' then raise exception 'owner-only'; end if;
  select jsonb_build_object(
    'require_mfa',   (select require_mfa from public.security_settings where id = 1),
    'history',       to_regclass('public.app_docs_history') is not null,
    'pins_server',   to_regclass('public.desk_pins') is not null,
    'guard',         exists (select 1 from pg_trigger where tgname = 'app_docs_guard' and not tgisinternal),
    'private_hr',    public.private_doc('hr') and public.private_doc('handmoney'),
    'payroll_owner', coalesce(to_regprocedure('public.owner_doc(text)') is not null, false),
    'ask_limit',     to_regprocedure('public.ask_take()') is not null,
    'ai_limit',      true,
    'members',       (select jsonb_object_agg(role, n) from (select role, count(*) n from public.desk_members group by role) x),
    -- tables anyone on the web could reach if Row Level Security were off (should be none)
    'no_rls',        (select coalesce(jsonb_agg(c.relname), '[]'::jsonb) from pg_class c join pg_namespace s on s.oid = c.relnamespace
                       where s.nspname = 'public' and c.relkind in ('r','p') and not c.relrowsecurity)
  ) into out;
  return out;
end $$;
revoke all on function public.security_status() from public, anon;
grant execute on function public.security_status() to authenticated;

commit;

select require_mfa as two_step_required, exists (select 1 from pg_trigger where tgname = 'app_docs_guard') as save_guard_on
  from public.security_settings;
