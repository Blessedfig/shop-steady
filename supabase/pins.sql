-- Tablet PINs and logins, tightened (Dec 24 2026, from the security check). Part of go-live-everything.sql.
-- Run after secure.sql. If staff-safety.sql or sync.sql is ever run again, run this file again after it (they define
-- older versions of these functions). Running it again is safe; no PIN changes.
--
--   set_member()      : spaces around the email no longer slip past "keep at least one owner".
--   set_pin()         : only the owner sets the owner's PIN. A login below owner can set 60 PINs a day at most, because
--                       "that PIN is taken" also tells whoever is asking that someone has it.
--   clear_pin_locks() : a manager still unlocks a clerk or the store tablet (3 times a day each), but not their own login, so
--                       nobody can guess, unlock and guess again. The owner can unlock their own login 3 times a day, and
--                       its next lock is still a longer one.
--   remove_member()   : also ends that person's PIN and door codes (Dec 31).
--   check_pin_level() : what level the server says a person on the team list has, for the shared tablet.
--   check_pin()       : with a name tapped first (the tablet's normal way in), wrong PINs lock that name only, not everyone.
--                       The tablet as a whole still stops after 15 of them. PINs typed with no name are counted apart: 5 misses
--                       stop only those, never a tapped name.
--   pins_who()        : who has a PIN, for any team member (ids only), so the tablet can show the names.
--   Dec 26: set_pin() turns down an easy PIN (1111, 1234, 1212...): 'weak'. A right PIN that is easy marks that person,
--   and pins_weak() lists them for a manager or the owner, so they can change it. A name locks for 15 minutes first.

begin;

create or replace function public.set_member(p_email text, p_role text, p_name text default null) returns void
language plpgsql security definer set search_path = public as $$
declare em text := lower(trim(coalesce(p_email, '')));
begin
  if public.my_role() is distinct from 'owner' then raise exception 'Only the owner can change who has access'; end if;
  if p_role is null or p_role not in ('staff','lead','manager','owner') then raise exception 'Unknown role'; end if;
  if p_role <> 'owner' and exists (select 1 from public.desk_members where email = em and role = 'owner')
     and (select count(*) from public.desk_members where role = 'owner') = 1 then raise exception 'Keep at least one owner'; end if;
  insert into public.desk_members (email, role, name) values (em, p_role, nullif(trim(coalesce(p_name,'')),''))
  on conflict (email) do update set role = excluded.role, name = coalesce(excluded.name, public.desk_members.name);
end $$;
create or replace function public.remove_member(p_email text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.my_role() is distinct from 'owner' then raise exception 'Only the owner can change who has access'; end if;
  if lower(trim(p_email)) = lower(coalesce(auth.jwt() ->> 'email','')) then raise exception 'You cannot remove yourself'; end if;
  delete from public.desk_members where email = lower(trim(p_email));
  -- sign their devices out for good, and stop their alerts, so adding the same email again doesn't let a lost device back in
  begin delete from auth.sessions s using auth.users u where u.id = s.user_id and lower(u.email) = lower(trim(p_email)); exception when others then null; end;
  begin delete from public.push_subs where email = lower(trim(p_email)); exception when others then null; end;
end $$;
revoke all on function public.set_member(text,text,text), public.remove_member(text) from public, anon;
grant execute on function public.set_member(text,text,text), public.remove_member(text) to authenticated;

-- Logins the owner took away (Dec 31). Their person's PIN goes too, and with it the door codes and the store tablet, until a
-- manager gives them a new PIN (they still work here) or the login comes back. Kept by a trigger, so every way a login goes counts.
create table if not exists public.desk_gone (email text primary key, at timestamptz not null default now());
alter table public.desk_gone enable row level security;
revoke all on public.desk_gone from public, anon, authenticated;
create or replace function public.member_gone() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then delete from public.desk_gone where email = lower(new.email); return null; end if;
  insert into public.desk_gone (email) values (lower(old.email)) on conflict (email) do update set at = now();
  delete from public.desk_pins d using public.app_docs p, jsonb_each(case when jsonb_typeof(p.data -> 'people') = 'object' then p.data -> 'people' else '{}'::jsonb end) x
   where p.key = 'pay' and d.person_id = x.key and lower(trim(coalesce(nullif(trim(x.value ->> 'email'), ''), x.value ->> 'wasEmail'))) = lower(old.email);
  return null;
end $$;
revoke all on function public.member_gone() from public, anon, authenticated;
drop trigger if exists member_gone on public.desk_members;
create trigger member_gone after insert or delete on public.desk_members for each row execute function public.member_gone();

-- how often a login was unlocked, and how many PINs a login set, today
alter table public.desk_pin_fails add column if not exists clears int not null default 0;
alter table public.desk_pin_fails add column if not exists clears_since timestamptz;
create table if not exists public.desk_pin_sets (
  who   text primary key,
  n     int not null default 0,
  since timestamptz not null default now()
);
-- Misses are counted per login (who = the email, as before), and since Dec 24 also per tapped name on that login and for all
-- names on it together. Those two kinds of row say which login they belong to here; on the older rows it is null.
alter table public.desk_pin_fails add column if not exists login text;
alter table public.desk_pin_sets enable row level security;
revoke all on public.desk_pin_sets from anon, authenticated;

-- The server's own idea of a person's level: the access list when their login is linked on Team, else the team list (which
-- only managers and the owner can set levels on, see secure.sql). Null: not on the list, no longer working here, or their login
-- was taken away and they have no new PIN since. Someone who never had a login works on the tablet as before.
create or replace function public.person_level(p_site text, p_person text) returns text
language plpgsql stable security definer set search_path = public as $$
declare p jsonb; em text; was text; lv text;
begin
  select t.p into p from public.team_rows() t where t.id = p_person and t.site = p_site limit 1;
  if p is null or coalesce(p ->> 'left', '') <> '' or (p ->> 'leaving' ~ '^\d{4}-\d\d-\d\d$' and p ->> 'leaving' < to_char(now() at time zone 'America/Chicago', 'YYYY-MM-DD')) then return null; end if;
  select lower(trim(d.data -> 'people' -> p_person ->> 'email')), lower(trim(d.data -> 'people' -> p_person ->> 'wasEmail')) into em, was from public.app_docs d where d.key = 'pay';
  if coalesce(em, '') <> '' then select m.role into lv from public.desk_members m where m.email = em; end if;
  if lv is null and exists (select 1 from public.desk_gone g where g.email = case when coalesce(em, '') <> '' then em when coalesce(p ->> 'loginOff', '') <> '' then was end
      and not exists (select 1 from public.desk_pins d where d.site = p_site and d.person_id = p_person and d.updated_at >= g.at)) then return null; end if;
  if coalesce(em, '') <> '' then
    return coalesce(lv, 'staff'); -- linked to a login that was taken away (or never made): no more than front desk
  end if;
  if coalesce(p ->> 'loginOff', '') <> '' then return 'staff'; end if;
  return case when p ->> 'tier' in ('staff','lead','manager','owner') then p ->> 'tier' else 'staff' end;
end $$;
revoke all on function public.person_level(text, text) from public, anon, authenticated;

create or replace function public.check_pin_level(p_site text, p_person text) returns text
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_desk_member() then raise exception 'not-member'; end if;
  return public.person_level(p_site, p_person);
end $$;
revoke all on function public.check_pin_level(text, text) from public, anon;
grant execute on function public.check_pin_level(text, text) to authenticated;

create or replace function public.pins_who(p_site text) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.is_desk_member() then (select coalesce(jsonb_object_agg(person_id, true), '{}'::jsonb) from public.desk_pins where site = p_site) end $$;
revoke all on function public.pins_who(text) from public, anon;
grant execute on function public.pins_who(text) to authenticated;

-- An easy PIN: one digit again and again, a straight run up or down, or a repeated pair or three (shifts.js weakPin).
alter table public.desk_pins add column if not exists weak boolean not null default false;
create or replace function public.pin_weak(p text) returns boolean language sql immutable set search_path = public as $$
  select p ~ '^(\d)\1+$' or p ~ '^(\d\d)\1+$' or p ~ '^(\d\d\d)\1$' or position(p in '01234567890') > 0 or position(p in '09876543210') > 0 $$;
-- who has an easy PIN (ids), for a manager or the owner only: a guesser must not learn whose PIN to try first.
-- A manager sees only the PINs they can change (shifts.js canPin): not the owner's, not another manager's, but their own.
create or replace function public.pins_weak(p_site text) returns text[]
language sql stable security definer set search_path = public as $$
  select case when public.role_rank(public.my_role()) >= 3 then
    (select coalesce(array_agg(d.person_id), '{}') from public.desk_pins d where d.site = p_site and d.weak
       and (public.my_role() = 'owner' or not exists (select 1 from public.team_rows() t where t.site = d.site and t.id = d.person_id
         and (t.p ->> 'tier' = 'owner' or public.person_level(t.site, t.id) = 'owner'
              or ((t.p ->> 'tier' = 'manager' or public.person_level(t.site, t.id) = 'manager')
                  and lower(trim(coalesce((select x.data -> 'people' -> t.id ->> 'email' from public.app_docs x where x.key = 'pay'), '')))
                      is distinct from lower(coalesce(auth.jwt() ->> 'email', ''))))))) end $$;
revoke all on function public.pins_weak(text) from public, anon;
grant execute on function public.pins_weak(text) to authenticated;

-- set or change a person's PIN (store manager and owner). Returns ok, bad (not 4 to 6 digits), weak (easy to guess) or taken.
create or replace function public.set_pin(p_site text, p_person text, p_pin text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare me text := lower(coalesce(auth.jwt() ->> 'email', '')); used int;
begin
  if public.role_rank(public.my_role()) < 3 then raise exception 'manager-only'; end if;
  if coalesce(p_pin, '') !~ '^\d{4,6}$' or coalesce(p_site, '') = '' or coalesce(p_person, '') = '' then return 'bad'; end if;
  if public.my_role() is distinct from 'owner' then
    if exists (select 1 from public.team_rows() t where t.id = p_person and (t.p ->> 'tier' = 'owner' or public.person_level(t.site, t.id) = 'owner')) then
      raise exception 'Only the owner can set the owner''s PIN.'; end if;
    insert into public.desk_pin_sets as x (who, n, since) values (me, 1, now())
    on conflict (who) do update set n = case when x.since < now() - interval '24 hours' then 1 else x.n + 1 end,
                                    since = case when x.since < now() - interval '24 hours' then now() else x.since end returning n into used;
    if used > 60 then raise exception 'That is a lot of PIN changes for one day. Try again tomorrow, or ask the owner.'; end if;
  end if;
  if public.pin_weak(p_pin) then return 'weak'; end if;
  if exists (select 1 from public.desk_pins d where d.site = p_site and d.person_id <> p_person
             and public.pin_matches(d.pin_hash, d.legacy, d.site, p_pin)) then return 'taken'; end if;
  insert into public.desk_pins (site, person_id, pin_hash, legacy, updated_at, weak)
  values (p_site, p_person, crypt(p_pin, gen_salt('bf', 8)), false, now(), false)
  on conflict (site, person_id) do update set pin_hash = excluded.pin_hash, legacy = false, updated_at = now(), weak = false;
  return 'ok';
end $$;
revoke all on function public.set_pin(text, text, text) from public, anon;
grant execute on function public.set_pin(text, text, text) to authenticated;

-- One more miss on a counter. every: how many misses between locks. Each lock is twice as long as the one before (5, 10, 20...
-- minutes, up to a day; one name on the tablet starts at 15), and the count starts over a day after its first miss. Returns the seconds it is locked for, or 0.
create or replace function public.pin_miss(p_who text, p_login text, p_every int) returns int
language plpgsql security definer set search_path = public as $$
declare f public.desk_pin_fails;
begin
  insert into public.desk_pin_fails as x (who, login, fails, since) values (p_who, p_login, 1, now())
  on conflict (who) do update set
    fails = case when x.since < now() - interval '24 hours' then 1 else x.fails + 1 end,
    since = case when x.since < now() - interval '24 hours' then now() else x.since end
  returning * into f;
  if f.fails % p_every <> 0 then return 0; end if;
  update public.desk_pin_fails set locked_until = now() + least(interval '24 hours', interval '1 minute' * case when p_login is not null and p_every = 5 then 15 else 5 end * power(2, least(f.fails / p_every - 1, 12)))
   where who = p_who returning * into f;
  return ceil(extract(epoch from f.locked_until - now()));
end $$;
revoke all on function public.pin_miss(text, text, int) from public, anon, authenticated;

-- Seconds left on a lock, or 0.
create or replace function public.pin_wait(p_who text[]) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(ceil(extract(epoch from max(locked_until) - now())), 0)::int from public.desk_pin_fails where who = any(p_who) and locked_until > now() $$;
revoke all on function public.pin_wait(text[]) from public, anon, authenticated;

-- A manager's or the owner's PIN just matched on this login: remember when, so the save guard can tell a real OK (secure.sql pin_okd).
create or replace function public.pin_noted(p_site text, p_person text) returns void
language plpgsql security definer set search_path = public as $$
declare me text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if coalesce(public.person_level(p_site, p_person), '') not in ('manager','owner') then return; end if;
  delete from public.desk_pin_oks where login = me and at < now() - interval '40 days';
  insert into public.desk_pin_oks (login, site, person_id) values (me, p_site, p_person);
end $$;
revoke all on function public.pin_noted(text, text) from public, anon, authenticated;

-- A PIN with no name tapped: which person has it? {id} on a match, {id:null} on a miss, {locked:seconds} when locked.
-- Nobody can say whose misses these are, so 5 of them make every PIN with no name on this login wait. Names tapped first
-- don't wait on them (Dec 28 2026: a passer-by's 5 wrong PINs under "Someone else" locked the closer's own name out).
create or replace function public.check_pin(p_site text, p_pin text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare me text := lower(coalesce(auth.jwt() ->> 'email', '')); hit public.desk_pins; w int; n int;
begin
  if not public.is_desk_member() then raise exception 'not-member'; end if;
  perform pg_advisory_xact_lock(hashtext('desk-pin:' || me)); -- one guess at a time: many sent at once can't slip in before the lock
  w := public.pin_wait(array[me, me || ' names']);
  if w > 0 then return jsonb_build_object('locked', w); end if;
  if coalesce(p_pin, '') ~ '^\d{4,6}$' then
    select * into hit from public.desk_pins d where d.site = p_site and public.pin_matches(d.pin_hash, d.legacy, d.site, p_pin) limit 1;
  end if;
  if hit.person_id is not null then
    -- a right PIN does not wipe earlier misses: otherwise someone could mix in their own PIN and keep guessing
    if hit.legacy then
      update public.desk_pins set pin_hash = crypt(p_pin, gen_salt('bf', 8)), legacy = false, updated_at = now()
      where site = hit.site and person_id = hit.person_id;
    end if;
    if not hit.weak and public.pin_weak(p_pin) then update public.desk_pins set weak = true where site = hit.site and person_id = hit.person_id; end if;
    perform public.pin_noted(p_site, hit.person_id);
    return jsonb_build_object('id', hit.person_id);
  end if;
  w := public.pin_miss(me, null, 5);
  if w > 0 then return jsonb_build_object('id', null, 'locked', w); end if;
  select fails into n from public.desk_pin_fails where who = me;
  return jsonb_build_object('id', null, 'left', 5 - n % 5);
end $$;
revoke all on function public.check_pin(text, text) from public, anon;
grant execute on function public.check_pin(text, text) to authenticated;

-- A PIN after a name was tapped: is it this person's? Same answers, and someone else's PIN is just a miss. 5 misses lock this
-- name on this login; everyone else taps in as usual. 15 misses over all names make the whole login wait. So a guesser gets
-- about 40 tries a day at one name and about 105 at all of them, out of 10,000 PINs.
create or replace function public.check_pin(p_site text, p_pin text, p_person text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare me text := lower(coalesce(auth.jwt() ->> 'email', '')); whole text := me || ' names'; mine text := me || ' ' || p_site || ' ' || p_person;
        d public.desk_pins; w int; w2 int; n int;
begin
  if not public.is_desk_member() then raise exception 'not-member'; end if;
  perform pg_advisory_xact_lock(hashtext('desk-pin:' || me));
  select * into d from public.desk_pins x where x.site = p_site and x.person_id = p_person;
  if d.person_id is null then return public.check_pin(p_site, p_pin); end if; -- a name with no PIN: nothing to count on
  w := public.pin_wait(array[whole, mine]); -- not me: that row counts PINs typed with no name
  if w > 0 then return jsonb_build_object('locked', w); end if;
  if coalesce(p_pin, '') ~ '^\d{4,6}$' and public.pin_matches(d.pin_hash, d.legacy, d.site, p_pin) then
    if d.legacy then update public.desk_pins set pin_hash = crypt(p_pin, gen_salt('bf', 8)), legacy = false, updated_at = now() where site = d.site and person_id = d.person_id; end if;
    if not d.weak and public.pin_weak(p_pin) then update public.desk_pins set weak = true where site = d.site and person_id = d.person_id; end if;
    -- the right PIN for this name: the misses on it were their own typing, so they stop counting. A guesser who knows only
    -- their own PIN can wipe only the misses on their own name, which were no guesses at anyone.
    delete from public.desk_pin_fails where who = mine and since > now() - interval '24 hours' returning fails into n;
    update public.desk_pin_fails set fails = greatest(0, fails - coalesce(n, 0)) where who = whole;
    perform public.pin_noted(p_site, d.person_id);
    return jsonb_build_object('id', d.person_id);
  end if;
  w := public.pin_miss(mine, me, 5); w2 := public.pin_miss(whole, me, 15);
  if greatest(w, w2) > 0 then return jsonb_build_object('id', null, 'locked', greatest(w, w2)); end if;
  select fails into n from public.desk_pin_fails where who = mine;
  return jsonb_build_object('id', null, 'left', 5 - n % 5);
end $$;
revoke all on function public.check_pin(text, text, text) from public, anon;
grant execute on function public.check_pin(text, text, text) to authenticated;

-- unlock after too many wrong PINs. Returns how many logins it unlocked.
create or replace function public.clear_pin_locks() returns int
language plpgsql security definer set search_path = public as $$
declare n int; me text := lower(coalesce(auth.jwt() ->> 'email', '')); own boolean := public.my_role() is not distinct from 'owner';
begin
  if public.role_rank(public.my_role()) < 3 then raise exception 'manager-only'; end if;
  with ok as (select who, case when clears_since > now() - interval '24 hours' then clears else 0 end used from public.desk_pin_fails)
  update public.desk_pin_fails f set locked_until = null, clears = ok.used + 1,
         clears_since = case when ok.used = 0 then now() else f.clears_since end,
         -- someone else's misses start over; your own keep counting, so the next lock is longer
         fails = case when coalesce(f.login, f.who) = me then f.fails else 0 end
    from ok where ok.who = f.who and (f.locked_until > now() or (f.fails > 0 and coalesce(f.login, f.who) <> me))
      and (case when coalesce(f.login, f.who) = me then own and ok.used < 3 else own or ok.used < 3 end);
  get diagnostics n = row_count;
  if n = 0 and exists (select 1 from public.desk_pin_fails where coalesce(login, who) = me and locked_until > now()) then
    raise exception 'You can''t unlock your own login. Wait a few minutes, or ask % to do it.', case when own then 'a store manager' else 'the owner or another manager' end; end if;
  if n = 0 and exists (select 1 from public.desk_pin_fails where locked_until > now()) then
    raise exception 'It was already unlocked 3 times today. Wait a few minutes, or ask the owner.'; end if;
  return n;
end $$;
revoke all on function public.clear_pin_locks() from public, anon;
grant execute on function public.clear_pin_locks() to authenticated;

commit;
