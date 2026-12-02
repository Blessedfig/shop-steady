-- Social posts for Downtown Stube (Supabase project "shop-steady"): the store's own Facebook Page, Instagram business
-- account and Pinterest board, connected once by the owner, so an OK'd post goes out with one tap ("Post now").
-- Run after setup.sql: Supabase > SQL Editor > New query > paste > Run. Running it again is safe.
-- The posts themselves (drafts, photos, who said OK) live in the shared app area 'social' like the rest of the app;
-- quests and the store calendar use the shared areas 'quests' and 'cal'. No SQL is needed for those.
--
--   social_accounts : one row per store and network: the account or board id, a name to show, and the access token.
--                     Nobody can read this table from the web. The owner saves and removes a connection with the
--                     functions below; the app's list never includes the token. Only the social-post function
--                     (server key) reads the token, and only after checking the caller is the owner.
--   social_log      : every post sent through the API (who, when, where, the result), for the owner to look back on.
--   storage bucket social-photos : public, because Instagram and Pinterest fetch the photo from a web address.
--                     Only the social-post function puts photos there; the photos are ones the owner already OK'd
--                     to post publicly.

create table if not exists public.social_accounts (
  site          text not null check (site ~ '^[a-z0-9_-]{1,30}$'),
  network       text not null check (network in ('facebook','instagram','pinterest')),
  account_id    text not null check (account_id ~ '^[0-9A-Za-z_-]{1,64}$'),
  account_name  text not null default '' check (length(account_name) <= 80),
  token         text not null check (length(token) between 10 and 1000),
  connected_at  timestamptz not null default now(),
  connected_by  text not null default '',
  primary key (site, network)
);
alter table public.social_accounts enable row level security;
revoke all on public.social_accounts from public, anon, authenticated;

create table if not exists public.social_log (
  id        bigint generated always as identity primary key,
  at        timestamptz not null default now(),
  site      text not null,
  post_id   text not null,
  network   text not null,
  ok        boolean not null,
  url       text,
  detail    text,
  by_email  text not null default ''
);
alter table public.social_log enable row level security;
revoke all on public.social_log from public, anon, authenticated;
create index if not exists social_log_site_at on public.social_log (site, at desc);

-- What's connected (never the token). Owner and store managers, so the Ready tab can say what "Post now" will reach.
create or replace function public.social_accounts_list(p_site text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('network', network, 'account_id', account_id, 'account_name', account_name, 'connected_at', connected_at) order by network), '[]'::jsonb)
  from public.social_accounts
  where site = p_site and public.is_desk_member() and public.role_rank(public.my_role()) >= 3 $$;

-- Connect or update one network. Owner only. A null token keeps the saved one (to rename or change the board).
create or replace function public.social_account_save(p_site text, p_network text, p_account_id text, p_name text, p_token text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_desk_member() or public.my_role() is distinct from 'owner' then raise exception 'owner-only'; end if;
  if coalesce(p_site,'') !~ '^[a-z0-9_-]{1,30}$' then raise exception 'bad-site'; end if;
  if p_token is null then
    update public.social_accounts set account_id = p_account_id, account_name = coalesce(p_name, '')
      where site = p_site and network = p_network;
    if not found then raise exception 'paste the access token to connect'; end if;
  else
    insert into public.social_accounts (site, network, account_id, account_name, token, connected_by)
    values (p_site, p_network, p_account_id, coalesce(p_name, ''), trim(p_token), lower(coalesce(auth.jwt() ->> 'email','')))
    on conflict (site, network) do update set account_id = excluded.account_id, account_name = excluded.account_name,
      token = excluded.token, connected_at = now(), connected_by = excluded.connected_by;
  end if;
end $$;

create or replace function public.social_account_remove(p_site text, p_network text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_desk_member() or public.my_role() is distinct from 'owner' then raise exception 'owner-only'; end if;
  delete from public.social_accounts where site = p_site and network = p_network;
end $$;

-- The owner's record of what went out through the API (last 200).
create or replace function public.social_log_list(p_site text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(l) - 'id' order by l.at desc), '[]'::jsonb)
  from (select * from public.social_log where site = p_site order by at desc limit 200) l
  where public.is_desk_member() and public.my_role() = 'owner' $$;

revoke all on function public.social_accounts_list(text), public.social_account_save(text, text, text, text, text),
  public.social_account_remove(text, text), public.social_log_list(text) from public, anon;
grant execute on function public.social_accounts_list(text), public.social_account_save(text, text, text, text, text),
  public.social_account_remove(text, text), public.social_log_list(text) to authenticated;

-- Public photo bucket for posts (Instagram and Pinterest need a web address for the image). 5 MB, JPEG/PNG only.
-- No upload policy: only the social-post function (server key) writes here.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('social-photos', 'social-photos', true, 5242880, array['image/jpeg','image/png'])
on conflict (id) do nothing;
