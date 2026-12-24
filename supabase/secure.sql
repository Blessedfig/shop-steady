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
  from jsonb_array_elements(others) x where public.same_puncher(q, x.value, t) $$;

-- What is left on each side once identical punches are paired up: {old: [punch], new: [{p: punch, i: place, from 1}]}.
-- One sort, so a clock with years of punches on it still saves in well under a second.
create or replace function public.punch_diff(ol jsonb, nl jsonb) returns jsonb language sql immutable as $$
  with e as (select 1 side, value p, i from jsonb_array_elements(ol) with ordinality x(value, i) union all select 2, value, i from jsonb_array_elements(nl) with ordinality x(value, i)),
  k as (select side, p, i, row_number() over (partition by p, side order by i) rn from e),
  c as (select side, p, i, count(*) over (partition by p, rn) both_sides from k)
  select jsonb_build_object('old', coalesce(jsonb_agg(p order by i) filter (where side = 1), '[]'::jsonb),
    'new', coalesce(jsonb_agg(jsonb_build_object('p', p, 'i', i) order by i) filter (where side = 2), '[]'::jsonb)) from c where both_sides = 1 $$;

-- Checks a staff or shift-lead change to the time clock. Every punch that was there stays; a finished one exactly as it was.
-- o, n: the punches before and after ({location: [punch, ...]}); team: the team lists after.
-- Returns {why} (null when it is fine) and {punches} to save. Two old punches with the same id (it happened) are matched
-- one by one; when a phone's copy folded them into one, the missing one is put back instead of refusing the save.
create or replace function public.punch_check(o jsonb, n jsonb, team jsonb) returns jsonb language plpgsql stable as $$
declare s text; ol jsonb; nl jsonb; t jsonb; r record; q jsonb; qi int; hit int; tin timestamptz; tout timestamptz;
        soon timestamptz := now() + interval '5 minutes'; out jsonb; lo jsonb; ln jsonb; rest jsonb;
        free constant text[] := array['out','outVia','outBy','breaks'];
begin
  o := case when jsonb_typeof(o) = 'object' then o else '{}'::jsonb end;
  out := case when jsonb_typeof(n) = 'object' then n else '{}'::jsonb end;
  for s in select k from (select jsonb_object_keys(o) k union select jsonb_object_keys(out)) z loop
    ol := case when jsonb_typeof(o -> s) = 'array' then o -> s else '[]'::jsonb end;
    nl := case when jsonb_typeof(out -> s) = 'array' then out -> s else '[]'::jsonb end;
    if ol = nl then continue; end if;
    t := case when jsonb_typeof(team) = 'object' then team -> s else team end;
    lo := public.punch_diff(ol, nl); ln := lo -> 'new'; lo := lo -> 'old';
    for r in select value -> 'p' as p, (value ->> 'i')::int - 1 as i from jsonb_array_elements(ln) loop
      q := r.p; qi := r.i;
      if jsonb_typeof(q) is distinct from 'object' then return jsonb_build_object('why', 'punch-changed'); end if;
      tin := public.ts_of(q ->> 'in'); tout := public.ts_of(q ->> 'out');
      if tin is null or (q ->> 'out' is not null and tout is null) then return jsonb_build_object('why', 'punch-time'); end if;
      -- someone clocking out or taking a break on an open punch
      select e.i::int - 1 into hit from jsonb_array_elements(lo) with ordinality e(value, i)
        where e.value ->> 'out' is null and (e.value - free) = (q - free) order by e.i limit 1;
      if hit is not null then
        if tout > soon or tout < tin then return jsonb_build_object('why', 'punch-time'); end if;
        lo := lo - hit; continue;
      end if;
      -- anything else has to be a new punch: its own id, no fixes on it, starting now (or up to 16 hours ago, for a phone
      -- that was offline), and not on top of this person's other time (5 minutes of clock difference between devices is fine)
      if coalesce(q ->> 'id', '') = '' or q ? 'edits' or q ? 'added'
         or exists (select 1 from jsonb_array_elements(ol) x where x.value ->> 'id' = q ->> 'id')
         or (select count(*) from jsonb_array_elements(nl) x where x.value ->> 'id' = q ->> 'id') > 1 then return jsonb_build_object('why', 'punch-changed'); end if;
      if tin > soon or tin < now() - interval '16 hours' or tout > soon or tout < tin then return jsonb_build_object('why', 'punch-time'); end if;
      rest := nl - qi;
      if tout is null and exists (select 1 from jsonb_array_elements(rest) x where x.value ->> 'out' is null and public.same_puncher(q, x.value, t)) then
        return jsonb_build_object('why', 'punch-time'); end if;
      if public.punch_overlap(q, rest, t) > interval '5 minutes' then return jsonb_build_object('why', 'punch-time'); end if;
    end loop;
    for q in select value from jsonb_array_elements(lo) loop
      if (select count(*) from jsonb_array_elements(ol) x where x.value ->> 'id' is not distinct from q ->> 'id') < 2 then return jsonb_build_object('why', 'punch-removed'); end if;
      nl := nl || jsonb_build_array(q);
    end loop;
    if lo <> '[]'::jsonb then out := out || jsonb_build_object(s, nl); end if;
  end loop;
  return jsonb_build_object('why', null, 'punches', out);
exception when others then
  return jsonb_build_object('why', 'punch-time');
end $$;
drop function if exists public.punch_guard(jsonb, jsonb);

-- The team list after a save by someone below owner. Levels on the shared tablet come from this list, so a clerk must not be
-- able to make themselves the owner. Nothing is refused: what isn't theirs to change keeps its old value.
--   staff, shift lead : people already on the list stay as they were (only the leaving-checklist mark may change). Someone new is staff.
--   store manager     : can't make anyone owner, or change or remove an owner; their own old "rate" stays.
create or replace function public.team_keep(ol jsonb, nl jsonb, r int, mine text[]) returns jsonb language sql immutable as $$
  with o as (select e.value p, e.i, e.value ->> 'id' id, lower(trim(e.value ->> 'n')) nm from jsonb_array_elements(case when jsonb_typeof(ol) = 'array' then ol else '[]'::jsonb end) with ordinality e(value, i)),
  n as (select distinct on (coalesce(e.value ->> 'id', '#' || e.i)) e.value p, e.i, e.value ->> 'id' id, lower(trim(e.value ->> 'n')) nm
        from jsonb_array_elements(case when jsonb_typeof(nl) = 'array' then nl else '[]'::jsonb end) with ordinality e(value, i)
        where jsonb_typeof(e.value) = 'object' order by coalesce(e.value ->> 'id', '#' || e.i), e.i),
  held as (select o.*, n.p np, n.i ni from o left join n on n.id = o.id or (o.id is null and n.id is null and n.nm = o.nm)),
  x as (
    select coalesce(h.ni::numeric, h.i + 0.5) ord,
      case when r < 3 or h.p ->> 'tier' = 'owner' then h.p || coalesce((select jsonb_build_object('accessList', h.np -> 'accessList') where h.np ? 'accessList'), '{}'::jsonb)
           else (case when h.np ->> 'tier' = 'owner' then (h.np - 'tier') || coalesce((select jsonb_build_object('tier', h.p -> 'tier') where h.p ? 'tier'), '{}'::jsonb) else h.np end)
                - (case when h.id = any(mine) then 'rate' else '' end)
                || case when h.id = any(mine) and h.p ? 'rate' then jsonb_build_object('rate', h.p -> 'rate') else '{}'::jsonb end end p
    from held h where h.np is not null or r < 3 or h.p ->> 'tier' = 'owner'
    union all
    -- new people; the same person sent back under a new id is not new
    select n.i, case when r < 3 then (n.p - 'rate') || '{"tier":"staff"}'::jsonb when n.p ->> 'tier' = 'owner' then n.p || '{"tier":"manager"}'::jsonb else n.p end
    from n where not exists (select 1 from o where o.id = n.id or (o.id is null and n.id is null and o.nm = n.nm))
      and not (r < 3 and exists (select 1 from held h where h.np is null and h.nm = n.nm)))
  select coalesce(jsonb_agg(p order by ord), '[]'::jsonb) from x $$;

-- A store manager's own time: a finished punch of theirs, or time added for themselves, needs the owner's OK. The app asks
-- on screen (it goes on the "waiting for the owner's OK" list); a save that skips the asking becomes the same kind of ask.
-- mine: their team ids, names: their names. Returns {punches, asks}.
create or replace function public.own_time_keep(ol jsonb, nl jsonb, t jsonb, mine text[], names text[], who text) returns jsonb language plpgsql volatile as $$
declare fix jsonb := '{}'::jsonb; asks jsonb := '[]'::jsonb; left_o jsonb; d jsonb; e record; q jsonb; p jsonb; hit int; tin timestamptz; tout timestamptz;
        soon timestamptz := now() + interval '5 minutes'; free constant text[] := array['out','outVia','outBy','breaks']; -- fix: place in the list, and what goes there instead (null: nothing)
begin
  ol := case when jsonb_typeof(ol) = 'array' then ol else '[]'::jsonb end; nl := case when jsonb_typeof(nl) = 'array' then nl else '[]'::jsonb end;
  if ol = nl then return jsonb_build_object('punches', nl, 'asks', asks); end if;
  d := public.punch_diff(ol, nl);
  select coalesce(jsonb_agg(value order by i), '[]'::jsonb) into left_o from jsonb_array_elements(d -> 'old') with ordinality x(value, i) where public.punch_is(value, t, mine, names);
  for e in select value -> 'p' as q, (value ->> 'i')::int as i from jsonb_array_elements(d -> 'new') loop
    q := e.q;
    -- the same id as one of their own punches, changed
    select x.i::int - 1, x.value into hit, p from jsonb_array_elements(left_o) with ordinality x(value, i) where x.value ->> 'id' = q ->> 'id' limit 1;
    tin := public.ts_of(q ->> 'in'); tout := public.ts_of(q ->> 'out');
    if hit is not null then
      left_o := left_o - hit;
      if p ->> 'out' is null and (q - free) = (p - free) and (q ->> 'out' is null or (tout >= tin and tout <= soon)) then continue; end if;
      fix := fix || jsonb_build_object(e.i::text, p);
      if tin is not null and tin <= soon and (q ->> 'out' is null or (tout > tin and tout <= soon)) and (q ->> 'in' is distinct from p ->> 'in' or q ->> 'out' is distinct from p ->> 'out') then
        asks := asks || jsonb_build_array(jsonb_build_object('id', 'ask-' || gen_random_uuid(), 'kind', 'fix', 'pu', p ->> 'id', 'pid', coalesce(p ->> 'pid', mine[1]), 'who', p ->> 'who',
          'in', q ->> 'in', 'out', q ->> 'out', 'why', coalesce(q #>> '{edits,-1,why}', ''), 'by', who, 'at', now())); end if;
      continue;
    end if;
    if not public.punch_is(q, t, mine, names) then continue; end if;
    -- someone else's punch handed to themselves: put back
    select x.value into p from jsonb_array_elements(ol) x where x.value ->> 'id' = q ->> 'id' limit 1;
    if found then fix := fix || jsonb_build_object(e.i::text, p); continue; end if;
    if tin between now() - interval '16 hours' and soon and (q ->> 'out' is null or (tout >= tin and tout <= soon)) and not q ? 'added' and not q ? 'edits' and coalesce(q ->> 'id', '') <> ''
       and public.punch_overlap(q, nl - (e.i - 1), t) <= interval '5 minutes' then continue; end if;
    fix := fix || jsonb_build_object(e.i::text, null);
    if tin <= soon and tout > tin and tout <= soon then
      asks := asks || jsonb_build_array(jsonb_build_object('id', 'ask-' || gen_random_uuid(), 'kind', 'add', 'pid', coalesce(q ->> 'pid', mine[1]), 'who', q ->> 'who',
        'in', q ->> 'in', 'out', q ->> 'out', 'why', coalesce(q #>> '{added,why}', ''), 'by', who, 'at', now())); end if;
  end loop;
  if fix <> '{}'::jsonb then
    select coalesce(jsonb_agg(coalesce(nullif(fix -> x.i::text, 'null'::jsonb), x.value) order by x.i) filter (where fix -> x.i::text is distinct from 'null'::jsonb), '[]'::jsonb)
      into nl from jsonb_array_elements(nl) with ordinality x(value, i); end if;
  return jsonb_build_object('punches', nl || left_o, 'asks', asks); -- and any of theirs that went missing
end $$;

-- is this punch theirs? by team id, or by name when it has no id the team knows
create or replace function public.punch_is(p jsonb, t jsonb, mine text[], names text[]) returns boolean language sql immutable as $$
  select coalesce(p ->> 'pid' = any(mine), false) or (lower(trim(p ->> 'who')) = any(names) and not public.team_has(t, p ->> 'pid')) $$;

-- the "waiting for the owner's OK" list: only the owner answers. Staff and leads don't touch it; a manager can add an ask.
create or replace function public.asks_keep(ol jsonb, nl jsonb, r int) returns jsonb language sql immutable as $$
  select coalesce(ol, '[]'::jsonb) || case when r < 3 or jsonb_typeof(nl) is distinct from 'array' then '[]'::jsonb else (
    select coalesce(jsonb_agg(x.value - array['done','doneBy','doneAt'] order by i), '[]'::jsonb) from jsonb_array_elements(nl) with ordinality x(value, i)
    where jsonb_typeof(x.value) = 'object' and not exists (select 1 from jsonb_array_elements(coalesce(ol, '[]'::jsonb)) y where y.value ->> 'id' = x.value ->> 'id')) end $$;

create or replace function public.app_docs_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare r int := public.role_rank(public.my_role()); why jsonb; o int; n int; s text; ot jsonb; nt jsonb; mine text[]; names text[]; own jsonb; pun jsonb; ask jsonb; k text;
begin
  -- signed-in staff, shift leads and (for their own pay, time and levels) store managers; the owner, the add-only note link
  -- and timers are not limited here
  if r not in (1, 2, 3) or old.data is not distinct from new.data then return new; end if;
  if r < 3 then
    o := length(old.data::text); n := length(new.data::text);
    if o > 4000 and n < o / 2 then raise exception 'big-removal' using hint = 'Ask a store manager to make big clean-ups.'; end if;
  end if;
  if new.key = 'shifts' then
    mine := public.my_own_ids(); names := public.my_names(false);
    -- levels
    if jsonb_typeof(new.data) is distinct from 'object' then new.data := '{}'::jsonb; end if;
    ot := old.data -> 'team'; nt := new.data -> 'team';
    if jsonb_typeof(ot) = 'array' then new.data := new.data || jsonb_build_object('team', case when jsonb_typeof(nt) = 'object' then nt else public.team_keep(ot, nt, r, mine) end);
    elsif jsonb_typeof(ot) = 'object' or jsonb_typeof(nt) = 'object' then
      ot := case when jsonb_typeof(ot) = 'object' then ot else '{}'::jsonb end; nt := case when jsonb_typeof(nt) = 'object' then nt else '{}'::jsonb end;
      select coalesce(jsonb_object_agg(z.k, public.team_keep(ot -> z.k, nt -> z.k, r, mine)), '{}'::jsonb) into nt
        from (select jsonb_object_keys(ot) k union select jsonb_object_keys(nt)) z;
      new.data := new.data || jsonb_build_object('team', nt);
    end if;
    -- clock settings (phone clock-in, tablet lock time) are a manager's
    if r < 3 then new.data := (new.data - 'opts') || coalesce((select jsonb_build_object('opts', old.data -> 'opts') where old.data ? 'opts'), '{}'::jsonb); end if;
    -- the time clock
    if r < 3 then
      why := public.punch_check(old.data -> 'punches', new.data -> 'punches', new.data -> 'team');
      if why ->> 'why' is not null then raise exception '%', why ->> 'why' using hint = 'A store manager fixes clock times on Timesheets.'; end if;
      if new.data ? 'punches' or old.data ? 'punches' then new.data := new.data || jsonb_build_object('punches', why -> 'punches'); end if;
      ask := '{}'::jsonb;
    else
      pun := case when jsonb_typeof(new.data -> 'punches') = 'object' then new.data -> 'punches' else '{}'::jsonb end; ask := '{}'::jsonb;
      for s in select z.k from (select jsonb_object_keys(case when jsonb_typeof(old.data -> 'punches') = 'object' then old.data -> 'punches' else '{}'::jsonb end) k union select jsonb_object_keys(pun)) z loop
        own := public.own_time_keep(old.data -> 'punches' -> s, pun -> s, new.data -> 'team' -> s, mine, names, coalesce(public.my_name(), ''));
        pun := pun || jsonb_build_object(s, own -> 'punches');
        if own -> 'asks' <> '[]'::jsonb then ask := ask || jsonb_build_object(s, own -> 'asks'); end if;
      end loop;
      if new.data ? 'punches' or pun <> '{}'::jsonb then new.data := new.data || jsonb_build_object('punches', pun); end if;
    end if;
    -- the asks for the owner's OK
    if new.data ? 'pendOK' or old.data ? 'pendOK' or ask <> '{}'::jsonb then
      ot := case when jsonb_typeof(old.data -> 'pendOK') = 'object' then old.data -> 'pendOK' else '{}'::jsonb end; nt := case when jsonb_typeof(new.data -> 'pendOK') = 'object' then new.data -> 'pendOK' else '{}'::jsonb end;
      select coalesce(jsonb_object_agg(z.k, public.asks_keep(ot -> z.k, nt -> z.k, r) || coalesce(ask -> z.k, '[]'::jsonb)), '{}'::jsonb) into nt
        from (select jsonb_object_keys(ot) k union select jsonb_object_keys(nt) union select jsonb_object_keys(ask)) z;
      new.data := new.data || jsonb_build_object('pendOK', nt);
    end if;
  end if;
  -- a manager's own pay: only the owner sets it (Team hides the button too)
  if new.key = 'pay' and r = 3 then
    if jsonb_typeof(new.data) is distinct from 'object' then new.data := '{}'::jsonb; end if;
    ot := case when jsonb_typeof(old.data -> 'people') = 'object' then old.data -> 'people' else '{}'::jsonb end;
    nt := case when jsonb_typeof(new.data -> 'people') = 'object' then new.data -> 'people' else '{}'::jsonb end;
    mine := public.my_people();
    if mine <> '{}' then
      foreach s in array mine loop nt := nt || jsonb_build_object(s, ot -> s); end loop;
      -- their login stays on their own entry: not moved onto someone else's
      for s in select key from jsonb_each(nt) where not key = any(mine) and lower(value ->> 'email') = lower(coalesce(auth.jwt() ->> 'email', '')) loop
        nt := jsonb_set(nt, array[s, 'email'], coalesce(ot #> array[s, 'email'], 'null'::jsonb)); end loop;
    else -- their login isn't linked on Team yet: known by name, so they can be linked, but the rate stays
      foreach s in array public.my_own_ids() loop
        if jsonb_typeof(nt -> s) is distinct from 'object' then nt := nt || coalesce((select jsonb_build_object(s, ot -> s) where ot ? s), '{}'::jsonb);
        else nt := nt || jsonb_build_object(s, ((nt -> s) - 'rate') || coalesce((select jsonb_build_object('rate', ot #> array[s, 'rate']) where ot -> s ? 'rate'), '{}'::jsonb)); end if;
      end loop;
    end if;
    new.data := new.data || jsonb_build_object('people', nt);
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
  lim := case p_kind when 'note-polish' then 60 when 'doc-import' then 40 when 'order-listen' then 100 when 'shelf' then 250 else 20 end; -- shelf: one photo per shelf, a whole store is a few hundred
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
create or replace function public.mask_rank(k text) returns int language sql immutable as $$
  select case when k in ('voice','staysafe','till','intake') then 3 when k in ('inv','receiving','shifts','usedin','oneoff') then 2 end $$;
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

-- puts back keys a masked save left out: walks n next to o and copies any of ks that o has and n doesn't
create or replace function public.restore_keys(o jsonb, n jsonb, ks text[]) returns jsonb language plpgsql immutable as $$
declare out jsonb; k text; e record; ov jsonb;
begin
  if o is null or n is null or jsonb_typeof(o) <> jsonb_typeof(n) then return n; end if;
  if jsonb_typeof(n) = 'object' then
    out := '{}'::jsonb;
    for e in select * from jsonb_each(n) loop out := out || jsonb_build_object(e.key, public.restore_keys(o -> e.key, e.value, ks)); end loop;
    foreach k in array ks loop if o ? k and not n ? k then out := out || jsonb_build_object(k, o -> k); end if; end loop;
    return out;
  elsif jsonb_typeof(n) = 'array' then
    out := '[]'::jsonb;
    for e in select value from jsonb_array_elements(n) loop
      ov := null;
      if public.rec_key(e.value) is not null then
        select x.value into ov from jsonb_array_elements(o) x where public.rec_key(x.value) = public.rec_key(e.value) limit 1;
      end if;
      out := out || jsonb_build_array(public.restore_keys(ov, e.value, ks));
    end loop;
    return out;
  end if;
  return n;
end $$;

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
  if jsonb_typeof(d) <> 'object' then return d; end if;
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
  -- shifts: keep my own punches and anyone still clocked in; drop other people's finished punches, and what managers asked the owner
  if k <> 'shifts' then return d; end if;
  d := d - 'pendOK';
  ids := public.my_people();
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
  if jsonb_typeof(old.data) <> 'object' then return new; end if;
  if jsonb_typeof(new.data) is distinct from 'object' then new.data := '{}'::jsonb; end if;
  if new.key in ('voice','staysafe','till') then seen := public.mask_doc(new.key, old.data); end if;
  if new.key = 'voice' then
    foreach me in array array['staff','checkins'] loop
      if old.data ? me then new.data := new.data || jsonb_build_object(me, public.keep_rows(old.data -> me, seen -> me, new.data -> me)); end if;
    end loop;
  elsif new.key = 'staysafe' then
    for s in select * from jsonb_each(old.data) where jsonb_typeof(value) = 'object' and jsonb_typeof(value -> 'reports') = 'array' loop
      keep := public.keep_rows(s.value -> 'reports', seen -> s.key -> 'reports', new.data -> s.key -> 'reports');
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
                                and p in (select value from jsonb_array_elements(coalesce(seen -> s.key, '[]'::jsonb))))), '[]'::jsonb));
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
