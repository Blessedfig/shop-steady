-- Door codes (Dec 26 2026, app/doors.js, #/doors). Christian: staff kept forgetting the codes, and calling was the only way in.
-- Part of go-live-everything.sql. Run after pins.sql (it uses check_pin and person_level). Running it again is safe; no code changes.
--
-- The codes are never in the shared areas (app_docs) that every phone keeps a copy of. They sit in one table no login can
-- read, and come out one at a time, through door_show(), for a person who is allowed that door:
--   door_list()   : the doors a person may open: names only, never a code. A manager or the owner also gets who may see
--                   each one, who has looked since the code last changed, and who of those has left.
--   door_show()   : one code. Your own linked login is enough; a shared tablet, or a login not linked on Team, needs a name
--                   and PIN (same limits on wrong PINs as the time clock). Every look is written down.
--   door_save()   : add or change a door (store manager and owner). A manager can't see or change an owner-only door.
--   door_remove() : same rule.
--   door_looks()  : who looked at what, and when (store manager and owner).
-- An owner-only door never opens with someone else's PIN (a manager can set a clerk's PIN), only with the owner's. A person
-- the owner names on it uses their own login, and only the login they had when the owner saved the door (a manager can
-- point a person at another login on Team).
-- Someone who left (Team), or whose last day has passed, gets nothing, managers included. AI apps connected to the store get nothing at all.
-- Codes are left out of the owner's download and the nightly backup on purpose: type them in again after a restore.

begin;

create table if not exists public.store_doors (
  site       text not null,
  id         text not null,
  name       text not null,
  kind       text not null default 'door',
  code       text not null default '',
  hint       text not null default '',
  min_role   text not null default 'staff' check (min_role in ('staff','lead','manager','owner')),
  people     text[] not null default '{}',
  changed_at timestamptz not null default now(),
  changed_by text,
  primary key (site, id)
);
create table if not exists public.store_door_looks (
  id     bigint generated always as identity primary key,
  site   text not null,
  door   text not null,
  name   text not null,
  person text,
  who    text not null,
  what   text not null check (what in ('look','change','remove')),
  at     timestamptz not null default now()
);
create index if not exists store_door_looks_door on public.store_door_looks (site, door, at desc);
-- owner-only doors: the sign-in emails of the people named, as they were when the owner saved it
alter table public.store_doors add column if not exists logins text[] not null default '{}';
alter table public.store_doors enable row level security;
alter table public.store_door_looks enable row level security;
-- no policies, and no rights: not for a login, and not for the server functions either (the AI helpers run there)
revoke all on public.store_doors from public, anon, authenticated, service_role;
revoke all on public.store_door_looks from public, anon, authenticated;

-- Stops anyone not signed in to the store, and every connected AI app.
create or replace function public.door_guard() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if public.my_role() is null then raise exception 'not-member'; end if;
  if auth.jwt() ->> 'client_id' is not null then raise exception 'not-for-ai'; end if;
end $$;
revoke all on function public.door_guard() from public, anon, authenticated;

-- The person on this store's team list that the signed-in login is linked to, if they still work here.
create or replace function public.door_self(p_site text) returns text
language sql stable security definer set search_path = public as $$
  select t.id from public.team_rows() t where t.site = p_site and t.id = any(public.my_people())
     and public.person_level(t.site, t.id) is not null limit 1 $$;
revoke all on function public.door_self(text) from public, anon, authenticated;

-- A login linked to somebody who no longer works here (at this store, or anywhere). The owner's own login never counts.
create or replace function public.door_gone(p_site text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.my_role() is distinct from 'owner' and public.my_people() <> '{}' and public.door_self(p_site) is null
     and (public.role_rank(public.my_role()) < 3
          or exists (select 1 from public.team_rows() t where t.site = p_site and t.id = any(public.my_people()))
          or not exists (select 1 from public.team_rows() t where t.id = any(public.my_people()) and public.person_level(t.site, t.id) is not null)) $$;
revoke all on function public.door_gone(text) from public, anon, authenticated;

-- the sign-in emails linked to these people on Team right now
create or replace function public.door_mails(p_people text[]) returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct lower(trim(p.value ->> 'email'))), '{}') from public.app_docs d, jsonb_each(coalesce(d.data -> 'people', '{}'::jsonb)) p
   where d.key = 'pay' and p.key = any(p_people) and coalesce(trim(p.value ->> 'email'), '') <> '' $$;
revoke all on function public.door_mails(text[]) from public, anon, authenticated;

-- p_mail: the login they came in with, or null when they came in with a PIN.
drop function if exists public.door_ok(public.store_doors, text, text);
create or replace function public.door_ok(d public.store_doors, p_level text, p_person text, p_mail text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.role_rank(p_level) >= public.role_rank(d.min_role), false)
      or (coalesce(p_person = any(d.people), false) and (d.min_role <> 'owner' or coalesce(p_mail = any(d.logins), false))) $$;
revoke all on function public.door_ok(public.store_doors, text, text, text) from public, anon, authenticated;

-- p_person: given on a shared tablet, the person tapped in ('' for nobody). The list is then theirs, not the login's. The
-- name isn't proven here, so on a login below owner it never shows an owner-only door, not even its name.
create or replace function public.door_list(p_site text, p_person text default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me text; lv text := public.my_role(); mail text := lower(coalesce(auth.jwt() ->> 'email', '')); boss boolean; r jsonb;
begin
  perform public.door_guard();
  if public.door_gone(p_site) then return '[]'::jsonb; end if;
  if p_person is not null then
    mail := null; lv := public.person_level(p_site, p_person);
    if lv is null then lv := 'staff'; else me := p_person; end if;
    if lv = 'owner' and public.my_role() is distinct from 'owner' then lv := 'manager'; end if;
  else
    me := public.door_self(p_site);
  end if;
  boss := public.role_rank(public.my_role()) >= 3 and public.role_rank(lv) >= 3;
  select coalesce(jsonb_agg(x.j order by lower(x.name), x.id), '[]'::jsonb) into r from (
    select d.name, d.id, jsonb_build_object('id', d.id, 'name', d.name, 'kind', d.kind, 'set', d.code <> '', 'changed', d.changed_at,
      'fresh', d.code <> '' and me is not null
        and exists (select 1 from public.store_door_looks l where l.site = d.site and l.door = d.id and l.person = me and l.what = 'look')
        and not exists (select 1 from public.store_door_looks l where l.site = d.site and l.door = d.id and l.person = me and l.what = 'look' and l.at >= d.changed_at))
      || case when boss and (d.min_role <> 'owner' or lv = 'owner') then jsonb_build_object('min', d.min_role, 'people', to_jsonb(d.people), 'hint', d.hint, 'by', d.changed_by, 'edit', true,
        -- named on an owner-only door, but their login changed since (or they have none): the owner saves it again to let them in
        'relink', case when d.min_role = 'owner' then (select coalesce(jsonb_agg(p), '[]'::jsonb) from unnest(d.people) p where public.door_mails(array[p]) = '{}' or not public.door_mails(array[p]) <@ d.logins) else '[]'::jsonb end,
        'seen', (select coalesce(jsonb_agg(distinct l.who), '[]'::jsonb) from public.store_door_looks l where l.site = d.site and l.door = d.id and l.what = 'look' and l.at >= d.changed_at),
        'gone', (select coalesce(jsonb_agg(distinct l.who), '[]'::jsonb) from public.store_door_looks l where l.site = d.site and l.door = d.id and l.what = 'look' and l.at >= d.changed_at
                  and l.person is not null and public.person_level(d.site, l.person) is null)) else '{}'::jsonb end as j
    from public.store_doors d where d.site = p_site and public.door_ok(d, lv, me, mail)) x;
  return r;
end $$;
revoke all on function public.door_list(text, text) from public, anon;
grant execute on function public.door_list(text, text) to authenticated;

-- One code. Answers {code, hint, name}, or {need:'pin'}, {no:true}, {empty:true}, or what check_pin says about a wrong PIN.
create or replace function public.door_show(p_site text, p_id text, p_person text default null, p_pin text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d public.store_doors; lv text; me text; c jsonb; nm text; mail text;
begin
  perform public.door_guard();
  if public.door_gone(p_site) then return jsonb_build_object('no', true); end if;
  if p_pin is not null then
    c := case when p_person is null then public.check_pin(p_site, p_pin) else public.check_pin(p_site, p_pin, p_person) end;
    me := c ->> 'id';
    if me is null then return c; end if;
    if p_person is not null and me <> p_person then return jsonb_build_object('id', null); end if;
    lv := public.person_level(p_site, me);
    if lv is null then return jsonb_build_object('no', true); end if; -- a PIN that outlived its person
  elsif p_person is not null then
    return jsonb_build_object('need', 'pin'); -- a shared tablet: a name alone opens nothing, whoever's login it is on
  else
    me := public.door_self(p_site); lv := public.my_role(); mail := lower(coalesce(auth.jwt() ->> 'email', ''));
    if me is null and public.role_rank(lv) < 3 then return jsonb_build_object('need', 'pin'); end if;
  end if;
  select * into d from public.store_doors x where x.site = p_site and x.id = p_id;
  if d.id is null or not public.door_ok(d, lv, me, mail) then return jsonb_build_object('no', true); end if;
  if d.code = '' then return jsonb_build_object('empty', true); end if;
  select t.p ->> 'n' into nm from public.team_rows() t where t.site = p_site and t.id = me limit 1;
  insert into public.store_door_looks (site, door, name, person, who, what)
  values (p_site, d.id, d.name, me, left(coalesce(nullif(trim(nm), ''), nullif(trim(public.my_name()), ''), auth.jwt() ->> 'email', '?'), 80), 'look');
  return jsonb_build_object('code', d.code, 'hint', d.hint, 'name', d.name);
end $$;
revoke all on function public.door_show(text, text, text, text) from public, anon;
grant execute on function public.door_show(text, text, text, text) to authenticated;

-- p_code null keeps the code there is. Returns true when the code itself is new.
create or replace function public.door_save(p_site text, p_id text, p_name text, p_kind text, p_code text, p_hint text, p_min text, p_people text[]) returns boolean
language plpgsql security definer set search_path = public as $$
declare d public.store_doors; own boolean := public.my_role() is not distinct from 'owner'; fresh boolean; who text; nm text := left(trim(coalesce(p_name, '')), 60);
begin
  perform public.door_guard();
  if public.role_rank(public.my_role()) < 3 or public.door_gone(p_site) then raise exception 'manager-only'; end if;
  if coalesce(p_site, '') = '' or coalesce(p_id, '') !~ '^[A-Za-z0-9_-]{1,40}$' or nm = '' then raise exception 'Give the door a name'; end if;
  if p_min is null or p_min not in ('staff','lead','manager','owner') then raise exception 'Pick who can see it'; end if;
  if length(trim(coalesce(p_code, ''))) > 40 then raise exception 'That code is too long'; end if;
  perform pg_advisory_xact_lock(hashtext('store-doors:' || p_site));
  select * into d from public.store_doors x where x.site = p_site and x.id = p_id;
  if not own and (p_min = 'owner' or d.min_role is not distinct from 'owner') then raise exception 'Only the owner can change an owner-only door'; end if;
  if d.id is null and (select count(*) from public.store_doors x where x.site = p_site) >= 60 then raise exception 'That is the most doors one store can have (60)'; end if;
  fresh := p_code is not null and trim(p_code) is distinct from coalesce(d.code, '');
  who := left(coalesce(nullif(trim(public.my_name()), ''), auth.jwt() ->> 'email', '?'), 80);
  insert into public.store_doors as x (site, id, name, kind, code, hint, min_role, people, logins, changed_at, changed_by)
  values (p_site, p_id, nm, left(coalesce(nullif(p_kind, ''), 'door'), 20), trim(coalesce(p_code, '')), left(trim(coalesce(p_hint, '')), 200), p_min, coalesce(p_people, '{}'),
    case when p_min = 'owner' then public.door_mails(p_people) else '{}' end, now(), who)
  on conflict (site, id) do update set name = excluded.name, kind = excluded.kind, hint = excluded.hint, min_role = excluded.min_role, people = excluded.people, logins = excluded.logins,
    code = case when fresh then excluded.code else x.code end,
    changed_at = case when fresh then now() else x.changed_at end, changed_by = case when fresh then who else x.changed_by end;
  if fresh then
    insert into public.store_door_looks (site, door, name, person, who, what) values (p_site, p_id, nm, public.door_self(p_site), who, 'change');
    delete from public.store_door_looks where at < now() - interval '400 days';
  end if;
  return fresh;
end $$;
revoke all on function public.door_save(text, text, text, text, text, text, text, text[]) from public, anon;
grant execute on function public.door_save(text, text, text, text, text, text, text, text[]) to authenticated;

create or replace function public.door_remove(p_site text, p_id text) returns void
language plpgsql security definer set search_path = public as $$
declare d public.store_doors;
begin
  perform public.door_guard();
  if public.role_rank(public.my_role()) < 3 or public.door_gone(p_site) then raise exception 'manager-only'; end if;
  select * into d from public.store_doors x where x.site = p_site and x.id = p_id;
  if d.id is null then return; end if;
  if d.min_role = 'owner' and public.my_role() is distinct from 'owner' then raise exception 'Only the owner can change an owner-only door'; end if;
  delete from public.store_doors where site = p_site and id = p_id;
  insert into public.store_door_looks (site, door, name, person, who, what)
  values (p_site, d.id, d.name, public.door_self(p_site), left(coalesce(nullif(trim(public.my_name()), ''), auth.jwt() ->> 'email', '?'), 80), 'remove');
end $$;
revoke all on function public.door_remove(text, text) from public, anon;
grant execute on function public.door_remove(text, text) to authenticated;

-- The last 100 looks and changes. A manager doesn't see the ones on a door that is the owner's alone, or was removed.
create or replace function public.door_looks(p_site text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare own boolean := public.my_role() is not distinct from 'owner'; r jsonb;
begin
  perform public.door_guard();
  if public.role_rank(public.my_role()) < 3 or public.door_gone(p_site) then raise exception 'manager-only'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('door', x.name, 'who', x.who, 'what', x.what, 'at', x.at) order by x.at desc, x.id desc), '[]'::jsonb) into r from (
    select l.* from public.store_door_looks l left join public.store_doors d on d.site = l.site and d.id = l.door
     where l.site = p_site and (own or d.min_role <> 'owner') order by l.at desc, l.id desc limit 100) x;
  return r;
end $$;
revoke all on function public.door_looks(text) from public, anon;
grant execute on function public.door_looks(text) to authenticated;

commit;
