-- The front door for the public Shopify app (docs/SHOPIFY-HUB.md). Runs ONLY in the front door's own small Supabase
-- project, never in a store's. tools/shopify-hub.mjs --setup puts it there. Running it again is safe.
--
-- It holds no sales, customers or access tokens: only which Shopify shop belongs to which store, and privacy requests
-- until the store has handled them. Nobody can read these tables from the web; only the shopify-hub function can.
--   hub_stores : the stores that may use the app, each with its own key (the store's functions hold the same key)
--   hub_codes  : connect codes, as fingerprints. 15 minutes, one use.
--   hub_shops  : which shop belongs to which store. One shop, one store.
--   hub_tries  : wrong codes per shop, to stop guessing
--   hub_events : Shopify's messages. The customer details in one are erased as soon as the store has handled it.

begin;
create extension if not exists pg_cron;
create extension if not exists pg_net;

create table if not exists public.hub_stores (
  ref     text primary key check (ref ~ '^[a-z0-9]{20}$'),   -- the store's Supabase project
  code    text not null unique check (code ~ '^[a-z0-9][a-z0-9-]{2,23}$'),  -- its store code, for links into the app
  name    text not null check (length(name) between 1 and 60),
  key     text not null check (length(key) >= 40),
  stopped boolean not null default false,
  at      timestamptz not null default now()
);
create table if not exists public.hub_codes (
  hash       text primary key,
  ref        text not null references public.hub_stores(ref) on delete cascade,
  expires_at timestamptz not null
);
create table if not exists public.hub_shops (
  shop           text primary key check (shop ~ '^[a-z0-9][a-z0-9-]*\.myshopify\.com$'),
  ref            text not null unique references public.hub_stores(ref) on delete cascade,
  linked_at      timestamptz not null default now(),
  uninstalled_at timestamptz,
  shop_id        text  -- Shopify's own id for the shop, read by the hub; our billing looks up the shop's plan with it
);
alter table public.hub_shops add column if not exists shop_id text;
create table if not exists public.hub_tries (
  id   bigint generated always as identity primary key,
  shop text not null,
  at   timestamptz not null default now()
);
create index if not exists hub_tries_shop on public.hub_tries (shop, at);
create table if not exists public.hub_events (
  id           text primary key check (length(id) <= 100),   -- Shopify's id for the message
  topic        text not null,
  shop         text not null,
  payload      jsonb,
  triggered_at timestamptz not null,
  got_at       timestamptz not null default now(),
  done_at      timestamptz,
  tries        int not null default 0,
  note         text
);
create index if not exists hub_events_waiting on public.hub_events (got_at) where done_at is null;
create table if not exists public.hub_home (
  id  int primary key default 1 check (id = 1),
  url text not null check (url ~ '^https://[a-z0-9]{20}\.supabase\.co$'),
  key text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
);

alter table public.hub_stores enable row level security;
alter table public.hub_codes enable row level security;
alter table public.hub_shops enable row level security;
alter table public.hub_tries enable row level security;
alter table public.hub_events enable row level security;
alter table public.hub_home enable row level security;
revoke all on public.hub_stores, public.hub_codes, public.hub_shops, public.hub_tries, public.hub_events, public.hub_home from public, anon, authenticated;
grant all on public.hub_stores, public.hub_codes, public.hub_shops, public.hub_tries, public.hub_events, public.hub_home to service_role;
grant usage, select on all sequences in schema public to service_role;

-- Every 10 minutes: try again to hand over messages a store could not take, and clear out what is no longer needed.
create or replace function public.hub_tick() returns void language plpgsql security definer set search_path = public as $$
declare h public.hub_home;
begin
  delete from public.hub_tries where at < now() - interval '1 day';
  delete from public.hub_codes where expires_at < now();
  delete from public.hub_events where done_at < now() - interval '1 year';
  select * into h from public.hub_home where id = 1;
  if h.url is null or not exists (select 1 from public.hub_events where done_at is null) then return; end if;
  perform net.http_post(url := h.url || '/functions/v1/shopify-hub/tick',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-tick-key', h.key), body := '{}'::jsonb, timeout_milliseconds := 60000);
end $$;
revoke all on function public.hub_tick() from public, anon, authenticated;
select cron.unschedule(jobid) from cron.job where jobname = 'shopify-hub';
select cron.schedule('shopify-hub', '*/10 * * * *', 'select public.hub_tick()');
commit;
