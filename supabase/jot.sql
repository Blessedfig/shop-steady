-- Quick notes ("a customer wants this") for Downtown Stube (Supabase project "shop-steady").
-- Run after sync.sql: Supabase > SQL Editor > New query > paste > Run. Running it again is safe.
--
-- Signed-in phones and the store tablet save quick notes in the shared area 'wants' like any other area.
-- This file adds a no-sign-in way in: a private quick-note link (app/jot.html#k=...) the owner makes in the app
-- and keeps on a phone's home screen. The link can ONLY add a note. It cannot read anything, not even the notes
-- it added, and it answers every call with ok, slow-down or no.
--
--   jot_links    : one row per link. Only a fingerprint (SHA-256) of the link's secret is kept, so the table can
--                  never hand a working link back. Nobody can read the table from the web.
--   jot_add()    : the only call open without signing in. Checks the link, trims the text, caps it at 60 notes
--                  an hour per link, and appends the note to 'wants'. Each note carries the phone's own number for it
--                  (p_ref), so a note sent again because the answer got lost is not added twice.
--   jot_seen     : those numbers, kept 90 days. Nobody can read the table from the web.
--   jot_link_new(), jot_links_list(), jot_link_stop() : store manager or owner, from the app.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.jot_links (
  id         uuid primary key default gen_random_uuid(),
  site       text not null,
  label      text not null default 'Quick note link',
  key_hash   text not null unique,
  made_by    text,
  made_at    timestamptz not null default now(),
  stopped_at timestamptz,
  last_used  timestamptz,
  uses       int not null default 0,
  hour_start timestamptz not null default now(),
  hour_uses  int not null default 0
);
alter table public.jot_links enable row level security;
revoke all on public.jot_links from anon, authenticated;

create table if not exists public.jot_seen (
  site text not null,
  ref  text not null,
  at   timestamptz not null default now(),
  primary key (site, ref)
);
alter table public.jot_seen enable row level security;
revoke all on public.jot_seen from anon, authenticated;

-- Make a link for a store. Returns the secret once; the app shows it as a link and never stores it.
create or replace function public.jot_link_new(p_site text, p_label text default null) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare k text := encode(gen_random_bytes(18), 'hex');
begin
  if public.role_rank(public.my_role()) < 3 then raise exception 'manager-only'; end if;
  if coalesce(p_site, '') !~ '^[a-z0-9_-]{1,30}$' then raise exception 'bad-site'; end if;
  insert into public.jot_links (site, label, key_hash, made_by)
  values (p_site, left(coalesce(nullif(trim(p_label), ''), 'Quick note link'), 60),
          encode(digest(k, 'sha256'), 'hex'), lower(coalesce(auth.jwt() ->> 'email', '')));
  return k;
end $$;

create or replace function public.jot_links_list(p_site text) returns table(id uuid, label text, made_at timestamptz, last_used timestamptz, uses int, stopped boolean)
language sql stable security definer set search_path = public as $$
  select id, label, made_at, last_used, uses, stopped_at is not null from public.jot_links
  where site = p_site and public.role_rank(public.my_role()) >= 3 order by made_at desc $$;

create or replace function public.jot_link_stop(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.role_rank(public.my_role()) < 3 then raise exception 'manager-only'; end if;
  update public.jot_links set stopped_at = coalesce(stopped_at, now()) where id = p_id;
end $$;

-- The no-sign-in call. Returns 'ok', 'slow' (too many notes this hour) or 'no' (unknown or stopped link, or empty note).
-- The version without p_ref goes first: two versions side by side and the web call could not tell which one is meant.
-- A page that doesn't send p_ref still works.
drop function if exists public.jot_add(text, text, text, text);
create or replace function public.jot_add(p_key text, p_text text, p_name text default null, p_contact text default null, p_ref text default null) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare l public.jot_links; note jsonb; v bigint;
        t text := left(trim(regexp_replace(coalesce(p_text, ''), '[[:cntrl:]]+', ' ', 'g')), 400);
        n text := left(trim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]]+', ' ', 'g')), 80);
        c text := left(trim(regexp_replace(coalesce(p_contact, ''), '[[:cntrl:]]+', ' ', 'g')), 120);
        r text := case when p_ref ~ '^[a-z0-9-]{8,40}$' then p_ref end;
begin
  if coalesce(p_key, '') !~ '^[0-9a-f]{36}$' or t = '' then return 'no'; end if;
  select * into l from public.jot_links where key_hash = encode(digest(p_key, 'sha256'), 'hex') and stopped_at is null for update;
  if l.id is null then return 'no'; end if;
  if r is not null and exists (select 1 from public.jot_seen where site = l.site and ref = r) then return 'ok'; end if; -- already here
  if l.hour_start < now() - interval '1 hour' then l.hour_start := now(); l.hour_uses := 0; end if;
  if l.hour_uses >= 60 then return 'slow'; end if;
  if r is not null then
    delete from public.jot_seen where at < now() - interval '90 days';
    insert into public.jot_seen (site, ref) values (l.site, r) on conflict do nothing;
    if not found then return 'ok'; end if; -- the same note came in on another link just now
  end if;
  update public.jot_links set hour_start = l.hour_start, hour_uses = l.hour_uses + 1, uses = uses + 1, last_used = now() where id = l.id;

  note := jsonb_build_object('id', substr(md5(gen_random_uuid()::text), 1, 9), 'site', l.site, 'at', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
                             'by', l.label, 'via', 'link', 'text', t, 'name', n, 'contact', c, 'status', 'new');
  select version into v from public.app_docs where key = 'wants' for update;
  if v is null then
    insert into public.app_docs (key, data, version, updated_by) values ('wants', jsonb_build_object('list', jsonb_build_array(note)), 1, 'quick-note link');
  else
    update public.app_docs
       set data = jsonb_set(case when jsonb_typeof(data -> 'list') = 'array' then data else data || '{"list":[]}'::jsonb end,
                            '{list}', jsonb_build_array(note) || coalesce(data -> 'list', '[]'::jsonb)),
           version = v + 1, updated_at = now(), updated_by = 'quick-note link'
     where key = 'wants';
  end if;
  return 'ok';
end $$;

revoke all on function public.jot_link_new(text, text) from public, anon;
revoke all on function public.jot_links_list(text) from public, anon;
revoke all on function public.jot_link_stop(uuid) from public, anon;
revoke all on function public.jot_add(text, text, text, text, text) from public;
grant execute on function public.jot_link_new(text, text) to authenticated;
grant execute on function public.jot_links_list(text) to authenticated;
grant execute on function public.jot_link_stop(uuid) to authenticated;
grant execute on function public.jot_add(text, text, text, text, text) to anon, authenticated;
