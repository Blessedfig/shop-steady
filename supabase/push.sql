-- Phone alerts that arrive with the app closed (Web Push), Dec 6 2026. Running it again is safe.
--   push_subs : one row per device a person turned alerts on for. Each person sees and changes only their own rows.
--               kinds = which alerts that device wants: pickup (a special order is on the hold shelf),
--               reports (a checklist step reported not done), team (a new team post), ownerq (someone needs the
--               owner), orders (each morning: customer orders in trouble), desk (Send to desk in Shopify POS).
--   orders_morning_tick : the morning timer. It asks the push-send function to look at every customer order, so a
--               paid order nobody placed reaches a phone even on a day nobody opens the app (Dec 24).
--   push_keys : the store's Web Push key pair. Made by the push-send function the first time it runs, so nobody
--               has to paste a key. No one signed in can read it; only the server (service role) can.
begin;

create table if not exists public.push_subs (
  id         uuid primary key default gen_random_uuid(),
  email      text not null default lower(coalesce(auth.jwt() ->> 'email','')) check (email = lower(email)),
  endpoint   text not null unique check (endpoint ~ '^https://' and length(endpoint) <= 1000),
  p256dh     text not null check (length(p256dh) <= 200),
  auth       text not null check (length(auth) <= 100),
  kinds      text[] not null default array['pickup','reports','team']::text[],
  device     text check (length(device) <= 80),
  created_at timestamptz not null default now(),
  last_ok    timestamptz
);
-- Named, so a new kind can be added to a table that already exists. (ownerq was missing here: a manager turning on
-- phone alerts with every box ticked was refused.)
alter table public.push_subs drop constraint if exists push_subs_kinds_check;
alter table public.push_subs add constraint push_subs_kinds_check
  check (kinds <@ array['pickup','reports','team','ownerq','orders','desk']::text[]);
alter table public.push_subs enable row level security;
revoke all on public.push_subs from anon;
grant select, insert, update, delete on public.push_subs to authenticated;
drop policy if exists "own push devices" on public.push_subs;
create policy "own push devices" on public.push_subs for all to authenticated
  using (email = lower(coalesce(auth.jwt() ->> 'email','')) and public.is_desk_member())
  with check (email = lower(coalesce(auth.jwt() ->> 'email','')) and public.is_desk_member());

create table if not exists public.push_keys (
  id          int primary key default 1 check (id = 1),
  public_key  text not null,
  private_key text not null,
  made_at     timestamptz not null default now()
);
alter table public.push_keys enable row level security;
revoke all on public.push_keys from anon, authenticated;
grant select, insert on public.push_keys to service_role;
grant select, update, delete on public.push_subs to service_role;

-- 8:05 AM Central in winter, 9:05 in summer. Uses the same key as the Shopify timer; without a Shopify connection it
-- does nothing, and the app's own alerts still work.
create or replace function public.orders_morning_tick() returns void
language plpgsql security definer set search_path = public as $$
declare k text;
begin
  select cron_key into k from public.shopify_conn where id = 1;
  if k is null or public.fn_url('') is null then return; end if;
  perform net.http_post(
    url := public.fn_url('push-send'),
    headers := jsonb_build_object('Content-Type','application/json','x-sync-key', k),
    body := '{"action":"orders"}'::jsonb, timeout_milliseconds := 60000);
end $$;
revoke all on function public.orders_morning_tick() from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'orders-morning';
    perform cron.schedule('orders-morning', '5 14 * * *', 'select public.orders_morning_tick()');
  end if;
end $$;

commit;
