-- Social hub (app/socialhub.js, Dec 20 2026): the owner picks who runs the store's social media, so that person can use
-- the hub on their own phone or the store tablet without being a manager.
-- Run after social.sql: Supabase > SQL Editor > New query > paste > Run. Running it again is safe.
--
--   social_team : one row per store and sign-in email the owner added. on = may see the hub's live numbers and
--                 comments; can_reply = may answer comments as the store. The owner and store managers can always see
--                 the hub; nobody but the owner can change this list. The social-feed function reads it with the
--                 server key. Tokens stay in social_accounts and never reach a phone.

create table if not exists public.social_team (
  site       text not null check (site ~ '^[a-z0-9_-]{1,30}$'),
  email      text not null check (email = lower(email) and length(email) between 3 and 200),
  active     boolean not null default true,
  can_reply  boolean not null default false,
  added_at   timestamptz not null default now(),
  added_by   text not null default '',
  primary key (site, email)
);
alter table public.social_team enable row level security;
revoke all on public.social_team from public, anon, authenticated;

-- Someone taken off the team comes off this list too, now and from here on. Otherwise they could still answer as the
-- store and change the website after they left.
create or replace function public.member_gone_cleanup() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from public.social_team where email = lower(old.email);
  return old;
end $$;
revoke all on function public.member_gone_cleanup() from public, anon, authenticated;
drop trigger if exists member_gone_cleanup on public.desk_members;
create trigger member_gone_cleanup after delete on public.desk_members
  for each row execute function public.member_gone_cleanup();
delete from public.social_team s where not exists (select 1 from public.desk_members m where m.email = s.email);

-- The list, for the owner and store managers.
create or replace function public.social_team_list(p_site text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('email', email, 'active', active, 'can_reply', can_reply, 'added_at', added_at) order by email), '[]'::jsonb)
  from public.social_team
  where site = p_site and public.is_desk_member() and public.role_rank(public.my_role()) >= 3 $$;

-- Add, change or take someone off. Owner only. p_on = false removes the row.
create or replace function public.social_team_set(p_site text, p_email text, p_on boolean, p_can_reply boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_desk_member() or public.my_role() is distinct from 'owner' then raise exception 'owner-only'; end if;
  if coalesce(p_site,'') !~ '^[a-z0-9_-]{1,30}$' then raise exception 'bad-site'; end if;
  -- a login first: someone on this list with no login would be taken off by the next update
  if coalesce(p_on, false) and not exists (select 1 from public.desk_members m where m.email = lower(trim(p_email))) then
    raise exception 'Give them a login under Team logins first, then add them here.'; end if;
  if not coalesce(p_on, false) then
    delete from public.social_team where site = p_site and email = lower(trim(p_email));
  else
    insert into public.social_team (site, email, active, can_reply, added_by)
    values (p_site, lower(trim(p_email)), true, coalesce(p_can_reply, false), lower(coalesce(auth.jwt() ->> 'email','')))
    on conflict (site, email) do update set active = true, can_reply = excluded.can_reply;
  end if;
end $$;

revoke all on function public.social_team_list(text), public.social_team_set(text, text, boolean, boolean) from public, anon;
grant execute on function public.social_team_list(text), public.social_team_set(text, text, boolean, boolean) to authenticated;

-- ---------- the store website (app/website.js, Dec 20 2026) ----------
-- can_site: the owner lets this person change the website's home page (section order, hidden sections, top notice).
alter table public.social_team add column if not exists can_site boolean not null default false;

create or replace function public.social_team_list(p_site text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('email', email, 'active', active, 'can_reply', can_reply, 'can_site', can_site, 'added_at', added_at) order by email), '[]'::jsonb)
  from public.social_team
  where site = p_site and public.is_desk_member() and public.role_rank(public.my_role()) >= 3 $$;

create or replace function public.social_team_site(p_site text, p_email text, p_can_site boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_desk_member() or public.my_role() is distinct from 'owner' then raise exception 'owner-only'; end if;
  update public.social_team set can_site = coalesce(p_can_site, false) where site = p_site and email = lower(trim(p_email));
end $$;

-- Where the website lives (a GitHub repository served by GitHub Pages) and the token that may save site.json.
-- Nobody reads this table from the web; only the site-publish function (server key) reads the token.
create table if not exists public.site_settings (
  site       text primary key check (site ~ '^[a-z0-9_-]{1,30}$'),
  repo       text not null check (repo ~ '^[A-Za-z0-9_.-]{1,100}/[A-Za-z0-9_.-]{1,100}$'),
  branch     text not null default 'main' check (branch ~ '^[A-Za-z0-9_./-]{1,100}$'),
  token      text not null check (length(token) between 20 and 400),
  saved_at   timestamptz not null default now(),
  saved_by   text not null default ''
);
alter table public.site_settings enable row level security;
revoke all on public.site_settings from public, anon, authenticated;

-- Is publishing set up (never the token)? Owner and store managers.
create or replace function public.site_settings_get(p_site text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('repo', repo, 'branch', branch, 'saved_at', saved_at)
  from public.site_settings where site = p_site and public.is_desk_member() and public.role_rank(public.my_role()) >= 3 $$;

-- Save or take out. Owner only. A null token keeps the saved one; an empty repo removes the row.
create or replace function public.site_settings_save(p_site text, p_repo text, p_branch text, p_token text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_desk_member() or public.my_role() is distinct from 'owner' then raise exception 'owner-only'; end if;
  if coalesce(trim(p_repo), '') = '' then delete from public.site_settings where site = p_site; return; end if;
  if p_token is null then
    update public.site_settings set repo = trim(p_repo), branch = coalesce(nullif(trim(p_branch), ''), 'main') where site = p_site;
    if not found then raise exception 'paste the GitHub token to connect'; end if;
  else
    insert into public.site_settings (site, repo, branch, token, saved_by)
    values (p_site, trim(p_repo), coalesce(nullif(trim(p_branch), ''), 'main'), trim(p_token), lower(coalesce(auth.jwt() ->> 'email','')))
    on conflict (site) do update set repo = excluded.repo, branch = excluded.branch, token = excluded.token, saved_at = now(), saved_by = excluded.saved_by;
  end if;
end $$;

revoke all on function public.social_team_site(text, text, boolean), public.site_settings_get(text), public.site_settings_save(text, text, text, text) from public, anon;
grant execute on function public.social_team_site(text, text, boolean), public.site_settings_get(text), public.site_settings_save(text, text, text, text) to authenticated;
