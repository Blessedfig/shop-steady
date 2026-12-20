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
