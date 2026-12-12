-- Phone alerts that arrive with the app closed (Web Push), Dec 6 2026. Running it again is safe.
--   push_subs : one row per device a person turned alerts on for. Each person sees and changes only their own rows.
--               kinds = which alerts that device wants: pickup (a special order is on the hold shelf),
--               reports (a checklist step reported not done), team (a new team post).
--   push_keys : the store's Web Push key pair. Made by the push-send function the first time it runs, so nobody
--               has to paste a key. No one signed in can read it; only the server (service role) can.
begin;

create table if not exists public.push_subs (
  id         uuid primary key default gen_random_uuid(),
  email      text not null default lower(coalesce(auth.jwt() ->> 'email','')) check (email = lower(email)),
  endpoint   text not null unique check (endpoint ~ '^https://' and length(endpoint) <= 1000),
  p256dh     text not null check (length(p256dh) <= 200),
  auth       text not null check (length(auth) <= 100),
  kinds      text[] not null default array['pickup','reports','team']::text[]
             check (kinds <@ array['pickup','reports','team']::text[]),
  device     text check (length(device) <= 80),
  created_at timestamptz not null default now(),
  last_ok    timestamptz
);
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

commit;
