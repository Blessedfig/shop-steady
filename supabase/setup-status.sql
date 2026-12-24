-- Setup status (Dec 6 2026): what the owner's "Finish setup" screen (app/golive.js, #/golive) reads, so it can show
-- what is already done and only ask for the clicks nobody else can make.
-- Part of go-live-everything.sql, which GitHub applies by itself on every merge (.github/workflows/go-live.yml).
-- Running it again is safe.
--
-- db_version: bump it here AND in app/golive.js (DB_VERSION) whenever a database change ships. If the app expects a
--             newer version than the database has, the screen says the database update hasn't run yet.

create table if not exists public.setup_applied (
  id         int primary key default 1 check (id = 1),
  db_version text not null,
  applied_at timestamptz not null default now()
);
alter table public.setup_applied enable row level security;
revoke all on public.setup_applied from anon, authenticated;
insert into public.setup_applied (id, db_version, applied_at) values (1, '2026-12-09', now())
  on conflict (id) do update set db_version = excluded.db_version, applied_at = excluded.applied_at;

-- Owner only. Says yes/no for each step; never returns a token, key or address book entry.
create or replace function public.setup_status() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  c record;
  need text[] := array['read_customers','write_customers','read_discounts','write_discounts','read_publications','write_draft_orders'];
  missing text[];
begin
  if coalesce(public.my_role(), '') <> 'owner' then raise exception 'owner-only'; end if;
  select shop, scope, (access_token is not null and access_token <> '') as has_token, installed_at into c
    from public.shopify_conn where id = 1;
  select coalesce(array_agg(s), '{}') into missing from unnest(need) s
    where not (coalesce(c.scope, '') ~ ('(^|,)' || s || '(,|$)'));
  return jsonb_build_object(
    'db_version', (select db_version from public.setup_applied where id = 1),
    'applied_at', (select applied_at from public.setup_applied where id = 1),
    'shopify', jsonb_build_object('connected', coalesce(c.has_token, false), 'shop', c.shop,
                                  'connected_at', c.installed_at, 'missing_scopes', to_jsonb(missing)),
    'two_step_required', coalesce((select require_mfa from public.security_settings where id = 1), false),
    'owners', (select count(*) from public.desk_members where role = 'owner'),
    'members', (select count(*) from public.desk_members)
  );
end $$;
revoke all on function public.setup_status() from public, anon;
grant execute on function public.setup_status() to authenticated;
