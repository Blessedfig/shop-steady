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
--   check_pin_level() : what level the server says a person on the team list has, for the shared tablet.
--   pins_who()        : who has a PIN, for any team member (ids only), so the tablet can show the names.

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

-- how often a login was unlocked, and how many PINs a login set, today
alter table public.desk_pin_fails add column if not exists clears int not null default 0;
alter table public.desk_pin_fails add column if not exists clears_since timestamptz;
create table if not exists public.desk_pin_sets (
  who   text primary key,
  n     int not null default 0,
  since timestamptz not null default now()
);
alter table public.desk_pin_sets enable row level security;
revoke all on public.desk_pin_sets from anon, authenticated;

-- The server's own idea of a person's level: the access list when their login is linked on Team, else the team list (which
-- only managers and the owner can set levels on, see secure.sql). Null: not on the list, or no longer working here.
create or replace function public.person_level(p_site text, p_person text) returns text
language plpgsql stable security definer set search_path = public as $$
declare p jsonb; em text; lv text;
begin
  select t.p into p from public.team_rows() t where t.id = p_person and t.site = p_site limit 1;
  if p is null or coalesce(p ->> 'left', '') <> '' or (p ->> 'leaving' ~ '^\d{4}-\d\d-\d\d$' and p ->> 'leaving' < to_char(now() at time zone 'America/Chicago', 'YYYY-MM-DD')) then return null; end if;
  select lower(trim(d.data -> 'people' -> p_person ->> 'email')) into em from public.app_docs d where d.key = 'pay';
  if coalesce(em, '') <> '' then
    select m.role into lv from public.desk_members m where m.email = em;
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

-- set or change a person's PIN (store manager and owner). Returns ok, bad (not 4 to 6 digits) or taken.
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
  if exists (select 1 from public.desk_pins d where d.site = p_site and d.person_id <> p_person
             and public.pin_matches(d.pin_hash, d.legacy, d.site, p_pin)) then return 'taken'; end if;
  insert into public.desk_pins (site, person_id, pin_hash, legacy, updated_at)
  values (p_site, p_person, crypt(p_pin, gen_salt('bf', 8)), false, now())
  on conflict (site, person_id) do update set pin_hash = excluded.pin_hash, legacy = false, updated_at = now();
  return 'ok';
end $$;
revoke all on function public.set_pin(text, text, text) from public, anon;
grant execute on function public.set_pin(text, text, text) to authenticated;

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
         fails = case when f.who = me then f.fails else 0 end
    from ok where ok.who = f.who and (f.locked_until > now() or (f.fails > 0 and f.who <> me))
      and (case when f.who = me then own and ok.used < 3 else own or ok.used < 3 end);
  get diagnostics n = row_count;
  if n = 0 and exists (select 1 from public.desk_pin_fails where who = me and locked_until > now()) then
    raise exception 'You can''t unlock your own login. Wait a few minutes, or ask % to do it.', case when own then 'a store manager' else 'the owner or another manager' end; end if;
  if n = 0 and exists (select 1 from public.desk_pin_fails where locked_until > now()) then
    raise exception 'It was already unlocked 3 times today. Wait a few minutes, or ask the owner.'; end if;
  return n;
end $$;
revoke all on function public.clear_pin_locks() from public, anon;
grant execute on function public.clear_pin_locks() to authenticated;

commit;
