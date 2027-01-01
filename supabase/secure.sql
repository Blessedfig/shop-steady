-- Security pass, Dec 3 2026, for Downtown Stube (Supabase project "shop-steady").
-- Run LAST, after go-live.sql and every other file: Supabase > SQL Editor > New query > paste > Run.
-- All or nothing, and running it again is safe. If setup.sql or sync.sql is ever run again, run this file again
-- after it (they define older versions of is_desk_member() and my_role()).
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
--      punches in the app, and the fix keeps the original times. A time that is too old or runs into another one (a phone
--      that was offline) is not refused: it waits for a manager's OK, and the rest of the save goes through.
--   4. Daily AI limits for "Polish this note" and "Read a document" (doc-import), per person, like Ask.
--   5. security_status(): the owner's checklist in the app shows which protections are live in this database.
--   6. Front desk logins no longer see other people's clock hours, item costs or expenses (read_docs()).
--   7. Dec 24: below store manager, a login also no longer gets coworkers' old Team voice posts and check-ins, incident
--      reports, or finished drawer counts. Its saves keep what it couldn't see. Team levels, clock settings, managers'
--      own times and own pay are held by the database too: a change that isn't theirs to make is quietly put back.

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

-- Connected AI apps (Claude, ChatGPT; supabase/ai-connect.sql). What such an app holds is the person's own sign-in, marked
-- with a client_id. By itself it now counts as nobody here: no records, files or functions. Only store-mcp, our own server
-- function with its short list of tools, adds the pass below, which the AI app never sees. So an AI app can't go around
-- store-mcp, the owner's switch or the level cap. To change the pass: delete the row, then run this file again.
create table if not exists public.ai_pass (
  id   int primary key default 1 check (id = 1),
  pass text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') check (length(pass) >= 40)
);
insert into public.ai_pass (id) values (1) on conflict (id) do nothing;
alter table public.ai_pass enable row level security;
revoke all on public.ai_pass from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then grant select on public.ai_pass to service_role; end if;
end $$;
create or replace function public.ai_app() returns boolean language sql stable as $$ select auth.jwt() ? 'client_id' $$;
create or replace function public.ai_app_ok() returns boolean language plpgsql stable security definer set search_path = public as $$
begin
  if not coalesce(public.ai_app(), false) then return true; end if; -- a person in the app
  return coalesce((select p.pass = nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-store-pass' from public.ai_pass p where p.id = 1), false);
exception when others then return false;
end $$;
revoke all on function public.ai_app(), public.ai_app_ok() from public, anon;
grant execute on function public.ai_app() to authenticated;

-- the role on the access list, whatever the sign-in strength
create or replace function public.listed_role() returns text language sql stable security definer set search_path = public as $$
  select role from public.desk_members where email = lower(coalesce(auth.jwt() ->> 'email', '')) and public.ai_app_ok() $$;
create or replace function public.is_desk_member() returns boolean language sql stable security definer set search_path = public as $$
  select public.listed_role() is not null $$;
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
-- a time, or null when it isn't one (one odd old record must not stop everyone else's saves)
create or replace function public.ts_of(t text) returns timestamptz language plpgsql stable as $$
begin return t::timestamptz; exception when others then return null; end $$;

-- is this person on that team list? t is one location's list
create or replace function public.team_has(t jsonb, pid text) returns boolean language sql immutable as $$
  select exists (select 1 from jsonb_array_elements(case when jsonb_typeof(t) = 'array' then t else '[]'::jsonb end) x where x ->> 'id' = pid) $$;

-- do two punches belong to the same person? By team id. A punch with no id, or an id nobody on the team has, goes by name,
-- the way Timesheets counts it. Two people with one name stay two people.
create or replace function public.same_puncher(a jsonb, b jsonb, t jsonb) returns boolean language sql immutable as $$
  select case when a ->> 'pid' = b ->> 'pid' then true
    when public.team_has(t, a ->> 'pid') and public.team_has(t, b ->> 'pid') then false
    else lower(trim(a ->> 'who')) = lower(trim(b ->> 'who')) end $$;

-- how long a new punch runs into this person's other punches (an open one runs until now)
create or replace function public.punch_overlap(q jsonb, others jsonb, t jsonb) returns interval language sql stable as $$
  select coalesce(sum(greatest(interval '0',
      least(coalesce(public.ts_of(q ->> 'out'), now()), coalesce(public.ts_of(x.value ->> 'out'), now()))
      - greatest(public.ts_of(q ->> 'in'), public.ts_of(x.value ->> 'in')))), interval '0')
  from jsonb_array_elements(others) x
  -- punches that ended long before this one started are skipped by their date alone (reading a time costs more)
  where (x.value ->> 'out' is null or x.value ->> 'out' !~ '^\d{4}-\d\d-\d\dT' or left(x.value ->> 'out', 10) >= (select to_char(public.ts_of(q ->> 'in') - interval '2 days', 'YYYY-MM-DD')))
    and public.same_puncher(q, x.value, t) $$;

-- What is left on each side once identical punches are paired up: {old: [punch], new: [{p: punch, i: place, from 1}]}.
-- One sort, so a clock with years of punches on it still saves in well under a second.
create or replace function public.punch_diff(ol jsonb, nl jsonb) returns jsonb language sql immutable as $$
  with e as (select 1 side, value p, i from jsonb_array_elements(ol) with ordinality x(value, i) union all select 2, value, i from jsonb_array_elements(nl) with ordinality x(value, i)),
  k as (select side, p, i, row_number() over (partition by p, side order by i) rn from e),
  c as (select side, p, i, count(*) over (partition by p, rn) both_sides from k)
  select jsonb_build_object('old', coalesce(jsonb_agg(p order by i) filter (where side = 1), '[]'::jsonb),
    'new', coalesce(jsonb_agg(jsonb_build_object('p', p, 'i', i) order by i) filter (where side = 2), '[]'::jsonb)) from c where both_sides = 1 $$;

-- A clock time the way the app writes it: whole, with its time zone ("...T15:04:05.000Z"). Without the zone the same text is
-- a different hour here and on the screen, and a word like "now" stops a screen. Anything else is null.
create or replace function public.clock_ts(t text) returns timestamptz language sql stable as $$
  select case when t ~ '^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d:[0-5]\d(\.\d+)?(Z|[+-]\d\d:\d\d)$' then public.ts_of(t) end $$;
create or replace function public.clock_text(t timestamptz) returns text language sql immutable as $$
  select to_char(t at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') $$;

-- the breaks on a punch after a save. A finished break already there stays as it was (30 minutes or more is unpaid), one
-- still running can be ended but not dropped, and clocking out ends it, like the app does.
create or replace function public.breaks_keep(ob jsonb, nb jsonb, tout text) returns jsonb language sql stable as $$
  with o as (select value v, i from jsonb_array_elements(case when jsonb_typeof(ob) = 'array' then ob else '[]'::jsonb end) with ordinality x(value, i)),
  n as (select value v, i from jsonb_array_elements(case when jsonb_typeof(nb) = 'array' then nb else '[]'::jsonb end) with ordinality x(value, i)),
  a as (select n.v, n.i from n where exists (select 1 from o where o.v = n.v)
          or (public.clock_ts(n.v ->> 's') is not null and (n.v ->> 'e' is null or public.clock_ts(n.v ->> 'e') >= public.clock_ts(n.v ->> 's'))
              and not exists (select 1 from o where o.v ->> 's' = n.v ->> 's' and o.v ->> 'e' is not null))),
  k as (select v, i from a union all select o.v, 100000 + o.i from o
         where not exists (select 1 from a where a.v = o.v or (o.v ->> 'e' is null and a.v ->> 's' = o.v ->> 's')))
  select case when nb is null and not exists (select 1 from k) then null else
    coalesce(jsonb_agg(case when tout is not null and v ->> 'e' is null and jsonb_typeof(v) = 'object' then v || jsonb_build_object('e', tout) else v end order by i), '[]'::jsonb) end from k $$;

-- are the times on this punch fit to store? p: the same punch before, whose own odd old times may stay
create or replace function public.clock_ok(q jsonb, p jsonb) returns boolean language sql stable as $$
  select (public.clock_ts(q ->> 'in') is not null or coalesce(q ->> 'in' = p ->> 'in', false))
     and (q ->> 'out' is null or public.clock_ts(q ->> 'out') is not null or coalesce(q ->> 'out' = p ->> 'out', false))
     and not exists (select 1 from jsonb_array_elements(case when jsonb_typeof(q -> 'breaks') = 'array' then q -> 'breaks' else '[]'::jsonb end) b
        where (public.clock_ts(b.value ->> 's') is null or (b.value ->> 'e' is not null and public.clock_ts(b.value ->> 'e') is null)) and not coalesce(p -> 'breaks' @> jsonb_build_array(b.value), false)) $$;

-- the same person's punches at the other locations. Two people with one name, each on their own location's list, stay two.
create or replace function public.punch_elsewhere(q jsonb, a jsonb, s text, team jsonb) returns jsonb language sql stable as $$
  select coalesce(jsonb_agg(x.value), '[]'::jsonb) from jsonb_each(a) e, jsonb_array_elements(case when jsonb_typeof(e.value) = 'array' then e.value else '[]'::jsonb end) x
   where e.key <> s and (x.value ->> 'pid' = q ->> 'pid' or (lower(trim(x.value ->> 'who')) = lower(trim(q ->> 'who'))
     and not (public.team_has(team -> s, q ->> 'pid') and public.team_has(team -> e.key, x.value ->> 'pid')))) $$;

-- A clock time that can't go straight in, as an ask on the "waiting for an OK" list (app/shifts.js okList), or null when
-- there is nothing to ask. kind: add (a new punch q) or fix (p changed to q). theirs: a manager's own, only the owner answers.
create or replace function public.clock_ask(kind text, p jsonb, q jsonb, pid text, who text, theirs boolean, note text) returns jsonb language plpgsql volatile as $$
declare i timestamptz := coalesce(public.clock_ts(q ->> 'in'), public.ts_of(q ->> 'in')); o timestamptz := coalesce(public.clock_ts(q ->> 'out'), public.ts_of(q ->> 'out'));
        ti text; tou text; soon timestamptz := now() + interval '5 minutes'; why text := coalesce(q #>> '{edits,-1,why}', q #>> '{added,why}', '');
begin
  if i is null or (q ->> 'out' is not null and o is null) then return null; end if;
  if i in ('infinity', '-infinity') or o in ('infinity', '-infinity') then return null; end if;
  ti := case when public.clock_ts(q ->> 'in') is null then public.clock_text(i) else q ->> 'in' end; tou := case when public.clock_ts(q ->> 'out') is null then public.clock_text(o) else q ->> 'out' end;
  if i > soon and o is null then return null; end if; -- the device's clock is ahead: the app says so, and they clock in again
  if o > soon then
    if i > soon then i := now() - (o - i); ti := public.clock_text(i); end if;
    tou := public.clock_text(now()); o := now(); note := 'The clock on that device was ahead. Check the times with them.'; end if;
  if o <= i then return null; end if;
  -- the same clock-out from two devices, a minute or two apart, is not worth asking about
  if kind = 'fix' and not theirs and public.ts_of(p ->> 'in') is not null and abs(extract(epoch from i - public.ts_of(p ->> 'in'))) <= 300
     and (o is null or abs(extract(epoch from o - public.ts_of(p ->> 'out'))) <= 300) then return null; end if;
  if kind = 'fix' and theirs and q ->> 'in' is not distinct from p ->> 'in' and q ->> 'out' is not distinct from p ->> 'out' then return null; end if;
  return jsonb_build_object('id', 'ask-' || gen_random_uuid(), 'kind', kind, 'pu', case kind when 'fix' then p ->> 'id' else nullif(q ->> 'id', '') end,
    'pid', pid, 'who', case kind when 'fix' then p ->> 'who' else q ->> 'who' end, 'in', ti, 'out', tou,
    'why', case when why = '' and not theirs then note else why end, 'by', who, 'at', public.clock_text(now())) || case when theirs then '{}'::jsonb else '{"late":true}'::jsonb end;
end $$;

-- The time clock after a save by someone below owner. o, n: every location's punches before and after; s: this location.
--   staff, shift lead : clock in now (or up to 16 hours ago, for a device that was offline), take a break, clock out.
--   store manager     : anyone's times, except their own finished ones and time added for themselves (mine: their team ids,
--                       names: their names).
-- Nothing is refused, because one odd punch would take the good ones in the same save with it. What can't go straight in (too
-- old, on top of other time, no time zone, a finished punch changed) is taken out, the old one stays, and it becomes an ask.
-- Returns {punches, asks}. One sort and a few passes, so years of punches still save in well under a second.
create or replace function public.clock_keep(o jsonb, n jsonb, s text, team jsonb, r int, mine text[], names text[], who text) returns jsonb language plpgsql volatile as $$
declare ol jsonb := case when jsonb_typeof(o -> s) = 'array' then o -> s else '[]'::jsonb end; nl jsonb := case when jsonb_typeof(n -> s) = 'array' then n -> s else '[]'::jsonb end;
        t jsonb := team -> s; fix jsonb := '{}'::jsonb; asks jsonb := '[]'::jsonb; fresh jsonb := '[]'::jsonb; gone jsonb; rest jsonb; near jsonb; d jsonb; e record; q jsonb; p jsonb; b jsonb; hit int;
        theirs boolean; soon timestamptz := now() + interval '5 minutes'; tin timestamptz; tout timestamptz; note text;
        again constant text := 'Two devices have different times for this one, or it was sent late.';
        free constant text[] := array['out','outVia','outBy','breaks']; -- fix: place in the list, and what goes there instead (null: nothing)
begin
  if ol = nl then return jsonb_build_object('punches', nl, 'asks', asks); end if;
  d := public.punch_diff(ol, nl); gone := d -> 'old';
  -- 1. punches that were there before
  for e in select value -> 'p' as q, (value ->> 'i')::int as i from jsonb_array_elements(d -> 'new') loop
    q := e.q; hit := null;
    if jsonb_typeof(q) is distinct from 'object' then fix := fix || jsonb_build_object(e.i::text, null); continue; end if;
    -- by id; an old open punch with no id by everything else on it
    select x.i::int - 1, x.value into hit, p from jsonb_array_elements(gone) with ordinality x(value, i) where jsonb_typeof(x.value) = 'object'
       and case when coalesce(q ->> 'id', '') <> '' then x.value ->> 'id' = q ->> 'id' else coalesce(x.value ->> 'id', '') = '' and x.value ->> 'out' is null and (x.value - free) = (q - free) end
     order by (x.value ->> 'out' is null and (x.value - free) = (q - free)) desc, x.i limit 1;
    if hit is null then fresh := fresh || jsonb_build_array(jsonb_build_object('p', q, 'i', e.i)); continue; end if;
    gone := gone - hit; theirs := r = 3 and (public.punch_is(p, t, mine, names) or public.punch_is(q, t, mine, names));
    if r = 3 and not theirs then
      if public.clock_ok(q, p) then continue; end if;
    elsif p ->> 'out' is null and (q - free) = (p - free) then
      tin := public.ts_of(p ->> 'in'); tout := public.clock_ts(q ->> 'out');
      if q ->> 'out' is null or (tout >= coalesce(tin, tout) and tout <= soon) then
        b := public.breaks_keep(p -> 'breaks', q -> 'breaks', q ->> 'out');
        if b is distinct from q -> 'breaks' then fix := fix || jsonb_build_object(e.i::text, q || jsonb_build_object('breaks', b)); end if;
        continue;
      end if;
    end if;
    fix := fix || jsonb_build_object(e.i::text, p);
    -- a coworker's punch handed to themselves is just put back
    if theirs and not public.punch_is(p, t, mine, names) then continue; end if;
    b := public.clock_ask('fix', p, q, coalesce(p ->> 'pid', case when theirs then mine[1] end), who, theirs, again); if b is not null then asks := asks || jsonb_build_array(b); end if;
  end loop;
  -- what went missing goes back (a manager may take out somebody else's)
  if r = 3 then select coalesce(jsonb_agg(value order by i), '[]'::jsonb) into gone from jsonb_array_elements(gone) with ordinality x(value, i) where public.punch_is(value, t, mine, names); end if;
  -- 2. new ones, the earliest first
  if fresh <> '[]'::jsonb then
    select coalesce(jsonb_agg(coalesce(fix -> x.i::text, x.value)), '[]'::jsonb) || gone into rest from jsonb_array_elements(nl) with ordinality x(value, i)
     where x.i not in (select (f.value ->> 'i')::bigint from jsonb_array_elements(fresh) f) and fix -> x.i::text is distinct from 'null'::jsonb;
    for e in select value -> 'p' as q, (value ->> 'i')::int as i from jsonb_array_elements(fresh) order by value #>> '{p,in}', (value ->> 'i')::int loop
      q := e.q; theirs := r = 3 and public.punch_is(q, t, mine, names); p := null;
      if r = 3 and not theirs and public.clock_ok(q, null) then rest := rest || jsonb_build_array(q); continue; end if;
      if coalesce(q ->> 'id', '') <> '' then select x.value into p from jsonb_array_elements(rest) x where x.value ->> 'id' = q ->> 'id' limit 1; end if;
      if p is not null then -- that id is taken: the one already there stays
        fix := fix || jsonb_build_object(e.i::text, null);
        if theirs and not public.punch_is(p, t, mine, names) then continue; end if;
        b := public.clock_ask('fix', p, q, coalesce(p ->> 'pid', case when theirs then mine[1] end), who, theirs, again); if b is not null then asks := asks || jsonb_build_array(b); end if;
        continue;
      end if;
      tin := public.clock_ts(q ->> 'in'); tout := public.clock_ts(q ->> 'out'); note := null;
      if coalesce(q ->> 'id', '') = '' or q ? 'edits' or q ? 'added' or tin is null or (q ->> 'out' is not null and tout is null) then note := 'This one came in without all its details. Check the times with them.';
      elsif tin > soon or tout > soon or tout < tin then note := 'The times on that device look wrong. Check them with them.';
      elsif tin < now() - interval '16 hours' then note := 'Sent late, from a device that was offline.';
      else
        near := rest || public.punch_elsewhere(q, n, s, team);
        if (tout is null and exists (select 1 from jsonb_array_elements(near) x where x.value ->> 'out' is null and public.same_puncher(q, x.value, t)))
           or public.punch_overlap(q, near, t) > interval '5 minutes' then note := 'It runs into another clock-in of theirs. An OK pays both.'; end if;
      end if;
      if note is null then
        b := public.breaks_keep(null, q -> 'breaks', q ->> 'out');
        if b is distinct from q -> 'breaks' then q := q || jsonb_build_object('breaks', b); fix := fix || jsonb_build_object(e.i::text, q); end if;
        rest := rest || jsonb_build_array(q); continue;
      end if;
      fix := fix || jsonb_build_object(e.i::text, null);
      b := public.clock_ask('add', null, q, coalesce(q ->> 'pid', case when theirs then mine[1] end), who, theirs, note); if b is not null then asks := asks || jsonb_build_array(b); end if;
    end loop;
  end if;
  if fix <> '{}'::jsonb then
    select coalesce(jsonb_agg(coalesce(fix -> x.i::text, x.value) order by x.i) filter (where fix -> x.i::text is distinct from 'null'::jsonb), '[]'::jsonb)
      into nl from jsonb_array_elements(nl) with ordinality x(value, i); end if;
  return jsonb_build_object('punches', nl || gone, 'asks', asks);
end $$;

-- The team list after a save by someone below owner. Levels on the shared tablet come from this list, so a clerk must not be
-- able to make themselves the owner. Nothing is refused: what isn't theirs to change keeps its old value.
--   staff, shift lead : people already on the list stay as they were (only the leaving-checklist mark may change). Someone new is staff.
--   store manager     : can't make anyone owner, or change or remove an owner. Their own entry can't be taken off or renamed (a
--                       login that isn't linked is known by that name), and its old "rate" stays. Once they are marked as left, or
--                       have a last day, only someone else can take that off. A new manager needs the owner's OK
--                       (the app asks), so someone added or raised to manager here is a shift lead or keeps their level, unless
--                       the list has no manager or owner yet.
create or replace function public.team_keep(ol jsonb, nl jsonb, r int, mine text[]) returns jsonb language sql immutable as $$
  with o as (select e.value p, e.i, e.value ->> 'id' id, lower(trim(e.value ->> 'n')) nm from jsonb_array_elements(case when jsonb_typeof(ol) = 'array' then ol else '[]'::jsonb end) with ordinality e(value, i)),
  n as (select distinct on (coalesce(e.value ->> 'id', '#' || e.i)) e.value p, e.i, e.value ->> 'id' id, lower(trim(e.value ->> 'n')) nm
        from jsonb_array_elements(case when jsonb_typeof(nl) = 'array' then nl else '[]'::jsonb end) with ordinality e(value, i)
        where jsonb_typeof(e.value) = 'object' order by coalesce(e.value ->> 'id', '#' || e.i), e.i),
  first as (select not exists (select 1 from o where o.p ->> 'tier' in ('manager','owner') and coalesce(o.p ->> 'left', '') in ('', 'false')) yes),
  held as (select o.*, n.p np, n.i ni from o left join n on n.id = o.id or (o.id is null and n.id is null and n.nm = o.nm)),
  x as (
    select coalesce(h.ni::numeric, h.i + 0.5) ord,
      case when r < 3 or h.p ->> 'tier' = 'owner' then h.p || coalesce((select jsonb_build_object('accessList', h.np -> 'accessList') where h.np ? 'accessList'), '{}'::jsonb)
           else (case when h.np ->> 'tier' = 'owner' or (h.np ->> 'tier' = 'manager' and h.p ->> 'tier' is distinct from 'manager' and not first.yes) then (h.np - 'tier') || coalesce((select jsonb_build_object('tier', h.p -> 'tier') where h.p ? 'tier'), '{}'::jsonb) else h.np end)
                - (case when h.id = any(mine) then 'rate' else '' end)
                || case when h.id = any(mine) and h.p ? 'rate' then jsonb_build_object('rate', h.p -> 'rate') else '{}'::jsonb end
                || case when h.id = any(mine) and h.p ? 'n' then jsonb_build_object('n', h.p -> 'n') else '{}'::jsonb end
                || case when h.id = any(mine) then (select coalesce(jsonb_object_agg(k, h.p -> k), '{}'::jsonb) from unnest(array['left','leaving']) k where coalesce(h.p ->> k, '') not in ('', 'false')) else '{}'::jsonb end end p
    from (select h.p, h.i, h.id, h.nm, h.ni, case when h.np is null and r = 3 and h.id = any(mine) then h.p else h.np end np from held h) h, first
   where h.np is not null or r < 3 or h.p ->> 'tier' = 'owner'
    union all
    -- new people; the same person sent back under a new id is not new
    select n.i, case when r < 3 then (n.p - 'rate') || '{"tier":"staff"}'::jsonb when n.p ->> 'tier' in ('owner','manager') then n.p || jsonb_build_object('tier', case when first.yes then 'manager' else 'lead' end) else n.p end
    from n, first where not exists (select 1 from o where o.id = n.id or (o.id is null and n.id is null and o.nm = n.nm))
      and not (r < 3 and exists (select 1 from held h where h.np is null and h.nm = n.nm)))
  select coalesce(jsonb_agg(p order by ord), '[]'::jsonb) from x $$;

-- is this punch theirs? by team id, or by name when it has no id the team knows
create or replace function public.punch_is(p jsonb, t jsonb, mine text[], names text[]) returns boolean language sql immutable as $$
  select coalesce(p ->> 'pid' = any(mine), false) or (lower(trim(p ->> 'who')) = any(names) and not public.team_has(t, p ->> 'pid')) $$;

-- The "waiting for an OK" list. Staff and leads don't touch it. A manager can add an ask, and answers the ones about other
-- people's late clock times ("late"); their own only the owner answers. add: the asks this save itself made. The same one sent
-- again is not asked twice, and a later time for the same punch replaces the ask that still waits.
create or replace function public.asks_keep(ol jsonb, nl jsonb, r int, t jsonb, mine text[], names text[], who text, add jsonb) returns jsonb language plpgsql stable as $$
declare out jsonb; a jsonb; hit int; was jsonb;
begin
  ol := case when jsonb_typeof(ol) = 'array' then ol else '[]'::jsonb end; nl := case when r = 3 and jsonb_typeof(nl) = 'array' then nl else '[]'::jsonb end;
  select coalesce(jsonb_agg(case when y.value ->> 'late' = 'true' and y.value ->> 'done' is null and x.v ->> 'done' in ('ok','no') and not public.punch_is(y.value, t, mine, names)
      then y.value || jsonb_build_object('done', x.v -> 'done', 'doneBy', who, 'doneAt', public.clock_text(now())) else y.value end order by y.i), '[]'::jsonb) into out
    from jsonb_array_elements(ol) with ordinality y(value, i) left join lateral (select z.value v from jsonb_array_elements(nl) z where z.value ->> 'id' = y.value ->> 'id' limit 1) x on true;
  select out || coalesce(jsonb_agg(x.value - array['done','doneBy','doneAt','late'] order by x.i), '[]'::jsonb) into out from jsonb_array_elements(nl) with ordinality x(value, i)
   where jsonb_typeof(x.value) = 'object' and not exists (select 1 from jsonb_array_elements(ol) y where y.value ->> 'id' = x.value ->> 'id');
  for a in select value from jsonb_array_elements(coalesce(add, '[]'::jsonb)) loop
    if exists (select 1 from jsonb_array_elements(out) y where y.value ->> 'kind' = a ->> 'kind' and y.value ->> 'pu' is not distinct from a ->> 'pu' and y.value ->> 'who' is not distinct from a ->> 'who'
        and y.value ->> 'in' = a ->> 'in' and y.value ->> 'out' is not distinct from a ->> 'out') then continue; end if;
    select y.i::int - 1, y.value into hit, was from jsonb_array_elements(out) with ordinality y(value, i)
     where y.value ->> 'done' is null and y.value ->> 'kind' = a ->> 'kind' and y.value ->> 'pu' = a ->> 'pu' and y.value ->> 'by' = a ->> 'by' limit 1;
    if found then out := jsonb_set(out, array[hit::text], a || jsonb_build_object('id', was -> 'id')); else out := out || jsonb_build_array(a); end if;
  end loop;
  return out;
end $$;

-- the team list by location. An old flat list is the first location's.
create or replace function public.team_map(t jsonb) returns jsonb language sql immutable as $$
  select case jsonb_typeof(t) when 'object' then t when 'array' then jsonb_build_object('main', t) else '{}'::jsonb end $$;

-- Small jobs and extra sales that can end up on a pay run (area 'quests'): done and extra are what people say they did.
--   below manager : adds their own, waiting for a check, at the points, bonus or cut the store set. Nothing checked changes or
--                   goes away, and the list of jobs and the settings stay as they are (a new store's first list may be added).
--   store manager : checks them. The cut (settings.<store>.cut) is the owner's.
create or replace function public.quests_keep(o jsonb, n jsonb, r int) returns jsonb language plpgsql immutable as $$
declare s text; k text; f text; todo text; a jsonb; b jsonb; x jsonb; p jsonb; q jsonb; was jsonb; out jsonb[];
        os jsonb := case when jsonb_typeof(o -> 'settings') = 'object' then o -> 'settings' else '{}'::jsonb end;
        ns jsonb := case when jsonb_typeof(n -> 'settings') = 'object' then n -> 'settings' else '{}'::jsonb end;
        ol jsonb := case when jsonb_typeof(o -> 'list') = 'array' then o -> 'list' else '[]'::jsonb end;
begin
  if jsonb_typeof(n) is distinct from 'object' then n := '{}'::jsonb; end if;
  if r < 3 then ns := ns || os; end if;
  for s in select jsonb_object_keys(ns) loop
    if jsonb_typeof(ns -> s) = 'object' then ns := ns || jsonb_build_object(s, ((ns -> s) - 'cut') || case when os -> s ? 'cut' then jsonb_build_object('cut', os -> s -> 'cut') else '{}'::jsonb end); end if;
  end loop;
  for s in select jsonb_object_keys(os) loop
    if os -> s ? 'cut' and not ns ? s then ns := ns || jsonb_build_object(s, os -> s); end if;
  end loop;
  if n ? 'settings' or ns <> '{}'::jsonb then n := n || jsonb_build_object('settings', ns); end if;
  if r >= 3 then return n; end if;
  if ol <> '[]'::jsonb then n := n || jsonb_build_object('list', ol);
  elsif jsonb_typeof(n -> 'list') = 'array' then
    select coalesce(jsonb_agg(value), '[]'::jsonb) into ol from jsonb_array_elements(n -> 'list')
     where value ->> 'id' like 'qs-%' and case when jsonb_typeof(value -> 'bonus') = 'number' then (value ->> 'bonus')::numeric <= 3 else not value ? 'bonus' end;
    n := n || jsonb_build_object('list', ol);
  end if;
  foreach k in array array['done','extra'] loop
    a := case when jsonb_typeof(o -> k) = 'array' then o -> k else '[]'::jsonb end; b := case when jsonb_typeof(n -> k) = 'array' then n -> k else '[]'::jsonb end;
    if a = b then continue; end if;
    if k = 'done' then f := 'status'; todo := 'waiting'; else f := 'st'; todo := 'wait'; end if; out := '{}';
    select coalesce(jsonb_object_agg(value ->> 'id', value), '{}'::jsonb) into was from jsonb_array_elements(a) where jsonb_typeof(value) = 'object' and coalesce(value ->> 'id', '') <> '';
    for x in select z.value from (select distinct on (value ->> 'id') value, i from jsonb_array_elements(b) with ordinality e(value, i)
                                   where jsonb_typeof(value) = 'object' and coalesce(value ->> 'id', '') <> '' order by value ->> 'id', i) z order by z.i loop
      p := was -> (x ->> 'id');
      if p is not null and (p = x or p ->> f is distinct from todo) then out := array_append(out, p); continue; end if;
      x := (x - array['okBy','okAt','checkedBy','checkedAt']) || jsonb_build_object(f, todo);
      if p is not null then x := x || jsonb_build_object('by', p -> 'by') || case when p ? 'pid' then jsonb_build_object('pid', p -> 'pid') else '{}'::jsonb end; end if;
      if k = 'done' then
        select value into q from jsonb_array_elements(ol) where value ->> 'id' = x ->> 'qid' limit 1;
        x := x || jsonb_build_object('pts', coalesce(p -> 'pts', q -> 'pts', '0'::jsonb), 'bonus', coalesce(p -> 'bonus', q -> 'bonus', '0'::jsonb));
      else
        q := ns -> (x ->> 'site') -> 'cut';
        x := x || jsonb_build_object('pct', coalesce(p -> 'pct', case when q ->> 'on' = 'true' then q -> 'pct' end, '0'::jsonb));
      end if;
      out := array_append(out, x);
    end loop;
    -- checked ones that went missing go back; one still waiting may be taken back by whoever logged it
    select out || coalesce(array_agg(y.value order by y.i), '{}') into out from jsonb_array_elements(a) with ordinality y(value, i)
     where y.value ->> f is distinct from todo and not exists (select 1 from unnest(out) z(v) where z.v ->> 'id' = y.value ->> 'id');
    n := n || jsonb_build_object(k, to_jsonb(out));
  end loop;
  return n;
end $$;

-- "Out sick and time off" for one location, after a store manager's save. Paid hours in it are pay, so for themselves (mine:
-- their team ids, names: their names) only the owner grants them: a record of theirs with hours stays as it was, and hours on
-- a new one are kept as hoursAsk, which pay does not count. Everyone else's records are the manager's to add, change or remove.
create or replace function public.away_keep(ol jsonb, nl jsonb, t jsonb, mine text[], names text[]) returns jsonb language sql immutable as $$
  with o as (select e.value v, e.i, coalesce('i:' || (e.value ->> 'id'), 'j:' || e.value::text) k, coalesce(public.punch_is(e.value, t, mine, names), false) own, coalesce(e.value ->> 'hours', '') not in ('', '0') paid
               from jsonb_array_elements(case when jsonb_typeof(ol) = 'array' then ol else '[]'::jsonb end) with ordinality e(value, i) where jsonb_typeof(e.value) = 'object'),
  n as (select e.value v, e.i, coalesce('i:' || (e.value ->> 'id'), 'j:' || e.value::text) k, coalesce(public.punch_is(e.value, t, mine, names), false) own, coalesce(e.value ->> 'hours', '') not in ('', '0') paid
          from jsonb_array_elements(case when jsonb_typeof(nl) = 'array' then nl else '[]'::jsonb end) with ordinality e(value, i) where jsonb_typeof(e.value) = 'object'),
  o1 as (select distinct on (k) * from o order by k, i), n1 as (select distinct on (k) * from n order by k, i),
  x as (
    select n1.i::numeric ord, case when not n1.own and not coalesce(o1.own and o1.paid, false) then n1.v
        when o1.paid or not o1.own then o1.v
        else (n1.v - 'hours') || case when n1.paid then jsonb_build_object('hoursAsk', n1.v -> 'hours') else '{}'::jsonb end end v
      from n1 left join o1 using (k)
    union all
    select o1.i - 0.5, o1.v from o1 where o1.own and o1.paid and not exists (select 1 from n1 where n1.k = o1.k))
  select coalesce(jsonb_agg(v order by ord), '[]'::jsonb) from x $$;

-- Pay after a store manager's save (o, n: pay.people before and after; mine: their own ids, already put back). A manager may
-- change pay, and the owner is told: the database makes sure of the line the owner's notice reads (app/shifts.js payTold),
-- with who, the old and the new rate. Nobody is dropped, and lines already there stay. A first rate is not a
-- change; a rate after one was cleared is.
create or replace function public.pay_told(o jsonb, n jsonb, mine text[], who text) returns jsonb language plpgsql volatile as $$
declare s text; a jsonb; b jsonb; al jsonb; bl jsonb; ah jsonb; bh jsonb; prev jsonb; l jsonb; back text; at text; was jsonb; now_is jsonb; frm text;
begin
  for s in select jsonb_object_keys(o) loop
    a := o -> s; b := n -> s; back := null;
    if s = any(mine) or jsonb_typeof(a) is distinct from 'object' or a = b then continue; end if;
    if jsonb_typeof(b) is distinct from 'object' then n := n || jsonb_build_object(s, a); continue; end if;
    al := case when jsonb_typeof(a -> 'log') = 'array' then a -> 'log' else '[]'::jsonb end; bl := case when jsonb_typeof(b -> 'log') = 'array' then b -> 'log' else '[]'::jsonb end;
    ah := case when coalesce(a -> 'hist', '[]'::jsonb) in ('[]'::jsonb, 'null'::jsonb) then jsonb_build_array(jsonb_build_object('rate', a -> 'rate', 'from', '')) else a -> 'hist' end;
    bh := case when coalesce(b -> 'hist', '[]'::jsonb) in ('[]'::jsonb, 'null'::jsonb) then jsonb_build_array(jsonb_build_object('rate', b -> 'rate', 'from', '')) else b -> 'hist' end;
    if al = '[]'::jsonb and nullif(a -> 'rate', 'null'::jsonb) is null and coalesce(a -> 'hist', '[]'::jsonb) in ('[]'::jsonb, 'null'::jsonb) then ah := bh; end if;
    l := null;
    if ah is distinct from bh or (nullif(a -> 'rate', 'null'::jsonb) is not null and a -> 'rate' is distinct from b -> 'rate') then
      -- Undo puts the rate back to what the newest line says it was: that line is marked, no new one
      prev := al -> 0 -> 'prev';
      if prev is not null and not al -> 0 ? 'undone' and al -> 0 -> 'now' in (a -> 'rate', ah -> -1 -> 'rate') and prev -> 'rate' = b -> 'rate' and nullif(prev -> 'hist', 'null'::jsonb) is not distinct from nullif(b -> 'hist', 'null'::jsonb) then back := al -> 0 ->> 'at';
      else
        -- what changed: the rate in the history that wasn't there before, and what it was on that day
        was := coalesce(nullif(a -> 'rate', 'null'::jsonb), '0'::jsonb); now_is := coalesce(nullif(b -> 'rate', 'null'::jsonb), '0'::jsonb); frm := bh -> -1 ->> 'from';
        select coalesce(nullif(e -> 'rate', 'null'::jsonb), now_is), e ->> 'from' into now_is, frm from (select x.value e from jsonb_array_elements(case when jsonb_typeof(bh) = 'array' then bh else '[]'::jsonb end) with ordinality x(value, i)
          where jsonb_typeof(x.value) = 'object' and not exists (select 1 from jsonb_array_elements(case when jsonb_typeof(ah) = 'array' then ah else '[]'::jsonb end) y where y.value = x.value)
          order by case when x.value ->> 'rate' ~ '^\d{1,9}(\.\d+)?$' then (x.value ->> 'rate')::numeric else 0 end desc, x.i desc limit 1) z;
        if was = now_is then was := coalesce((select y.value -> 'rate' from jsonb_array_elements(case when jsonb_typeof(ah) = 'array' then ah else '[]'::jsonb end) with ordinality y(value, i) where coalesce(y.value ->> 'from', '') <= coalesce(frm, '') order by y.i desc limit 1), was); end if;
        l := case when jsonb_typeof(bl -> 0) = 'object' and coalesce(bl -> 0 ->> 'at', '') <> '' and not exists (select 1 from jsonb_array_elements(al) y where y.value ->> 'at' = bl -> 0 ->> 'at') then bl -> 0 else '{}'::jsonb end;
        at := l ->> 'at'; l := (l - array['seen','undone']) || jsonb_build_object('at', coalesce(at, public.clock_text(now())), 'by', who, 'mgr', true, 'was', was, 'now', now_is,
          'prev', jsonb_build_object('rate', a -> 'rate', 'hist', a -> 'hist', 'oppUntil', a -> 'oppUntil'));
        l := (l - 'from') || case when coalesce(frm, '') <> '' then jsonb_build_object('from', frm) else '{}'::jsonb end;
      end if;
    end if;
    with x as (select l v, 0::bigint i where l is not null
      union all select (y.value - array['seen','prev']) || jsonb_build_object('by', who, 'mgr', true), y.i from jsonb_array_elements(bl) with ordinality y(value, i) where jsonb_typeof(y.value) = 'object' and y.value ->> 'at' is distinct from l ->> 'at' and not exists (select 1 from jsonb_array_elements(al) z where z.value ->> 'at' = y.value ->> 'at')
      union all select case when y.value ->> 'at' = back then y.value || jsonb_build_object('undone', jsonb_build_object('by', who, 'at', public.clock_text(now()))) else y.value end, 1000 + y.i from jsonb_array_elements(al) with ordinality y(value, i)),
    k as (select v, row_number() over (order by i) rn from x)
    select coalesce(jsonb_agg(v order by rn), '[]'::jsonb) into bl from k where rn <= 100 or (v ->> 'mgr' = 'true' and not v ? 'seen' and not v ? 'undone');
    if bl <> '[]'::jsonb then b := b || jsonb_build_object('log', bl); end if;
    n := n || jsonb_build_object(s, b);
  end loop;
  return n;
end $$;

-- One location of the cash drawer after a save below store manager (app/till.js). The settings (allow, float, cap, mode) are a
-- manager's. A finished count keeps its numbers. What can still be added: a late cash sale, a note, and one recount, whose first figures
-- come from the count itself. A recount later than the screen allows (15 minutes) goes to the manager's list (afterOut). "Reviewed" is a
-- manager's word. Late counts for a missed day (missFix) are only added.
create or replace function public.till_keep(o jsonb, n jsonb) returns jsonb language plpgsql stable as $$
declare k text; d record; ol jsonb; out jsonb := '[]'::jsonb; e record; p jsonb; q jsonb; v numeric; lf numeric; rc jsonb; ra timestamptz; ca timestamptz; mf jsonb := '{}'::jsonb;
        boss constant text[] := array['reviewed','note','fixes'];
begin
  if jsonb_typeof(o) is distinct from 'object' then o := '{}'::jsonb; end if; if jsonb_typeof(n) is distinct from 'object' then n := '{}'::jsonb; end if;
  foreach k in array array['allow','float','cap','mode'] loop n := (n - k) || case when o ? k then jsonb_build_object(k, o -> k) else '{}'::jsonb end; end loop;
  ol := case when jsonb_typeof(o -> 'sessions') = 'array' then o -> 'sessions' else '[]'::jsonb end;
  if jsonb_typeof(n -> 'sessions') = 'array' and n -> 'sessions' <> ol then
    for e in select x.value as x, y.p from jsonb_array_elements(n -> 'sessions') with ordinality x(value, i)
               left join (select distinct on (value ->> 'id') value ->> 'id' id, value p from jsonb_array_elements(ol) order by value ->> 'id') y on y.id = x.value ->> 'id' order by x.i loop
      p := e.p; q := e.x;
      if jsonb_typeof(q) is distinct from 'object' then continue; end if;
      if p is null or coalesce(p ->> 'closeAt', '') = '' then -- new, or still open
        q := (q - boss) || (select coalesce(jsonb_object_agg(f, p -> f), '{}'::jsonb) from unnest(boss) f where p ? f);
      elsif p <> q then
        rc := q -> 'recountOut'; ca := public.ts_of(p ->> 'closeAt'); ra := coalesce(public.ts_of(rc ->> 'at'), now());
        if jsonb_typeof(q -> 'late') = 'array' then
          p := p || jsonb_build_object('late', coalesce(p -> 'late', '[]'::jsonb) || (select coalesce(jsonb_agg(l.value order by l.i), '[]'::jsonb) from jsonb_array_elements(q -> 'late') with ordinality l(value, i) where not coalesce(p -> 'late', '[]'::jsonb) @> jsonb_build_array(l.value))); end if;
        if coalesce(q ->> 'staffNote', '') <> '' and coalesce(p ->> 'staffNote', '') = '' then p := p || jsonb_build_object('staffNote', left(q ->> 'staffNote', 200)); end if;
        if jsonb_typeof(rc) = 'object' and not p ? 'recountOut' and jsonb_typeof(q -> 'outTotal') = 'number' and jsonb_typeof(p -> 'outTotal') = 'number' and jsonb_typeof(p -> 'expected') = 'number'
           and (q ->> 'outTotal')::numeric >= 0 and ra between ca and ca + interval '18 hours' then
          v := round((q ->> 'outTotal')::numeric, 2); lf := least(v, case when jsonb_typeof(o -> 'float') = 'number' then (o ->> 'float')::numeric else 150 end);
          p := p || jsonb_build_object('outTotal', v, 'diff', round(v - (p ->> 'expected')::numeric, 2), 'left', lf, 'toSafe', round(v - lf, 2),
            'recountOut', rc || jsonb_build_object('was', p -> 'outTotal', 'wasAt', p -> 'closeAt', 'want', p -> 'expected', 'at', public.clock_text(ra))
              || case when ra > ca + interval '16 minutes' and not rc ? 'afterOut' then jsonb_build_object('afterOut', public.clock_text(ra)) else '{}'::jsonb end);
        end if;
        q := p;
      end if;
      out := out || jsonb_build_array(q);
    end loop;
    n := n || jsonb_build_object('sessions', out);
  end if;
  if o ? 'missFix' or n ? 'missFix' then
    for d in select z.k from (select jsonb_object_keys(case when jsonb_typeof(o -> 'missFix') = 'object' then o -> 'missFix' else '{}'::jsonb end) k union select jsonb_object_keys(case when jsonb_typeof(n -> 'missFix') = 'object' then n -> 'missFix' else '{}'::jsonb end)) z loop
      ol := case when jsonb_typeof(o #> array['missFix', d.k]) = 'array' then o #> array['missFix', d.k] else '[]'::jsonb end;
      mf := mf || jsonb_build_object(d.k, ol || (select coalesce(jsonb_agg(x.value - array['reviewed','fixes','seen'] order by x.i), '[]'::jsonb)
        from jsonb_array_elements(case when jsonb_typeof(n #> array['missFix', d.k]) = 'array' then n #> array['missFix', d.k] else '[]'::jsonb end) with ordinality x(value, i)
       where jsonb_typeof(x.value) = 'object' and not exists (select 1 from jsonb_array_elements(ol) y where y.value ->> 'at' is not distinct from x.value ->> 'at' and y.value ->> 'by' is not distinct from x.value ->> 'by')));
    end loop;
    n := n || jsonb_build_object('missFix', mf);
  end if;
  return n;
end $$;

-- Gift cards, store credit and used-book visits (Jan 1 2027) ----------------------------------------------------------
-- A manager's or the owner's PIN typed on a login, so the save guard can tell a real OK from a typed name (pins.sql adds them).
create table if not exists public.desk_pin_oks (
  login     text not null,
  site      text not null,
  person_id text not null,
  at        timestamptz not null default now()
);
create index if not exists desk_pin_oks_login on public.desk_pin_oks (login, at);
alter table public.desk_pin_oks enable row level security;
revoke all on public.desk_pin_oks from public, anon, authenticated;
-- was a manager's PIN typed on this login around then (or just now, for a device whose clock is off)?
create or replace function public.pin_okd(p_site text, p_at timestamptz) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.desk_pin_oks where login = lower(coalesce(auth.jwt() ->> 'email', '')) and site = p_site
    and (at between p_at - interval '15 minutes' and p_at + interval '5 minutes' or at > now() - interval '15 minutes')) $$;
revoke all on function public.pin_okd(text, timestamptz) from public, anon, authenticated;

-- an amount of money, or null when it isn't a plain number of a sensible size
create or replace function public.money_of(j jsonb) returns numeric language sql immutable as $$
  select case when jsonb_typeof(j) = 'number' and abs((j #>> '{}')::numeric) <= 100000 then round((j #>> '{}')::numeric, 2) end $$;
create or replace function public.list_of(j jsonb) returns jsonb language sql immutable as $$ select case when jsonb_typeof(j) = 'array' then j else '[]'::jsonb end $$;
-- what is left on a card: the starting amount and every line
create or replace function public.gift_left(c jsonb) returns numeric language sql immutable as $$
  select coalesce(public.money_of(c -> 'amt'), 0) + coalesce((select sum(public.money_of(x.value -> 'amt')) from jsonb_array_elements(public.list_of(c -> 'hist')) x), 0) $$;
-- what the database itself writes on a card, a line or a visit: the login it came from (lg), when it got here if that was later (late),
-- why a manager should look (chk), and who looked (seen). Only managers and the owner get these.
create or replace function public.gift_stamp(x jsonb, who text, why text) returns jsonb language sql stable as $$
  select (x - array['lg','late','chk','seen']) || jsonb_build_object('lg', who)
    || case when public.clock_ts(x ->> 'at') is null or public.clock_ts(x ->> 'at') > now() + interval '5 minutes' then jsonb_build_object('at', public.clock_text(now())) else '{}'::jsonb end
    || case when public.clock_ts(x ->> 'at') < now() - interval '30 minutes' then jsonb_build_object('late', public.clock_text(now())) else '{}'::jsonb end
    || case when why is null then '{}'::jsonb else jsonb_build_object('chk', why) end $$;

-- The lines a save adds to one card. c: the card as it is, without them; q: the card as it was sent. A line once there is never
-- changed or taken out. Below store manager a line takes money off, or puts back one use, whole and once (Undo). Two devices that
-- both used the last of a card both did it, so both lines stay and the card shows less than nothing: chk says over.
create or replace function public.gift_lines(c jsonb, q jsonb, r int, who text, s text, top numeric) returns jsonb language plpgsql stable as $$
declare h jsonb := public.list_of(c -> 'hist'); had int := jsonb_array_length(public.list_of(c -> 'hist')); left_now numeric; x jsonb; t jsonb; a numeric; ti timestamptz; why text;
begin
  if not exists (select 1 from jsonb_array_elements(public.list_of(q -> 'hist')) y where not exists (select 1 from jsonb_array_elements(h) z where z.value ->> 'id' = y.value ->> 'id')) then return c; end if;
  left_now := public.gift_left(c);
  for x in select value from jsonb_array_elements(public.list_of(q -> 'hist')) with ordinality e(value, i) order by i loop
    if jsonb_typeof(x) is distinct from 'object' then continue; end if;
    if coalesce(x ->> 'id', '') = '' then x := x || jsonb_build_object('id', 'g' || gen_random_uuid()); end if;
    if exists (select 1 from jsonb_array_elements(h) z where z.value ->> 'id' = x ->> 'id') then continue; end if;
    a := public.money_of(x -> 'amt'); ti := coalesce(public.clock_ts(x ->> 'at'), now()); why := null;
    if a is null then continue; end if;
    if r < 3 then
      x := x - array['fix','mistake','unmistake']; -- "typed by mistake" takes a card off the list: managers only
      if a = 0 then continue;
      elsif a > 0 then
        select z.value into t from jsonb_array_elements(h) z where z.value ->> 'id' = x ->> 'undo';
        if t is null or public.money_of(t -> 'amt') is distinct from -a or t ? 'void' or t ? 'fix'
           or exists (select 1 from jsonb_array_elements(h) z where z.value ->> 'undo' = x ->> 'undo') then continue; end if;
        if ti > coalesce(public.clock_ts(t ->> 'at'), ti) + interval '10 minutes' then why := 'undo'; end if;
      elsif x ? 'void' then
        if ti > coalesce(public.clock_ts(c ->> 'at'), ti) + interval '10 minutes' then why := 'void'; end if;
      elsif -a > top and not public.pin_okd(s, ti) then why := 'ok'; end if;
    end if;
    if a < 0 and left_now + a < 0 then why := 'over'; end if;
    left_now := left_now + a;
    h := h || jsonb_build_array(public.gift_stamp(x || jsonb_build_object('amt', a), who, why) || case when x ? 'note' then jsonb_build_object('note', left(x ->> 'note', 200)) else '{}'::jsonb end);
  end loop;
  return c || jsonb_build_object('hist', h);
end $$;

-- One location of 'gift' after a save below owner. The limits (set) are the owner's. A card stays as it was made, and none goes away;
-- a manager can change the name on it, and tick off one that was marked for a look (not their own).
-- A new card is money the store owes. Nothing here can tell if the customer paid, so what doesn't match is kept and marked (chk):
--   ok: over the limit for a new one and no manager's PIN. kind: an old paper card or a free one, which managers make. twice: a number already in use.
--   visit, return: store credit with no used-book visit or no refund decision of that amount, inside the limit, behind it.
create or replace function public.gift_keep(o jsonb, n jsonb, r int, who text, s text, visits jsonb, decided jsonb, refund numeric) returns jsonb language plpgsql stable as $$
declare out jsonb[] := '{}'; e record; p jsonb; q jsonb; c jsonb; a numeric; why text; use_top numeric; new_top numeric; num text;
begin
  if jsonb_typeof(o) is distinct from 'object' then o := '{}'::jsonb; end if; if jsonb_typeof(n) is distinct from 'object' then n := '{}'::jsonb; end if;
  use_top := coalesce(nullif(greatest(public.money_of(o #> '{set,useMax}'), 0), 0), 50); new_top := coalesce(nullif(greatest(public.money_of(o #> '{set,newMax}'), 0), 0), 200);
  for e in
    with a as (select distinct on (k) * from (select value v, i, value ->> 'id' k from jsonb_array_elements(public.list_of(o -> 'cards')) with ordinality x(value, i) where coalesce(value ->> 'id', '') <> '') z order by k, i),
         b as (select distinct on (k) * from (select value v, i, value ->> 'id' k from jsonb_array_elements(public.list_of(n -> 'cards')) with ordinality x(value, i) where jsonb_typeof(value) = 'object' and coalesce(value ->> 'id', '') <> '') z order by k, i)
    select a.v p, b.v q from a full join b using (k) order by a.i nulls last, b.i
  loop
    p := e.p; q := e.q;
    if p is not null then
      if q is null or q = p then out := out || p; continue; end if;
      c := p;
      if r = 3 then
        if p ->> 'kind' is distinct from 'credit' or not q ? 'who' then c := (c - 'who') || case when q ? 'who' then jsonb_build_object('who', left(q ->> 'who', 80)) else '{}'::jsonb end; end if;
        if p ? 'chk' and not p ? 'seen' and q ? 'seen' and p ->> 'lg' is distinct from who then c := c || jsonb_build_object('seen', who); end if;
        -- a name written in an old line moves to the private area; a marked line is ticked off
        c := c || jsonb_build_object('hist', (select coalesce(jsonb_agg(h.value
            || case when h.value ->> 'note' like 'Name: %' and y.v ->> 'note' = 'Name changed' then '{"note":"Name changed"}'::jsonb else '{}'::jsonb end
            || case when h.value ? 'chk' and not h.value ? 'seen' and y.v ? 'seen' and h.value ->> 'lg' is distinct from who then jsonb_build_object('seen', who) else '{}'::jsonb end order by h.i), '[]'::jsonb)
          from jsonb_array_elements(public.list_of(p -> 'hist')) with ordinality h(value, i) left join lateral (select z.value v from jsonb_array_elements(public.list_of(q -> 'hist')) z where z.value ->> 'id' = h.value ->> 'id' limit 1) y on true));
      end if;
      out := out || public.gift_lines(c, q, r, who, s, use_top); continue;
    end if;
    a := public.money_of(q -> 'amt'); why := null; if a is null or a <= 0 then continue; end if;
    if r < 3 then
      if q ->> 'from' = 'usedbuy' and not exists (select 1 from jsonb_array_elements(visits) v where 'uv-' || (v.value ->> 'id') = q ->> 'id' and v.value ->> 'status' = 'done' and public.money_of(v.value #> '{cost,credit}') = a) then why := 'visit';
      elsif q ->> 'from' = 'return' and (a > refund or not exists (select 1 from jsonb_array_elements(decided) d where 'rt-' || (d.value ->> 'id') = q ->> 'id' and d.value ->> 'how' = 'credit' and d.value ->> 'ok' = 'true' and coalesce(d.value ->> 'undone', '') = '' and public.money_of(d.value -> 'amt') = a)) then why := 'return';
      elsif coalesce(q ->> 'from', '') not in ('sold','usedbuy','return') then why := 'kind'; end if;
      if why is null and a > new_top and not public.pin_okd(s, coalesce(public.clock_ts(q ->> 'at'), now())) then why := 'ok'; end if;
      num := upper(regexp_replace(coalesce(q ->> 'no', ''), '[^A-Za-z0-9]', '', 'g'));
      -- "#088", "88" and "GC 88" are one card (gift.js noKey); a gift card and a store credit may share a number
      if why is null and exists (select 1 from unnest(out) y, upper(regexp_replace(coalesce(y ->> 'no', ''), '[^A-Za-z0-9]', '', 'g')) k where k = num
        or (y ->> 'kind' is not distinct from q ->> 'kind' and regexp_replace(k, '^((GC|SC)(?=[0-9]))?0*(?=.)', '') = regexp_replace(num, '^((GC|SC)(?=[0-9]))?0*(?=.)', ''))) then why := 'twice'; end if;
    end if;
    c := public.gift_stamp(q - 'hist', who, why) || jsonb_build_object('amt', a, 'hist', '[]'::jsonb);
    if c ->> 'kind' = 'credit' then c := c - 'who'; end if;
    out := out || public.gift_lines(c, q, r, who, s, use_top);
  end loop;
  return (o || n - 'set') || case when o ? 'set' then jsonb_build_object('set', o -> 'set') else '{}'::jsonb end || jsonb_build_object('cards', to_jsonb(out));
end $$;

-- One location of 'usedin' after a save below owner: what may be offered and paid in cash is the owner's to set. A buying visit stays
-- as it was written (seller, books, money, who), and none goes away; a cash buy over the limit waits for the owner's OK.
-- So does one that takes this login's cash buys of the day (the store's day, by when the database got them) over the day limit
-- (dayMax; starter: twice the visit limit), so small visits one after another don't get round it (Jan 1 2027).
-- The owner's rules "For a set time" (set.tmp: from, to, buyMax, dayMax; Jan 1 2027) are the owner's too, and from the first
-- day to the last one (the store's day) their cash limits are the ones used; a blank one keeps the usual.
-- fixp10 (security read v453): "the store's day" is the store's own time zone (store_tz: the phone line's setting for this
-- location, phone_settings.tz, the one time zone the database keeps per store). A location with no row there, or a
-- zone Postgres doesn't know, uses America/Chicago. No screen in the app sets phone_settings.tz yet, so until one does
-- (or it is set by hand in Supabase) every store still goes by Chicago time.
create or replace function public.store_tz(p_site text) returns text language plpgsql stable security definer set search_path = public as $$
declare t text;
begin
  begin
    select nullif(trim(p.tz), '') into t from public.phone_settings p where p.site = p_site;
    if t is not null then perform now() at time zone t; end if;
  exception when others then t := null; -- no phone_settings table, or a zone Postgres doesn't know
  end;
  return coalesce(t, 'America/Chicago');
end $$;
revoke all on function public.store_tz(text) from public, anon, authenticated;
drop function if exists public.usedin_keep(jsonb, jsonb, int, text);
create or replace function public.usedin_keep(o jsonb, n jsonb, r int, who text, site text) returns jsonb language plpgsql stable as $$
declare top numeric; day_top numeric; had numeric; mine constant text[] := array['buyMax','buyAt','dayMax','dayAt','offerCash','offerCredit','offerAt','tmp']; v jsonb; t jsonb; d text;
  tz constant text := public.store_tz(site);
begin
  if jsonb_typeof(o) is distinct from 'object' then o := '{}'::jsonb; end if; if jsonb_typeof(n) is distinct from 'object' then n := '{}'::jsonb; end if;
  if jsonb_typeof(n -> 'set') = 'object' or o #> '{set}' ?| mine then
    n := n || jsonb_build_object('set', ((case when jsonb_typeof(n -> 'set') = 'object' then n -> 'set' else '{}'::jsonb end) - mine) || (select coalesce(jsonb_object_agg(f, o #> array['set', f]), '{}'::jsonb) from unnest(mine) f where (o -> 'set') ? f)); end if;
  if not o ? 'visits' and not n ? 'visits' then return n; end if;
  top := coalesce(public.money_of(o #> '{set,buyMax}'), 20); day_top := coalesce(nullif(public.money_of(o #> '{set,dayMax}'), 0), 2 * top);
  t := o #> '{set,tmp}'; d := to_char(now() at time zone tz, 'YYYY-MM-DD');
  if jsonb_typeof(t) = 'object' and t ->> 'from' ~ '^\d{4}-\d{2}-\d{2}$' and t ->> 'to' ~ '^\d{4}-\d{2}-\d{2}$' and d between t ->> 'from' and t ->> 'to' then
    if public.money_of(t -> 'buyMax') is not null then top := public.money_of(t -> 'buyMax'); day_top := coalesce(nullif(public.money_of(t -> 'dayMax'), 0), 2 * top);
    elsif public.money_of(t -> 'dayMax') is not null then day_top := coalesce(nullif(public.money_of(t -> 'dayMax'), 0), 2 * top); end if;
  end if;
  had := (select coalesce(sum(greatest(public.money_of(x.value #> '{cost,cash}'), 0)), 0) from jsonb_array_elements(public.list_of(o -> 'visits')) x
    where jsonb_typeof(x.value) = 'object' and x.value ->> 'lg' = who and x.value ->> 'status' = 'done'
      and (coalesce(public.clock_ts(x.value ->> 'late'), public.clock_ts(x.value ->> 'at')) at time zone tz)::date = (now() at time zone tz)::date);
  with a as (select distinct on (k) * from (select value v, i, value ->> 'id' k from jsonb_array_elements(public.list_of(o -> 'visits')) with ordinality x(value, i)) z order by k, i),
       b as (select distinct on (k) * from (select value v, i, value ->> 'id' k from jsonb_array_elements(public.list_of(n -> 'visits')) with ordinality x(value, i) where jsonb_typeof(value) = 'object' and coalesce(value ->> 'id', '') <> '') z order by k, i),
       c as (select a.v av, b.v bv, a.i ai, b.i bi, m.cash,
                    sum(case when a.v is null then m.cash else 0 end) over (order by b.i nulls last) run
               from a full join b using (k)
               -- an amount that can't be read, is below zero or is left off a cash buy counts as over the limit
               cross join lateral (select case when public.money_of(b.v #> '{cost,cash}') >= 0 then public.money_of(b.v #> '{cost,cash}')
                 when b.v #>> '{cost,cash}' is null and b.v ->> 'deal' is distinct from 'cash' then 0 else 100000 end cash) m)
  select coalesce(jsonb_agg(case
      when av is not null then av || case when r = 3 and bv ->> 'exp' is not null and not av ? 'exp' then jsonb_build_object('exp', bv -> 'exp') else '{}'::jsonb end
      else public.gift_stamp(bv - array['okBy','okAt','noAt'] - case when r = 3 then '' else 'exp' end, who, null)
        || case when cash > top or (cash > 0 and had + run > day_top) then '{"status":"ask"}'::jsonb when bv ->> 'status' in ('ask','done') then '{}'::jsonb else '{"status":"ask"}'::jsonb end end
      order by coalesce(bi::numeric, ai - 0.5)), '[]'::jsonb) into v from c;
  return n || jsonb_build_object('visits', v);
end $$;

-- Cash paid out for used books (Jan 1 2027), after a save below store manager: one location of 'till' (o as it was, n as sent) and
-- that location's used-book visits. A payout waiting for Quick close (outLater) stays as it was until a closing count takes it in; one
-- tied to a visit (visit: its id) stays on a drawer that is still open. When a count closes, each payout it took from the waiting
-- list, or tied to a visit, is checked: with no visit that paid that much cash it is marked (chk 'visit'), and the owner sees
-- "not from a visit". A payout kept as it was also keeps the count's expected cash right.
create or replace function public.payout_keep(o jsonb, n jsonb, visits jsonb) returns jsonb language plpgsql stable as $$
declare ol jsonb; hl jsonb; ss jsonb[] := '{}'; q jsonb; p jsonb; ev jsonb; e jsonb; pe jsonb; took text[] := '{}'; ch boolean; shut boolean;
begin
  if jsonb_typeof(n) is distinct from 'object' then return n; end if;
  if jsonb_typeof(o) is distinct from 'object' then o := '{}'::jsonb; end if;
  ol := public.list_of(o -> 'outLater'); hl := public.list_of(o -> 'held');
  for q in select x.value from jsonb_array_elements(public.list_of(n -> 'sessions')) with ordinality x(value, i) order by x.i loop
    if jsonb_typeof(q) = 'object' then
      p := (select x.value from jsonb_array_elements(public.list_of(o -> 'sessions')) x where x.value ->> 'id' = q ->> 'id' limit 1);
      if p is null or coalesce(p ->> 'closeAt', '') = '' then
        ev := '[]'::jsonb; ch := false; shut := coalesce(q ->> 'closeAt', '') <> '';
        for e in select x.value from jsonb_array_elements(public.list_of(q -> 'events')) with ordinality x(value, i) order by x.i loop
          if jsonb_typeof(e) = 'object' and e ->> 'k' = 'payout' then
            pe := (select x.value from jsonb_array_elements(ol) x where x.value ->> 'id' = e ->> 'id' limit 1);
            if pe is not null and shut then took := took || (e ->> 'id'); end if;
            pe := coalesce(pe, (select x.value from jsonb_array_elements(public.list_of(p -> 'events')) x where x.value ->> 'id' = e ->> 'id' and x.value ? 'visit' limit 1),
              (select x.value from jsonb_array_elements(hl) x where x.value ->> 'id' = e ->> 'id' limit 1));
            if pe is not null or e ? 'visit' or e ? 'chk' then
              pe := coalesce(pe, e) - 'chk';
              if shut and not exists (select 1 from jsonb_array_elements(visits) v where v.value ->> 'id' = pe ->> 'visit' and v.value ->> 'status' = 'done'
                  and public.money_of(v.value #> '{cost,cash}') = public.money_of(pe -> 'amt'))
                -- one visit is paid once: also marked when another payout already has it
                or shut and (exists (select 1 from jsonb_array_elements(ev) y where y.value ->> 'k' = 'payout' and y.value ->> 'visit' = pe ->> 'visit')
                  or exists (select 1 from jsonb_array_elements(public.list_of(o -> 'sessions')) z, jsonb_array_elements(public.list_of(z.value -> 'events')) y
                    where z.value ->> 'id' is distinct from q ->> 'id' and y.value ->> 'k' = 'payout' and y.value ->> 'visit' = pe ->> 'visit')) then pe := pe || '{"chk":"visit"}'::jsonb; end if;
              if pe is distinct from e then ch := true; e := pe; end if;
            end if;
          end if;
          ev := ev || jsonb_build_array(e);
        end loop;
        -- a payout tied to a visit, left out of a drawer still open
        e := (select coalesce(jsonb_agg(x.value order by x.i), '[]'::jsonb) from jsonb_array_elements(public.list_of(p -> 'events')) with ordinality x(value, i)
               where jsonb_typeof(x.value) = 'object' and x.value ? 'visit' and not exists (select 1 from jsonb_array_elements(ev) y where y.value ->> 'id' = x.value ->> 'id'));
        if e <> '[]'::jsonb then ev := ev || e; ch := true; end if;
        if ch then
          q := q || jsonb_build_object('events', ev);
          if shut and jsonb_typeof(q -> 'inTotal') = 'number' and jsonb_typeof(q -> 'outTotal') = 'number' then
            q := q || jsonb_build_object('expected', round((q ->> 'inTotal')::numeric + coalesce(public.money_of(q -> 'sales'), 0) - coalesce(public.money_of(q -> 'refunds'), 0)
              - (select coalesce(sum(public.money_of(x.value -> 'amt')), 0) from jsonb_array_elements(ev) x where x.value ->> 'k' in ('payout','drop')), 2));
            q := q || jsonb_build_object('diff', round((q ->> 'outTotal')::numeric - (q ->> 'expected')::numeric, 2));
          end if;
        end if;
      end if;
    end if;
    ss := ss || q;
  end loop;
  if n ? 'sessions' then n := n || jsonb_build_object('sessions', to_jsonb(ss)); end if;
  if n ? 'outLater' or ol <> '[]'::jsonb then
    n := n || jsonb_build_object('outLater',
      (select coalesce(jsonb_agg(x.value order by x.i), '[]'::jsonb) from jsonb_array_elements(ol) with ordinality x(value, i) where not coalesce(x.value ->> 'id', '') = any(took))
      || (select coalesce(jsonb_agg(x.value - 'chk' order by x.i), '[]'::jsonb) from jsonb_array_elements(public.list_of(n -> 'outLater')) with ordinality x(value, i)
           where jsonb_typeof(x.value) = 'object' and coalesce(x.value ->> 'id', '') <> '' and not x.value ->> 'id' = any(took)
             and not exists (select 1 from jsonb_array_elements(ol) y where y.value ->> 'id' = x.value ->> 'id')));
  end if;
  -- cash paid out before the count-in (held) waits the same way, until a drawer has it on its list
  if hl <> '[]'::jsonb then
    took := (select coalesce(array_agg(y.value ->> 'id'), '{}') from unnest(ss) z, jsonb_array_elements(public.list_of(z -> 'events')) y where y.value ->> 'id' is not null);
    hl := (select coalesce(jsonb_agg(x.value order by x.i), '[]'::jsonb) from jsonb_array_elements(hl) with ordinality x(value, i) where not coalesce(x.value ->> 'id', '') = any(took))
      || (select coalesce(jsonb_agg(x.value order by x.i), '[]'::jsonb) from jsonb_array_elements(public.list_of(n -> 'held')) with ordinality x(value, i)
           where jsonb_typeof(x.value) = 'object' and coalesce(x.value ->> 'id', '') <> '' and not x.value ->> 'id' = any(took)
             and not exists (select 1 from jsonb_array_elements(hl) y where y.value ->> 'id' = x.value ->> 'id'));
    n := (n - 'held') || case when hl = '[]'::jsonb then '{}'::jsonb else jsonb_build_object('held', hl) end;
  end if;
  return n;
end $$;
revoke all on function public.payout_keep(jsonb, jsonb, jsonb) from public, anon, authenticated;

-- Events (area 'events', one list for every location) after a save below owner (Jan 1 2027). An event or a sign-up, once saved,
-- stays. Below store manager nothing comes off and nothing is marked gone, a store can't be taken off an event, and Front desk
-- changes only "Paid?", "Has the book", "Here" and the copies wanted on a sign-up, and adds walk-ins (pass 8, p20: ticks and walk-ins at the
-- door were thrown away). A walk-in, once saved, stays, with only its name, how many, who and when. The log of how it went
-- comes only from the person named in "Who runs it" (names: this login's own names, my_names). A store manager's removal
-- is kept as a mark: an event becomes
-- {id, gone: who and when, was: the event}, with no store on it, so no list shows it; a sign-up moves to its event's "out" list.
-- Marks stay as they are, so a list can't be emptied without a trace. o, n: the list as it was and as it was sent.
-- fixp10 (security read v453): "was" keeps only what the event was and its counts (event_was): id, title, date, kind, and
-- how many signed up, walked in, came and could come. No sign-up names, phones or emails, no "who runs it", no notes. A mark
-- saved before this keeps its id and "gone", and its "was" is cut down the same way at the next save.
create or replace function public.event_was(p jsonb) returns jsonb language sql immutable as $$
  select jsonb_strip_nulls(jsonb_build_object('id', p -> 'id',
    'title', case when jsonb_typeof(p -> 'title') = 'string' then to_jsonb(left(p ->> 'title', 200)) end,
    'date', case when jsonb_typeof(p -> 'date') = 'string' then to_jsonb(left(p ->> 'date', 10)) end,
    'kind', case when jsonb_typeof(p -> 'kind') = 'string' then to_jsonb(left(p ->> 'kind', 40)) end,
    'people', case when jsonb_typeof(p -> 'people') = 'number' then p -> 'people' end,
    'cap', case when jsonb_typeof(p -> 'cap') = 'number' then p -> 'cap' end,
    'nSign', case when jsonb_typeof(p -> 'nSign') = 'number' then p -> 'nSign' when jsonb_typeof(p -> 'signups') = 'array' then to_jsonb(jsonb_array_length(p -> 'signups')) end,
    'nWalk', case when jsonb_typeof(p -> 'nWalk') = 'number' then p -> 'nWalk' when jsonb_typeof(p -> 'walk') = 'array' then to_jsonb(jsonb_array_length(p -> 'walk')) end)) $$;
create or replace function public.event_mark(p jsonb) returns jsonb language sql immutable as $$
  select jsonb_build_object('id', p -> 'id', 'gone', p -> 'gone') || case when jsonb_typeof(p -> 'was') = 'object' then jsonb_build_object('was', public.event_was(p -> 'was')) else '{}'::jsonb end $$;
drop function if exists public.events_keep(jsonb, jsonb, int, text);
create or replace function public.events_keep(o jsonb, n jsonb, r int, who text, names text[]) returns jsonb language plpgsql stable as $$
declare out jsonb[] := '{}'; e record; p jsonb; q jsonb; gone jsonb := jsonb_build_object('by', who, 'at', public.clock_text(now())); ps jsonb; qs jsonb; po jsonb; qo jsonb; wk jsonb;
begin
  for e in
    with a as (select distinct on (k) * from (select value v, i, coalesce('i:' || (value ->> 'id'), 'j:' || value::text) k from jsonb_array_elements(public.list_of(o)) with ordinality x(value, i) where jsonb_typeof(value) = 'object') z order by k, i),
         b as (select distinct on (k) * from (select value v, i, coalesce('i:' || (value ->> 'id'), 'j:' || value::text) k from jsonb_array_elements(public.list_of(n)) with ordinality x(value, i) where jsonb_typeof(value) = 'object') z order by k, i)
    select a.v p, b.v q from a full join b using (k) order by coalesce(b.i::numeric, a.i - 0.5)
  loop
    p := e.p; q := e.q;
    if p = q and not p ? 'gone' then out := out || p; continue; end if;
    if p is null then q := case when r < 3 then q - array['gone','out'] when q ? 'gone' then public.event_mark(q) else q end;
    elsif p ? 'gone' then q := public.event_mark(p);
    elsif q is null then q := case when r < 3 then p else jsonb_build_object('id', p -> 'id', 'gone', gone, 'was', public.event_was(p)) end;
    elsif q ? 'gone' then q := case when r < 3 then p else jsonb_build_object('id', p -> 'id', 'gone', gone, 'was', public.event_was(p)) end;
    else
      if r = 1 then
        wk := public.list_of(p -> 'walk');
        wk := wk || (select coalesce(jsonb_agg((select jsonb_object_agg(f.key, f.value) from jsonb_each(x.value) f where f.key in ('id','n','qty','by','at')) order by x.i), '[]'::jsonb)
          from jsonb_array_elements(public.list_of(q -> 'walk')) with ordinality x(value, i) where jsonb_typeof(x.value) = 'object' and coalesce(x.value ->> 'id', '') <> ''
            and not exists (select 1 from jsonb_array_elements(wk) y where y.value ->> 'id' = x.value ->> 'id'));
        q := p || case when q ? 'signups' then jsonb_build_object('signups', q -> 'signups') else '{}'::jsonb end
          || case when p ? 'walk' or q ? 'walk' then jsonb_build_object('walk', wk) else '{}'::jsonb end
          || case when lower(trim(regexp_replace(coalesce(p ->> 'run', ''), '\s+', ' ', 'g'))) = any(coalesce(names, '{}')) then (select coalesce(jsonb_object_agg(f.key, f.value), '{}'::jsonb) from jsonb_each(q) f
               where f.key in ('people','sales','copiesSold','partners','raised','note','planNote','loggedAt','editAt') or (f.key = 'plan' and f.value = 'false'::jsonb)) else '{}'::jsonb end;
      elsif r = 2 then q := q || jsonb_build_object('site', p -> 'site'); end if;
      ps := public.list_of(p -> 'signups'); po := public.list_of(p -> 'out'); qo := public.list_of(q -> 'out');
      -- the sign-ups as sent, and the ones left out: put back in their place below store manager, else moved to "out".
      -- Front desk's of the ones already there keep everything but "Paid?", "Has the book", "Here" and the copies wanted,
      -- and the head count ("qty") on one they took or at an event they run.
      -- One sign-up per id; ones without an id pair up by what they say, so sending a list again never makes it longer.
      with a as (select distinct on (k) * from (select value v, i, coalesce('i:' || (value ->> 'id'), 'j:' || value::text || '#' || row_number() over (partition by value order by i)) k
             from jsonb_array_elements(ps) with ordinality s(value, i) where jsonb_typeof(value) = 'object') z order by k, i),
           b as (select distinct on (k) * from (select value v, i, coalesce('i:' || (value ->> 'id'), 'j:' || value::text || '#' || row_number() over (partition by value order by i)) k
             from jsonb_array_elements(public.list_of(q -> 'signups')) with ordinality x(value, i) where jsonb_typeof(value) = 'object') z order by k, i),
           m as (select a.v av, b.v bv, coalesce(b.i::numeric, a.i - 0.5) ord from a full join b using (k))
      select coalesce(jsonb_agg(case when bv is null then av when r = 1 and av is not null then (av - array['paid','got','here','want']) || (select coalesce(jsonb_object_agg(f.key, f.value), '{}'::jsonb) from jsonb_each(bv) f where (f.key in ('paid','got','here') and jsonb_typeof(f.value) in ('boolean','string','null') or f.key = 'want' and jsonb_typeof(f.value) = 'number'
                 -- the head count: whoever runs the event, or took that sign-up (security read v461)
                 or f.key = 'qty' and f.value::text ~ '^[1-9][0-9]{0,2}$' and (lower(trim(regexp_replace(coalesce(p ->> 'run', ''), '\s+', ' ', 'g'))) = any(coalesce(names, '{}'))
                   or lower(trim(regexp_replace(coalesce(av ->> 'by', ''), '\s+', ' ', 'g'))) = any(coalesce(names, '{}')))) and length(f.value::text) <= 40) else bv end order by ord)
               filter (where bv is not null or r < 3), '[]'::jsonb),
             coalesce(jsonb_agg(av || jsonb_build_object('gone', gone) order by ord) filter (where bv is null and r = 3), '[]'::jsonb)
        into qs, ps from m;
      if r < 3 then qo := po;
      else
        qo := po || (select coalesce(jsonb_agg((x.value - 'gone') || jsonb_build_object('gone', gone) order by x.i), '[]'::jsonb) from jsonb_array_elements(qo) with ordinality x(value, i)
                      where jsonb_typeof(x.value) = 'object' and not exists (select 1 from jsonb_array_elements(po) y where y.value ->> 'id' is not distinct from x.value ->> 'id'))
          || (select coalesce(jsonb_agg(s.value order by s.i), '[]'::jsonb) from jsonb_array_elements(ps) with ordinality s(value, i)
                where not exists (select 1 from jsonb_array_elements(qo) y where y.value ->> 'id' is not distinct from s.value ->> 'id'));
      end if;
      if p ? 'signups' or q ? 'signups' then q := q || jsonb_build_object('signups', qs); end if;
      q := q - 'out' || case when qo = '[]'::jsonb and not p ? 'out' then '{}'::jsonb else jsonb_build_object('out', qo) end;
    end if;
    out := out || q;
  end loop;
  return to_jsonb(out);
end $$;
revoke all on function public.events_keep(jsonb, jsonb, int, text, text[]) from public, anon, authenticated;
revoke all on function public.event_was(jsonb) from public, anon, authenticated;
revoke all on function public.event_mark(jsonb) from public, anon, authenticated;

-- what someone below manager gets of these two: no names on cards, none of the marks above; no seller or money on a visit
create or replace function public.gift_mask(d jsonb) returns jsonb language sql immutable as $$
  select coalesce(jsonb_object_agg(s.key, case when jsonb_typeof(s.value -> 'cards') = 'array' then s.value || jsonb_build_object('cards',
    (select coalesce(jsonb_agg(case when jsonb_typeof(c.value -> 'hist') = 'array' then (c.value - array['who','lg','late','chk','seen']) || jsonb_build_object('hist',
        (select coalesce(jsonb_agg((h.value - array['lg','late','chk','seen']) || case when h.value ->> 'note' like 'Name: %' then '{"note":"Name changed"}'::jsonb else '{}'::jsonb end order by h.i), '[]'::jsonb) from jsonb_array_elements(c.value -> 'hist') with ordinality h(value, i)))
      else c.value - array['who','lg','late','chk','seen'] end order by c.i), '[]'::jsonb) from jsonb_array_elements(s.value -> 'cards') with ordinality c(value, i) where jsonb_typeof(c.value) = 'object')) else s.value end), '{}'::jsonb) from jsonb_each(d) s $$;
create or replace function public.visit_mask(d jsonb) returns jsonb language sql immutable as $$
  select coalesce(jsonb_object_agg(s.key, case when jsonb_typeof(s.value -> 'visits') = 'array' then s.value || jsonb_build_object('visits',
    (select coalesce(jsonb_agg(v.value - array['cost','lg','late'] order by v.i), '[]'::jsonb) from jsonb_array_elements(s.value -> 'visits') with ordinality v(value, i) where jsonb_typeof(v.value) = 'object')) else s.value end), '{}'::jsonb) from jsonb_each(d) s $$;
revoke all on function public.gift_keep(jsonb, jsonb, int, text, text, jsonb, jsonb, numeric), public.gift_lines(jsonb, jsonb, int, text, text, numeric) from public, anon, authenticated;

-- "While you were away" (handbook.<location>.awayLog) after a save below store manager. What someone decided at the counter
-- stays: who, when, what, the amount, the limit and whether the owner looked at it. They can still send it to the owner, add
-- a note or the customer's phone, and take it back. That it was given as store credit instead (gc, repl) comes from a manager. The newest 200 are kept, and every one the owner hasn't looked at yet;
-- one save adds 200 at most.
create or replace function public.decided_keep(ol jsonb, nl jsonb) returns jsonb language sql immutable as $$
  with a as (select distinct on (k) * from (select e.value v, e.i, coalesce('i:' || (e.value ->> 'id'), 'j:' || e.value::text) k from jsonb_array_elements(case when jsonb_typeof(ol) = 'array' then ol else '[]'::jsonb end) with ordinality e(value, i) where jsonb_typeof(e.value) = 'object') z order by k, i),
  b as (select distinct on (k) * from (select e.value v, e.i, coalesce('i:' || (e.value ->> 'id'), 'j:' || e.value::text) k from jsonb_array_elements(case when jsonb_typeof(nl) = 'array' then nl else '[]'::jsonb end) with ordinality e(value, i) where jsonb_typeof(e.value) = 'object') z order by k, i),
  x as (
    select coalesce(b.i::numeric, a.i - 0.5) ord, case when a.v is null then (b.v - array['gc','repl']) || '{"seen":false}'::jsonb when b.v is null or a.v = b.v then a.v
      else a.v || (b.v - array['id','at','by','sit','amt','ok','lim','again','seen','seenBy','seenAt','gc','repl'])
        || (select coalesce(jsonb_object_agg(f, a.v -> f), '{}'::jsonb) from unnest(array['note','undone','sent','askId','cashAsk','phone'] || case when coalesce(a.v ->> 'sent', '') <> '' then array['how','paid','ans','res','stop'] else '{}'::text[] end) f where coalesce(a.v ->> f, '') not in ('', 'false')) end v,
      a.v is not null and coalesce(a.v ->> 'seen', 'false') <> 'true' waits, a.v is null fresh
      from a full join b using (k)),
  y as (select *, row_number() over (order by ord) rn, row_number() over (partition by fresh order by ord) nth from x)
  select coalesce(jsonb_agg(v order by rn), '[]'::jsonb) from y where waits or case when fresh then nth <= 200 else rn <= 200 end $$;

-- Social posts (area 'social') after a save below store manager. The settings are the owner's; someone on the social team still
-- marks comments done. A post needs an OK: written or changed here it waits, unless the owner lets this person post without one
-- at that store (me: their login and names); moved to another store, at both. One that has the OK can be marked as posted.
create or replace function public.social_keep(o jsonb, n jsonb, me text[]) returns jsonb language plpgsql immutable as $$
declare os jsonb := case when jsonb_typeof(o -> 'settings') = 'object' then o -> 'settings' else '{}'::jsonb end; ns jsonb := n -> 'settings'; s text; h jsonb; out jsonb := '[]'::jsonb; e record; p jsonb; q jsonb; st text; free boolean; nm text;
        what constant text[] := array['caption','photo','nets','item','kind','site'];
begin
  for s in select jsonb_object_keys(os) loop
    h := ns #> array[s, 'hub'];
    if jsonb_typeof(os #> array[s, 'hub']) = 'object' and jsonb_typeof(h) = 'object' then
      os := jsonb_set(os, array[s, 'hub'], (os #> array[s, 'hub']) || (select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) from jsonb_each(h) where key in ('done','seen'))); end if;
  end loop;
  n := (n - 'settings') || case when o ? 'settings' then jsonb_build_object('settings', os) else '{}'::jsonb end;
  if jsonb_typeof(n -> 'posts') is distinct from 'array' then return n; end if;
  for e in select x.value as x, y.p from jsonb_array_elements(n -> 'posts') with ordinality x(value, i)
             left join (select distinct on (value ->> 'id') value ->> 'id' id, value p from jsonb_array_elements(case when jsonb_typeof(o -> 'posts') = 'array' then o -> 'posts' else '[]'::jsonb end) order by value ->> 'id') y on y.id = x.value ->> 'id' order by x.i loop
    p := e.p; q := e.x;
    if jsonb_typeof(q) = 'object' and p is distinct from q then
      st := coalesce(q ->> 'status', 'waiting'); free := true;
      foreach s in array array[coalesce(p ->> 'site', q ->> 'site', ''), coalesce(q ->> 'site', '')] loop
        h := os #> array[s, 'hub']; nm := null;
        select coalesce(nullif(trim(t.value ->> 'who'), ''), me[1]) into nm from jsonb_array_elements(case when jsonb_typeof(h -> 'team') = 'array' then h -> 'team' else '[]'::jsonb end) t
         where t.value ->> 'post' = 'true' and (lower(trim(t.value ->> 'email')) = any(me) or lower(trim(t.value ->> 'who')) = any(me)) limit 1;
        free := free and h ->> 'on' is distinct from 'false' and nm is not null;
      end loop;
      if st in ('approved','posted') and p ->> 'status' in ('approved','posted') and not exists (select 1 from unnest(what) f where coalesce(q -> f, 'null'::jsonb) <> coalesce(p -> f, 'null'::jsonb)) then
        q := q || case when p ->> 'status' = 'posted' then '{"status":"posted"}'::jsonb else '{}'::jsonb end;
      elsif st in ('approved','posted') and free then q := q || jsonb_build_object('okBy', nm || ' (no OK needed)');
      elsif st = 'waiting' or p is null or p ->> 'status' in ('approved','posted') then q := q || '{"status":"waiting"}'::jsonb;
      else q := q || jsonb_build_object('status', coalesce(p -> 'status', '"waiting"'::jsonb)); end if;
      if not (q ->> 'status' in ('approved','posted') and free) then
        q := (q - array['okBy','okAt']) || (select coalesce(jsonb_object_agg(f, p -> f), '{}'::jsonb) from unnest(array['okBy','okAt']) f where p ? f); end if;
    end if;
    out := out || jsonb_build_array(q);
  end loop;
  return n || jsonb_build_object('posts', out);
end $$;

-- Teach your store (area 'knowhow': items, places, skip, asks, learn) after a save below owner (Jan 1 2027).
-- An ask ("I need the owner", an over-limit refund) stays as it was written: who asked, what, when. Only a time fix its own person
-- adds to may change while it waits. What counts as an answer is marked by the database (ansRank: 4 the owner's login, 3 a store
-- manager's, 1 closed by the person who asked or by Front desk), and repliedBy is someone that login may write as.
--   below store manager : how-tos, places and answers stay as they are. They may ask, take their own ask back, close one
--                         ("Solved it myself", "I gave the cash"; not a time fix or a day off) and undo that.
--   store manager       : answers asks, but not their own time fix or day off, and never changes an answer of the owner's.
--   lessons (learn)     : a level only goes up; the sign-off (4) is a store manager's.
-- An answered ask left out of a save (the app keeps about 50) goes away once it is 30 days old.
-- mine: this login's own names; others: names on Team that are surely someone else's; floor: names below store manager.
create or replace function public.ask_open(x jsonb) returns boolean language sql immutable as $$ select coalesce(x ->> 'done', '') = '' $$;
create or replace function public.ask_time(x jsonb) returns boolean language sql immutable as $$
  select coalesce(x ->> 'q', '') ~ '^(TODAY: )?TIME FIX:' or coalesce(x ->> 'off', '') <> '' $$;
create or replace function public.know_keep(ol jsonb, nl jsonb, r int, who text, mine text[], others text[], floor text[]) returns jsonb language plpgsql stable as $$
declare out jsonb[] := '{}'; e record; p jsonb; q jsonb; c jsonb; own boolean; notme boolean; tm boolean; nm text; t timestamptz; pr int;
        ans constant text[] := array['done','reply','repliedBy','repliedAt','offOk','offNo','ansRank']; fixed constant text[] := ans || array['id','site','by','back','off','offTo','pid','test','auto'];
begin
  for e in
    with a as (select distinct on (k) * from (select value v, i, coalesce('i:' || (value ->> 'id'), 'j:' || value::text) k from jsonb_array_elements(public.list_of(ol)) with ordinality x(value, i) where jsonb_typeof(value) = 'object') z order by k, i),
         b as (select distinct on (k) * from (select value v, i, coalesce('i:' || (value ->> 'id'), 'j:' || value::text) k from jsonb_array_elements(public.list_of(nl)) with ordinality x(value, i) where jsonb_typeof(value) = 'object') z order by k, i)
    select a.v p, b.v q from a full join b using (k) order by coalesce(b.i::numeric, a.i - 0.5)
  loop
    p := e.p; q := e.q;
    if p = q then out := out || p; continue; end if;
    pr := case when jsonb_typeof(p -> 'ansRank') = 'number' then (p ->> 'ansRank')::numeric::int end;
    if q is null then
      t := coalesce(public.clock_ts(p ->> 'repliedAt'), public.clock_ts(p ->> 'at'));
      if public.ask_open(p) or coalesce(t, now()) > now() - interval '30 days' then if r < 3 or pr = 4 then out := out || p; end if; end if;
      continue;
    end if;
    c := coalesce(p, q - ans - 'back'); nm := lower(trim(coalesce(c ->> 'by', '')));
    own := nm = any(mine) or nm = lower(who); notme := nm = any(others); tm := public.ask_time(c);
    if p is not null and public.ask_open(p) and tm and public.ask_time(q) and not notme then c := p || (q - fixed); end if;
    -- the answer
    if coalesce(q ->> 'done', '') not in ('', 'back') then
      if (select coalesce(jsonb_object_agg(f, q -> f), '{}'::jsonb) from unnest(array_remove(ans, 'ansRank')) f where q ? f) is distinct from
         (select coalesce(jsonb_object_agg(f, p -> f), '{}'::jsonb) from unnest(array_remove(ans, 'ansRank')) f where p ? f)
         and (p is null or public.ask_open(p) or (coalesce(pr, 0) <> 4 and (r = 3 or pr = 1)))
         and ((r < 3 and not tm and q ->> 'done' = 'reply') or (r = 3 and not (own and tm))) then
        t := public.clock_ts(q ->> 'repliedAt'); nm := trim(coalesce(q ->> 'repliedBy', ''));
        c := (c - ans) || jsonb_build_object('done', left(q ->> 'done', 60), 'ansRank', case when r = 3 and not own then 3 else 1 end,
            'repliedBy', case when nm <> '' and (lower(nm) = any(mine) or lower(nm) = lower(who) or (r < 3 and lower(nm) = any(floor))) then nm else who end,
            'repliedAt', case when t is null or t > now() + interval '5 minutes' then public.clock_text(now()) else q ->> 'repliedAt' end)
          || case when q ? 'reply' then jsonb_build_object('reply', left(q ->> 'reply', 1200)) else '{}'::jsonb end
          || case when r = 3 then (select coalesce(jsonb_object_agg(f, true), '{}'::jsonb) from unnest(array['offOk','offNo']) f where q ->> f = 'true') else '{}'::jsonb end;
      end if;
    elsif p is not null and not public.ask_open(p) and coalesce(q ->> 'done', '') = '' and coalesce(p ->> 'back', '') = '' and (pr = 1 or (r = 3 and coalesce(pr, 0) <> 4)) then c := c - ans; -- Undo
    end if;
    -- taken back by the person who asked
    if coalesce(q ->> 'back', '') <> '' and coalesce(c ->> 'back', '') = '' and not notme then
      c := c || jsonb_build_object('back', left(q ->> 'back', 40)) || case when public.ask_open(c) then '{"done":"back"}'::jsonb else '{}'::jsonb end; end if;
    out := out || c;
  end loop;
  return to_jsonb(out);
end $$;
create or replace function public.learn_keep(o jsonb, n jsonb, r int, others text[]) returns jsonb language sql immutable as $$
  with a as (select p.key nm, l.key id, l.value v from jsonb_each(case when jsonb_typeof(o) = 'object' then o else '{}'::jsonb end) p, jsonb_each(case when jsonb_typeof(p.value) = 'object' then p.value else '{}'::jsonb end) l),
       b as (select p.key nm, l.key id, l.value v, case when jsonb_typeof(l.value -> 'lvl') = 'number' then (l.value ->> 'lvl')::numeric else 0 end lv
              from jsonb_each(case when jsonb_typeof(n) = 'object' then n else '{}'::jsonb end) p, jsonb_each(case when jsonb_typeof(p.value) = 'object' then p.value else '{}'::jsonb end) l),
       c as (select nm, id, case when b.v is null or b.lv not in (1, 2, 3, 4) or (r < 3 and (b.lv = 4 or lower(trim(nm)) = any(others)))
                or (a.v is not null and b.lv <= case when jsonb_typeof(a.v -> 'lvl') = 'number' then (a.v ->> 'lvl')::numeric else 0 end) then a.v else b.v end v from a full join b using (nm, id)),
       d as (select nm, jsonb_object_agg(id, v) v from c where v is not null group by nm)
  select coalesce(jsonb_object_agg(nm, v), '{}'::jsonb) from d $$;
-- the owner's own save: an answer given or changed here is the owner's
create or replace function public.know_owner(ol jsonb, nl jsonb) returns jsonb language sql immutable as $$
  select coalesce(jsonb_agg(case when jsonb_typeof(x.value) is distinct from 'object' then x.value
      when public.ask_open(x.value) or x.value ->> 'done' = 'back' then x.value - 'ansRank'
      when p.v is not null and (p.v ->> 'done', p.v ->> 'reply', p.v ->> 'repliedBy', p.v ->> 'repliedAt') is not distinct from (x.value ->> 'done', x.value ->> 'reply', x.value ->> 'repliedBy', x.value ->> 'repliedAt')
        then (x.value - 'ansRank') || case when p.v ? 'ansRank' then jsonb_build_object('ansRank', p.v -> 'ansRank') else '{}'::jsonb end
      else x.value || '{"ansRank":4}'::jsonb end order by x.i), '[]'::jsonb)
    from jsonb_array_elements(public.list_of(nl)) with ordinality x(value, i)
      left join (select distinct on (value ->> 'id') value ->> 'id' id, value v from jsonb_array_elements(public.list_of(ol)) where jsonb_typeof(value) = 'object') p on p.id = x.value ->> 'id' $$;
revoke all on function public.know_keep(jsonb, jsonb, int, text, text[], text[], text[]), public.learn_keep(jsonb, jsonb, int, text[]), public.know_owner(jsonb, jsonb) from public, anon, authenticated;

-- fixp14 (p29): a call-out on a short day. Below store manager, the person in charge today (shifts.charge[site][the store's
-- day], named with their own login's team id) or a shift lead may mark that someone else on today's schedule called out
-- (out sick or out: the shift stays, open), and take back a mark they made themselves. That day's out record (Timesheets)
-- comes with it, never with paid hours. Nothing else on the schedule, no other day, and never their own shift. w: the shifts
-- area as it was; n: as sent. Returns sched and away as kept (only when something was allowed), stamped by the database.
create or replace function public.callout_keep(w jsonb, n jsonb, r int, mine text[], names text[], me text) returns jsonb language plpgsql stable as $$
declare s text; d text; c jsonb; os jsonb; ns jsonb; x jsonb; y jsonb; o jsonb; L jsonb; marked text[]; cleared text[]; ch boolean := false;
  sched jsonb := case when jsonb_typeof(w -> 'sched') = 'object' then w -> 'sched' end;
  away jsonb := case when jsonb_typeof(w -> 'away') = 'object' then w -> 'away' else '{}'::jsonb end;
  ts constant text := to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
begin
  if sched is null or r not in (1, 2) or jsonb_typeof(n) is distinct from 'object' then return '{}'::jsonb; end if;
  for s in select jsonb_object_keys(sched) loop
    d := to_char(now() at time zone public.store_tz(s), 'YYYY-MM-DD'); c := w #> array['charge', s, d];
    if not (r = 2 or (jsonb_typeof(c) = 'object' and (c ->> 'pid' = any(mine) or (coalesce(c ->> 'pid', '') = '' and lower(trim(c ->> 'n')) = any(names))))) then continue; end if;
    os := sched -> s; ns := n #> array['sched', s];
    if jsonb_typeof(os) is distinct from 'array' or jsonb_typeof(ns) is distinct from 'array' then continue; end if;
    L := '[]'::jsonb; marked := '{}'; cleared := '{}';
    for x in select e.value from jsonb_array_elements(os) e loop
      y := null;
      if jsonb_typeof(x) = 'object' and x ->> 'date' = d and coalesce(x ->> 'id', '') <> '' then
        select e.value into y from jsonb_array_elements(ns) e where jsonb_typeof(e.value) = 'object' and e.value ->> 'id' = x ->> 'id' limit 1; end if;
      if y is null or (y - array['who','out']) is distinct from (x - array['who','out']) then null;
      -- marked out: someone else's shift, not marked yet
      elsif coalesce(x ->> 'who', '') <> '' and not x ? 'out' and lower(trim(x ->> 'who')) <> all(names) and coalesce(y ->> 'who', '') = ''
          and jsonb_typeof(y -> 'out') = 'object' and y #>> '{out,who}' = x ->> 'who' and y #>> '{out,why}' in ('sick', 'other') then
        x := x || jsonb_build_object('who', null, 'out', jsonb_build_object('who', x ->> 'who', 'why', y #>> '{out,why}', 'at', ts, 'by', me));
        marked := marked || lower(trim(x #>> '{out,who}')); ch := true;
      -- Undo: a mark this login made, the shift back to the same person
      elsif coalesce(x ->> 'who', '') = '' and jsonb_typeof(x -> 'out') = 'object' and lower(trim(x #>> '{out,by}')) = any(names)
          and y ->> 'who' = x #>> '{out,who}' and not y ? 'out' then
        cleared := cleared || lower(trim(x #>> '{out,who}')); x := (x - 'out') || jsonb_build_object('who', x #>> '{out,who}'); ch := true;
      end if;
      L := L || jsonb_build_array(x);
    end loop;
    if marked = '{}' and cleared = '{}' then continue; end if;
    sched := sched || jsonb_build_object(s, L);
    -- the day's out record: a mark taken back takes its own record (made today by this login, no hours) with it
    o := case when jsonb_typeof(away -> s) = 'array' then away -> s else '[]'::jsonb end;
    select coalesce(jsonb_agg(e.value order by e.i), '[]'::jsonb) into L from jsonb_array_elements(o) with ordinality e(value, i)
     where not (jsonb_typeof(e.value) = 'object' and e.value ->> 'date' = d and lower(trim(e.value ->> 'who')) = any(cleared)
       and lower(trim(e.value ->> 'by')) = any(names) and coalesce(e.value ->> 'hours', '') in ('', '0') and not e.value ? 'hoursAsk');
    -- a new mark adds one record for that person and day, when none is there yet; only these fields, no hours
    select L || coalesce(jsonb_agg(z.v), '[]'::jsonb) into L from (
      select distinct on (lower(trim(e.value ->> 'who'))) jsonb_strip_nulls(jsonb_build_object('id', left(e.value ->> 'id', 40), 'who', e.value ->> 'who',
               'pid', (select t.id from public.team_rows() t where t.site = s and t.id = e.value ->> 'pid' and t.n = lower(trim(e.value ->> 'who'))),
               'date', d, 'why', e.value ->> 'why', 'start', left(e.value ->> 'start', 5), 'end', left(e.value ->> 'end', 5), 'at', ts, 'by', me)) v
        from jsonb_array_elements(case when jsonb_typeof(n #> array['away', s]) = 'array' then n #> array['away', s] else '[]'::jsonb end) e
       where jsonb_typeof(e.value) = 'object' and e.value ->> 'date' = d and coalesce(e.value ->> 'id', '') <> '' and e.value ->> 'why' in ('sick', 'other')
         and lower(trim(e.value ->> 'who')) = any(marked)
         and not exists (select 1 from jsonb_array_elements(L) q where q.value ->> 'id' = e.value ->> 'id' or (q.value ->> 'date' = d and lower(trim(q.value ->> 'who')) = lower(trim(e.value ->> 'who'))))) z;
    away := away || jsonb_build_object(s, L);
  end loop;
  return case when ch then jsonb_build_object('sched', sched, 'away', away) else '{}'::jsonb end;
end $$;
revoke all on function public.callout_keep(jsonb, jsonb, int, text[], text[], text) from public, anon, authenticated;

-- Times written down on the store tablet with no internet (shifts.offClock) are wage records. A save below owner can add
-- them, but not change one, and one that goes missing without being in that person's hours (or waiting for an OK) is kept in
-- shifts.offGone with who and when. ow, nw: written down before and after; og, ng: taken off before and after.
-- Returns {wait, gone}.
create or replace function public.wrote_keep(ow jsonb, nw jsonb, og jsonb, ng jsonb, pun jsonb, ok jsonb, r int, who text) returns jsonb language sql volatile as $$
  with o as (select value v from jsonb_array_elements(public.list_of(ow)) where jsonb_typeof(value) = 'object'),
       -- a new one needs an id, a person, in or out, and a real time, and keeps only those
       n as (select coalesce(o.v, jsonb_build_object('id', x.value -> 'id', 'pid', x.value -> 'pid', 'n', x.value -> 'n', 'kind', x.value -> 'kind', 'at', x.value -> 'at')) v, x.i
               from jsonb_array_elements(public.list_of(nw)) with ordinality x(value, i) left join lateral (select o.v from o where o.v ->> 'id' = x.value ->> 'id' limit 1) o on true
              where jsonb_typeof(x.value) = 'object' and (o.v is not null or (
                (select bool_and(jsonb_typeof(x.value -> f) is not distinct from 'string' and length(trim(x.value ->> f)) between 1 and 80) from unnest(array['id','pid','n','kind','at']) f)
                and x.value ->> 'kind' in ('in', 'out') and public.clock_ts(x.value ->> 'at') is not null))),
       g as (select value v from jsonb_array_elements(public.list_of(og)) where jsonb_typeof(value) = 'object'),
       had as (select value v from jsonb_array_elements(public.list_of(pun) || public.list_of(ok)) where jsonb_typeof(value) = 'object'),
       lost as (select o.v from o where coalesce(o.v ->> 'id', '') <> '' and public.clock_ts(o.v ->> 'at') is not null and not exists (select 1 from n where n.v ->> 'id' = o.v ->> 'id')
         and not exists (select 1 from g where g.v ->> 'id' = o.v ->> 'id')
         and not exists (select 1 from had h where h.v ->> 'pid' = o.v ->> 'pid' and public.ts_of(h.v ->> 'in') <= public.ts_of(o.v ->> 'at')
           and (h.v ->> 'out' is null and o.v ->> 'kind' = 'in' or public.ts_of(h.v ->> 'out') >= public.ts_of(o.v ->> 'at'))))
  select jsonb_build_object(
    'wait', coalesce((select jsonb_agg(n.v order by n.i) from n), '[]'::jsonb),
    -- a manager's Undo puts it back on the list and takes it off this one
    'gone', coalesce((select jsonb_agg(g.v) from g where not (r = 3 and exists (select 1 from n where n.v ->> 'id' = g.v ->> 'id'))), '[]'::jsonb)
      || coalesce((select jsonb_agg(l.v || jsonb_build_object('no', jsonb_build_object('by', coalesce(nullif(who, ''), 'this tablet'), 'at', public.clock_text(now())))) from lost l), '[]'::jsonb)) $$;
revoke all on function public.wrote_keep(jsonb, jsonb, jsonb, jsonb, jsonb, jsonb, int, text) from public, anon, authenticated;

create or replace function public.app_docs_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare r int := public.role_rank(public.my_role()); was jsonb := '{}'::jsonb; o int; n int; s text; ot jsonb; nt jsonb; mine text[]; names text[]; own jsonb; pun jsonb; ask jsonb := '{}'::jsonb; me text; em text; sent jsonb;
begin
  -- signed-in staff, shift leads and (for their own pay, time and levels) store managers; the owner, the add-only note link
  -- and timers are not limited here
  if r = 4 and new.key = 'knowhow' and jsonb_typeof(new.data -> 'asks') = 'array' and coalesce(current_setting('stube.restoring', true), '') <> 'on' then
    new.data := new.data || jsonb_build_object('asks', public.know_owner(case when tg_op = 'UPDATE' then old.data -> 'asks' end, new.data -> 'asks')); end if;
  if r not in (1, 2, 3) then return new; end if;
  -- the very first save of an area is checked against an empty one, so later saves don't protect something made up
  if tg_op = 'UPDATE' then
    if old.data is not distinct from new.data then return new; end if;
    was := case when jsonb_typeof(old.data) = 'object' then old.data else '{}'::jsonb end;
    if r < 3 then
      o := length(old.data::text); n := length(new.data::text);
      if o > 4000 and n < o / 2 then raise exception 'big-removal' using hint = 'Ask a store manager to make big clean-ups.'; end if;
    end if;
  end if;
  if new.key = 'shifts' then
    mine := public.my_own_ids(); names := public.my_names(false); me := coalesce(public.my_name(), '');
    -- levels
    if jsonb_typeof(new.data) is distinct from 'object' then new.data := '{}'::jsonb; end if;
    ot := public.team_map(was -> 'team'); nt := public.team_map(new.data -> 'team');
    if was ? 'team' or new.data ? 'team' then
      select coalesce(jsonb_object_agg(z.k, public.team_keep(ot -> z.k, nt -> z.k, r, mine)), '{}'::jsonb) into nt
        from (select jsonb_object_keys(ot) k union select jsonb_object_keys(nt)) z;
      new.data := new.data || jsonb_build_object('team', nt);
    end if;
    -- clock settings (phone clock-in, tablet lock time) are a manager's
    if r < 3 then new.data := (new.data - 'opts') || coalesce((select jsonb_build_object('opts', was -> 'opts') where was ? 'opts'), '{}'::jsonb); end if;
    -- so are the schedule, its closed days and "Opening alone" (staff ask on their phone, and a manager answers), and who was out
    -- sick or off: its paid hours are pay (Dec 31); and who is in charge today (Jan 1 2027, app/shifts.js chargePick)
    -- (fixp14: except a call-out today by the person in charge or a shift lead, callout_keep)
    if r < 3 then
      sent := new.data;
      new.data := (new.data - array['away','closed','openNote','sched','charge']) || case when new.data ? 'sched' then '{"sched":{}}'::jsonb else '{}'::jsonb end
        || (select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) from jsonb_each(was) where key in ('away','closed','openNote','sched','charge'))
        || public.callout_keep(was, sent, r, mine, names, me);
    elsif new.data ? 'away' or was ? 'away' then
      ot := case when jsonb_typeof(was -> 'away') = 'object' then was -> 'away' else '{}'::jsonb end; pun := case when jsonb_typeof(new.data -> 'away') = 'object' then new.data -> 'away' else '{}'::jsonb end;
      select coalesce(jsonb_object_agg(z.k, public.away_keep(ot -> z.k, pun -> z.k, nt -> z.k, mine, names)), '{}'::jsonb) into pun from (select jsonb_object_keys(ot) k union select jsonb_object_keys(pun)) z;
      new.data := new.data || jsonb_build_object('away', pun);
    end if;
    -- the time clock
    ot := case when jsonb_typeof(was -> 'punches') = 'object' then was -> 'punches' else '{}'::jsonb end; pun := case when jsonb_typeof(new.data -> 'punches') = 'object' then new.data -> 'punches' else '{}'::jsonb end;
    for s in select z.k from (select jsonb_object_keys(ot) k union select jsonb_object_keys(pun)) z order by 1 loop
      own := public.clock_keep(ot, pun, s, nt, r, mine, names, me);
      pun := pun || jsonb_build_object(s, own -> 'punches');
      if own -> 'asks' <> '[]'::jsonb then ask := ask || jsonb_build_object(s, own -> 'asks'); end if;
    end loop;
    if new.data ? 'punches' or pun <> '{}'::jsonb then new.data := new.data || jsonb_build_object('punches', pun); end if;
    -- the asks for an OK
    if new.data ? 'pendOK' or was ? 'pendOK' or ask <> '{}'::jsonb then
      ot := case when jsonb_typeof(was -> 'pendOK') = 'object' then was -> 'pendOK' else '{}'::jsonb end; pun := case when jsonb_typeof(new.data -> 'pendOK') = 'object' then new.data -> 'pendOK' else '{}'::jsonb end;
      select coalesce(jsonb_object_agg(z.k, public.asks_keep(ot -> z.k, pun -> z.k, r, nt -> z.k, mine, names, me, ask -> z.k)), '{}'::jsonb) into pun
        from (select jsonb_object_keys(ot) k union select jsonb_object_keys(pun) union select jsonb_object_keys(ask)) z;
      new.data := new.data || jsonb_build_object('pendOK', pun);
    end if;
    -- times written down with no internet
    if was ? 'offClock' or was ? 'offGone' or new.data ? 'offClock' or new.data ? 'offGone' then
      ot := '{}'::jsonb; pun := '{}'::jsonb;
      for s in select distinct k from (select was -> 'offClock' d union all select was -> 'offGone' union all select new.data -> 'offClock') z, jsonb_object_keys(case when jsonb_typeof(z.d) = 'object' then z.d else '{}'::jsonb end) k loop
        own := public.wrote_keep(was #> array['offClock', s], new.data #> array['offClock', s], was #> array['offGone', s], new.data #> array['offGone', s],
          new.data #> array['punches', s], new.data #> array['pendOK', s], r, me);
        ot := ot || jsonb_build_object(s, own -> 'wait'); if own -> 'gone' <> '[]'::jsonb then pun := pun || jsonb_build_object(s, own -> 'gone'); end if;
      end loop;
      new.data := (new.data - 'offGone') || jsonb_build_object('offClock', ot) || case when pun <> '{}'::jsonb then jsonb_build_object('offGone', pun) else '{}'::jsonb end;
    end if;
  end if;
  -- the owner's settings on Need a decision? (limits, I'm away, who's in charge) are the owner's alone (Dec 25):
  -- anyone else's save keeps them as they were (the app hides the forms too)
  if new.key = 'handbook' then
    if jsonb_typeof(new.data) is distinct from 'object' then new.data := '{}'::jsonb; end if;
    -- also a location left out of the save, so leaving it out isn't a way around the limits
    for s in select z.k from (select key k from jsonb_each(new.data) where jsonb_typeof(value) = 'object' union select key from jsonb_each(was) where jsonb_typeof(value) = 'object' and value ? 'away') z loop
      new.data := jsonb_set(new.data, array[s], ((case when jsonb_typeof(new.data -> s) = 'object' then new.data -> s else '{}'::jsonb end) - 'away')
        || coalesce((select jsonb_build_object('away', was -> s -> 'away') where jsonb_typeof(was -> s) = 'object' and was -> s ? 'away'), '{}'::jsonb));
    end loop;
    -- below store manager also who to call when stuck, and what was already decided at the counter (Dec 31)
    if r < 3 then
      for s in select z.k from (select key k from jsonb_each(new.data) where jsonb_typeof(value) = 'object' union select key from jsonb_each(was) where jsonb_typeof(value) = 'object' and value ?| array['awayLog','stuck']) z loop
        ot := case when jsonb_typeof(was -> s) = 'object' then was -> s else '{}'::jsonb end; nt := case when jsonb_typeof(new.data -> s) = 'object' then new.data -> s else '{}'::jsonb end;
        nt := (nt - 'stuck') || case when ot ? 'stuck' then jsonb_build_object('stuck', ot -> 'stuck') else '{}'::jsonb end;
        if (ot ? 'awayLog' or nt ? 'awayLog') and ot -> 'awayLog' is distinct from nt -> 'awayLog' then nt := nt || jsonb_build_object('awayLog', public.decided_keep(ot -> 'awayLog', nt -> 'awayLog')); end if;
        new.data := new.data || jsonb_build_object(s, nt);
      end loop;
    end if;
  end if;
  -- a manager's own pay: only the owner sets it (Team hides the button too)
  if new.key = 'pay' and r = 3 then
    if jsonb_typeof(new.data) is distinct from 'object' then new.data := '{}'::jsonb; end if;
    ot := case when jsonb_typeof(was -> 'people') = 'object' then was -> 'people' else '{}'::jsonb end; em := lower(coalesce(auth.jwt() ->> 'email', ''));
    nt := case when jsonb_typeof(new.data -> 'people') = 'object' then new.data -> 'people' else '{}'::jsonb end;
    mine := public.my_people();
    if mine <> '{}' then
      foreach s in array mine loop nt := nt || jsonb_build_object(s, ot -> s); end loop;
      -- their login stays on their own entry: not moved onto someone else's
      for s in select key from jsonb_each(nt) where not key = any(mine) and lower(trim(value ->> 'email')) = em loop
        nt := jsonb_set(nt, array[s, 'email'], coalesce(ot #> array[s, 'email'], 'null'::jsonb)); end loop;
    else -- their login isn't linked on Team yet: known by name, so they can be linked (to that entry), but the rate stays
      mine := public.my_own_ids();
      for s in select key from jsonb_each(nt) where lower(trim(value ->> 'email')) = em loop
        if mine = '{}' or s = any(mine) then mine := mine || s; else nt := jsonb_set(nt, array[s, 'email'], coalesce(ot #> array[s, 'email'], 'null'::jsonb)); end if; end loop;
      foreach s in array mine loop
        if jsonb_typeof(nt -> s) is distinct from 'object' then nt := nt || coalesce((select jsonb_build_object(s, ot -> s) where ot ? s), '{}'::jsonb);
        -- Dec 28 security read: the whole old entry stays (rate AND hist, the rate history A.rateOn reads first); only the login comes from the save
        else nt := nt || jsonb_build_object(s, coalesce(case when jsonb_typeof(ot -> s) = 'object' then ot -> s end, '{}'::jsonb) || coalesce((select jsonb_build_object('email', nt #> array[s, 'email']) where nt -> s ? 'email'), '{}'::jsonb)); end if;
      end loop;
    end if;
    -- nobody else is linked to the owner's login: the server would take them for the owner
    for s in select key from jsonb_each(nt) where lower(trim(value ->> 'email')) is distinct from lower(trim(ot -> key ->> 'email'))
        and exists (select 1 from public.desk_members m where m.role = 'owner' and m.email = lower(trim(value ->> 'email'))) loop
      nt := jsonb_set(nt, array[s, 'email'], coalesce(ot #> array[s, 'email'], 'null'::jsonb)); end loop;
    -- every other store manager's and the owner's pay is the owner's to set too (Jan 2 2027): rate, history, tips and the pay lines stay as they were
    for s in select z.k from (select jsonb_object_keys(ot) k union select jsonb_object_keys(nt)) z where not z.k = any(mine)
        and (exists (select 1 from public.desk_members m where m.role in ('owner','manager') and m.email = lower(trim(ot -> z.k ->> 'email'))) -- by their login's level or Team's: linking another login first changes nothing
          or z.k in (select t.id from public.team_rows() t where t.p ->> 'tier' in ('manager','owner'))) loop
      nt := nt || jsonb_build_object(s, (case when jsonb_typeof(nt -> s) = 'object' then nt -> s when jsonb_typeof(ot -> s) = 'object' then ot -> s else '{}'::jsonb end) - array['rate','hist','oppUntil','tipped','log']
        || (select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) from jsonb_each(case when jsonb_typeof(ot -> s) = 'object' then ot -> s else '{}'::jsonb end) where key in ('rate','hist','oppUntil','tipped','log'))); end loop;
    -- pay changed for somebody else always leaves the line the owner is told by, and nobody drops off the list (Dec 31)
    nt := public.pay_told(ot, nt, mine, coalesce(nullif(public.my_name(), ''), em));
    new.data := new.data || jsonb_build_object('people', nt);
    -- the pay schedule and the record of its changes are the owner's (Dec 31): a manager's save keeps both as they were
    new.data := (new.data - 'period' - 'setLog') || (select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) from jsonb_each(case when jsonb_typeof(was) = 'object' then was else '{}'::jsonb end) where key in ('period', 'setLog'));
  end if;
  -- what a manager may order each month without asking (cashflow.<location>.stockMoney) is the owner's to set (Jan 2 2027)
  if new.key = 'cashflow' and jsonb_typeof(new.data) = 'object' then
    for s in select z.k from (select key k from jsonb_each(new.data) where jsonb_typeof(value) = 'object' union select key from jsonb_each(was) where jsonb_typeof(value) = 'object' and value ? 'stockMoney') z loop
      new.data := new.data || jsonb_build_object(s, ((case when jsonb_typeof(new.data -> s) = 'object' then new.data -> s else '{}'::jsonb end) - 'stockMoney')
        || coalesce((select jsonb_build_object('stockMoney', was -> s -> 'stockMoney') where jsonb_typeof(was -> s) = 'object' and was -> s ? 'stockMoney'), '{}'::jsonb));
    end loop;
  end if;
  if new.key = 'quests' then new.data := public.quests_keep(was, new.data, r); end if;
  -- the cash drawer: "already trained" is the owner's mark; the rest is a manager's (till_keep)
  if new.key = 'till' then
    if jsonb_typeof(new.data) is distinct from 'object' then new.data := '{}'::jsonb; end if;
    new.data := (new.data - 'vouched') || case when was ? 'vouched' then jsonb_build_object('vouched', was -> 'vouched') else '{}'::jsonb end;
    if r < 3 then
      ot := case when jsonb_typeof(was -> 'sites') = 'object' then was -> 'sites' else '{}'::jsonb end; nt := case when jsonb_typeof(new.data -> 'sites') = 'object' then new.data -> 'sites' else '{}'::jsonb end;
      -- and cash paid out for used books (payout_keep)
      select coalesce(jsonb_object_agg(z.k, public.payout_keep(ot -> z.k, public.till_keep(ot -> z.k, nt -> z.k),
          public.list_of((select d.data #> array[z.k, 'visits'] from public.app_docs d where d.key = 'usedin')))), '{}'::jsonb) into nt
        from (select jsonb_object_keys(ot) k union select jsonb_object_keys(nt)) z;
      new.data := new.data || jsonb_build_object('sites', nt);
    end if;
  end if;
  if new.key in ('gift','usedin') then
    if jsonb_typeof(new.data) is distinct from 'object' then new.data := '{}'::jsonb; end if;
    me := coalesce(nullif(public.my_name(), ''), lower(auth.jwt() ->> 'email'));
    for s in select z.k from (select jsonb_object_keys(was) k union select jsonb_object_keys(new.data)) z loop
      new.data := new.data || jsonb_build_object(s, case when new.key = 'usedin' then public.usedin_keep(was -> s, new.data -> s, r, me, s) else public.gift_keep(was -> s, new.data -> s, r, me, s,
        public.list_of((select d.data #> array[s, 'visits'] from public.app_docs d where d.key = 'usedin')), public.list_of((select d.data #> array[s, 'awayLog'] from public.app_docs d where d.key = 'handbook')),
        coalesce(public.money_of((select d.data #> array[s, 'away', 'lim', 'refund'] from public.app_docs d where d.key = 'handbook')), 25)) end);
    end loop;
  end if;
  -- events and their sign-ups: nothing comes off without a trace (events_keep, Jan 1 2027)
  if new.key = 'events' and tg_op = 'UPDATE' then new.data := public.events_keep(old.data, new.data, r, coalesce(nullif(public.my_name(), ''), lower(auth.jwt() ->> 'email')), public.my_names(false)); end if;
  -- how-tos, the asks with their answers, and who learned what (know_keep, Jan 1 2027)
  if new.key = 'knowhow' then
    if jsonb_typeof(new.data) is distinct from 'object' then new.data := '{}'::jsonb; end if;
    me := coalesce(nullif(public.my_name(), ''), lower(auth.jwt() ->> 'email')); mine := public.my_people(); names := public.my_names(false);
    em := lower(trim(me));
    new.data := (case when r < 3 then was else new.data end) || jsonb_build_object(
      'asks', public.know_keep(was -> 'asks', new.data -> 'asks', r, me, names,
        array(select t.n from public.team_rows() t where mine <> '{}' and t.n <> em and not t.n in (select y.n from public.team_rows() y where y.id = any(mine))),
        array(select t.n from public.team_rows() t where coalesce(t.p ->> 'tier', 'staff') not in ('manager','owner')
          and not t.n in (select y.n from public.team_rows() y where y.p ->> 'tier' in ('manager','owner')))),
      'learn', public.learn_keep(was -> 'learn', new.data -> 'learn', r,
        array(select t.n from public.team_rows() t where mine <> '{}' and t.n <> em and not t.n in (select y.n from public.team_rows() y where y.id = any(mine)))));
  end if;
  if new.key = 'social' and r < 3 then
    if jsonb_typeof(new.data) is distinct from 'object' then new.data := '{}'::jsonb; end if;
    new.data := public.social_keep(was, new.data, array[lower(coalesce(auth.jwt() ->> 'email', ''))] || public.my_names(false));
  end if;
  return new;
end $$;
drop trigger if exists app_docs_guard on public.app_docs;
create trigger app_docs_guard before insert or update on public.app_docs for each row execute function public.app_docs_guard();
drop function if exists public.punch_check(jsonb, jsonb, jsonb); drop function if exists public.own_time_keep(jsonb, jsonb, jsonb, text[], text[], text); drop function if exists public.asks_keep(jsonb, jsonb, int);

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
  lim := case p_kind when 'note-polish' then 60 when 'doc-import' then 40 when 'order-listen' then 100 when 'hear' then 1500 when 'shelf' then 250 else 20 end; -- shelf: one photo per shelf, a whole store is a few hundred. hear: one per pause in the talk
  if public.my_role() = 'owner' then lim := lim * 2; end if;
  -- counted first and only while under the limit, so calls sent at the same moment can't slip past it
  insert into public.ai_usage as u (email, day, kind, n) values (me, d, left(p_kind, 30), 1)
  on conflict (email, day, kind) do update set n = u.n + 1 where u.n < lim returning n into used;
  if used is null then return jsonb_build_object('ok', false, 'limit', lim, 'used', lim); end if;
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
    'staff_private', exists (select 1 from pg_proc where proname = 'read_docs'),
    'members',       (select jsonb_object_agg(role, n) from (select role, count(*) n from public.desk_members group by role) x),
    -- tables anyone on the web could reach if Row Level Security were off (should be none)
    'no_rls',        (select coalesce(jsonb_agg(c.relname), '[]'::jsonb) from pg_class c join pg_namespace s on s.oid = c.relnamespace
                       where s.nspname = 'public' and c.relkind in ('r','p') and not c.relrowsecurity)
  ) into out;
  return out;
end $$;
revoke all on function public.security_status() from public, anon;
grant execute on function public.security_status() to authenticated;

-- 6. Staff logins don't see private numbers (Dec 4 2026) ---------------------------------------------------------------
-- Before this, a Front desk login could read every clock punch, every item cost and every expense.
-- custmem   : customer memory (Dec 4 2026, app/custmem.js): notes, likes, notify-me and not-paid lists, manager and owner only.
--   exp        : expenses are store manager and owner only (like pay and the safe). So is the cash forecast (cashflow).
--   inv, receiving : a Front desk login reads them without "cost" (what the store pays). Its saves keep the costs.
--   usedin, oneoff, intake : the same for used books, one-off items and old and rare books (Dec 9, Dec 17): no "cost" for Front desk; saves keep it.
--   shifts     : a Front desk login sees its own clock punches and who is clocked in right now, not other people's
--                finished hours. Its saves keep everyone else's punches.
-- Below store manager (front desk and shift leads, Dec 24 2026):
--   voice      : the old Team voice posts and check-ins (new ones have their own table): only the ones they wrote.
--   staysafe   : incident reports sent to the manager: only the ones they sent.
--   till       : other people's finished drawer counts are gone. The last one, and today's, stay without the money details,
--                because the next count-in needs what was left in the drawer.
--   intake     : not the owner's private notes on a book.
--   usedin     : the books whole for a shift lead, but not who sold them to us or what that visit cost (Jan 1 2027).
--   gift       : gift cards and store credit by number, with what is left; no names (Jan 1 2027).
-- "They wrote" goes by name, so the login must be linked to a person on Team, and a name two people share hides it.
-- Apart from that, shift leads, managers and the owner see everything as before. The app reads through read_docs(), which does the
-- hiding; Front desk logins can't read those three areas straight from the table any more.
create or replace function public.private_doc(k text) returns boolean language sql immutable as $$
  select k in ('pay','trips','writeoffs','costs','safe','staffnotes','hr','decisions','payroll','opps','handmoney','exp','cashflow','custmem','compare','checkup','stays','household','bizplan','building','loanready') $$;
grant execute on function public.private_doc(text) to authenticated;
-- phones that already hold these areas in full should fetch the shorter copy: count them as changed, once
do $$ begin
  if to_regprocedure('public.mask_rank(text)') is null then
    update public.app_docs set version = version + 1 where key in ('voice','staysafe','till','intake');
  end if;
end $$;
-- the lowest level that gets an area whole (null: everyone who may read it does)
-- Owner draws (Jan 1 2027): an expense in "Owner draw or personal" is the owner's own money. Only the owner's login gets those rows
-- of 'exp' (a store manager's login got them and the app only hid them); a manager's save keeps them as they were (app_docs_unmask).
-- Managers' phones that hold them already fetch the shorter copy: count 'exp' as changed, once.
do $$ begin
  if to_regprocedure('public.draws_mask(jsonb)') is null then update public.app_docs set version = version + 1 where key = 'exp'; end if;
end $$;
create or replace function public.draw_row(x jsonb) returns boolean language sql immutable as $$
  select coalesce(jsonb_typeof(x) = 'object' and x ->> 'cat' = 'Owner draw or personal', false) $$;
create or replace function public.draws_mask(d jsonb) returns jsonb language sql immutable as $$
  select case when jsonb_typeof(d) = 'array' then (select coalesce(jsonb_agg(x.value order by x.i), '[]'::jsonb) from jsonb_array_elements(d) with ordinality x(value, i) where not public.draw_row(x.value)) else d end $$;
create or replace function public.mask_rank(k text) returns int language sql immutable as $$
  select case when k in ('exp','hr','staffnotes','handmoney') then 4 when k in ('voice','staysafe','till','intake','gift','usedin','handbook') then 3 when k in ('inv','receiving','shifts','oneoff') then 2 end $$;
grant execute on function public.mask_rank(text) to authenticated;
create or replace function public.masked_doc(k text) returns boolean language sql immutable as $$
  select public.mask_rank(k) is not null $$;
grant execute on function public.masked_doc(text) to authenticated;
-- the fields a level doesn't get, at any depth
create or replace function public.mask_keys(k text, r int) returns text[] language sql immutable as $$
  select case when k in ('inv','receiving','usedin','oneoff','intake') and r < 2 then array['cost','unitCost','margin'] else '{}'::text[] end
      || case when k = 'intake' and r < 3 then array['ownerNotes'] else '{}'::text[] end $$;

-- removes these keys from every object, at any depth
create or replace function public.strip_keys(j jsonb, ks text[]) returns jsonb language sql immutable as $$
  select case jsonb_typeof(j)
    when 'object' then (select coalesce(jsonb_object_agg(e.key, public.strip_keys(e.value, ks)), '{}'::jsonb) from jsonb_each(j) e where not e.key = any(ks))
    when 'array'  then (select coalesce(jsonb_agg(public.strip_keys(e.value, ks) order by e.i), '[]'::jsonb) from jsonb_array_elements(j) with ordinality e(value, i))
    else j end $$;

-- a record's identity inside a list: its id, else its ISBN/SKU/code (inventory items have no id)
create or replace function public.rec_key(j jsonb) returns text language sql immutable as $$
  select case when jsonb_typeof(j) = 'object' then coalesce(j ->> 'id', nullif(j ->> 'isbn', ''), nullif(j ->> 'sku', ''), nullif(j ->> 'code', '')) end $$;

-- puts back the keys a masked save couldn't see: walks n next to o and copies any of ks that o has. Someone who isn't shown a
-- number doesn't change it either (Dec 31); one that was still empty can be filled in.
create or replace function public.restore_keys(o jsonb, n jsonb, ks text[]) returns jsonb language plpgsql stable as $$
declare out jsonb; k text; e record;
begin
  if o is null or n is null or jsonb_typeof(o) <> jsonb_typeof(n) then return n; end if;
  if jsonb_typeof(n) = 'object' then
    if o - ks = n then return o; end if; -- untouched, like nearly every row of a list
    out := '{}'::jsonb;
    for e in select * from jsonb_each(n) loop out := out || jsonb_build_object(e.key, public.restore_keys(o -> e.key, e.value, ks)); end loop;
    foreach k in array ks loop if o ? k and (not n ? k or coalesce(o ->> k, '') <> '') then out := out || jsonb_build_object(k, o -> k); end if; end loop;
    return out;
  elsif jsonb_typeof(n) = 'array' then
    return public.restore_rows(o, n, ks);
  end if;
  return n;
end $$;

-- The same for a list. Which old row is which new one? The one that is the same but for these keys, when an id or ISBN is on
-- two rows, before or after (one of them may have been sold, or a second copy was just added); else the first, second... row with that id or ISBN (or that title, when it has neither); else, for a
-- corrected ISBN, a left-over row with the same title, in the same place first.
-- (Planned without nested loops: a store's whole inventory is one list, and those took 20 seconds on 8,000 items.)
create or replace function public.restore_rows(o jsonb, n jsonb, ks text[]) returns jsonb language sql stable set enable_nestloop = off as $$
  with a as (select x.value v, x.i, coalesce(x.value ->> 't', x.value ->> 'title', x.value ->> 'n', x.value ->> 'name') ttl, coalesce(public.rec_key(x.value), 't:' || coalesce(x.value ->> 't', x.value ->> 'title', x.value ->> 'n', x.value ->> 'name'), 'c:' || (x.value - ks)::text) rk
    from jsonb_array_elements(o) with ordinality x(value, i) where jsonb_typeof(x.value) = 'object'),
  b as (select x.value v, x.i, coalesce(x.value ->> 't', x.value ->> 'title', x.value ->> 'n', x.value ->> 'name') ttl, coalesce(public.rec_key(x.value), 't:' || coalesce(x.value ->> 't', x.value ->> 'title', x.value ->> 'n', x.value ->> 'name'), 'c:' || (x.value - ks)::text) rk
    from jsonb_array_elements(n) with ordinality x(value, i) where jsonb_typeof(x.value) = 'object'),
  many as (select a.rk from a group by 1 having count(*) > 1 union select b.rk from b group by 1 having count(*) > 1),
  a1 as (select v - ks c, min(i) i from a where rk in (select many.rk from many) group by 1 having count(*) = 1),
  b1 as (select v - ks c, min(i) i from b where rk in (select many.rk from many) group by 1 having count(*) = 1),
  m1 as (select a1.i ai, b1.i bi from a1 join b1 using (c)),
  a2 as (select rk, i, row_number() over (partition by rk order by i) rn from a where i not in (select ai from m1)),
  b2 as (select rk, i, row_number() over (partition by rk order by i) rn from b where i not in (select bi from m1)),
  m2 as (select * from m1 union all select a2.i, b2.i from a2 join b2 using (rk, rn)),
  a3 as (select ttl, i from a where coalesce(trim(ttl), '') <> '' and i not in (select ai from m2)),
  b3 as (select ttl, i from b where coalesce(trim(ttl), '') <> '' and i not in (select bi from m2)),
  m3 as (select a3.i ai, b3.i bi from a3 join b3 using (ttl, i)),
  a4 as (select ttl, i, row_number() over (partition by ttl order by i) rn from a3 where i not in (select ai from m3)),
  b4 as (select ttl, i, row_number() over (partition by ttl order by i) rn from b3 where i not in (select bi from m3)),
  m as (select * from m2 union all select * from m3 union all select a4.i, b4.i from a4 join b4 using (ttl, rn))
  select coalesce(jsonb_agg(case when a.v is null then x.value else public.restore_keys(a.v, x.value, ks) end order by x.i), '[]'::jsonb)
    from jsonb_array_elements(n) with ordinality x(value, i) left join m on m.bi = x.i left join a on a.i = m.ai $$;

-- the team ids and names that belong to the signed-in login (linked on Team: pay.people.<id>.email)
create or replace function public.my_people() returns text[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(p.key), '{}') from public.app_docs d, jsonb_each(coalesce(d.data -> 'people', '{}'::jsonb)) p
  where d.key = 'pay' and lower(p.value ->> 'email') = lower(coalesce(auth.jwt() ->> 'email', '')) $$;
revoke all on function public.my_people() from public, anon;

-- every person on the team list, as (location, id, name, level)
create or replace function public.team_rows() returns table(site text, id text, n text, p jsonb) language sql stable security definer set search_path = public as $$
  select e.key, t.value ->> 'id', lower(trim(t.value ->> 'n')), t.value
    from public.app_docs d, jsonb_each(case jsonb_typeof(d.data -> 'team') when 'object' then d.data -> 'team' when 'array' then jsonb_build_object('main', d.data -> 'team') else '{}'::jsonb end) e,
         jsonb_array_elements(case when jsonb_typeof(e.value) = 'array' then e.value else '[]'::jsonb end) t
   where d.key = 'shifts' $$;
revoke all on function public.team_rows() from public, anon, authenticated;

-- The names this login writes under, small letters: its name on the access list and its name on Team. A name that also
-- belongs to someone else is left out. p_linked: nothing at all unless the login is linked to a person on Team (the
-- store tablet's login isn't, and everybody writes from it).
create or replace function public.my_names(p_linked boolean) returns text[] language sql stable security definer set search_path = public as $$
  with me as (select lower(coalesce(auth.jwt() ->> 'email', '')) em, public.my_people() ids), t as (select * from public.team_rows()),
  c as (select lower(trim(public.my_name())) n union select me.em from me where me.em <> '' union select t.n from t, me where t.id = any(me.ids))
  select coalesce(array_agg(c.n), '{}') from c, me
   where coalesce(c.n, '') <> '' and (me.ids <> '{}' or not p_linked)
     and not exists (select 1 from public.desk_members m where m.email <> me.em and lower(trim(coalesce(nullif(m.name, ''), m.email))) = c.n)
     and not exists (select 1 from t where t.n = c.n group by t.site having count(*) > 1)
     and (me.ids = '{}' or not exists (select 1 from t where t.n = c.n and not t.id = any(me.ids)) or exists (select 1 from t where t.n = c.n and t.id = any(me.ids))) $$;
revoke all on function public.my_names(boolean) from public, anon, authenticated;

-- their own team ids, for the rules on a manager's own time and pay: the linked ones, else the person with their name
create or replace function public.my_own_ids() returns text[] language sql stable security definer set search_path = public as $$
  select case when public.my_people() <> '{}' then public.my_people() else
    (select coalesce(array_agg(distinct t.id), '{}') from public.team_rows() t where t.id is not null and t.n = lower(trim(public.my_name()))) end $$;
revoke all on function public.my_own_ids() from public, anon, authenticated;

-- the rows of a list that carry one of these names in "by"
create or replace function public.rows_by(l jsonb, names text[]) returns jsonb language sql immutable as $$
  select coalesce(jsonb_agg(x.value order by i), '[]'::jsonb) from jsonb_array_elements(case when jsonb_typeof(l) = 'array' then l else '[]'::jsonb end) with ordinality x(value, i)
   where lower(trim(x.value ->> 'by')) = any(names) and coalesce(x.value ->> 'anon', 'false') <> 'true' $$;

-- Owner-only parts of shared areas (Jan 2 2027, p30: an owner stepping back). A store manager's login reads these areas
-- without (and its saves keep as they were, app_docs_unmask):
--   hr         : the owner's own HR file; "Owner only" notes on any file (onotes); and, on their own file, the reviews and
--                coaching the owner hasn't marked "shared with them" (shared), the "performance or personal?" checks (fair)
--                and the decisions about them not explained yet (calls without told).
--   staffnotes : employee file notes about themselves or the owner.
--   handmoney  : the owner's "If I can't run the store" plan (access.plan: will, who takes over, lawyer, emergency kit).
--   handbook   : below store manager, the store rules marked "Only managers and the owner see this" (mgr).
-- Phones that hold these areas whole fetch the shorter copy: count them as changed, once.
do $$ begin
  if to_regprocedure('public.hr_mask(jsonb,text[],text[])') is null then
    update public.app_docs set version = version + 1 where key in ('hr','staffnotes','handmoney','handbook');
  end if;
end $$;
-- the team ids of the owner: the owner's level on Team, or linked to an owner's login
create or replace function public.owner_team_ids() returns text[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct z.x), '{}') from (
    select t.id x from public.team_rows() t where t.p ->> 'tier' = 'owner' and t.id is not null
    union select p.key from public.app_docs d, jsonb_each(case when jsonb_typeof(d.data -> 'people') = 'object' then d.data -> 'people' else '{}'::jsonb end) p
     where d.key = 'pay' and exists (select 1 from public.desk_members m where m.role = 'owner' and m.email = lower(trim(p.value ->> 'email')))) z $$;
revoke all on function public.owner_team_ids() from public, anon, authenticated;
-- the names (small letters) of these team ids, every location, names shared with someone else included
create or replace function public.team_names(ids text[]) returns text[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct t.n), '{}') from public.team_rows() t where t.id = any(ids) and coalesce(t.n, '') <> '' $$;
revoke all on function public.team_names(text[]) from public, anon, authenticated;
-- whose file counts as the signed-in manager's own here: their team ids; a login the team list can't place (not linked, no
-- such name) could be any of the managers, so every manager's file is treated as theirs until it is linked on Team
create or replace function public.hr_self_ids() returns text[] language sql stable security definer set search_path = public as $$
  select case when public.my_own_ids() <> '{}' then public.my_own_ids()
    else (select coalesce(array_agg(distinct t.id), '{}') from public.team_rows() t where t.id is not null and t.p ->> 'tier' = 'manager') end $$;
revoke all on function public.hr_self_ids() from public, anon, authenticated;
-- "shared with them" on a review or coaching entry is the owner's tick: a manager's save keeps it as it was
create or replace function public.share_keep(ol jsonb, nl jsonb) returns jsonb language sql immutable as $$
  select case when jsonb_typeof(nl) is distinct from 'array' then nl else (select coalesce(jsonb_agg(case when jsonb_typeof(x.value) <> 'object' then x.value else (x.value - 'shared')
      || coalesce((select jsonb_build_object('shared', y.value -> 'shared') from jsonb_array_elements(public.list_of(ol)) y
           where jsonb_typeof(y.value) = 'object' and y.value ? 'shared' and (y.value = x.value or y.value ->> 'id' = x.value ->> 'id') limit 1), '{}'::jsonb) end order by x.i), '[]'::jsonb)
    from jsonb_array_elements(nl) with ordinality x(value, i)) end $$;
-- the rows of a list the owner marked shared
create or replace function public.shared_rows(l jsonb) returns jsonb language sql immutable as $$
  select case when jsonb_typeof(l) <> 'array' then l else (select coalesce(jsonb_agg(x.value order by x.i), '[]'::jsonb)
    from jsonb_array_elements(l) with ordinality x(value, i) where jsonb_typeof(x.value) = 'object' and x.value ->> 'shared' = 'true') end $$;
-- a list after a save by someone shown only part of it (seen): what they sent, less anything with the id of a row they
-- weren't shown, then the rows they weren't shown, as they were
create or replace function public.hidden_keep(o jsonb, seen jsonb, n jsonb) returns jsonb language sql immutable as $$
  with hid as (select x.value v, x.i from jsonb_array_elements(public.list_of(o)) with ordinality x(value, i)
               where not exists (select 1 from jsonb_array_elements(public.list_of(seen)) z where z.value = x.value))
  select case when not exists (select 1 from hid) then n else
    (select coalesce(jsonb_agg(y.value order by y.i), '[]'::jsonb) from jsonb_array_elements(public.list_of(n)) with ordinality y(value, i)
      where not exists (select 1 from hid where hid.v = y.value or (hid.v ->> 'id' is not null and hid.v ->> 'id' = y.value ->> 'id')))
    || (select jsonb_agg(hid.v order by hid.i) from hid) end $$;
create or replace function public.hr_mask(d jsonb, mine text[], boss text[]) returns jsonb language sql immutable as $$
  select case when jsonb_typeof(d) <> 'object' then d else d
    || case when jsonb_typeof(d -> 'people') = 'object' then jsonb_build_object('people', (select coalesce(jsonb_object_agg(p.key,
         case when jsonb_typeof(p.value) <> 'object' then p.value
              when p.key = any(mine) then (p.value - array['onotes','fair'])
                || case when p.value ? 'reviews' then jsonb_build_object('reviews', public.shared_rows(p.value -> 'reviews')) else '{}'::jsonb end
                || case when p.value ? 'actions' then jsonb_build_object('actions', public.shared_rows(p.value -> 'actions')) else '{}'::jsonb end
              else p.value - 'onotes' end), '{}'::jsonb) from jsonb_each(d -> 'people') p where not p.key = any(boss))) else '{}'::jsonb end
    || case when jsonb_typeof(d -> 'calls') = 'array' then jsonb_build_object('calls', (select coalesce(jsonb_agg(c.value order by c.i), '[]'::jsonb)
         from jsonb_array_elements(d -> 'calls') with ordinality c(value, i) where not (coalesce(c.value ->> 'pid', '') = any(mine || boss) and coalesce(c.value ->> 'told', '') = ''))) else '{}'::jsonb end end $$;
-- hr after a manager's save: the owner's file and "Owner only" notes as they were; on their own file, every review, coaching entry and check as it was
create or replace function public.hr_keep(o jsonb, n jsonb, mine text[], boss text[]) returns jsonb language plpgsql immutable as $$
declare op jsonb := case when jsonb_typeof(o -> 'people') = 'object' then o -> 'people' else '{}'::jsonb end; np jsonb; f jsonb; k text; seen jsonb := public.hr_mask(o, mine, boss);
begin
  if jsonb_typeof(n) is distinct from 'object' then n := '{}'::jsonb; end if;
  np := case when jsonb_typeof(n -> 'people') = 'object' then n -> 'people' else '{}'::jsonb end;
  for k in select jsonb_object_keys(np) union select jsonb_object_keys(op) loop
    if k = any(boss) then
      np := (np - k) || coalesce((select jsonb_build_object(k, op -> k) where op ? k), '{}'::jsonb); continue;
    end if;
    if jsonb_typeof(op -> k) <> 'object' then
      if jsonb_typeof(np -> k) = 'object' then np := np || jsonb_build_object(k, ((np -> k) - 'onotes' - case when k = any(mine) then array['fair','reviews','actions'] else '{}'::text[] end)
        || case when k = any(mine) then '{}'::jsonb else (select coalesce(jsonb_object_agg(z, public.share_keep(null, np -> k -> z)), '{}'::jsonb) from unnest(array['reviews','actions']) z where np -> k ? z) end); end if;
      continue;
    end if;
    f := case when jsonb_typeof(np -> k) = 'object' then np -> k else '{}'::jsonb end;
    f := (f - 'onotes') || coalesce((select jsonb_build_object('onotes', op -> k -> 'onotes') where op -> k ? 'onotes'), '{}'::jsonb);
    if k = any(mine) then
      -- what is written about them is written by others: reviews, coaching and checks stay as they were, shared ones too
      f := (f - array['fair','reviews','actions']) || (select coalesce(jsonb_object_agg(z, op -> k -> z), '{}'::jsonb) from unnest(array['fair','reviews','actions']) z where op -> k ? z);
    else
      f := f || (select coalesce(jsonb_object_agg(z, public.share_keep(op -> k -> z, f -> z)), '{}'::jsonb) from unnest(array['reviews','actions']) z where f ? z);
    end if;
    if np ? k or f <> '{}'::jsonb then np := np || jsonb_build_object(k, f); end if;
  end loop;
  n := n || jsonb_build_object('people', np);
  if o ? 'calls' then n := n || jsonb_build_object('calls', public.hidden_keep(o -> 'calls', seen -> 'calls', n -> 'calls')); end if;
  return n;
end $$;
create or replace function public.notes_mask(l jsonb, names text[]) returns jsonb language sql immutable as $$
  select case when jsonb_typeof(l) <> 'array' then l else (select coalesce(jsonb_agg(x.value order by x.i), '[]'::jsonb)
    from jsonb_array_elements(l) with ordinality x(value, i) where not coalesce(lower(trim(x.value ->> 'about')) = any(names), false)) end $$;
-- handmoney without any location's access.plan; handbook without the rules marked for managers
create or replace function public.plan_mask(d jsonb) returns jsonb language sql immutable as $$
  select case when jsonb_typeof(d) <> 'object' then d else (select coalesce(jsonb_object_agg(s.key, case when jsonb_typeof(s.value -> 'access') = 'object' and s.value -> 'access' ? 'plan'
    then jsonb_set(s.value, '{access}', (s.value -> 'access') - 'plan') else s.value end), '{}'::jsonb) from jsonb_each(d) s) end $$;
create or replace function public.rules_mask(d jsonb) returns jsonb language sql immutable as $$
  select case when jsonb_typeof(d) <> 'object' then d else (select coalesce(jsonb_object_agg(s.key, case when jsonb_typeof(s.value -> 'rules') = 'array'
    then s.value || jsonb_build_object('rules', (select coalesce(jsonb_agg(r.value order by r.i), '[]'::jsonb) from jsonb_array_elements(s.value -> 'rules') with ordinality r(value, i)
      where coalesce(r.value ->> 'mgr', '') <> 'true')) else s.value end), '{}'::jsonb) from jsonb_each(d) s) end $$;
-- the owner's plan after a manager's save: as it was, at every location (one they sent is dropped)
create or replace function public.plan_keep(o jsonb, n jsonb) returns jsonb language plpgsql immutable as $$
declare s record;
begin
  if jsonb_typeof(n) is distinct from 'object' then n := '{}'::jsonb; end if;
  n := public.plan_mask(n);
  for s in select * from jsonb_each(case when jsonb_typeof(o) = 'object' then o else '{}'::jsonb end) where jsonb_typeof(value -> 'access') = 'object' and value -> 'access' ? 'plan' loop
    n := n || jsonb_build_object(s.key, (case when jsonb_typeof(n -> s.key) = 'object' then n -> s.key else '{}'::jsonb end)
      || jsonb_build_object('access', (case when jsonb_typeof(n -> s.key -> 'access') = 'object' then n -> s.key -> 'access' else '{}'::jsonb end) || jsonb_build_object('plan', s.value -> 'access' -> 'plan')));
  end loop;
  return n;
end $$;
-- the rules marked for managers after a save below store manager: as they were
create or replace function public.rules_keep(o jsonb, n jsonb) returns jsonb language plpgsql immutable as $$
declare s record; seen jsonb := public.rules_mask(o);
begin
  if jsonb_typeof(n) is distinct from 'object' then n := '{}'::jsonb; end if;
  for s in select * from jsonb_each(case when jsonb_typeof(o) = 'object' then o else '{}'::jsonb end) where jsonb_typeof(value -> 'rules') = 'array' and (value -> 'rules') <> (seen -> key -> 'rules') loop
    n := n || jsonb_build_object(s.key, (case when jsonb_typeof(n -> s.key) = 'object' then n -> s.key else '{}'::jsonb end)
      || jsonb_build_object('rules', public.hidden_keep(s.value -> 'rules', seen -> s.key -> 'rules', n -> s.key -> 'rules')));
  end loop;
  return n;
end $$;

-- Finished drawer counts as someone below manager gets them: their own whole (by name, or counted out on this login within
-- 18 hours, so the store tablet can still show the result), today's and the very last one without the money details.
create or replace function public.till_mask(l jsonb, names text[], me text) returns jsonb language sql stable as $$
  with x as (select e.value v, e.i, coalesce(e.value ->> 'closeAt', '') <> '' shut, coalesce(public.ts_of(e.value ->> 'closeAt') > now() - interval '18 hours', false) fresh
             from jsonb_array_elements(case when jsonb_typeof(l) = 'array' then l else '[]'::jsonb end) with ordinality e(value, i)),
  y as (select x.*, x.i = (select max(z.i) from x z where z.shut) newest,
               lower(trim(v ->> 'who')) = any(names) or lower(trim(v ->> 'closedBy')) = any(names) or (fresh and v ->> 'lg' = me) own from x)
  select coalesce(jsonb_agg(case when not shut or own then v else
      (select jsonb_object_agg(f.key, f.value) from jsonb_each(v) f where f.key in ('id','site','who','closedBy','inAt','closeAt','left','late','closingIn')) end order by i), '[]'::jsonb)
    from y where not shut or own or fresh or newest $$;

-- what a login below manager may see of an area
create or replace function public.mask_doc(k text, d jsonb) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare ids text[]; names text[]; out jsonb; s record; r int := public.role_rank(public.my_role()); me text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if r >= coalesce(public.mask_rank(k), 0) or d is null then return d; end if;
  if public.mask_keys(k, r) <> '{}' then return public.strip_keys(d, public.mask_keys(k, r)); end if;
  if k = 'exp' then return public.draws_mask(d); end if;
  if k = 'hr' then return public.hr_mask(d, public.hr_self_ids(), public.owner_team_ids()); end if;
  if k = 'staffnotes' then return public.notes_mask(d, array_remove(public.team_names(public.hr_self_ids() || public.owner_team_ids()) || lower(trim(coalesce(public.my_name(), ''))), '')); end if;
  if k = 'handmoney' then return public.plan_mask(d); end if;
  if k = 'handbook' then return public.rules_mask(d); end if;
  if jsonb_typeof(d) <> 'object' then return d; end if;
  if k = 'gift' then return public.gift_mask(d); end if;
  if k = 'usedin' then return public.visit_mask(d); end if;
  if k = 'voice' then
    names := public.my_names(true); out := d;
    if d ? 'staff' then out := out || jsonb_build_object('staff', public.rows_by(d -> 'staff', names)); end if;
    if d ? 'checkins' then out := out || jsonb_build_object('checkins', public.rows_by(d -> 'checkins', names)); end if;
    return out;
  end if;
  if k = 'staysafe' then
    names := public.my_names(true); out := d;
    for s in select * from jsonb_each(d) where jsonb_typeof(value) = 'object' loop
      if s.value ? 'reports' then out := jsonb_set(out, array[s.key, 'reports'], public.rows_by(s.value -> 'reports', names)); end if;
    end loop;
    return out;
  end if;
  if k = 'till' then
    names := public.my_names(false); out := d;
    for s in select * from jsonb_each(case when jsonb_typeof(d -> 'sites') = 'object' then d -> 'sites' else '{}'::jsonb end) where jsonb_typeof(value) = 'object' loop
      if s.value ? 'sessions' then out := jsonb_set(out, array['sites', s.key, 'sessions'], public.till_mask(s.value -> 'sessions', names, me)); end if;
    end loop;
    return out;
  end if;
  -- shifts: keep my own punches and anyone still clocked in; drop other people's finished punches, and the asks waiting for
  -- an OK except about my own time, or just sent from this login (so the device can say its late clock time waits)
  if k <> 'shifts' then return d; end if;
  d := d - 'offGone'; -- who turned down whose time is for managers
  ids := public.my_people();
  if d ? 'pendOK' then
    me := public.my_name(); out := '{}'::jsonb;
    for s in select * from jsonb_each(case when jsonb_typeof(d -> 'pendOK') = 'object' then d -> 'pendOK' else '{}'::jsonb end) loop
      out := out || jsonb_build_object(s.key, (select coalesce(jsonb_agg(x.value order by x.i), '[]'::jsonb) from jsonb_array_elements(case when jsonb_typeof(s.value) = 'array' then s.value else '[]'::jsonb end) with ordinality x(value, i)
        where x.value ->> 'pid' = any(ids) or (x.value ->> 'late' = 'true' and x.value ->> 'done' is null and x.value ->> 'by' = me)));
    end loop;
    d := d || jsonb_build_object('pendOK', out);
  end if;
  -- the team list is kept per location ({"main":[...]}); older copies had one flat list (Dec 8 fix: reading the
  -- per-location list as a flat one made every Front desk read fail, so staff devices could not sync at all)
  select coalesce(array_agg(t ->> 'n'), '{}') into names from (
      select t from jsonb_each(case when jsonb_typeof(d -> 'team') = 'object' then d -> 'team' else '{}'::jsonb end) e,
                    jsonb_array_elements(case when jsonb_typeof(e.value) = 'array' then e.value else '[]'::jsonb end) t
      union all
      select t from jsonb_array_elements(case when jsonb_typeof(d -> 'team') = 'array' then d -> 'team' else '[]'::jsonb end) t) z
    where t ->> 'id' = any(ids);
  out := '{}'::jsonb;
  for s in select * from jsonb_each(case when jsonb_typeof(d -> 'punches') = 'object' then d -> 'punches' else '{}'::jsonb end) loop
    out := out || jsonb_build_object(s.key, public.punch_mask(s.value, ids, names));
  end loop;
  return case when d ? 'punches' then jsonb_set(d, '{punches}', out) else d end;
end $$;
revoke all on function public.mask_doc(text, jsonb) from public, anon;

create or replace function public.punch_mask(l jsonb, ids text[], names text[]) returns jsonb language sql immutable as $$
  select coalesce(jsonb_agg(p order by i), '[]'::jsonb) from jsonb_array_elements(case when jsonb_typeof(l) = 'array' then l else '[]'::jsonb end) with ordinality x(p, i)
   where p ->> 'out' is null or p ->> 'pid' = any(ids) or (p ->> 'pid' is null and p ->> 'who' = any(names)) $$;

-- the app's read: the areas this login may see, with Front desk masking applied
create or replace function public.read_docs(p_keys text[]) returns table(key text, data jsonb, version bigint)
language sql stable security definer set search_path = public as $$
  select d.key, public.mask_doc(d.key, d.data), d.version from public.app_docs d
  where public.is_desk_member() and d.key = any(p_keys)
    and (not public.private_doc(d.key) or public.role_rank(public.my_role()) >= 3)
    and (not public.owner_doc(d.key) or public.my_role() = 'owner') $$;
revoke all on function public.read_docs(text[]) from public, anon;
grant execute on function public.read_docs(text[]) to authenticated;

-- The same reading, for the check every 30 seconds: p_have is {area: the version this device has, or null}. An area whose
-- version is the same comes back without its contents, so an unchanged store costs a few hundred bytes, not every record.
create or replace function public.read_new_docs(p_have jsonb) returns table(key text, data jsonb, version bigint)
language sql stable security definer set search_path = public as $$
  select d.key, case when d.version::text is distinct from p_have ->> d.key then public.mask_doc(d.key, d.data) end, d.version from public.app_docs d
  where public.is_desk_member() and p_have ? d.key
    and (not public.private_doc(d.key) or public.role_rank(public.my_role()) >= 3)
    and (not public.owner_doc(d.key) or public.my_role() = 'owner') $$;
revoke all on function public.read_new_docs(jsonb) from public, anon;
grant execute on function public.read_new_docs(jsonb) to authenticated;

-- save_doc, also saying when the shared copy is not what was sent (the guard kept an older value): {v, kept, data}. v is what
-- save_doc returns; data is the area as this login may read it, so the device shows the truth at once. Older apps use save_doc.
create or replace function public.save_doc_kept(p_key text, p_data jsonb, p_base bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare nv bigint := public.save_doc(p_key, p_data, p_base); d jsonb;
begin
  if nv <= 0 then return jsonb_build_object('v', nv); end if;
  select public.mask_doc(a.key, a.data) into d from public.app_docs a where a.key = p_key;
  return jsonb_build_object('v', nv) || case when d is distinct from p_data then jsonb_build_object('kept', true, 'data', d) else '{}'::jsonb end;
end $$;
revoke all on function public.save_doc_kept(text, jsonb, bigint) from public, anon;
grant execute on function public.save_doc_kept(text, jsonb, bigint) to authenticated;

drop policy if exists "members read app data" on public.app_docs;
create policy "members read app data" on public.app_docs for select to authenticated
  using (public.is_desk_member()
         and (not public.private_doc(key) or public.role_rank(public.my_role()) >= 3)
         and (not public.owner_doc(key) or public.my_role() = 'owner')
         and (not public.masked_doc(key) or public.role_rank(public.my_role()) >= public.mask_rank(key)));

-- Puts a list back together after a save by someone who saw only part of it (o: the old list, seen: what they were shown,
-- n: what they sent). Every old row stays: seen whole, their version counts; not seen, the old one; seen in part (a drawer
-- count), the old one plus any late cash sale they added. New rows go at the end.
create or replace function public.keep_rows(o jsonb, seen jsonb, n jsonb) returns jsonb language sql immutable as $$
  with a as (select e.value v, e.i, coalesce('i:' || (e.value ->> 'id'), 'j:' || e.value::text) k from jsonb_array_elements(case when jsonb_typeof(o) = 'array' then o else '[]'::jsonb end) with ordinality e(value, i)),
  b as (select distinct on (k) * from (select e.value v, e.i, coalesce('i:' || (e.value ->> 'id'), 'j:' || e.value::text) k from jsonb_array_elements(case when jsonb_typeof(n) = 'array' then n else '[]'::jsonb end) with ordinality e(value, i)) z order by k, i),
  c as (select distinct on (k) * from (select e.value v, e.i, coalesce('i:' || (e.value ->> 'id'), 'j:' || e.value::text) k from jsonb_array_elements(seen) with ordinality e(value, i)) z order by k, i),
  x as (
    select a.i ord, case when b.v is null or c.v is null then a.v when c.v = a.v then b.v
        when jsonb_typeof(b.v -> 'late') = 'array' then a.v || jsonb_build_object('late', coalesce(a.v -> 'late', '[]'::jsonb)
          || (select coalesce(jsonb_agg(l.value order by l.i), '[]'::jsonb) from jsonb_array_elements(b.v -> 'late') with ordinality l(value, i) where not coalesce(a.v -> 'late', '[]'::jsonb) @> jsonb_build_array(l.value)))
        else a.v end v
      from a left join b using (k) left join c using (k)
    union all
    select 1000000 + b.i, b.v from b where not exists (select 1 from a where a.k = b.k))
  select coalesce(jsonb_agg(v order by ord), '[]'::jsonb) from x $$;

-- a save of a masked area keeps what the person couldn't see (runs before app_docs_guard: triggers go by name)
create or replace function public.app_docs_unmask() returns trigger language plpgsql security definer set search_path = public as $$
declare s record; keep jsonb; seen jsonb; here jsonb; ids text[]; names text[]; r int := public.role_rank(public.my_role()); me text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if r < 1 or r >= coalesce(public.mask_rank(new.key), 0) or old.data is null then return new; end if;
  if public.mask_keys(new.key, r) <> '{}' then new.data := public.restore_keys(old.data, new.data, public.mask_keys(new.key, r)); return new; end if;
  -- the owner's draws a manager wasn't shown stay as they were; a row sent with the id of one of them doesn't replace it
  if new.key = 'exp' then
    if jsonb_typeof(old.data) = 'array' then
      -- Money this week reads an expense with no name on it as the owner's own: one that comes from a manager gets their name,
      -- and a name already there isn't taken off.
      select coalesce(jsonb_object_agg(y.value ->> 'id', coalesce(y.value ->> 'by', '')), '{}'::jsonb) into seen from jsonb_array_elements(old.data) y where jsonb_typeof(y.value) = 'object' and y.value ->> 'id' is not null;
      new.data := (select coalesce(jsonb_agg(case when jsonb_typeof(x.value) = 'object' and coalesce(x.value ->> 'by', '') = '' and coalesce(seen ->> (x.value ->> 'id'), '-') <> ''
              then x.value || jsonb_build_object('by', coalesce(seen ->> (x.value ->> 'id'), nullif(public.my_name(), ''), me)) else x.value end order by x.i), '[]'::jsonb)
          from jsonb_array_elements(public.list_of(new.data)) with ordinality x(value, i)
          where not exists (select 1 from jsonb_array_elements(old.data) y where public.draw_row(y.value) and y.value ->> 'id' = x.value ->> 'id')
            and not exists (select 1 from jsonb_array_elements(old.data) y where public.draw_row(y.value) and y.value = x.value))
        || (select coalesce(jsonb_agg(y.value order by y.i), '[]'::jsonb) from jsonb_array_elements(old.data) with ordinality y(value, i) where public.draw_row(y.value));
    end if;
    return new;
  end if;
  -- the owner-only parts (Jan 2 2027): as they were
  if new.key = 'hr' then new.data := public.hr_keep(old.data, new.data, public.hr_self_ids(), public.owner_team_ids()); return new; end if;
  if new.key = 'staffnotes' then
    new.data := public.hidden_keep(old.data, public.mask_doc('staffnotes', old.data), new.data); return new;
  end if;
  if new.key = 'handmoney' then new.data := public.plan_keep(old.data, new.data); return new; end if;
  if new.key = 'handbook' then new.data := public.rules_keep(old.data, new.data); return new; end if;
  if jsonb_typeof(old.data) <> 'object' then return new; end if;
  if jsonb_typeof(new.data) is distinct from 'object' then new.data := '{}'::jsonb; end if;
  -- the asks they couldn't see (before the size check in app_docs_guard, which would take them for a wipe)
  if new.key = 'shifts' and old.data ? 'pendOK' then new.data := new.data || jsonb_build_object('pendOK', old.data -> 'pendOK'); end if;
  if new.key in ('voice','staysafe','till') then seen := public.mask_doc(new.key, old.data); end if;
  if new.key = 'voice' then
    foreach me in array array['staff','checkins'] loop
      if old.data ? me then new.data := new.data || jsonb_build_object(me, public.keep_rows(old.data -> me, seen -> me, new.data -> me)); end if;
    end loop;
  elsif new.key = 'staysafe' then
    for s in select * from jsonb_each(old.data) where jsonb_typeof(value) = 'object' and jsonb_typeof(value -> 'reports') = 'array' loop
      -- A report carries a mark of the login that sent it (lg, scrambled, so it doesn't name anyone). That login may add to it even
      -- when it can't read it back (the store tablet), and what it said before stays with it (was).
      keep := public.keep_rows(s.value -> 'reports', (seen -> s.key -> 'reports') || (select coalesce(jsonb_agg(x.value), '[]'::jsonb) from jsonb_array_elements(s.value -> 'reports') x where x.value ->> 'lg' = md5(me || ':' || (x.value ->> 'id'))), new.data -> s.key -> 'reports');
      select coalesce(jsonb_agg(case when jsonb_typeof(x.value) <> 'object' then x.value when p.v is null then (x.value - array['lg','was']) || case when x.value ->> 'id' is null then '{}'::jsonb else jsonb_build_object('lg', md5(me || ':' || (x.value ->> 'id'))) end
          else (x.value - array['lg','was']) || (select coalesce(jsonb_object_agg(f.key, f.value), '{}'::jsonb) from jsonb_each(p.v) f where f.key in ('lg','was'))
            || case when x.value ->> 'what' is distinct from p.v ->> 'what' then jsonb_build_object('was', (case when jsonb_typeof(p.v -> 'was') = 'array' then p.v -> 'was' else '[]'::jsonb end) || jsonb_build_array(jsonb_build_object('what', p.v -> 'what', 'until', public.clock_text(now())))) else '{}'::jsonb end end order by x.i), '[]'::jsonb)
        into keep from jsonb_array_elements(keep) with ordinality x(value, i)
        left join (select distinct on (value ->> 'id') value ->> 'id' id, value v from jsonb_array_elements(s.value -> 'reports')) p on p.id = x.value ->> 'id';
      new.data := new.data || jsonb_build_object(s.key, (case when jsonb_typeof(new.data -> s.key) = 'object' then new.data -> s.key else s.value end) || jsonb_build_object('reports', keep));
    end loop;
  elsif new.key = 'till' then
    if jsonb_typeof(new.data -> 'sites') is distinct from 'object' then new.data := new.data || '{"sites":{}}'::jsonb; end if;
    for s in select * from jsonb_each(case when jsonb_typeof(old.data -> 'sites') = 'object' then old.data -> 'sites' else '{}'::jsonb end) where jsonb_typeof(value) = 'object' and jsonb_typeof(value -> 'sessions') = 'array' loop
      keep := public.keep_rows(s.value -> 'sessions', seen -> 'sites' -> s.key -> 'sessions', new.data -> 'sites' -> s.key -> 'sessions');
      new.data := jsonb_set(new.data, array['sites', s.key], (case when jsonb_typeof(new.data -> 'sites' -> s.key) = 'object' then new.data -> 'sites' -> s.key else s.value end) || jsonb_build_object('sessions', keep));
    end loop;
    -- a count finished in this save carries the login it was finished on (lg), so the store tablet can still show its result
    for s in select * from jsonb_each(new.data -> 'sites') where jsonb_typeof(value -> 'sessions') = 'array' loop
      select coalesce(jsonb_agg(case when jsonb_typeof(x.value) <> 'object' then x.value
          else (x.value - 'lg') || case when p.v ->> 'closeAt' is not null then coalesce((select jsonb_build_object('lg', p.v -> 'lg') where p.v ? 'lg'), '{}'::jsonb)
                                        when x.value ->> 'closeAt' is not null then jsonb_build_object('lg', me) else '{}'::jsonb end end order by x.i), '[]'::jsonb)
        into keep from jsonb_array_elements(s.value -> 'sessions') with ordinality x(value, i)
        left join (select distinct on (value ->> 'id') value ->> 'id' id, value v from jsonb_array_elements(case when jsonb_typeof(old.data -> 'sites' -> s.key -> 'sessions') = 'array' then old.data -> 'sites' -> s.key -> 'sessions' else '[]'::jsonb end)) p on p.id = x.value ->> 'id';
      new.data := jsonb_set(new.data, array['sites', s.key, 'sessions'], keep);
    end loop;
  elsif new.key = 'shifts' and jsonb_typeof(old.data -> 'punches') = 'object' then
    keep := case when jsonb_typeof(new.data -> 'punches') = 'object' then new.data -> 'punches' else '{}'::jsonb end;
    seen := public.mask_doc('shifts', old.data) -> 'punches';
    for s in select * from jsonb_each(old.data -> 'punches') where jsonb_typeof(value) = 'array' loop
      -- other people's finished punches, and any other that isn't in the save at all
      here := case when jsonb_typeof(keep -> s.key) = 'array' then keep -> s.key else '[]'::jsonb end;
      keep := jsonb_set(keep, array[s.key], here
        || coalesce((select jsonb_agg(p order by i) from jsonb_array_elements(s.value) with ordinality z(p, i)
                     where p not in (select value from jsonb_array_elements(here))
                       and not (coalesce(p ->> 'id', '') in (select coalesce(value ->> 'id', '#') from jsonb_array_elements(here))
                                and p in (select value from jsonb_array_elements(coalesce(seen -> s.key, '[]'::jsonb))))
                       -- an open one with no id (old records), clocked out in this save
                       and not (coalesce(p ->> 'id', '') = '' and p ->> 'out' is null and exists (select 1 from jsonb_array_elements(here) h
                                where coalesce(h.value ->> 'id', '') = '' and h.value - array['out','outVia','outBy','breaks'] = p - array['out','outVia','outBy','breaks']))), '[]'::jsonb));
    end loop;
    new.data := jsonb_set(new.data, '{punches}', keep);
  end if;
  return new;
end $$;
drop trigger if exists app_docs_a_unmask on public.app_docs;
create trigger app_docs_a_unmask before update on public.app_docs for each row execute function public.app_docs_unmask();

commit;

select require_mfa as two_step_required, exists (select 1 from pg_trigger where tgname = 'app_docs_guard') as save_guard_on
  from public.security_settings;

-- my_pay() (Dec 28; moved here from private-areas.sql so it goes live with the one paste): the signed-in person's own
-- rate today and their rate history up to today. A raise that starts later is left out until its day.
create or replace function public.my_pay() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', p.key,
      'rate', coalesce((select e -> 'rate' from jsonb_array_elements(case when jsonb_typeof(p.value -> 'hist') = 'array' then p.value -> 'hist' else '[]'::jsonb end) e
                         where coalesce(e ->> 'from', '') <= to_char(current_date, 'YYYY-MM-DD') order by coalesce(e ->> 'from', '') desc limit 1), p.value -> 'rate'),
      'hist', (select jsonb_agg(e order by coalesce(e ->> 'from', '')) from jsonb_array_elements(case when jsonb_typeof(p.value -> 'hist') = 'array' then p.value -> 'hist' else '[]'::jsonb end) e
                where coalesce(e ->> 'from', '') <= to_char(current_date, 'YYYY-MM-DD')))
  from public.app_docs d, jsonb_each(coalesce(d.data -> 'people', '{}'::jsonb)) p
  where d.key = 'pay' and public.is_desk_member()
    and lower(p.value ->> 'email') = lower(coalesce(auth.jwt() ->> 'email', ''))
  limit 1 $$;
revoke all on function public.my_pay() from public, anon;
grant execute on function public.my_pay() to authenticated;
