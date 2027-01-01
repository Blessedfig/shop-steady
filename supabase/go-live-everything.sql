-- ONE PASTE FOR EVERYTHING (built by tools/build-one-paste.sh; do not edit by hand, edit the part files and rebuild).
-- GitHub applies this by itself on every merge to main (.github/workflows/go-live.yml). By hand, if ever needed:
-- Supabase > SQL Editor > New query > paste this whole file > Run. All or nothing: if any part fails, nothing changes.
-- Running it again is safe. It assumes the base files are already live: setup, sync, private-areas, staff-safety,
-- ask, morning-run. (They have been since November. If this is a brand-new Supabase project, run those six first.)
--
-- Contents, in order:
--   go-live.sql   Shopify sync, lockdown, catalog + ordering, product fixer, online store, records, HR, payroll,
--                 opportunities, quick notes, rewards, phone line, browser helper, social, hand-over, checkout,
--                 receipts, server access, claim windows, vendor feeds, order + bill email watch, shelf count
--   books.sql     yearly books and write-offs
--   handover.sql  hand-over areas
--   secure.sql    two-step sign-in switch, protected clock times, no wipe-outs, AI limits, staff see no costs
--   customers.sql customer memory (manager and owner only)
--   papers.sql    business papers kit (owner only, private file storage)
--   facts.sql     store facts: rooms, hours, routines and settings every feature reads (Dec 5)
--   setup-status.sql what the owner's Finish setup screen reads (database version, Shopify connected, scopes)
--   push.sql      phone alerts with the app closed: each person's devices, the store's push key (Dec 6)
--   ai-connect.sql connect your own Claude or ChatGPT: owner switch, level cap, suggested changes, log (Dec 6)
--   safekeep.sql  change log, delete and empty-table guards, 14-day undo, backup record (Dec 6)
--   photos.sql    photos taken in the app kept in the shared copy, not only on one phone (Dec 8)
--   rentals.sql   rental money per unit is manager and owner only (Dec 6)
--   bookmix.sql   your book mix: what is on the shelf, for the category / age / viewpoint view (Dec 6)
--   book-intake.sql  old and rare books: private photo storage and the owner's knowledge file (Dec 9)
--   duties.sql    owner duties and the owner's own to-dos: owner only (Dec 9)
--   till-cash.sql the cash Shopify POS took during a drawer shift, one total, for the count-out (Dec 9)
--   takeout.sql     the owner's download of every record the store has made (Dec 24)
--   custom-sales.sql hand-typed register sales of the last days, to ask about the ones with no order (Dec 24)
--   buybudget.sql what sold in the last N days with cost and what's left, for the Buying budget (Dec 10)
--   booklookup.sql fast book lookup cache + customer pay links for special orders (Dec 11)
--   okay.sql      "Waiting for your OK": Claude's nightly drafts, action log, undo, monthly AI cap (Dec 20)
--   ai-budget.sql the month's AI money held before each call, and a share per login below manager (Dec 24)
--   household.sql the owner's own money area, owner only (Dec 20)
--   team-voice.sql  what staff say to the store and the answers, in a private table (Dec 24)
--   pins.sql      tablet PINs and logins, tightened: who sets the owner's PIN, unlocking, the level the server gives (Dec 24)
--   doors.sql     door, alarm and safe codes: one at a time, only to people allowed that door, every look written down (Dec 26)
begin;
-- Wait for a quiet moment first (Dec 31): all the store's tables at once, so this update and people saving never wait on each
-- other. Each try gives up within half a second and lets go of everything; saves made meanwhile go in right after. Most calls
-- read the access list first and then their table, some the other way around, so the tries take turns; every third doesn't wait.
do $wait$
declare every text[]; usual text := current_setting('lock_timeout');
begin
  for i in 0..79 loop
    begin
      select array_agg(format('public.%I', c.relname) order by case c.relname when 'desk_members' then 1 when 'app_docs' then 2 else case when i % 3 = 1 then 0 else 3 end end, c.relname) into every
        from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','p') and pg_has_role(c.relowner, 'USAGE');
      if every is null then return; end if;
      perform set_config('lock_timeout', '400ms', true);
      execute 'lock table ' || array_to_string(every, ', ') || ' in access exclusive mode' || case when i % 3 = 2 then ' nowait' else '' end;
      perform set_config('lock_timeout', usual, true);
      return;
    exception when lock_not_available or deadlock_detected then perform pg_sleep(0.05 + random() * 0.2); end;
  end loop;
  raise exception 'The store is busy saving right now. Nothing was changed. Run this again in a minute.';
end $wait$;

-- ######################################################################
-- go-live.sql
-- ######################################################################
-- GO-LIVE RUN (built by tools/build-go-live.sh; do not edit by hand, edit the part files and rebuild).
-- Everything the merged app needs that was not in the live database on Dec 1 2026, in one paste. It is also the
-- first part of go-live-everything.sql, which is the one to run today.
-- Supabase > SQL Editor > New query > paste this whole file > Run. All or nothing: if any part fails, nothing changes.
-- Running it again is safe. Already live before this (do not need to run again): setup, sync, private-areas,
-- staff-safety, ask, morning-run (hr), books.
--
-- Contents, in order (each part is the file of the same name in supabase/):
--   1. shopify.sql       again: more change kinds for the product fixer; app users may only write the columns they should
--   2. lockdown.sql      security lockdown from the Nov 27 check
--   3. catalog.sql       vendors, title search, orders, purchase history, restock what sold (section 16), auto check-in
--   4. product-fix.sql   hourly Shopify product cleanup (nothing changes in Shopify until the owner approves a fix)
--   5. online-store.sql  online store rules (off until the owner turns them on)
--   6. records.sql       Import records (owner only)
--   7. hr.sql            again, with the newer private areas listed
--   8. payroll.sql       payroll area, owner only
--   9. opportunities.sql grants, loans and credits area, manager and owner
--  10. jot.sql           quick notes: the private add-only note link
--  11. rewards.sql       store rewards for customers (Fig Rewards)
--  12. phone.sql         phone order line: the order robot's callers, requests, deposits and auto-order (off until set up)
--  13. extension.sql     browser helper: owner-only business details for vendor forms, page lookups, AI page reads (capped daily)
--  14. social.sql        social posts: the owner's Facebook/Instagram/Pinterest connections (tokens never leave the database)
--  15. handover.sql      hand-over: the money picture (handmoney) is store manager and owner only
--  16. checkout.sql      Checkout screen: every Shopify sale as a receipt
--  17. receipts.sql      receipt photos for Expenses (store manager and owner)
--  18. server-access.sql the server functions (Shopify connect/sync, invites, Ask) can read and write the app's tables
--  19. arrivals.sql      each vendor's claim window for short or damaged boxes ("Are my orders all in?")
--  20. vendor-feeds.sql  feed inbox: vendor files that arrive on their own (PRH ONIX and stock files)
--  21. order-watch.sql   order and bill emails read automatically; received stock reaches Shopify after a person confirms
--  22. shelf.sql         shelf count from photos, set in Shopify only after a manager or the owner confirms
-- Timers it sets (pg_cron): shopify-sync every 5 min, catalog-from-shopify hourly, auto-receive every 15 min,
-- mailbox every 30 min, product-fix hourly, phone-line every 5 min (only when texts are waiting). They do nothing until Shopify is connected.

-- ======================================================================
-- shopify.sql
-- ======================================================================
-- Live Shopify sync for Downtown Stube (Supabase project "shop-steady").
-- Run after sync.sql and private-areas.sql: Supabase > SQL Editor > New query > paste > Run. Running it again is safe.
--
-- How it fits together:
--   shopify_conn        : the store's connection (shop domain, the access token Shopify gives at install, a random
--                         key for the timer). Nobody can read this table from the web, not even the owner; only the
--                         Edge Functions (service key) can. The token never reaches a browser.
--   shopify_variants    : every product variant with its stock (available / on hand), price, vendor. All members read.
--   shopify_costs       : what each item costs the store. Store manager and owner only.
--   shopify_order_lines : sales lines from the last 60 days (Shopify's limit without extra approval). Manager+ only.
--   shopify_sales_day   : view, sales per day (orders, units, net, cash). Manager+ only.
--   shopify_changes     : changes waiting to go to Shopify (cost, vendor, stock). Nothing is sent until the owner
--                         applies it in the app.
--   shopify_sync_log    : what each sync did.
-- A timer (pg_cron) asks the shopify-sync function to run every 15 minutes.

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- ======================================================================
-- Where this database lives. The timers below call this project's own server functions, so they need its web address.
-- It used to be typed into each timer, which would have made every new store's timers call the first store.
-- An older database already has its address inside its Shopify timer: it is carried over here, nothing to type.
-- A new store's address is set by tools/new-store.mjs. Until there is an address, the timers do nothing.
create table if not exists public.project_home (
  id  int primary key default 1 check (id = 1),
  url text not null check (url ~ '^https://[a-z0-9]{20}\.supabase\.co$')
);
alter table public.project_home enable row level security;
revoke all on public.project_home from public, anon, authenticated;
do $$ declare u text; begin
  if to_regprocedure('public.shopify_tick()') is not null and not exists (select 1 from public.project_home) then
    u := substring(pg_get_functiondef('public.shopify_tick()'::regprocedure) from 'https://[a-z0-9]{20}\.supabase\.co');
    if u is not null then insert into public.project_home (id, url) values (1, u); end if;
  end if;
end $$;
create or replace function public.fn_url(p_name text) returns text language sql stable security definer set search_path = public as $$
  select url || '/functions/v1/' || p_name from public.project_home where id = 1 $$;
revoke all on function public.fn_url(text) from public, anon, authenticated;

create table if not exists public.shopify_conn (
  id           int primary key default 1 check (id = 1),
  shop         text,
  access_token text,
  scope        text,
  installed_at timestamptz,
  installed_by text,
  oauth_state  text,
  state_at     timestamptz,
  cron_key     text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  bulk_id      text,
  bulk_started timestamptz,
  full_at      timestamptz,
  orders_at    timestamptz
);
insert into public.shopify_conn (id) values (1) on conflict do nothing;
alter table public.shopify_conn enable row level security;
revoke all on public.shopify_conn from anon, authenticated;

create table if not exists public.shopify_variants (
  variant_id        bigint primary key,
  product_id        bigint,
  inventory_item_id bigint,
  product_title     text,
  variant_title     text,
  sku               text,
  barcode           text,
  vendor            text,
  product_type      text,
  status            text,
  price             numeric,
  tracked           boolean,
  available         int,
  on_hand           int,
  updated_at        timestamptz not null default now()
);
create index if not exists shopify_variants_sku on public.shopify_variants (sku);
create index if not exists shopify_variants_barcode on public.shopify_variants (barcode);
create table if not exists public.shopify_costs (
  inventory_item_id bigint primary key,
  cost              numeric,
  updated_at        timestamptz not null default now()
);
create table if not exists public.shopify_order_lines (
  line_id    bigint primary key,
  order_id   bigint not null,
  order_name text,
  day        date not null,             -- the store's local day
  at         timestamptz not null,
  variant_id bigint,
  title      text,
  qty        int not null default 0,
  gross      numeric not null default 0, -- before discounts
  net        numeric not null default 0, -- after discounts, before tax
  source     text,                       -- pos, web, ...
  cash       boolean not null default false,
  cancelled  boolean not null default false
);
create index if not exists shopify_order_lines_day on public.shopify_order_lines (day);
create index if not exists shopify_order_lines_variant on public.shopify_order_lines (variant_id);
create table if not exists public.shopify_changes (
  id          bigint generated always as identity primary key,
  kind        text not null check (kind in ('cost','vendor','stock','barcode','price','type','tracked')),
  variant_id  bigint not null,
  old_value   text,
  new_value   text not null,
  note        text,
  status      text not null default 'pending' check (status in ('pending','applied','failed','dropped')),
  error       text,
  created_by  text not null default lower(coalesce(auth.jwt() ->> 'email','')),
  created_at  timestamptz not null default now(),
  applied_by  text,
  applied_at  timestamptz
);
-- added for the product fixer (product-fix.sql): more kinds, and which fix or automatic rule a change came from
alter table public.shopify_changes drop constraint if exists shopify_changes_kind_check;
alter table public.shopify_changes add constraint shopify_changes_kind_check check (kind in ('cost','vendor','stock','barcode','price','type','tracked'));
alter table public.shopify_changes add column if not exists auto_rule text;
alter table public.shopify_changes add column if not exists fix_id bigint;
alter table public.shopify_variants add column if not exists tags text;
create table if not exists public.shopify_sync_log (
  id    bigint generated always as identity primary key,
  at    timestamptz not null default now(),
  kind  text not null,
  ok    boolean not null,
  note  text
);

alter table public.shopify_variants enable row level security;
alter table public.shopify_costs enable row level security;
alter table public.shopify_order_lines enable row level security;
alter table public.shopify_changes enable row level security;
alter table public.shopify_sync_log enable row level security;
revoke all on public.shopify_variants, public.shopify_costs, public.shopify_order_lines, public.shopify_changes, public.shopify_sync_log from anon;
revoke insert, update, delete on public.shopify_variants, public.shopify_costs, public.shopify_order_lines, public.shopify_sync_log from authenticated;
grant select on public.shopify_variants, public.shopify_costs, public.shopify_order_lines, public.shopify_changes, public.shopify_sync_log to authenticated;
-- people in the app may only write these columns: they propose (kind, item, values, note) and drop (status).
-- auto_rule and fix_id are set only by the server, so nobody can make their own change look approved.
revoke insert, update on public.shopify_changes from authenticated;
grant insert (kind, variant_id, old_value, new_value, note) on public.shopify_changes to authenticated;
grant update (status) on public.shopify_changes to authenticated;

drop policy if exists "members read variants" on public.shopify_variants;
create policy "members read variants" on public.shopify_variants for select to authenticated using (public.is_desk_member());
drop policy if exists "managers read costs" on public.shopify_costs;
create policy "managers read costs" on public.shopify_costs for select to authenticated using (public.role_rank(public.my_role()) >= 3);
drop policy if exists "managers read sales" on public.shopify_order_lines;
create policy "managers read sales" on public.shopify_order_lines for select to authenticated using (public.role_rank(public.my_role()) >= 3);
drop policy if exists "managers read sync log" on public.shopify_sync_log;
create policy "managers read sync log" on public.shopify_sync_log for select to authenticated using (public.role_rank(public.my_role()) >= 3);
-- changes: managers propose (pending only) and can drop their own pending ones; only the owner's apply (in the
-- shopify-sync function) marks them applied.
drop policy if exists "managers read changes" on public.shopify_changes;
create policy "managers read changes" on public.shopify_changes for select to authenticated using (public.role_rank(public.my_role()) >= 3);
drop policy if exists "managers propose changes" on public.shopify_changes;
create policy "managers propose changes" on public.shopify_changes for insert to authenticated
  with check (public.role_rank(public.my_role()) >= 3 and status = 'pending' and applied_at is null and auto_rule is null and fix_id is null
              and kind in ('cost','vendor','price','barcode'));
drop policy if exists "managers drop pending changes" on public.shopify_changes;
create policy "managers drop pending changes" on public.shopify_changes for update to authenticated
  using (public.role_rank(public.my_role()) >= 3 and status = 'pending') with check (status in ('pending','dropped') and applied_at is null);

create or replace view public.shopify_sales_day with (security_invoker = true) as
  select day, count(distinct order_id) as orders, sum(qty) as units, round(sum(net), 2) as net,
         round(sum(case when cash then net else 0 end), 2) as cash_net
  from public.shopify_order_lines where not cancelled group by day;
revoke all on public.shopify_sales_day from anon, authenticated;
grant select on public.shopify_sales_day to authenticated;

-- Connection status for the app (managers and owner): never returns the token or keys.
create or replace function public.shopify_status() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.role_rank(public.my_role()) >= 3 then jsonb_build_object(
    'shop', shop, 'connected', access_token is not null, 'scope', scope, 'installed_at', installed_at,
    'full_at', full_at, 'orders_at', orders_at, 'bulk_running', bulk_id is not null,
    'variants', (select count(*) from public.shopify_variants),
    'last', (select jsonb_build_object('at', at, 'ok', ok, 'note', note) from public.shopify_sync_log order by id desc limit 1))
  else null end from public.shopify_conn where id = 1 $$;
revoke all on function public.shopify_status() from public, anon;
grant execute on function public.shopify_status() to authenticated;

-- The 15-minute timer. It sends the random cron_key (kept in shopify_conn, which no one can read from the web).
create or replace function public.shopify_tick() returns void
language plpgsql security definer set search_path = public as $$
declare k text; s text;
begin
  select cron_key, access_token into k, s from public.shopify_conn where id = 1;
  if s is null or public.fn_url('') is null then return; end if;
  perform net.http_post(
    url := public.fn_url('shopify-sync'),
    headers := jsonb_build_object('Content-Type','application/json','x-sync-key', k),
    body := '{"action":"tick"}'::jsonb, timeout_milliseconds := 120000);
end $$;
revoke all on function public.shopify_tick() from public, anon, authenticated;
select cron.unschedule(jobid) from cron.job where jobname = 'shopify-sync';
select cron.schedule('shopify-sync', '*/15 * * * *', 'select public.shopify_tick()');

-- Insights (read with the person's own rights, so sales stay manager+ only)
create or replace view public.shopify_sellers_30 with (security_invoker = true) as
  select l.variant_id, max(l.title) as title, sum(l.qty) as qty30, round(sum(l.net), 2) as net30,
         max(v.available) as available, max(v.vendor) as vendor, max(v.barcode) as barcode, max(v.sku) as sku
  from public.shopify_order_lines l left join public.shopify_variants v on v.variant_id = l.variant_id
  where l.day >= current_date - 30 and not l.cancelled and l.variant_id is not null
  group by l.variant_id;
revoke all on public.shopify_sellers_30 from anon, authenticated;
grant select on public.shopify_sellers_30 to authenticated;

create or replace function public.shopify_stock_summary() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.role_rank(public.my_role()) >= 3 then (
    select jsonb_build_object(
      'variants', count(*),
      'in_stock', count(*) filter (where v.available > 0),
      'units', coalesce(sum(greatest(v.available, 0)), 0),
      'value_cost', round(coalesce(sum(greatest(v.available, 0) * c.cost), 0), 2),
      'value_retail', round(coalesce(sum(greatest(v.available, 0) * v.price), 0), 2),
      'no_cost', count(*) filter (where v.available > 0 and (c.cost is null or c.cost = 0)),
      'negative', count(*) filter (where v.available < 0),
      'unsold_60', count(*) filter (where v.available > 0 and not exists (select 1 from public.shopify_order_lines l where l.variant_id = v.variant_id and l.day >= current_date - 60)),
      'unsold_60_cost', round(coalesce(sum(greatest(v.available, 0) * c.cost) filter (where not exists (select 1 from public.shopify_order_lines l where l.variant_id = v.variant_id and l.day >= current_date - 60)), 0), 2))
    from public.shopify_variants v left join public.shopify_costs c on c.inventory_item_id = v.inventory_item_id)
  else null end $$;
revoke all on function public.shopify_stock_summary() from public, anon;
grant execute on function public.shopify_stock_summary() to authenticated;

-- ======================================================================
-- lockdown.sql
-- ======================================================================
-- Security lockdown for Downtown Stube (Supabase project "shop-steady"), from the Nov 27 2026 security check.
-- Run after private-areas.sql: Supabase > SQL Editor > New query > paste > Run. Running it again is safe,
-- and it skips any table that is not set up in this project.
-- Live check on Nov 27: trials.sql and hardening.sql were never run there, so part 1 only touches desk_items there today.
--
-- Why: desk_members used to hold only owners and managers. Now every Bookseller is on it, so everything that
-- only checked "is on the list" (is_desk_member) became open to Booksellers too. This file does three things:
--   1. The Owner Desk tables (desk_items, desk_audit), trial codes and trial sign-ups: store manager or owner only.
--      Trial users can still send ideas and read their own replies (trials.sql), and choose_plan() still works.
--   2. Undo for the shared app data: every save of an app_docs area keeps the copy it replaced (last 15 per area),
--      so if someone wipes the schedule or notes by mistake, or on purpose, the owner can put it back.
--      Only the owner can read the history or restore from it.
--   3. Removes TRUNCATE, TRIGGER and REFERENCES rights that Supabase gives signed-in users on every table by default.

create or replace function public.is_manager() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.role_rank(public.my_role()) >= 3, false) $$;
revoke all on function public.is_manager() from public, anon;
grant execute on function public.is_manager() to authenticated;

-- Is this the server itself: a timer (no sign-in at all) or an Edge Function (the server key)? A signed-in person whose
-- login has no email is not: the role in the sign-in decides, not a missing email.
create or replace function public.from_server() returns boolean language sql stable set search_path = public as $$
  select coalesce(auth.jwt() ->> 'role', '') = 'service_role'
      or (coalesce(auth.jwt() ->> 'role', '') = '' and coalesce(auth.jwt() ->> 'email', '') = '') $$;
revoke all on function public.from_server() from public, anon;

-- 1. Owner Desk, trial codes, trials: managers and the owner only
do $$
begin
  if to_regclass('public.desk_items') is not null then
    drop policy if exists "desk members can read"   on public.desk_items;
    drop policy if exists "desk members can add"    on public.desk_items;
    drop policy if exists "desk members can change" on public.desk_items;
    drop policy if exists "desk members can remove" on public.desk_items;
    create policy "desk members can read"   on public.desk_items for select to authenticated using (public.is_manager() and public.desk_can_see(data));
    create policy "desk members can add"    on public.desk_items for insert to authenticated with check (public.is_manager() and public.desk_can_see(data));
    create policy "desk members can change" on public.desk_items for update to authenticated using (public.is_manager() and public.desk_can_see(data)) with check (public.is_manager() and public.desk_can_see(data));
    create policy "desk members can remove" on public.desk_items for delete to authenticated using (public.is_manager() and public.desk_can_see(data));
  end if;
  if to_regclass('public.desk_audit') is not null then
    drop policy if exists "desk members can read the log" on public.desk_audit;
    create policy "desk members can read the log" on public.desk_audit for select to authenticated using (public.is_manager());
  end if;
  if to_regclass('public.trial_codes') is not null then
    drop policy if exists "desk members read codes"   on public.trial_codes;
    drop policy if exists "desk members add codes"    on public.trial_codes;
    drop policy if exists "desk members change codes" on public.trial_codes;
    create policy "desk members read codes"   on public.trial_codes for select to authenticated using (public.is_manager());
    create policy "desk members add codes"    on public.trial_codes for insert to authenticated with check (public.is_manager() and uses = 0);
    create policy "desk members change codes" on public.trial_codes for update to authenticated using (public.is_manager()) with check (public.is_manager());
  end if;
  if to_regclass('public.trials') is not null then
    drop policy if exists "desk members read trials"   on public.trials;
    drop policy if exists "desk members change trials" on public.trials;
    create policy "desk members read trials"   on public.trials for select to authenticated using (public.is_manager());
    -- paid_until is set by the Stripe webhook (service key); people in the app may not change it
    create policy "desk members change trials" on public.trials for update to authenticated
      using (public.my_role() = 'owner') with check (public.my_role() = 'owner');
  end if;
end $$;

do $$
begin
  if to_regprocedure('public.trial_report()') is not null then
    execute $f$
    create or replace function public.trial_report()
    returns table (email text, code text, name text, home_type text, started_at timestamptz, ends_at timestamptz,
                   plan text, plan_note text, plan_chosen_at timestamptz, paid_until timestamptz,
                   confirmed boolean, last_sign_in timestamptz)
    language sql stable security definer set search_path = public as $q$
      select t.email, t.code, t.name, t.home_type, t.started_at, t.ends_at, t.plan, t.plan_note, t.plan_chosen_at, t.paid_until,
             u.email_confirmed_at is not null, u.last_sign_in_at
        from public.trials t
        left join auth.users u on lower(u.email) = t.email
       where public.is_manager()
       order by t.started_at desc;
    $q$;
    $f$;
  end if;
end $$;

-- 2. Undo history for shared app data
create table if not exists public.app_docs_history (
  id         bigint generated always as identity primary key,
  key        text not null,
  version    bigint not null,
  data       jsonb not null,
  saved_at   timestamptz not null,
  saved_by   text,
  replaced_at timestamptz not null default now(),
  replaced_by text
);
create index if not exists app_docs_history_key on public.app_docs_history (key, id desc);
alter table public.app_docs_history enable row level security;
revoke all on public.app_docs_history from anon, authenticated;
-- no policies and no grants: only the functions below (and the SQL Editor) can reach it

create or replace function public.app_docs_keep()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.data is distinct from new.data then
    insert into public.app_docs_history (key, version, data, saved_at, saved_by, replaced_by)
    values (old.key, old.version, old.data, old.updated_at, old.updated_by, lower(coalesce(auth.jwt() ->> 'email', 'system')));
    delete from public.app_docs_history
     where key = old.key
       and id not in (select id from public.app_docs_history where key = old.key order by id desc limit 15);
  end if;
  return new;
end $$;
drop trigger if exists app_docs_keep on public.app_docs;
create trigger app_docs_keep before update on public.app_docs for each row execute function public.app_docs_keep();

-- The owner lists saved copies of one area, then restores one by its id.
create or replace function public.doc_history(p_key text)
returns table (id bigint, version bigint, saved_at timestamptz, saved_by text, replaced_at timestamptz, replaced_by text, size int)
language sql stable security definer set search_path = public as $$
  select h.id, h.version, h.saved_at, h.saved_by, h.replaced_at, h.replaced_by, pg_column_size(h.data)
    from public.app_docs_history h
   where h.key = p_key and public.my_role() = 'owner'
   order by h.id desc $$;
create or replace function public.restore_doc(p_id bigint) returns bigint
language plpgsql security definer set search_path = public as $$
declare h public.app_docs_history; v bigint;
begin
  if public.my_role() is distinct from 'owner' then raise exception 'owner-only'; end if;
  select * into h from public.app_docs_history where id = p_id;
  if not found then raise exception 'not-found'; end if;
  update public.app_docs set data = h.data, version = version + 1, updated_at = now(),
         updated_by = lower(coalesce(auth.jwt() ->> 'email', 'system'))
   where key = h.key returning version into v;
  return v;
end $$;
revoke all on function public.doc_history(text) from public, anon;
revoke all on function public.restore_doc(bigint) from public, anon;
grant execute on function public.doc_history(text) to authenticated;
grant execute on function public.restore_doc(bigint) to authenticated;

-- 3. Table rights the app never uses. Supabase grants every right on new tables to signed-in users by default.
--    RLS does not cover TRUNCATE (empty a whole table) or TRIGGER/REFERENCES, so take them away from the web roles.
--    The app's own reads and saves are unchanged.
do $$
declare t text;
begin
  for t in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
            where n.nspname = 'public' and c.relkind in ('r','p','v','m')
  loop
    execute format('revoke truncate, trigger, references on public.%I from anon, authenticated', t);
  end loop;
end $$;
-- and for tables made later in this schema
alter default privileges in schema public revoke truncate, trigger, references on tables from anon, authenticated;

-- ======================================================================
-- catalog.sql
-- ======================================================================
-- Vendors and title catalog for Downtown Stube (Supabase project "shop-steady").
-- Run after setup.sql and sync.sql: Supabase > SQL Editor > New query > paste > Run. Running it again is safe.
--
--   vendors           : who the store buys from (publishers, distributors, Faire, Amazon Business...), terms,
--                       lead time, default discount and where to check stock. NEVER account numbers or passwords.
--   vendor_discounts  : discount off list price per product class (trade, manga, comics...) and returnable or not.
--   catalog_titles    : every title or product the store could order, one row per ISBN-13 (books) or "sku:..." key.
--   vendor_offers     : which vendor offers which title, at what cost, and the last known stock at that vendor.
--   catalog_imports   : a log of each file imported (ONIX feed, CSV title list, stock feed, Faire export).
--
-- Who sees what:
--   everyone signed in : search titles, see stock at each vendor and the special-order price (vendor_directory view).
--   manager and up     : also see cost, discount, margin and vendor terms (the vendors table itself), like the app's
--                        other cost areas (private-areas.sql); edit vendors and discounts, import catalogs.
--   owner              : copy the app's existing vendor list into the vendors table (once).

create schema if not exists extensions;
create extension if not exists pg_trgm with schema extensions;

-- 1. Vendors
create table if not exists public.vendors (
  id                uuid primary key default gen_random_uuid(),
  name              text not null unique check (length(name) between 1 and 80),
  kind              text not null default 'distributor'
                    check (kind in ('publisher','distributor','wholesaler','marketplace','audiobook','general','consignor','other')),
  status            text not null default 'Applying'
                    check (status in ('Active','Applying','Approved, not ordering yet','Paused','Not using')),
  covers            text check (length(covers) <= 400),
  how_to_order      text check (length(how_to_order) <= 200),
  website           text check (length(website) <= 200),
  stock_check_url   text check (length(stock_check_url) <= 300), -- link to search the vendor's site; {isbn} or {q} is filled in
  contact           text check (length(contact) <= 80),
  email             text check (length(email) <= 120),
  phone             text check (length(phone) <= 40),
  terms             text check (length(terms) <= 400),
  default_discount  numeric(5,4) check (default_discount >= 0 and default_discount < 0.95), -- 0.46 = 46% off list
  returnable        boolean not null default true,
  free_freight_over numeric(10,2),
  min_order         text check (length(min_order) <= 60),
  lead_days         int check (lead_days between 0 and 365),
  notes             text check (length(notes) <= 1000),
  legacy_id         text, -- the id this vendor had in the app's shared data before this table existed
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  updated_by        text default lower(auth.jwt() ->> 'email')
);
comment on table public.vendors is 'Vendor directory. Do not store account numbers, passwords or bank details here.';

create table if not exists public.vendor_discounts (
  id            uuid primary key default gen_random_uuid(),
  vendor_id     uuid not null references public.vendors(id) on delete cascade,
  product_class text not null default 'any' check (length(product_class) <= 40), -- any, trade, mass market, manga, comics, audio, gift...
  returnable    boolean not null default true,
  min_qty       int not null default 1 check (min_qty >= 1),
  discount      numeric(5,4) not null check (discount >= 0 and discount < 0.95),
  note          text check (length(note) <= 200),
  unique (vendor_id, product_class, returnable, min_qty)
);

-- 2. Titles and products
create table if not exists public.catalog_titles (
  item_key      text primary key check (item_key ~ '^(97[89][0-9]{10}|sku:.{1,80})$'),
  isbn13        text generated always as (case when item_key ~ '^97[89]' then item_key end) stored,
  upc           text check (length(upc) <= 20),
  title         text not null check (length(title) between 1 and 400),
  subtitle      text check (length(subtitle) <= 400),
  contributors  text check (length(contributors) <= 400),
  publisher     text check (length(publisher) <= 160),
  imprint       text check (length(imprint) <= 160),
  series        text check (length(series) <= 200),
  format        text check (length(format) <= 60),
  product_class text check (length(product_class) <= 40),
  pub_date      date,
  list_price    numeric(10,2),
  currency      text not null default 'USD',
  pages         int,
  subjects      text check (length(subjects) <= 400),
  cover_url     text check (length(cover_url) <= 400),
  description   text check (length(description) <= 4000),
  source        text check (length(source) <= 40),
  updated_at    timestamptz not null default now(),
  search        tsvector generated always as (
                  setweight(to_tsvector('simple', coalesce(title,'') || ' ' || coalesce(subtitle,'') || ' ' || coalesce(series,'')), 'A') ||
                  setweight(to_tsvector('simple', coalesce(contributors,'')), 'B') ||
                  setweight(to_tsvector('simple', coalesce(publisher,'') || ' ' || coalesce(imprint,'')), 'C')) stored
);
create index if not exists catalog_titles_search_idx on public.catalog_titles using gin (search);
create index if not exists catalog_titles_title_trgm on public.catalog_titles using gin (title extensions.gin_trgm_ops);
create index if not exists catalog_titles_upc_idx on public.catalog_titles (upc) where upc is not null;

create table if not exists public.catalog_imports (
  id          uuid primary key default gen_random_uuid(),
  vendor_id   uuid references public.vendors(id) on delete set null,
  kind        text not null check (kind in ('onix','csv','stock','faire','manual','openlibrary')),
  file_name   text check (length(file_name) <= 200),
  rows_in     int not null default 0,
  titles_new  int not null default 0,
  offers_set  int not null default 0,
  started_at  timestamptz not null default now(),
  finished_at timestamptz,
  started_by  text default lower(auth.jwt() ->> 'email')
);

create table if not exists public.vendor_offers (
  vendor_id     uuid not null references public.vendors(id) on delete cascade,
  item_key      text not null references public.catalog_titles(item_key) on delete cascade,
  vendor_sku    text check (length(vendor_sku) <= 80),
  list_price    numeric(10,2),        -- the vendor's list price if it differs from the title's
  discount      numeric(5,4) check (discount >= 0 and discount < 0.95), -- overrides the vendor's discount for this title
  unit_cost     numeric(10,2),        -- a set wholesale cost (Faire, Amazon); wins over list price and discount
  returnable    boolean,
  case_qty      int check (case_qty >= 1),
  availability  text not null default 'unknown'
                check (availability in ('in_stock','low','backorder','forthcoming','out_of_print','not_available','unknown')),
  qty_available int,
  checked_at    timestamptz,
  source        text check (length(source) <= 40),
  import_id     uuid references public.catalog_imports(id) on delete set null,
  updated_at    timestamptz not null default now(),
  primary key (vendor_id, item_key)
);
create index if not exists vendor_offers_item_idx on public.vendor_offers (item_key);

-- 3. Row Level Security: reads as described at the top; every change goes through the functions below
--    or, for vendors and discounts, directly by a manager or the owner.
alter table public.vendors enable row level security;
alter table public.vendor_discounts enable row level security;
alter table public.catalog_titles enable row level security;
alter table public.vendor_offers enable row level security;
alter table public.catalog_imports enable row level security;
revoke all on public.vendors, public.vendor_discounts, public.catalog_titles, public.vendor_offers, public.catalog_imports from anon;
revoke insert, update, delete on public.catalog_titles, public.vendor_offers, public.catalog_imports from authenticated;
grant select on public.catalog_titles, public.vendor_offers, public.catalog_imports to authenticated;
grant select, insert, update, delete on public.vendors, public.vendor_discounts to authenticated;

drop policy if exists "members read vendors" on public.vendors;
drop policy if exists "leads read vendors" on public.vendors;
create policy "leads read vendors" on public.vendors for select to authenticated using (public.role_rank(public.my_role()) >= 3);
drop policy if exists "managers change vendors" on public.vendors;
create policy "managers change vendors" on public.vendors for all to authenticated
  using (public.role_rank(public.my_role()) >= 3) with check (public.role_rank(public.my_role()) >= 3);

drop policy if exists "leads read discounts" on public.vendor_discounts;
create policy "leads read discounts" on public.vendor_discounts for select to authenticated using (public.role_rank(public.my_role()) >= 3);
drop policy if exists "managers change discounts" on public.vendor_discounts;
create policy "managers change discounts" on public.vendor_discounts for all to authenticated
  using (public.role_rank(public.my_role()) >= 3) with check (public.role_rank(public.my_role()) >= 3);

drop policy if exists "members read titles" on public.catalog_titles;
create policy "members read titles" on public.catalog_titles for select to authenticated using (public.is_desk_member());
-- Offers hold cost, so staff and leads read them only through search_titles(), which hides cost below manager.
drop policy if exists "leads read offers" on public.vendor_offers;
create policy "leads read offers" on public.vendor_offers for select to authenticated using (public.role_rank(public.my_role()) >= 3);
drop policy if exists "managers read imports" on public.catalog_imports;
create policy "managers read imports" on public.catalog_imports for select to authenticated using (public.role_rank(public.my_role()) >= 3);

-- A second lock on the table itself: anyone coming in through the web has to be a manager, whichever way the write came.
-- (Not "security definer" on purpose: it has to see which web role is asking. The app's own functions are not affected.)
create or replace function public.vendors_web_guard() returns trigger language plpgsql set search_path = public as $$
begin
  if current_user = 'anon' then raise exception 'manager-only'; end if;
  if current_user = 'authenticated' and not coalesce(public.is_manager(), false) then raise exception 'manager-only'; end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
drop trigger if exists vendors_web_guard on public.vendors;
create trigger vendors_web_guard before insert or update or delete on public.vendors
  for each row execute function public.vendors_web_guard();

-- Discounts and terms are cost information, so staff and leads read vendors only through this view, which leaves them out.
drop view if exists public.vendor_directory;
create view public.vendor_directory as
  select id, name, kind, status, covers, how_to_order, website, stock_check_url, contact, email, phone,
         min_order, lead_days, notes,
         case when public.role_rank(public.my_role()) >= 3 then terms end as terms,
         case when public.role_rank(public.my_role()) >= 3 then default_discount end as default_discount,
         returnable, free_freight_over, updated_at
  from public.vendors where public.is_desk_member();
-- Read only. Supabase gives new views every right, and a write to this view would land in vendors as its owner.
revoke all on public.vendor_directory from anon, authenticated;
grant select on public.vendor_directory to authenticated;

-- 4. Cost and price rules
-- Cost of one copy from one vendor: a set unit cost wins; otherwise list price less the best discount that applies
-- (the title's own discount, then the vendor's discount for the product class and quantity, then the vendor default).
create or replace function public.offer_cost(o public.vendor_offers, t public.catalog_titles, v public.vendors, p_qty int default 1)
returns numeric language sql stable security definer set search_path = public as $$
  select case
    when o.unit_cost is not null then o.unit_cost
    when coalesce(o.list_price, t.list_price) is null then null
    else round(coalesce(o.list_price, t.list_price) * (1 - coalesce(
      o.discount,
      (select d.discount from public.vendor_discounts d
        where d.vendor_id = v.id and d.min_qty <= greatest(p_qty,1)
          and (d.product_class = 'any' or lower(d.product_class) = lower(coalesce(t.product_class,'')))
          and d.returnable = coalesce(o.returnable, v.returnable)
        order by (d.product_class <> 'any') desc, d.min_qty desc, d.discount desc limit 1),
      v.default_discount, 0)), 2) end $$;
revoke all on function public.offer_cost(public.vendor_offers, public.catalog_titles, public.vendors, int) from public, anon, authenticated;

-- Special-order price: the same rule as the app (people.js): the owner's margin tiers from the shared 'people'
-- data (bigger orders take a smaller margin), at least $3 over cost, rounded up to the next .49 or .99.
create or replace function public.special_order_price(p_cost numeric, p_ship numeric default 0) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare base numeric := coalesce(p_cost,0) + coalesce(p_ship,0); tiers jsonb; t jsonb; m numeric; raw numeric; nice numeric;
begin
  if not public.is_desk_member() then raise exception 'not-member'; end if;
  if p_cost is null then return null; end if;
  select data->'margin'->'tiers' into tiers from public.app_docs where key = 'people';
  if tiers is null or jsonb_typeof(tiers) <> 'array' or jsonb_array_length(tiers) = 0 then
    tiers := '[[50,0.45],[200,0.35],[500,0.28],[1000000000,0.22]]'::jsonb; end if;
  for t in select * from jsonb_array_elements(tiers) loop
    m := (t->>1)::numeric; exit when base <= (t->>0)::numeric;
  end loop;
  raw := greatest(base / (1 - m), base + 3);
  nice := floor(raw) + case when raw - floor(raw) <= 0.49 then 0.49 else 0.99 end;
  return jsonb_build_object('price', round(nice,2), 'margin', m, 'profit', round(nice - base, 2));
end $$;
revoke all on function public.special_order_price(numeric, numeric) from public, anon;
grant execute on function public.special_order_price(numeric, numeric) to authenticated;

-- 5. Search: by ISBN/UPC, or words from the title, author, series or publisher.
-- Each result lists every vendor that carries it, best stock first. Cost and margin only for managers and the owner.
drop function if exists public.search_titles(text, int, int);
create or replace function public.search_titles(p_q text, p_limit int default 25, p_qty int default 1)
returns table(item_key text, isbn13 text, title text, subtitle text, contributors text, publisher text, imprint text,
              format text, pub_date date, list_price numeric, cover_url text, offers jsonb, store jsonb)
language plpgsql stable security definer set search_path = public, extensions as $$
#variable_conflict use_column
declare q text := trim(coalesce(p_q,'')); digits text := regexp_replace(coalesce(p_q,''), '[^0-9Xx]', '', 'g');
        see_cost boolean := public.role_rank(public.my_role()) >= 3; lim int := least(greatest(coalesce(p_limit,25),1),100);
begin
  if not public.is_desk_member() then raise exception 'not-member'; end if;
  if length(q) < 2 then return; end if;
  -- An ISBN-10 typed or scanned? Turn it into ISBN-13.
  if length(digits) = 10 then
    digits := '978' || left(digits, 9);
    digits := digits || ((10 - (select sum(substr(digits,i,1)::int * case when i % 2 = 0 then 3 else 1 end) from generate_series(1,12) i) % 10) % 10)::text;
  end if;
  return query
  with hits as (
    select c.item_key, 2.0::real as rank from public.catalog_titles c
      where length(digits) >= 10 and (c.item_key = digits or c.upc = digits)
    union all
    select c.item_key, (ts_rank(c.search, websearch_to_tsquery('simple', q)) + similarity(c.title, q))::real
      from public.catalog_titles c
      where length(digits) < 10 and (c.search @@ websearch_to_tsquery('simple', q) or c.title % q)
  ), top as (
    select hh.item_key, max(hh.rank) as rank from hits hh group by hh.item_key order by 2 desc limit lim
  )
  select c.item_key, c.isbn13, c.title, c.subtitle, c.contributors, c.publisher, c.imprint, c.format, c.pub_date, c.list_price, c.cover_url,
    coalesce((select jsonb_agg(x.j order by x.ord, x.cost nulls last) from (
      select jsonb_build_object(
          'vendor_id', v.id, 'vendor', v.name, 'status', v.status, 'lead_days', v.lead_days,
          'availability', o.availability, 'qty', o.qty_available, 'checked_at', o.checked_at,
          'returnable', coalesce(o.returnable, v.returnable),
          'check_url', nullif(replace(replace(coalesce(v.stock_check_url,''), '{isbn}', c.item_key), '{q}', c.title), ''),
          'cost', case when see_cost then oc.cost end,
          'margin_at_list', case when see_cost and coalesce(o.list_price, c.list_price) > 0
               then round(1 - oc.cost / coalesce(o.list_price, c.list_price), 3) end,
          'quote', case when see_cost then public.special_order_price(oc.cost)
                        else public.special_order_price(oc.cost) - 'profit' - 'margin' end,
          'over_list', (public.special_order_price(oc.cost)->>'price')::numeric > coalesce(o.list_price, c.list_price)
        ) as j,
        case o.availability when 'in_stock' then 0 when 'low' then 1 when 'unknown' then 2 when 'forthcoming' then 3 when 'backorder' then 4 else 5 end
          + case v.status when 'Active' then 0 else 10 end as ord,
        oc.cost
      from public.vendor_offers o join public.vendors v on v.id = o.vendor_id
      cross join lateral (select public.offer_cost(o, c, v, p_qty) as cost) oc
      where o.item_key = c.item_key) x), '[]'::jsonb),
    case when to_regclass('public.shopify_variants') is not null then public.store_stock(c.item_key) end
  from top join public.catalog_titles c on c.item_key = top.item_key
  order by top.rank desc, c.title;
end $$;
revoke all on function public.search_titles(text, int, int) from public, anon;
grant execute on function public.search_titles(text, int, int) to authenticated;

-- 6. Imports (managers and owners). The app sends rows in batches of up to 1,000.
-- Each row: {item_key or isbn, title, subtitle, contributors, publisher, imprint, series, format, product_class,
--            pub_date, list_price, pages, subjects, cover_url, upc,
--            vendor_sku, discount, unit_cost, vendor_list_price, returnable, case_qty, availability, qty}
-- New facts fill in or replace old ones; a blank value never wipes something already known.
create or replace function public.start_catalog_import(p_vendor uuid, p_kind text, p_file text) returns uuid
language plpgsql security definer set search_path = public as $$
declare i uuid;
begin
  if public.role_rank(public.my_role()) < 3 then raise exception 'manager-only'; end if;
  insert into public.catalog_imports (vendor_id, kind, file_name) values (p_vendor, p_kind, left(p_file,200)) returning id into i;
  return i;
end $$;

create or replace function public.import_catalog_rows(p_import uuid, p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare imp public.catalog_imports; r jsonb; k text; n_new int := 0; n_off int := 0; n_in int := 0; ins boolean; now_ts timestamptz := now();
begin
  if public.role_rank(public.my_role()) < 3 then raise exception 'manager-only'; end if;
  select * into imp from public.catalog_imports where id = p_import;
  if imp.id is null then raise exception 'unknown import'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 1000 then raise exception 'send up to 1000 rows at a time'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    n_in := n_in + 1;
    k := coalesce(nullif(r->>'item_key',''), nullif(regexp_replace(coalesce(r->>'isbn',''), '[^0-9]', '', 'g'),''));
    if k is null or not (k ~ '^97[89][0-9]{10}$' or k ~ '^sku:.{1,80}$') then continue; end if;
    if nullif(r->>'title','') is null and not exists (select 1 from public.catalog_titles where item_key = k) then
      -- stock-only rows (like PRH's daily stock feed) for titles we have never seen: skip them
      continue; end if;
    if nullif(r->>'title','') is not null then
      insert into public.catalog_titles as c (item_key, title, subtitle, contributors, publisher, imprint, series, format, product_class,
          pub_date, list_price, pages, subjects, cover_url, upc, description, source)
      values (k, left(r->>'title',400), left(nullif(r->>'subtitle',''),400), left(nullif(r->>'contributors',''),400),
          left(nullif(r->>'publisher',''),160), left(nullif(r->>'imprint',''),160), left(nullif(r->>'series',''),200),
          left(nullif(r->>'format',''),60), left(nullif(r->>'product_class',''),40),
          case when r->>'pub_date' ~ '^\d{4}-\d{2}-\d{2}$' then (r->>'pub_date')::date end,
          case when r->>'list_price' ~ '^\d+(\.\d+)?$' then (r->>'list_price')::numeric end,
          case when r->>'pages' ~ '^\d{1,5}$' then (r->>'pages')::int end,
          left(nullif(r->>'subjects',''),400), left(nullif(r->>'cover_url',''),400), left(nullif(r->>'upc',''),20),
          left(nullif(r->>'description',''),4000), imp.kind)
      on conflict (item_key) do update set
          title = excluded.title, subtitle = coalesce(excluded.subtitle, c.subtitle), contributors = coalesce(excluded.contributors, c.contributors),
          publisher = coalesce(excluded.publisher, c.publisher), imprint = coalesce(excluded.imprint, c.imprint),
          series = coalesce(excluded.series, c.series), format = coalesce(excluded.format, c.format),
          product_class = coalesce(excluded.product_class, c.product_class), pub_date = coalesce(excluded.pub_date, c.pub_date),
          list_price = coalesce(excluded.list_price, c.list_price), pages = coalesce(excluded.pages, c.pages),
          subjects = coalesce(excluded.subjects, c.subjects), cover_url = coalesce(excluded.cover_url, c.cover_url),
          upc = coalesce(excluded.upc, c.upc), description = coalesce(excluded.description, c.description), updated_at = now_ts
      returning (xmax = 0) into ins;
      if ins then n_new := n_new + 1; end if;
    end if;
    if imp.vendor_id is not null then
      insert into public.vendor_offers as o (vendor_id, item_key, vendor_sku, list_price, discount, unit_cost, returnable, case_qty,
          availability, qty_available, checked_at, source, import_id, updated_at)
      values (imp.vendor_id, k, left(nullif(r->>'vendor_sku',''),80),
          case when r->>'vendor_list_price' ~ '^\d+(\.\d+)?$' then (r->>'vendor_list_price')::numeric end,
          case when r->>'discount' ~ '^0?\.\d+$' then (r->>'discount')::numeric end,
          case when r->>'unit_cost' ~ '^\d+(\.\d+)?$' then (r->>'unit_cost')::numeric end,
          case when r->>'returnable' in ('true','false') then (r->>'returnable')::boolean end,
          case when r->>'case_qty' ~ '^\d{1,5}$' and (r->>'case_qty')::int >= 1 then (r->>'case_qty')::int end,
          case when r->>'availability' in ('in_stock','low','backorder','forthcoming','out_of_print','not_available','unknown') then r->>'availability' else 'unknown' end,
          case when r->>'qty' ~ '^\d{1,7}$' then (r->>'qty')::int end,
          case when r->>'availability' is not null or r->>'qty' is not null then now_ts end,
          imp.kind, imp.id, now_ts)
      on conflict (vendor_id, item_key) do update set
          vendor_sku = coalesce(excluded.vendor_sku, o.vendor_sku), list_price = coalesce(excluded.list_price, o.list_price),
          discount = coalesce(excluded.discount, o.discount), unit_cost = coalesce(excluded.unit_cost, o.unit_cost),
          returnable = coalesce(excluded.returnable, o.returnable), case_qty = coalesce(excluded.case_qty, o.case_qty),
          availability = case when r->>'availability' is not null then excluded.availability else o.availability end,
          qty_available = case when r->>'qty' is not null then excluded.qty_available else o.qty_available end,
          checked_at = coalesce(excluded.checked_at, o.checked_at), source = excluded.source, import_id = excluded.import_id, updated_at = now_ts;
      n_off := n_off + 1;
    end if;
  end loop;
  update public.catalog_imports set rows_in = rows_in + n_in, titles_new = titles_new + n_new, offers_set = offers_set + n_off, finished_at = now_ts
    where id = p_import;
  return jsonb_build_object('rows', n_in, 'new_titles', n_new, 'offers', n_off);
end $$;
revoke all on function public.start_catalog_import(uuid, text, text) from public, anon;
revoke all on function public.import_catalog_rows(uuid, jsonb) from public, anon;
grant execute on function public.start_catalog_import(uuid, text, text) to authenticated;
grant execute on function public.import_catalog_rows(uuid, jsonb) to authenticated;

-- Staff and leads can record what they saw on a vendor's site or heard on the phone.
create or replace function public.set_offer_stock(p_vendor uuid, p_item text, p_availability text, p_qty int default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_desk_member() then raise exception 'not-member'; end if;
  if p_availability not in ('in_stock','low','backorder','forthcoming','out_of_print','not_available','unknown') then raise exception 'unknown availability'; end if;
  if not exists (select 1 from public.catalog_titles where item_key = p_item) then raise exception 'unknown title'; end if;
  insert into public.vendor_offers (vendor_id, item_key, availability, qty_available, checked_at, source)
  values (p_vendor, p_item, p_availability, p_qty, now(), 'manual')
  on conflict (vendor_id, item_key) do update set availability = excluded.availability, qty_available = excluded.qty_available,
    checked_at = excluded.checked_at, updated_at = now();
end $$;
revoke all on function public.set_offer_stock(uuid, text, text, int) from public, anon;
grant execute on function public.set_offer_stock(uuid, text, text, int) to authenticated;

-- Anyone signed in can add a single title they looked up (for example from Open Library) so a special order can use it.
create or replace function public.add_title(p jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare k text := regexp_replace(coalesce(p->>'isbn',''), '[^0-9]', '', 'g');
begin
  if not public.is_desk_member() then raise exception 'not-member'; end if;
  if k !~ '^97[89][0-9]{10}$' or nullif(p->>'title','') is null then raise exception 'needs an ISBN-13 and a title'; end if;
  insert into public.catalog_titles (item_key, title, subtitle, contributors, publisher, pub_date, pages, cover_url, source)
  values (k, left(p->>'title',400), left(nullif(p->>'subtitle',''),400), left(nullif(p->>'contributors',''),400),
          left(nullif(p->>'publisher',''),160), case when p->>'pub_date' ~ '^\d{4}-\d{2}-\d{2}$' then (p->>'pub_date')::date end,
          case when p->>'pages' ~ '^\d{1,5}$' then (p->>'pages')::int end, left(nullif(p->>'cover_url',''),400), 'openlibrary')
  on conflict (item_key) do nothing;
  return k;
end $$;
revoke all on function public.add_title(jsonb) from public, anon;
grant execute on function public.add_title(jsonb) to authenticated;

-- 7. One-time copy of the app's existing vendor list (shared data 'people') into the vendors table. Owner only.
-- Matches by name, so running it again adds only vendors that are not in the table yet.
create or replace function public.copy_app_vendors() returns int
language plpgsql security definer set search_path = public as $$
declare v jsonb; n int := 0;
begin
  if public.my_role() is distinct from 'owner' then raise exception 'owner-only'; end if;
  for v in select x from public.app_docs d, jsonb_each(coalesce(d.data->'vendors','{}'::jsonb)) s(site, list), jsonb_array_elements(s.list) x
           where d.key = 'people' and jsonb_typeof(s.list) = 'array' loop
    insert into public.vendors (name, kind, status, covers, how_to_order, terms, lead_days, contact, email, phone, min_order, notes, legacy_id)
    values (left(v->>'name',80),
      case when v->>'name' ~* 'faire' then 'marketplace' when v->>'name' ~* 'amazon' then 'general' when v->>'name' ~* 'libro' then 'audiobook'
           when v->>'name' ~* 'direct' then 'publisher' else 'distributor' end,
      case when v->>'status' in ('Active','Applying','Approved, not ordering yet','Paused','Not using') then v->>'status' else 'Applying' end,
      left(v->>'covers',400), left(v->>'how',200), left(v->>'terms',400),
      case when v->>'lead' ~ '^\d{1,3}$' then (v->>'lead')::int end,
      left(nullif(v->>'contact',''),80), left(nullif(v->>'email',''),120), left(nullif(v->>'phone',''),40),
      left(nullif(v->>'min',''),60), left(nullif(v->>'notes',''),1000), v->>'id')
    on conflict (name) do nothing;
    if found then n := n + 1; end if;
  end loop;
  return n;
end $$;
revoke all on function public.copy_app_vendors() from public, anon;
grant execute on function public.copy_app_vendors() to authenticated;

-- 8. Ordering: purchase orders to each vendor, built from Title search.
--   Anyone signed in can add titles to a vendor's open order (with a note, e.g. a special order for a customer).
--   Managers and the owner set quantities, see cost, and mark an order sent, confirmed or cancelled.
--   The app makes each vendor's order file (ISBN + quantity for PRH Self-Service, Bookazine, IPG, Lunar...),
--   opens the vendor's ordering page or drafts an email; sending through EDI (Pubnet) needs a Pubnet account first.
alter table public.vendors add column if not exists order_url text check (length(order_url) <= 300);
alter table public.vendors add column if not exists order_method text not null default 'file'
  check (order_method in ('file','email','site','phone','edi','marketplace'));
alter table public.vendors add column if not exists order_email text check (length(order_email) <= 120);
alter table public.vendors add column if not exists san text check (san ~ '^[0-9-]{7,12}$'); -- the vendor's SAN, public industry id (not an account number)

create sequence if not exists public.po_number_seq start 1001;
create table if not exists public.purchase_orders (
  id          uuid primary key default gen_random_uuid(),
  po_number   text not null unique default ('PO-' || nextval('public.po_number_seq')),
  vendor_id   uuid not null references public.vendors(id) on delete restrict,
  status      text not null default 'draft' check (status in ('draft','sent','confirmed','received','cancelled')),
  method      text check (method in ('file','email','site','phone','edi','marketplace')),
  vendor_ref  text check (length(vendor_ref) <= 60), -- the vendor's order or confirmation number
  notes       text check (length(notes) <= 1000),
  expected_on date,
  created_at  timestamptz not null default now(),
  created_by  text default lower(auth.jwt() ->> 'email'),
  sent_at     timestamptz,
  sent_by     text,
  updated_at  timestamptz not null default now()
);
create unique index if not exists purchase_orders_one_draft on public.purchase_orders (vendor_id) where status = 'draft';

create table if not exists public.purchase_order_lines (
  id          uuid primary key default gen_random_uuid(),
  po_id       uuid not null references public.purchase_orders(id) on delete cascade,
  item_key    text not null references public.catalog_titles(item_key) on delete restrict,
  qty         int not null default 1 check (qty between 1 and 9999),
  unit_cost   numeric(10,2), -- cost when added or when sent
  note        text check (length(note) <= 200),
  added_by    text default lower(auth.jwt() ->> 'email'),
  added_at    timestamptz not null default now(),
  unique (po_id, item_key)
);
alter table public.purchase_orders enable row level security;
alter table public.purchase_order_lines enable row level security;
revoke all on public.purchase_orders, public.purchase_order_lines from anon, authenticated;
revoke usage on sequence public.po_number_seq from anon, authenticated;

-- Add a title to the vendor's open order (creates the order if needed). Adding it again adds to the quantity.
create or replace function public.add_to_order(p_vendor uuid, p_item text, p_qty int default 1, p_note text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare po uuid; c numeric; o public.vendor_offers; t public.catalog_titles; v public.vendors;
begin
  if not public.is_desk_member() then raise exception 'not-member'; end if;
  if coalesce(p_qty,0) not between 1 and 9999 then raise exception 'quantity 1 to 9999'; end if;
  select * into t from public.catalog_titles where item_key = p_item; if t.item_key is null then raise exception 'unknown title'; end if;
  select * into v from public.vendors where id = p_vendor; if v.id is null then raise exception 'unknown vendor'; end if;
  select id into po from public.purchase_orders where vendor_id = p_vendor and status = 'draft';
  if po is null then insert into public.purchase_orders (vendor_id) values (p_vendor) returning id into po; end if;
  select * into o from public.vendor_offers where vendor_id = p_vendor and item_key = p_item;
  c := case when o.vendor_id is null then null else public.offer_cost(o, t, v, p_qty) end;
  if c is null and t.list_price is not null and v.default_discount is not null then c := round(t.list_price * (1 - v.default_discount), 2); end if;
  insert into public.purchase_order_lines as l (po_id, item_key, qty, unit_cost, note) values (po, p_item, p_qty, c, left(nullif(trim(p_note),''),200))
  on conflict (po_id, item_key) do update set qty = least(l.qty + excluded.qty, 9999),
    note = coalesce(nullif(concat_ws('; ', l.note, excluded.note), ''), l.note), unit_cost = coalesce(excluded.unit_cost, l.unit_cost);
  update public.purchase_orders set updated_at = now() where id = po;
  return po;
end $$;

-- Orders with their lines, stock at that vendor, and (for managers and the owner) cost.
create or replace function public.list_orders(p_status text default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare see_cost boolean := public.role_rank(public.my_role()) >= 3;
begin
  if not public.is_desk_member() then raise exception 'not-member'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', po.id, 'po_number', po.po_number, 'status', po.status, 'method', po.method, 'vendor_ref', po.vendor_ref,
      'notes', po.notes, 'expected_on', po.expected_on, 'created_at', po.created_at, 'sent_at', po.sent_at, 'sent_by', po.sent_by,
      'vendor', jsonb_build_object('id', v.id, 'name', v.name, 'order_method', v.order_method, 'order_url', v.order_url,
                 'order_email', v.order_email, 'stock_check_url', v.stock_check_url, 'lead_days', v.lead_days, 'san', v.san,
                 'free_freight_over', case when see_cost then v.free_freight_over end),
      'lines', coalesce((select jsonb_agg(jsonb_build_object(
          'id', l.id, 'item_key', l.item_key, 'title', t.title, 'contributors', t.contributors, 'format', t.format,
          'list_price', t.list_price, 'qty', l.qty, 'note', l.note, 'added_by', l.added_by,
          'unit_cost', case when see_cost then l.unit_cost end,
          'availability', coalesce(o.availability, 'unknown'), 'stock_qty', o.qty_available, 'checked_at', o.checked_at,
          'vendor_sku', o.vendor_sku, 'qty_received', l.qty_received, 'received_at', l.received_at,
          'better', (select jsonb_build_object('vendor', v2.name, 'availability', o2.availability)
                      from public.vendor_offers o2 join public.vendors v2 on v2.id = o2.vendor_id
                      where o2.item_key = l.item_key and o2.vendor_id <> po.vendor_id and o2.availability in ('in_stock','low')
                        and coalesce(o.availability,'unknown') not in ('in_stock','low') and v2.status = 'Active'
                      order by o2.availability = 'in_stock' desc limit 1)
        ) order by t.title) from public.purchase_order_lines l join public.catalog_titles t on t.item_key = l.item_key
          left join public.vendor_offers o on o.vendor_id = po.vendor_id and o.item_key = l.item_key where l.po_id = po.id), '[]'::jsonb)
    ) order by (po.status = 'draft') desc, po.created_at desc)
    from public.purchase_orders po join public.vendors v on v.id = po.vendor_id
    where (p_status is null and (po.status in ('draft','sent','confirmed') or po.updated_at > now() - interval '60 days')) or po.status = p_status), '[]'::jsonb);
end $$;

-- Change a line: quantity 0 removes it. Staff may remove or change only lines they added to a draft.
create or replace function public.set_order_line(p_line uuid, p_qty int, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare l public.purchase_order_lines; st text;
begin
  if not public.is_desk_member() then raise exception 'not-member'; end if;
  select * into l from public.purchase_order_lines where id = p_line; if l.id is null then raise exception 'unknown line'; end if;
  select status into st from public.purchase_orders where id = l.po_id;
  if st <> 'draft' then raise exception 'This order was already sent'; end if;
  if public.role_rank(public.my_role()) < 3 and l.added_by is distinct from lower(coalesce(auth.jwt() ->> 'email','')) then raise exception 'manager-only'; end if;
  if coalesce(p_qty,0) <= 0 then delete from public.purchase_order_lines where id = p_line;
  else update public.purchase_order_lines set qty = least(p_qty, 9999), note = coalesce(left(nullif(trim(p_note),''),200), note) where id = p_line; end if;
  update public.purchase_orders set updated_at = now() where id = l.po_id;
end $$;

-- Managers and the owner: sent (with how and the vendor's order number), confirmed, received or cancelled.
create or replace function public.set_order_status(p_po uuid, p_status text, p_method text default null, p_ref text default null,
                                                   p_expected date default null, p_notes text default null) returns void
language plpgsql security definer set search_path = public as $$
declare po public.purchase_orders;
begin
  if public.role_rank(public.my_role()) < 3 then raise exception 'manager-only'; end if;
  select * into po from public.purchase_orders where id = p_po; if po.id is null then raise exception 'unknown order'; end if;
  if p_status not in ('draft','sent','confirmed','received','cancelled') then raise exception 'unknown status'; end if;
  if p_status = 'sent' and not exists (select 1 from public.purchase_order_lines where po_id = p_po) then raise exception 'The order is empty'; end if;
  if p_status = 'draft' and po.status <> 'draft' and exists (select 1 from public.purchase_orders where vendor_id = po.vendor_id and status = 'draft' and id <> p_po)
    then raise exception 'This vendor already has an open order'; end if;
  update public.purchase_orders set status = p_status,
    method = coalesce(p_method, method), vendor_ref = coalesce(left(nullif(trim(p_ref),''),60), vendor_ref),
    expected_on = coalesce(p_expected, expected_on), notes = coalesce(left(nullif(trim(p_notes),''),1000), notes),
    sent_at = case when p_status = 'sent' and sent_at is null then now() else sent_at end,
    sent_by = case when p_status = 'sent' and sent_by is null then lower(coalesce(auth.jwt() ->> 'email','')) else sent_by end,
    updated_at = now()
  where id = p_po;
end $$;
revoke all on function public.add_to_order(uuid, text, int, text) from public, anon;
revoke all on function public.list_orders(text) from public, anon;
revoke all on function public.set_order_line(uuid, int, text) from public, anon;
revoke all on function public.set_order_status(uuid, text, text, text, date, text) from public, anon;
grant execute on function public.add_to_order(uuid, text, int, text) to authenticated;
grant execute on function public.list_orders(text) to authenticated;
grant execute on function public.set_order_line(uuid, int, text) to authenticated;
grant execute on function public.set_order_status(uuid, text, text, text, date, text) to authenticated;

-- Staff screens list vendors through vendor_directory; it also carries how each vendor takes orders.
drop view if exists public.vendor_directory;
create view public.vendor_directory as
  select id, name, kind, status, covers, how_to_order, website, stock_check_url, contact, email, phone,
         min_order, lead_days, notes,
         case when public.role_rank(public.my_role()) >= 3 then terms end as terms,
         case when public.role_rank(public.my_role()) >= 3 then default_discount end as default_discount,
         returnable, free_freight_over, updated_at, order_method, order_url
  from public.vendors where public.is_desk_member();
-- Read only. Supabase gives new views every right, and a write to this view would land in vendors as its owner.
revoke all on public.vendor_directory from anon, authenticated;
grant select on public.vendor_directory to authenticated;

-- 9. Products tracked by the vendor you order them through (needs shopify.sql first).
--   vendor_aliases : Shopify's "Vendor" field (publisher or brand name, e.g. "Kodansha" or a Faire brand) -> the vendor
--                    you actually order it from (PRH, Faire...). Faire's Shopify app creates products with the brand name.
--   catalog_from_shopify() : every Shopify product with an ISBN or SKU becomes searchable and orderable here, and gets
--                    an offer from its ordering vendor at the Shopify cost (Faire items: the wholesale cost). Runs hourly.
--   product_history(key)   : one product's story: store stock and sales, each vendor's stock and cost, and every order.
--   reorder_suggestions()  : sold in the last 30 days and running low in Shopify, grouped by ordering vendor.
create table if not exists public.vendor_aliases (
  shopify_vendor text primary key check (length(shopify_vendor) between 1 and 160), -- matched case-insensitively
  vendor_id      uuid not null references public.vendors(id) on delete cascade
);
alter table public.vendor_aliases enable row level security;
revoke all on public.vendor_aliases from anon;
grant select, insert, update, delete on public.vendor_aliases to authenticated;
drop policy if exists "members read aliases" on public.vendor_aliases;
create policy "members read aliases" on public.vendor_aliases for select to authenticated using (public.is_desk_member());
drop policy if exists "managers change aliases" on public.vendor_aliases;
create policy "managers change aliases" on public.vendor_aliases for all to authenticated
  using (public.role_rank(public.my_role()) >= 3) with check (public.role_rank(public.my_role()) >= 3);

-- The key a Shopify variant gets in the catalog: its ISBN-13 barcode, else its SKU, else its barcode.
create or replace function public.shopify_item_key(p_barcode text, p_sku text) returns text language sql immutable as $$
  select case
    when regexp_replace(coalesce(p_barcode,''), '[^0-9]', '', 'g') ~ '^97[89][0-9]{10}$' then regexp_replace(p_barcode, '[^0-9]', '', 'g')
    when regexp_replace(coalesce(p_sku,''), '[^0-9]', '', 'g') ~ '^97[89][0-9]{10}$' and length(regexp_replace(p_sku, '[0-9 -]', '', 'g')) = 0 then regexp_replace(p_sku, '[^0-9]', '', 'g')
    when nullif(trim(p_sku),'') is not null then 'sku:' || left(trim(p_sku), 80)
    when nullif(trim(p_barcode),'') is not null then 'sku:' || left(trim(p_barcode), 80)
  end $$;

create or replace function public.catalog_from_shopify() returns jsonb
language plpgsql security definer set search_path = public as $$
declare n_t int; n_o int;
begin
  if not public.from_server() and public.role_rank(public.my_role()) < 3 then raise exception 'manager-only'; end if; -- the hourly timer runs without a sign-in
  with v as (
    select distinct on (k) public.shopify_item_key(sv.barcode, sv.sku) as k, sv.*
    from public.shopify_variants sv where coalesce(sv.status,'ACTIVE') <> 'ARCHIVED'
    order by k, sv.updated_at desc)
  insert into public.catalog_titles as c (item_key, title, publisher, upc, list_price, product_class, source)
  select k, left(coalesce(nullif(v.product_title,''), k) || case when coalesce(v.variant_title,'') not in ('','Default Title') then ' - ' || v.variant_title else '' end, 400),
         left(nullif(v.vendor,''),160), case when k like 'sku:%' then left(nullif(regexp_replace(coalesce(v.barcode,''),'[^0-9]','','g'),''),20) end,
         v.price, left(lower(nullif(v.product_type,'')),40), 'shopify'
  from v where k is not null
  on conflict (item_key) do update set
    upc = coalesce(c.upc, excluded.upc), list_price = coalesce(c.list_price, excluded.list_price),
    product_class = coalesce(c.product_class, excluded.product_class), publisher = coalesce(c.publisher, excluded.publisher),
    title = case when c.source = 'shopify' then excluded.title else c.title end, updated_at = now();
  get diagnostics n_t = row_count;
  -- an offer from the vendor each product is ordered through, at the Shopify cost when there is one
  insert into public.vendor_offers as o (vendor_id, item_key, unit_cost, source, updated_at)
  select distinct on (a.vendor_id, public.shopify_item_key(sv.barcode, sv.sku)) a.vendor_id, public.shopify_item_key(sv.barcode, sv.sku),
         case when (select kind from public.vendors where id = a.vendor_id) in ('marketplace','general') then nullif(sc.cost, 0) end, 'shopify', now()
  from public.shopify_variants sv join public.vendor_aliases a on lower(a.shopify_vendor) = lower(trim(sv.vendor))
  left join public.shopify_costs sc on sc.inventory_item_id = sv.inventory_item_id
  where public.shopify_item_key(sv.barcode, sv.sku) is not null
  order by a.vendor_id, public.shopify_item_key(sv.barcode, sv.sku), sv.updated_at desc
  on conflict (vendor_id, item_key) do update set unit_cost = coalesce(excluded.unit_cost, o.unit_cost), updated_at = now();
  get diagnostics n_o = row_count;
  return jsonb_build_object('products', n_t, 'vendor_links', n_o);
end $$;
revoke all on function public.catalog_from_shopify() from public, anon;
grant execute on function public.catalog_from_shopify() to authenticated;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'catalog-from-shopify';
    perform cron.schedule('catalog-from-shopify', '7 * * * *', 'select public.catalog_from_shopify()');
  end if;
end $$;

-- Store stock and 30-day sales for a catalog key (all Shopify variants that share it).
create or replace function public.store_stock(p_key text) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when count(*) = 0 then null else jsonb_build_object(
    'available', sum(sv.available), 'on_hand', sum(sv.on_hand), 'price', max(sv.price), 'shopify_vendor', max(sv.vendor),
    'sold30', case when public.role_rank(public.my_role()) >= 3 then (select coalesce(sum(l.qty),0) from public.shopify_order_lines l
               where l.variant_id = any(array_agg(sv.variant_id)) and l.day >= current_date - 30 and not l.cancelled) end) end
  from public.shopify_variants sv where public.shopify_item_key(sv.barcode, sv.sku) = p_key $$;
revoke all on function public.store_stock(text) from public, anon;

create or replace function public.product_history(p_key text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare see_cost boolean := public.role_rank(public.my_role()) >= 3;
begin
  if not public.is_desk_member() then raise exception 'not-member'; end if;
  return jsonb_build_object(
    'title', (select to_jsonb(c) - 'search' - 'description' from public.catalog_titles c where c.item_key = p_key),
    'store', public.store_stock(p_key),
    'shopify_cost', case when see_cost then (select max(sc.cost) from public.shopify_variants sv join public.shopify_costs sc on sc.inventory_item_id = sv.inventory_item_id
                      where public.shopify_item_key(sv.barcode, sv.sku) = p_key) end,
    'orders', coalesce((select jsonb_agg(jsonb_build_object('po_number', po.po_number, 'vendor', v.name, 'status', po.status, 'qty', l.qty,
                 'unit_cost', case when see_cost then l.unit_cost end, 'note', l.note, 'at', coalesce(po.sent_at, po.created_at))
               order by coalesce(po.sent_at, po.created_at) desc)
               from public.purchase_order_lines l join public.purchase_orders po on po.id = l.po_id join public.vendors v on v.id = po.vendor_id
               where l.item_key = p_key), '[]'::jsonb));
end $$;
revoke all on function public.product_history(text) from public, anon;
grant execute on function public.product_history(text) to authenticated;

-- Low and selling: available at or below p_min and sold in the last 30 days, by ordering vendor. Managers and the owner.
create or replace function public.reorder_suggestions(p_min int default 1) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if public.role_rank(public.my_role()) < 3 then raise exception 'manager-only'; end if;
  return coalesce((select jsonb_agg(x order by x->>'vendor') from (
    select jsonb_build_object('vendor_id', min(vid::text), 'vendor', coalesce(max(vname), 'No ordering vendor set (Shopify vendor: ' || coalesce(max(sv_vendor),'blank') || ')'),
      'items', jsonb_agg(jsonb_build_object('item_key', k, 'title', title, 'available', avail, 'sold30', sold) order by sold desc)) as x
    from (
      select s.*,
             (select coalesce(sum(l.qty),0) from public.shopify_order_lines l where l.variant_id = any(s.variants) and l.day >= current_date - 30 and not l.cancelled) as sold,
             (select coalesce(sum(pl.qty),0) from public.purchase_order_lines pl join public.purchase_orders po on po.id = pl.po_id
               where pl.item_key = s.k and po.status in ('draft','sent','confirmed')) as on_order
      from (
        select public.shopify_item_key(sv.barcode, sv.sku) as k, max(sv.product_title) as title, sum(sv.available) as avail,
               a.vendor_id as vid, max(v.name) as vname, max(trim(sv.vendor)) as sv_vendor, array_agg(sv.variant_id) as variants
        from public.shopify_variants sv
        left join public.vendor_aliases a on lower(a.shopify_vendor) = lower(trim(sv.vendor))
        left join public.vendors v on v.id = a.vendor_id
        where coalesce(sv.tracked, true) and coalesce(sv.status,'ACTIVE') = 'ACTIVE'
        group by 1, a.vendor_id) s
      where s.k is not null and s.avail <= p_min) t
    where sold > 0 and on_order = 0
    group by coalesce(vid::text, 'shopify:' || lower(coalesce(sv_vendor,'')))) g), '[]'::jsonb);
end $$;
revoke all on function public.reorder_suggestions(int) from public, anon;
grant execute on function public.reorder_suggestions(int) to authenticated;

-- Shopify vendor names that are not linked to an ordering vendor yet (for the Catalog imports screen).
create or replace function public.unlinked_shopify_vendors() returns table(shopify_vendor text, products bigint)
language sql stable security definer set search_path = public as $$
  select trim(sv.vendor), count(*) from public.shopify_variants sv
  where public.role_rank(public.my_role()) >= 3 and nullif(trim(sv.vendor),'') is not null
    and not exists (select 1 from public.vendor_aliases a where lower(a.shopify_vendor) = lower(trim(sv.vendor)))
  group by 1 order by 2 desc limit 300 $$;
revoke all on function public.unlinked_shopify_vendors() from public, anon;
grant execute on function public.unlinked_shopify_vendors() to authenticated;

-- 10. Every purchase recorded by ISBN, whichever site it was ordered on.
--   Orders built here record themselves. Orders placed elsewhere (Faire, Amazon, the PRH portal) are recorded when the
--   shipment is checked in under Receiving (record_outside_order), so each ISBN keeps vendor, date, quantity, cost,
--   list price, your shelf price and margin.
alter table public.purchase_order_lines add column if not exists list_price numeric(10,2);
alter table public.purchase_order_lines add column if not exists store_price numeric(10,2);
alter table public.purchase_orders add column if not exists source text not null default 'app';
alter table public.purchase_orders drop constraint if exists purchase_orders_source_check;
alter table public.purchase_orders add constraint purchase_orders_source_check check (source in ('app','receiving','import','shopify'));

create or replace function public.find_vendor(p_name text) returns uuid language sql stable security definer set search_path = public as $$
  select coalesce(
    (select id from public.vendors where lower(name) = lower(trim(p_name))),
    (select vendor_id from public.vendor_aliases where lower(shopify_vendor) = lower(trim(p_name))),
    (select id from public.vendors where trim(p_name) <> '' and (lower(trim(p_name)) like '%' || lower(split_part(name,' (',1)) || '%'
        or lower(name) like '%' || lower(trim(p_name)) || '%') order by length(name) limit 1),
    (select id from public.vendors where kind = 'marketplace' and name ilike 'faire%' and trim(p_name) ilike 'faire%' limit 1)) $$;
revoke all on function public.find_vendor(text) from public, anon, authenticated;

-- rows: [{code, title, qty, cost, price}] as Receiving reads them from an invoice or packing slip.
create or replace function public.record_outside_order(p_vendor_name text, p_ref text, p_day date, p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare vid uuid := public.find_vendor(p_vendor_name); po uuid; r jsonb; k text; n int := 0;
begin
  if public.role_rank(public.my_role()) < 2 then raise exception 'lead-only'; end if;
  if vid is null then
    insert into public.vendors (name, kind, status, notes) values (left(trim(p_vendor_name),80), 'other', 'Active', 'Added when a shipment was checked in')
    on conflict (name) do update set updated_at = now() returning id into vid;
  end if;
  if nullif(trim(p_ref),'') is not null then
    select id into po from public.purchase_orders where vendor_id = vid and vendor_ref = left(trim(p_ref),60) and status <> 'cancelled' limit 1;
    if po is not null then return jsonb_build_object('po', po, 'lines', 0, 'already', true); end if;
  end if;
  insert into public.purchase_orders (vendor_id, status, method, vendor_ref, sent_at, sent_by, source)
  values (vid, 'received', 'site', left(nullif(trim(p_ref),''),60), coalesce(p_day, current_date)::timestamptz, lower(coalesce(auth.jwt() ->> 'email','')), 'receiving')
  returning id into po;
  for r in select * from jsonb_array_elements(coalesce(p_rows,'[]'::jsonb)) loop
    k := regexp_replace(coalesce(r->>'code',''), '[^0-9Xx]', '', 'g');
    k := case when k ~ '^97[89][0-9]{10}$' then k when nullif(trim(r->>'code'),'') is not null then 'sku:' || left(trim(r->>'code'),80) end;
    if k is null or coalesce(nullif(r->>'qty','')::numeric, 0) <= 0 then continue; end if;
    insert into public.catalog_titles (item_key, title, list_price, source) values (k, left(coalesce(nullif(r->>'title',''), k), 400),
      case when r->>'price' ~ '^\d+(\.\d+)?$' then (r->>'price')::numeric end, 'receiving') on conflict (item_key) do nothing;
    insert into public.purchase_order_lines as l (po_id, item_key, qty, unit_cost, list_price, store_price)
    values (po, k, least(greatest((r->>'qty')::numeric::int,1),9999), case when r->>'cost' ~ '^\d+(\.\d+)?$' then (r->>'cost')::numeric end,
            case when r->>'price' ~ '^\d+(\.\d+)?$' then (r->>'price')::numeric end,
            (select max(sv.price) from public.shopify_variants sv where public.shopify_item_key(sv.barcode, sv.sku) = k))
    on conflict (po_id, item_key) do update set qty = least(l.qty + excluded.qty, 9999);
    -- if Shopify already showed this arrival (section 11), drop that automatic entry so it is not counted twice
    delete from public.purchase_order_lines pl using public.purchase_orders spo
    where spo.id = pl.po_id and spo.source = 'shopify' and spo.vendor_id = vid and pl.item_key = k
      and spo.sent_at > now() - interval '14 days' and pl.qty <= (r->>'qty')::numeric::int;
    update public.purchase_order_lines pl set qty = pl.qty - (r->>'qty')::numeric::int, qty_received = greatest(pl.qty_received - (r->>'qty')::numeric::int, 0)
    from public.purchase_orders spo
    where spo.id = pl.po_id and spo.source = 'shopify' and spo.vendor_id = vid and pl.item_key = k
      and spo.sent_at > now() - interval '14 days' and pl.qty > (r->>'qty')::numeric::int;
    -- the vendor carries it, at this cost
    insert into public.vendor_offers as o (vendor_id, item_key, unit_cost, source, updated_at)
    values (vid, k, case when r->>'cost' ~ '^\d+(\.\d+)?$' then (r->>'cost')::numeric end, 'receiving', now())
    on conflict (vendor_id, item_key) do update set unit_cost = coalesce(excluded.unit_cost, o.unit_cost), updated_at = now();
    n := n + 1;
  end loop;
  return jsonb_build_object('po', po, 'lines', n);
end $$;
revoke all on function public.record_outside_order(text, text, date, jsonb) from public, anon;
grant execute on function public.record_outside_order(text, text, date, jsonb) to authenticated;

-- Fill list and shelf price on lines when an order is sent, so the record keeps what they were that day.
create or replace function public.po_lines_snapshot() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'sent' and old.status = 'draft' then
    update public.purchase_order_lines l set
      list_price = coalesce(l.list_price, (select list_price from public.catalog_titles where item_key = l.item_key)),
      store_price = coalesce(l.store_price, (select max(sv.price) from public.shopify_variants sv where public.shopify_item_key(sv.barcode, sv.sku) = l.item_key))
    where l.po_id = new.id;
  end if;
  return new;
end $$;
drop trigger if exists po_lines_snapshot on public.purchase_orders;
create trigger po_lines_snapshot after update of status on public.purchase_orders for each row execute function public.po_lines_snapshot();

-- Purchase history by ISBN (managers and the owner): one row per line ordered, with margin at your shelf price.
create or replace function public.purchase_history(p_q text default null, p_days int default 365) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if public.role_rank(public.my_role()) < 3 then raise exception 'manager-only'; end if;
  return coalesce((select jsonb_agg(x order by x->>'at' desc) from (
    select jsonb_build_object('item_key', l.item_key, 'title', t.title, 'contributors', t.contributors, 'publisher', coalesce(t.imprint, t.publisher),
      'vendor', v.name, 'po_number', po.po_number, 'vendor_ref', po.vendor_ref, 'status', po.status, 'source', po.source,
      'at', coalesce(po.sent_at, po.created_at), 'qty', l.qty, 'unit_cost', l.unit_cost,
      'list_price', coalesce(l.list_price, t.list_price), 'store_price', l.store_price, 'note', l.note,
      'margin', case when coalesce(l.store_price, l.list_price, t.list_price) > 0 and l.unit_cost is not null
                then round(1 - l.unit_cost / coalesce(l.store_price, l.list_price, t.list_price), 3) end,
      'line_cost', case when l.unit_cost is not null then round(l.unit_cost * l.qty, 2) end) as x
    from public.purchase_order_lines l join public.purchase_orders po on po.id = l.po_id
    join public.vendors v on v.id = po.vendor_id join public.catalog_titles t on t.item_key = l.item_key
    where po.status <> 'cancelled' and po.status <> 'draft' and coalesce(po.sent_at, po.created_at) > now() - make_interval(days => greatest(coalesce(p_days,365),1))
      and (nullif(trim(p_q),'') is null or l.item_key = regexp_replace(p_q,'[^0-9]','','g') or t.title ilike '%' || trim(p_q) || '%' or v.name ilike '%' || trim(p_q) || '%')
    limit 2000) s), '[]'::jsonb);
end $$;
revoke all on function public.purchase_history(text, int) from public, anon;
grant execute on function public.purchase_history(text, int) to authenticated;

-- 11. Automatic check-in from Shopify.
--   When Shopify's on-hand count for an item goes up (scanned in at the register, Faire's app, a Shopify import),
--   the increase is matched to that item on open orders (sent or confirmed, oldest first) and counted as received.
--   An order with every line received becomes "received" by itself. Staff only flag what came short or damaged.
--   Runs every 15 minutes, right after the Shopify sync. The first run only takes a starting count.
alter table public.purchase_order_lines add column if not exists qty_received int not null default 0;
alter table public.purchase_order_lines add column if not exists received_at timestamptz;
create table if not exists public.shopify_stock_seen (
  item_key text primary key,
  on_hand  int not null,
  seen_at  timestamptz not null default now()
);
create table if not exists public.auto_receipts (
  id       bigserial primary key,
  po_id    uuid references public.purchase_orders(id) on delete cascade,
  line_id  uuid references public.purchase_order_lines(id) on delete cascade,
  item_key text not null,
  qty      int not null,
  at       timestamptz not null default now()
);
alter table public.shopify_stock_seen enable row level security;
alter table public.auto_receipts enable row level security;
revoke all on public.shopify_stock_seen, public.auto_receipts from anon, authenticated;

create or replace function public.auto_receive_from_shopify() returns jsonb
language plpgsql security definer set search_path = public as $$
declare r record; l record; left_qty int; take int; n_items int := 0; n_units int := 0; first_run boolean;
begin
  if not public.from_server() and public.role_rank(public.my_role()) < 3 then raise exception 'manager-only'; end if;
  first_run := not exists (select 1 from public.shopify_stock_seen);
  for r in
    select k, now_on_hand, coalesce(s.on_hand, now_on_hand) as before from (
      select public.shopify_item_key(sv.barcode, sv.sku) as k, sum(greatest(coalesce(sv.on_hand,0),0))::int as now_on_hand
      from public.shopify_variants sv group by 1) cur
    left join public.shopify_stock_seen s on s.item_key = cur.k
    where cur.k is not null
  loop
    if not first_run and r.now_on_hand > r.before then
      left_qty := r.now_on_hand - r.before;
      for l in
        select pl.id, pl.po_id, pl.qty - pl.qty_received as open_qty
        from public.purchase_order_lines pl join public.purchase_orders po on po.id = pl.po_id
        where pl.item_key = r.k and po.status in ('sent','confirmed') and pl.qty_received < pl.qty
        order by po.sent_at nulls last, po.created_at
      loop
        exit when left_qty <= 0;
        take := least(left_qty, l.open_qty);
        update public.purchase_order_lines set qty_received = qty_received + take, received_at = now() where id = l.id;
        insert into public.auto_receipts (po_id, line_id, item_key, qty) values (l.po_id, l.id, r.k, take);
        left_qty := left_qty - take; n_units := n_units + take;
      end loop;
      if left_qty < r.now_on_hand - r.before then n_items := n_items + 1; end if;
      -- Stock that arrived with no order here (bought on Faire, Amazon or a portal, then received into Shopify):
      -- recorded as a purchase from the vendor the item is linked to, at the Shopify cost, one record per vendor per day.
      if left_qty > 0 then
        select a.vendor_id, (select max(sc.cost) from public.shopify_variants sv2 join public.shopify_costs sc on sc.inventory_item_id = sv2.inventory_item_id
                              where public.shopify_item_key(sv2.barcode, sv2.sku) = r.k) as cost,
               (select max(sv3.price) from public.shopify_variants sv3 where public.shopify_item_key(sv3.barcode, sv3.sku) = r.k) as price
          into l
        from public.shopify_variants sv join public.vendor_aliases a on lower(a.shopify_vendor) = lower(trim(sv.vendor))
        where public.shopify_item_key(sv.barcode, sv.sku) = r.k limit 1;
        if l.vendor_id is not null then
          declare apo uuid;
          begin
            select id into apo from public.purchase_orders where vendor_id = l.vendor_id and source = 'shopify' and sent_at::date = current_date limit 1;
            if apo is null then
              insert into public.purchase_orders (vendor_id, status, method, sent_at, source, notes)
              values (l.vendor_id, 'received', 'marketplace', now(), 'shopify', 'Arrivals seen in Shopify with no order in the app')
              returning id into apo;
            end if;
            insert into public.purchase_order_lines as pl (po_id, item_key, qty, qty_received, received_at, unit_cost, store_price, note)
            values (apo, r.k, left_qty, left_qty, now(), nullif(l.cost,0), l.price, 'Arrived in Shopify')
            on conflict (po_id, item_key) do update set qty = pl.qty + excluded.qty, qty_received = pl.qty_received + excluded.qty_received;
            insert into public.auto_receipts (po_id, item_key, qty) values (apo, r.k, left_qty);
            n_units := n_units + left_qty;
          end;
        end if;
      end if;
    end if;
    insert into public.shopify_stock_seen (item_key, on_hand, seen_at) values (r.k, r.now_on_hand, now())
    on conflict (item_key) do update set on_hand = excluded.on_hand, seen_at = excluded.seen_at;
  end loop;
  -- orders whose every line has arrived are received
  update public.purchase_orders po set status = 'received', updated_at = now()
  where po.status in ('sent','confirmed')
    and exists (select 1 from public.purchase_order_lines pl where pl.po_id = po.id)
    and not exists (select 1 from public.purchase_order_lines pl where pl.po_id = po.id and pl.qty_received < pl.qty);
  return jsonb_build_object('first_run', first_run, 'items', n_items, 'units', n_units);
end $$;
revoke all on function public.auto_receive_from_shopify() from public, anon;
grant execute on function public.auto_receive_from_shopify() to authenticated;

-- Managers can correct a line by hand (short, damaged, or counted elsewhere).
create or replace function public.set_line_received(p_line uuid, p_qty int) returns void
language plpgsql security definer set search_path = public as $$
declare po uuid;
begin
  if public.role_rank(public.my_role()) < 2 then raise exception 'lead-only'; end if;
  update public.purchase_order_lines set qty_received = greatest(0, least(coalesce(p_qty,0), 9999)), received_at = now() where id = p_line returning po_id into po;
  if po is null then raise exception 'unknown line'; end if;
  update public.purchase_orders p set status = case when not exists (select 1 from public.purchase_order_lines x where x.po_id = p.id and x.qty_received < x.qty) then 'received' else p.status end, updated_at = now()
  where p.id = po and p.status in ('sent','confirmed','received');
end $$;
revoke all on function public.set_line_received(uuid, int) from public, anon;
grant execute on function public.set_line_received(uuid, int) to authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'auto-receive';
    perform cron.schedule('auto-receive', '3-59/15 * * * *', 'select public.auto_receive_from_shopify()');
  end if;
end $$;

-- 12. Setting up new vendors: account applications and the documents behind them.
--   A manager or the owner uploads notes, terms or an application (Vendor setup screen). The doc-import function
--   reads it and proposes vendor records with a setup checklist; nothing is saved until a person approves.
--   Never store account numbers, passwords, tax ids, bank details or signatures here.
alter table public.vendors drop constraint if exists vendors_status_check;
alter table public.vendors add constraint vendors_status_check
  check (status in ('To apply','Applying','Approved, not ordering yet','Active','Paused','Not using'));
alter table public.vendors add column if not exists apply_url text check (length(apply_url) <= 300);
alter table public.vendors add column if not exists apply_email text check (length(apply_email) <= 120);
alter table public.vendors add column if not exists needs text check (length(needs) <= 600);      -- what the application asks for
alter table public.vendors add column if not exists applied_on date;
alter table public.vendors add column if not exists setup_steps jsonb not null default '[]'::jsonb; -- [{step, who, done}]

create table if not exists public.vendor_docs (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(name) between 1 and 200),
  body        text not null check (length(body) <= 200000),
  vendor_ids  uuid[] not null default '{}',
  uploaded_by text not null default lower(coalesce(auth.jwt() ->> 'email','')),
  uploaded_at timestamptz not null default now()
);
create index if not exists vendor_docs_vendors on public.vendor_docs using gin (vendor_ids);
alter table public.vendor_docs enable row level security;
revoke all on public.vendor_docs from anon;
grant select, delete on public.vendor_docs to authenticated;
drop policy if exists "managers read vendor docs" on public.vendor_docs;
create policy "managers read vendor docs" on public.vendor_docs for select to authenticated using (public.role_rank(public.my_role()) >= 3);
drop policy if exists "managers delete vendor docs" on public.vendor_docs;
create policy "managers delete vendor docs" on public.vendor_docs for delete to authenticated using (public.role_rank(public.my_role()) >= 3);

-- Save approved vendors from a document. New names are added; for existing vendors only empty fields are filled,
-- new checklist steps are added, and an Active vendor's status is never changed. Returns the ids touched.
create or replace function public.apply_vendor_setup(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare x jsonb; vid uuid; made int := 0; changed int := 0; ids uuid[] := '{}'; st text; disc numeric;
  clip constant text[] := array['covers','how_to_order','website','stock_check_url','contact','email','phone','terms','min_order','notes','order_url','order_email','apply_url','apply_email','needs'];
begin
  if public.role_rank(public.my_role()) < 3 then raise exception 'manager-only'; end if;
  for x in select * from jsonb_array_elements(coalesce(p->'vendors','[]')) limit 60 loop
    continue when coalesce(trim(x->>'name'),'') = '';
    st := case when x->>'status' in ('To apply','Applying','Approved, not ordering yet','Active','Paused','Not using') then x->>'status' else 'To apply' end;
    disc := case when (x->>'default_discount') ~ '^[0-9.]+$' then (x->>'default_discount')::numeric end;
    if disc >= 1 then disc := disc / 100; end if;
    if disc >= 0.95 then disc := null; end if;
    select id into vid from public.vendors where lower(name) = lower(trim(x->>'name'));
    if vid is null then
      insert into public.vendors (name, kind, status, covers, how_to_order, website, stock_check_url, contact, email, phone, terms,
        default_discount, returnable, min_order, notes, order_method, order_url, order_email, apply_url, apply_email, needs, setup_steps)
      values (left(trim(x->>'name'),80),
        case when x->>'kind' in ('publisher','distributor','wholesaler','marketplace','audiobook','general','consignor','other') then x->>'kind' else 'distributor' end,
        st, left(nullif(x->>'covers',''),400), left(nullif(x->>'how_to_order',''),200), left(nullif(x->>'website',''),200),
        left(nullif(x->>'stock_check_url',''),300), left(nullif(x->>'contact',''),80), left(nullif(x->>'email',''),120), left(nullif(x->>'phone',''),40),
        left(nullif(x->>'terms',''),400), disc, coalesce((x->>'returnable')::boolean, true), left(nullif(x->>'min_order',''),60),
        left(nullif(x->>'notes',''),1000),
        case when x->>'order_method' in ('file','email','site','phone','edi','marketplace') then x->>'order_method' else 'file' end,
        left(nullif(x->>'order_url',''),300), left(nullif(x->>'order_email',''),120), left(nullif(x->>'apply_url',''),300),
        left(nullif(x->>'apply_email',''),120), left(nullif(x->>'needs',''),600), coalesce(x->'steps','[]'))
      returning id into vid;
      made := made + 1;
    else
      update public.vendors v set
        covers = coalesce(v.covers, left(nullif(x->>'covers',''),400)), how_to_order = coalesce(v.how_to_order, left(nullif(x->>'how_to_order',''),200)),
        website = coalesce(v.website, left(nullif(x->>'website',''),200)), stock_check_url = coalesce(v.stock_check_url, left(nullif(x->>'stock_check_url',''),300)),
        contact = coalesce(v.contact, left(nullif(x->>'contact',''),80)), email = coalesce(v.email, left(nullif(x->>'email',''),120)),
        phone = coalesce(v.phone, left(nullif(x->>'phone',''),40)), terms = coalesce(v.terms, left(nullif(x->>'terms',''),400)),
        default_discount = coalesce(v.default_discount, disc), min_order = coalesce(v.min_order, left(nullif(x->>'min_order',''),60)),
        notes = coalesce(v.notes, left(nullif(x->>'notes',''),1000)), order_url = coalesce(v.order_url, left(nullif(x->>'order_url',''),300)),
        order_email = coalesce(v.order_email, left(nullif(x->>'order_email',''),120)), apply_url = coalesce(v.apply_url, left(nullif(x->>'apply_url',''),300)),
        apply_email = coalesce(v.apply_email, left(nullif(x->>'apply_email',''),120)), needs = coalesce(v.needs, left(nullif(x->>'needs',''),600)),
        status = case when v.status = 'Active' or x->>'status' is null then v.status else st end,
        setup_steps = v.setup_steps || coalesce((select jsonb_agg(s) from jsonb_array_elements(coalesce(x->'steps','[]')) s
                        where not exists (select 1 from jsonb_array_elements(v.setup_steps) o where lower(o->>'step') = lower(s->>'step'))), '[]'),
        updated_at = now(), updated_by = lower(auth.jwt() ->> 'email')
      where v.id = vid;
      changed := changed + 1;
    end if;
    ids := ids || vid;
  end loop;
  if coalesce(p->>'doc_name','') <> '' and coalesce(p->>'doc_text','') <> '' then
    insert into public.vendor_docs (name, body, vendor_ids) values (left(p->>'doc_name',200), left(p->>'doc_text',200000), ids);
  end if;
  return jsonb_build_object('created', made, 'updated', changed, 'ids', to_jsonb(ids));
end $$;
revoke all on function public.apply_vendor_setup(jsonb) from public, anon;
grant execute on function public.apply_vendor_setup(jsonb) to authenticated;

-- 13. Package tracking and customer special-order lookup.
--   Shipping notices (PRH "Email ASN", Amazon or Faire shipping emails, a pasted notice) attach carrier tracking to the
--   matching sent order: by the order's PO number or vendor order number, else by vendor + ISBN on the oldest open order.
--   The shipments function reads them from the store mailbox automatically once it is connected (see CATALOG.md).
alter table public.purchase_order_lines add column if not exists customer text check (length(customer) <= 80); -- who it is for (special orders)
alter table public.purchase_orders add column if not exists vendor_po text check (length(vendor_po) <= 40);    -- the PO number typed on the vendor's site
create table if not exists public.shipment_notices (
  id          uuid primary key default gen_random_uuid(),
  source_id   text unique check (length(source_id) <= 120),  -- mail id, so the same email is never read twice
  vendor_id   uuid references public.vendors(id) on delete set null,
  vendor_name text check (length(vendor_name) <= 80),
  po_ref      text check (length(po_ref) <= 60),
  order_ref   text check (length(order_ref) <= 60),
  carrier     text check (length(carrier) <= 60),
  tracking    text[] not null default '{}',
  ship_date   date,
  lines       jsonb not null default '[]',   -- [{isbn, qty, unit_price, title}]
  po_ids      uuid[] not null default '{}',  -- orders it was matched to
  created_at  timestamptz not null default now()
);
alter table public.shipment_notices enable row level security;
revoke all on public.shipment_notices from anon, authenticated;
grant select on public.shipment_notices to authenticated;
drop policy if exists "managers read shipment notices" on public.shipment_notices;
create policy "managers read shipment notices" on public.shipment_notices for select to authenticated using (public.role_rank(public.my_role()) >= 3);

-- Record one notice and match it to orders. Called by managers (paste) or by the shipments function (service role).
create or replace function public.record_shipment_notice(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare nid uuid; vid uuid; pos uuid[] := '{}'; l jsonb; k text; hit uuid;
  trk text[] := coalesce((select array_agg(distinct left(upper(regexp_replace(x,'\s','','g')),40)) from jsonb_array_elements_text(coalesce(p->'tracking','[]')) x
                          where regexp_replace(x,'\s','','g') ~ '^[A-Za-z0-9]{8,40}$'), '{}');
begin
  if coalesce(auth.jwt() ->> 'role','') <> 'service_role' and public.role_rank(public.my_role()) < 3 then raise exception 'manager-only'; end if;
  if p->>'source_id' is not null and exists (select 1 from public.shipment_notices where source_id = p->>'source_id') then
    return jsonb_build_object('duplicate', true); end if;
  vid := case when (p->>'vendor_id') ~ '^[0-9a-f-]{36}$' then (p->>'vendor_id')::uuid else public.find_vendor(p->>'vendor_name') end;
  -- 1. by PO number (ours or the one typed on the vendor's site) or vendor order number
  select coalesce(array_agg(o.id), '{}') into pos from public.purchase_orders o
   where o.status in ('sent','confirmed','received') and (vid is null or o.vendor_id = vid)
     and (((p->>'po_ref') is not null and (upper(o.po_number) = upper(p->>'po_ref') or o.vendor_po = p->>'po_ref' or o.vendor_ref = p->>'po_ref'))
       or ((p->>'order_ref') is not null and o.vendor_ref = p->>'order_ref'));
  -- 2. else by ISBN on that vendor's oldest open order
  if cardinality(pos) = 0 and vid is not null then
    for l in select * from jsonb_array_elements(coalesce(p->'lines','[]')) loop
      k := public.shopify_item_key(l->>'isbn', null);
      select o.id into hit from public.purchase_orders o join public.purchase_order_lines pl on pl.po_id = o.id
       where o.vendor_id = vid and o.status in ('sent','confirmed') and pl.item_key = k and pl.qty_received < pl.qty
       order by o.sent_at nulls last limit 1;
      if hit is not null and not hit = any(pos) then pos := pos || hit; end if;
    end loop;
  end if;
  insert into public.shipment_notices (source_id, vendor_id, vendor_name, po_ref, order_ref, carrier, tracking, ship_date, lines, po_ids)
  values (left(p->>'source_id',120), vid, left(p->>'vendor_name',80), left(p->>'po_ref',60), left(p->>'order_ref',60), left(p->>'carrier',60), trk,
          case when (p->>'ship_date') ~ '^\d{4}-\d{2}-\d{2}$' then (p->>'ship_date')::date end, coalesce(p->'lines','[]'), pos)
  returning id into nid;
  -- a vendor that ships has confirmed the order
  update public.purchase_orders set status = 'confirmed', updated_at = now() where id = any(pos) and status = 'sent';
  return jsonb_build_object('id', nid, 'matched', cardinality(pos), 'tracking', to_jsonb(trk));
end $$;
revoke all on function public.record_shipment_notice(jsonb) from public, anon;
grant execute on function public.record_shipment_notice(jsonb) to authenticated, service_role;

-- Look up special orders and their packages by customer, title, ISBN or order number. Everyone signed in (no costs).
create or replace function public.lookup_orders(p_q text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare q text := trim(coalesce(p_q,'')); k text := public.shopify_item_key(regexp_replace(coalesce(p_q,''),'[^0-9Xx]','','g'), null);
begin
  if not public.is_desk_member() then raise exception 'not-member'; end if;
  if length(q) < 2 then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(r order by r->>'added_at' desc) from (
    select jsonb_build_object('line_id', pl.id, 'customer', pl.customer, 'note', pl.note, 'title', c.title, 'item_key', pl.item_key, 'qty', pl.qty,
      'qty_received', pl.qty_received, 'received_at', pl.received_at, 'added_at', pl.added_at,
      'vendor', v.name, 'po_number', o.po_number, 'status', o.status, 'sent_at', o.sent_at, 'expected_on', o.expected_on, 'vendor_ref', o.vendor_ref,
      'packages', coalesce((select jsonb_agg(jsonb_build_object('carrier', s.carrier, 'tracking', s.tracking, 'ship_date', s.ship_date) order by s.ship_date)
                   from public.shipment_notices s where o.id = any(s.po_ids)), '[]')) r
    from public.purchase_order_lines pl join public.purchase_orders o on o.id = pl.po_id
    join public.vendors v on v.id = o.vendor_id join public.catalog_titles c on c.item_key = pl.item_key
    where o.status <> 'cancelled' and (pl.customer ilike '%' || q || '%' or pl.note ilike '%' || q || '%' or c.title ilike '%' || q || '%'
       or pl.item_key = k or upper(o.po_number) = upper(q) or o.vendor_ref = q or o.vendor_po = q)
    order by pl.added_at desc limit 50) x), '[]'::jsonb);
end $$;
revoke all on function public.lookup_orders(text) from public, anon;
grant execute on function public.lookup_orders(text) to authenticated;

-- Add to order now also records who a special order is for.
drop function if exists public.add_to_order(uuid, text, int, text);
create or replace function public.add_to_order(p_vendor uuid, p_item text, p_qty int default 1, p_note text default null, p_customer text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare po uuid; c numeric; o public.vendor_offers; t public.catalog_titles; v public.vendors;
begin
  if not public.is_desk_member() then raise exception 'not-member'; end if;
  if coalesce(p_qty,0) not between 1 and 9999 then raise exception 'quantity 1 to 9999'; end if;
  select * into t from public.catalog_titles where item_key = p_item; if t.item_key is null then raise exception 'unknown title'; end if;
  select * into v from public.vendors where id = p_vendor; if v.id is null then raise exception 'unknown vendor'; end if;
  select id into po from public.purchase_orders where vendor_id = p_vendor and status = 'draft';
  if po is null then insert into public.purchase_orders (vendor_id) values (p_vendor) returning id into po; end if;
  select * into o from public.vendor_offers where vendor_id = p_vendor and item_key = p_item;
  c := case when o.vendor_id is null then null else public.offer_cost(o, t, v, p_qty) end;
  if c is null and t.list_price is not null and v.default_discount is not null then c := round(t.list_price * (1 - v.default_discount), 2); end if;
  insert into public.purchase_order_lines as l (po_id, item_key, qty, unit_cost, note, customer)
  values (po, p_item, p_qty, c, left(nullif(trim(p_note),''),200), left(nullif(trim(p_customer),''),80))
  on conflict (po_id, item_key) do update set qty = least(l.qty + excluded.qty, 9999),
    note = coalesce(nullif(concat_ws('; ', l.note, excluded.note), ''), l.note), unit_cost = coalesce(excluded.unit_cost, l.unit_cost),
    customer = coalesce(nullif(concat_ws('; ', l.customer, excluded.customer), ''), l.customer);
  update public.purchase_orders set updated_at = now() where id = po;
  return po;
end $$;
revoke all on function public.add_to_order(uuid, text, int, text, text) from public, anon;
grant execute on function public.add_to_order(uuid, text, int, text, text) to authenticated;

-- 14. Supplier replies: the mailbox function also files emails from vendors you are opening accounts with
--   (replies, auto-acknowledgements, bounces), so Vendor setup shows what is waiting on you.
create table if not exists public.vendor_mail (
  id          uuid primary key default gen_random_uuid(),
  source_id   text unique not null check (length(source_id) <= 120),
  vendor_id   uuid references public.vendors(id) on delete cascade,
  kind        text not null check (kind in ('reply','auto','bounce')),
  sender      text check (length(sender) <= 200),
  subject     text check (length(subject) <= 300),
  summary     text check (length(summary) <= 600),
  received_at timestamptz not null,
  done        boolean not null default false,  -- you've dealt with it
  created_at  timestamptz not null default now()
);
create index if not exists vendor_mail_vendor on public.vendor_mail (vendor_id, received_at desc);
alter table public.vendor_mail enable row level security;
revoke all on public.vendor_mail from anon, authenticated;
grant select, update (done) on public.vendor_mail to authenticated;
drop policy if exists "managers read vendor mail" on public.vendor_mail;
create policy "managers read vendor mail" on public.vendor_mail for select to authenticated using (public.role_rank(public.my_role()) >= 3);
drop policy if exists "managers mark vendor mail" on public.vendor_mail;
create policy "managers mark vendor mail" on public.vendor_mail for update to authenticated
  using (public.role_rank(public.my_role()) >= 3) with check (public.role_rank(public.my_role()) >= 3);

-- Mail domains to watch: every vendor not yet Active, from its emails and website.
create or replace view public.vendor_mail_watch with (security_invoker = false) as
  select v.id as vendor_id, v.name, v.status, d.domain
  from public.vendors v,
  lateral (select distinct lower(substring(x from '@([A-Za-z0-9.-]+)$')) as domain from unnest(array[v.email, v.apply_email, v.order_email]) x where x like '%@%'
           union select lower(regexp_replace(substring(v.website from '^https?://([^/]+)'), '^www\.', '')) where v.website is not null) d
  where v.status in ('To apply','Applying','Approved, not ordering yet') and d.domain is not null and d.domain <> '';
revoke all on public.vendor_mail_watch from public, anon, authenticated;
grant select on public.vendor_mail_watch to service_role;

-- Timer: every 30 minutes the mailbox function reads shipping emails and supplier replies (only when its Zoho secrets are set).
create or replace function public.mailbox_tick() returns void
language plpgsql security definer set search_path = public as $$
declare k text;
begin
  select cron_key into k from public.shopify_conn where id = 1;
  if k is null or public.fn_url('') is null then return; end if;
  perform net.http_post(
    url := public.fn_url('mailbox'),
    headers := jsonb_build_object('Content-Type','application/json','x-sync-key', k),
    body := '{"action":"tick"}'::jsonb, timeout_milliseconds := 120000);
end $$;
revoke all on function public.mailbox_tick() from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'mailbox';
    perform cron.schedule('mailbox', '7-59/30 * * * *', 'select public.mailbox_tick()');
  end if;
end $$;

-- 15. Price changes to Shopify (Shopify screen > Propose a change > Propose price; the owner sends them like cost changes).
--   The kinds of change are listed in shopify.sql and product-fix.sql.

-- 16. Restock what sold (Orders > Restock what sold). Pick dates and a word (manga, a publisher, a series, a
--   Shopify product type); every title that sold in those dates comes back with how many sold, how many are on
--   the shelf, how many are already on order, and a suggested quantity that brings the shelf back to what sold.
--   Each title goes to the best vendor: an Active account first, then the best stock, then the lowest cost;
--   the other vendors that carry it come along so a title can be moved. Nothing is sent from here: drafts are
--   built with restock_to_orders and finalized on the Orders screen.
create or replace function public.restock_sold(p_from date, p_to date default current_date, p_q text default null, p_cover numeric default 1)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare q text := nullif(trim(coalesce(p_q,'')), ''); d2 date := coalesce(p_to, current_date);
begin
  if public.role_rank(public.my_role()) < 3 then raise exception 'manager-only'; end if;
  if p_from is null or p_from > d2 or d2 - p_from > 400 then raise exception 'pick up to 400 days'; end if;
  return coalesce((
    with v as (
      select public.shopify_item_key(sv.barcode, sv.sku) as k, sv.* from public.shopify_variants sv
      where coalesce(sv.status,'ACTIVE') <> 'ARCHIVED'
    ), items as (
      select v.k, max(v.product_title) as title, max(trim(v.vendor)) as sv_vendor, max(v.product_type) as ptype, max(v.price) as price,
             coalesce(sum(v.available) filter (where coalesce(v.tracked, true)), 0)::int as avail, array_agg(v.variant_id) as variants
      from v left join public.catalog_titles c on c.item_key = v.k
      where v.k is not null
        and (q is null or concat_ws(' ', v.product_title, v.vendor, v.product_type, c.publisher, c.imprint, c.series, c.product_class, c.subjects) ilike '%' || q || '%')
      group by v.k
    ), sold as (
      select i.*,
        (select coalesce(sum(l.qty),0) from public.shopify_order_lines l
          where l.variant_id = any(i.variants) and l.day between p_from and d2 and not l.cancelled)::int as sold,
        (select coalesce(sum(pl.qty),0) from public.purchase_order_lines pl join public.purchase_orders po on po.id = pl.po_id
          where pl.item_key = i.k and po.status in ('draft','sent','confirmed'))::int as on_order
      from items i
    ), offers as (
      select o.item_key as k, vd.id as vid, vd.name as vname, vd.status as vstatus, o.availability, public.offer_cost(o, c, vd, 1) as cost,
             (vd.status <> 'Active')::int * 10 + case o.availability when 'in_stock' then 0 when 'low' then 1 when 'unknown' then 2
               when 'forthcoming' then 3 when 'backorder' then 4 else 5 end as ord
      from public.vendor_offers o join public.vendors vd on vd.id = o.vendor_id join public.catalog_titles c on c.item_key = o.item_key
      where o.item_key in (select k from sold where sold > 0) and vd.status <> 'Not using'
      union all -- the vendor the Shopify vendor name is linked to, when it has no offer row yet
      select s.k, vd.id, vd.name, vd.status, 'unknown', null, (vd.status <> 'Active')::int * 10 + 2
      from sold s join public.vendor_aliases a on lower(a.shopify_vendor) = lower(s.sv_vendor) join public.vendors vd on vd.id = a.vendor_id
      where s.sold > 0 and vd.status <> 'Not using' and not exists (select 1 from public.vendor_offers o where o.item_key = s.k and o.vendor_id = vd.id)
    ), picked as (
      select s.*, greatest(0, ceil(s.sold * greatest(coalesce(p_cover,1), 0))::int - greatest(s.avail,0) - s.on_order) as suggest,
        (select jsonb_build_object('vendor_id', x.vid, 'vendor', x.vname, 'status', x.vstatus, 'cost', x.cost, 'availability', x.availability)
           from offers x where x.k = s.k order by x.ord, x.cost nulls last limit 1) as pick,
        coalesce((select jsonb_agg(jsonb_build_object('vendor_id', x.vid, 'vendor', x.vname, 'status', x.vstatus, 'cost', x.cost, 'availability', x.availability)
           order by x.ord, x.cost nulls last) from offers x where x.k = s.k), '[]'::jsonb) as alts
      from sold s where s.sold > 0
    ), groups as (
      select jsonb_build_object(
        'vendor_id', min(pick->>'vendor_id'), 'vendor', coalesce(min(pick->>'vendor'), 'No vendor set up for these yet'),
        'status', min(pick->>'status'), 'orderable', coalesce(min(pick->>'status'),'') = 'Active',
        'items', jsonb_agg(jsonb_build_object('item_key', k, 'title', title, 'shopify_vendor', sv_vendor, 'type', ptype,
                   'sold', sold, 'available', avail, 'on_order', on_order, 'suggest', suggest, 'price', price,
                   'cost', pick->'cost', 'availability', pick->'availability', 'alts', alts)
                 order by suggest desc, sold desc, title)) as g
      from picked group by coalesce(pick->>'vendor_id', 'none'))
    select jsonb_agg(g order by (g->>'orderable')::boolean desc, (g->>'vendor_id') is null, g->>'vendor') from groups), '[]'::jsonb);
end $$;
revoke all on function public.restock_sold(date, date, text, numeric) from public, anon;
grant execute on function public.restock_sold(date, date, text, numeric) to authenticated;

-- Build draft orders from the restock list: [{vendor_id, item_key, qty}]. Adds to each vendor's open draft
-- (one draft per vendor), so you review, change and send them on the Orders screen as usual.
create or replace function public.restock_to_orders(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb; n int := 0; pos uuid[] := '{}'; po uuid;
begin
  if public.role_rank(public.my_role()) < 3 then raise exception 'manager-only'; end if;
  if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 2000 then raise exception 'send a list of up to 2000 lines'; end if;
  for r in select * from jsonb_array_elements(p) loop
    continue when coalesce((r->>'qty')::int, 0) < 1 or nullif(r->>'vendor_id','') is null;
    po := public.add_to_order((r->>'vendor_id')::uuid, r->>'item_key', (r->>'qty')::int, 'Restock', null);
    n := n + 1; if not po = any(pos) then pos := pos || po; end if;
  end loop;
  return jsonb_build_object('lines', n, 'orders', coalesce(array_length(pos,1),0));
end $$;
revoke all on function public.restock_to_orders(jsonb) from public, anon;
grant execute on function public.restock_to_orders(jsonb) to authenticated;

-- ======================================================================
-- product-fix.sql
-- ======================================================================
-- Product fixer for Downtown Stube: keeps Shopify product data clean, Faire items first.
-- Run after shopify.sql: Supabase > SQL Editor > New query > paste > Run. Running it again is safe.
-- Then deploy the Edge Function "product-fix" (supabase/functions/product-fix) with "Verify JWT" OFF, like shopify-sync.
--
-- How it fits together:
--   faire_order_lines   : lines from Faire order exports (Faire has no API for stores, so the owner or a manager uploads
--                         the CSV from Faire > Orders). Gives the real cost per item, units per case and suggested retail.
--   product_lookups     : ISBNs found by title and author (Google Books, Open Library) for books with no barcode.
--   product_fixes       : what the fixer found. Every hour it rereads every product and proposes fixes (barcode, cost per
--                         item, retail price, product type, stock tracking) or flags something for a person.
--   product_fix_rules   : per rule, whether the owner lets it fix things on its own. All off until the owner turns one on.
-- Nothing reaches Shopify until the owner approves a fix (or turned on its rule). Approving puts the change in
-- shopify_changes, and the shopify-sync function sends it, exactly like a cost change proposed by hand.

-- product tags come in with the hourly product export (Faire's app tags its products "Faire")
alter table public.shopify_variants add column if not exists tags text;

-- more kinds of change can go to Shopify; changes made by an automatic rule say which rule
alter table public.shopify_changes drop constraint if exists shopify_changes_kind_check;
alter table public.shopify_changes add constraint shopify_changes_kind_check check (kind in ('cost','vendor','stock','barcode','price','type','tracked'));
alter table public.shopify_changes add column if not exists auto_rule text;
alter table public.shopify_changes add column if not exists fix_id bigint;
drop policy if exists "managers propose changes" on public.shopify_changes;
create policy "managers propose changes" on public.shopify_changes for insert to authenticated
  with check (public.role_rank(public.my_role()) >= 3 and status = 'pending' and applied_at is null and auto_rule is null and fix_id is null
              and kind in ('cost','vendor','price','barcode'));
-- people in the app may only write these columns: they propose (kind, item, values, note) and drop (status).
-- auto_rule and fix_id are set only by the server, so nobody can make their own change look approved.
revoke insert, update on public.shopify_changes from authenticated;
grant insert (kind, variant_id, old_value, new_value, note) on public.shopify_changes to authenticated;
grant update (status) on public.shopify_changes to authenticated;

create table if not exists public.faire_order_lines (
  line_key    text primary key,          -- order + product + option + sku, so a second upload of the same file adds nothing
  order_no    text,
  day         date,
  brand       text,
  product     text not null,
  option      text,
  sku         text,
  barcode     text,
  units       numeric,                   -- items received (cases x case size)
  unit_cost   numeric,                   -- what one item cost
  line_total  numeric,
  msrp        numeric,                   -- the brand's suggested retail for one item
  file        text,
  imported_by text not null default lower(coalesce(auth.jwt() ->> 'email','')),
  imported_at timestamptz not null default now()
);
create index if not exists faire_order_lines_sku on public.faire_order_lines (lower(sku));

create table if not exists public.product_lookups (
  variant_id bigint primary key,
  tried_at   timestamptz not null default now(),
  query      text,
  found      jsonb not null default '[]'::jsonb,  -- [{isbn, title, authors, publisher, year, source, link}]
  note       text
);

create table if not exists public.product_fixes (
  id          bigint generated by default as identity primary key,
  variant_id  bigint not null,
  product_id  bigint,
  title       text,
  kind        text not null check (kind in ('barcode','cost','price','type','tracked','check')),
  rule        text not null,
  old_value   text,
  new_value   text,
  confidence  text not null check (confidence in ('high','medium','low')),
  reason      text,
  evidence    jsonb not null default '{}'::jsonb,
  status      text not null default 'open' check (status in ('open','approved','applied','failed','dismissed')),
  change_id   bigint,
  error       text,
  found_at    timestamptz not null default now(),
  seen_at     timestamptz not null default now(),
  decided_by  text,
  decided_at  timestamptz,
  unique nulls not distinct (variant_id, rule, new_value)
);
create index if not exists product_fixes_status on public.product_fixes (status, kind);

create table if not exists public.product_fix_rules (
  rule   text primary key,
  auto   boolean not null default false,
  set_by text,
  set_at timestamptz
);

alter table public.faire_order_lines enable row level security;
alter table public.product_lookups enable row level security;
alter table public.product_fixes enable row level security;
alter table public.product_fix_rules enable row level security;
revoke all on public.faire_order_lines, public.product_lookups, public.product_fixes, public.product_fix_rules from anon;
revoke insert, update, delete on public.faire_order_lines, public.product_lookups, public.product_fixes, public.product_fix_rules from authenticated;
grant select on public.faire_order_lines, public.product_lookups, public.product_fixes, public.product_fix_rules to authenticated;
-- costs live here, so manager and owner only (like shopify_costs)
drop policy if exists "managers read faire lines" on public.faire_order_lines;
create policy "managers read faire lines" on public.faire_order_lines for select to authenticated using (public.role_rank(public.my_role()) >= 3);
drop policy if exists "managers read lookups" on public.product_lookups;
create policy "managers read lookups" on public.product_lookups for select to authenticated using (public.role_rank(public.my_role()) >= 3);
drop policy if exists "managers read fixes" on public.product_fixes;
create policy "managers read fixes" on public.product_fixes for select to authenticated using (public.role_rank(public.my_role()) >= 3);
drop policy if exists "managers read fix rules" on public.product_fix_rules;
create policy "managers read fix rules" on public.product_fix_rules for select to authenticated using (public.role_rank(public.my_role()) >= 3);

-- Upload a Faire order export (rows already read and mapped in the app). Manager or owner.
create or replace function public.import_faire_rows(p_file text, p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb; added int := 0; seen int := 0; k text;
begin
  if public.role_rank(public.my_role()) < 3 then raise exception 'Managers and the owner only'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 5000 then raise exception 'Send up to 5000 rows at a time'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    if coalesce(trim(r->>'product'),'') = '' then continue; end if;
    seen := seen + 1;
    k := md5(concat_ws('|', lower(trim(r->>'order_no')), lower(trim(r->>'product')), lower(trim(r->>'option')), lower(trim(r->>'sku')), r->>'day'));
    insert into public.faire_order_lines (line_key, order_no, day, brand, product, option, sku, barcode, units, unit_cost, line_total, msrp, file)
    values (k, left(r->>'order_no',60), nullif(r->>'day','')::date, left(r->>'brand',200), left(r->>'product',300), left(r->>'option',200),
            left(r->>'sku',100), left(r->>'barcode',40), nullif(r->>'units','')::numeric, nullif(r->>'unit_cost','')::numeric,
            nullif(r->>'line_total','')::numeric, nullif(r->>'msrp','')::numeric, left(p_file,200))
    on conflict (line_key) do nothing;
    if found then added := added + 1; end if;
  end loop;
  return jsonb_build_object('rows', seen, 'added', added);
end $$;
revoke all on function public.import_faire_rows(text, jsonb) from public, anon;
grant execute on function public.import_faire_rows(text, jsonb) to authenticated;

-- Dismiss fixes (manager or owner). A dismissed fix does not come back unless the product changes again.
create or replace function public.dismiss_fixes(p_ids bigint[]) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if public.role_rank(public.my_role()) < 3 then raise exception 'Managers and the owner only'; end if;
  update public.product_fixes set status = 'dismissed', decided_by = lower(auth.jwt() ->> 'email'), decided_at = now()
   where id = any(p_ids) and status = 'open';
  get diagnostics n = row_count; return n;
end $$;
revoke all on function public.dismiss_fixes(bigint[]) from public, anon;
grant execute on function public.dismiss_fixes(bigint[]) to authenticated;

-- Approve fixes (owner only). p_picks: {"<fix id>": "<isbn>"} for a book where the owner picked the edition.
-- Puts each one in shopify_changes and returns their ids; the app then asks shopify-sync to send them.
create or replace function public.approve_fixes(p_ids bigint[], p_picks jsonb default '{}'::jsonb) returns bigint[]
language plpgsql security definer set search_path = public as $$
declare f public.product_fixes; v text; cid bigint; out bigint[] := '{}'; who text := lower(auth.jwt() ->> 'email');
begin
  if public.my_role() is distinct from 'owner' then raise exception 'Only the owner sends changes to Shopify'; end if;
  for f in select * from public.product_fixes where id = any(p_ids) and status in ('open','failed') and kind <> 'check' order by id limit 500 loop
    v := coalesce(f.new_value, p_picks ->> f.id::text);
    if v is null then continue; end if;
    if f.new_value is null and not exists (select 1 from jsonb_array_elements(f.evidence -> 'choices') c where c ->> 'isbn' = v) then continue; end if;
    insert into public.shopify_changes (kind, variant_id, old_value, new_value, note, fix_id, created_by)
      values (f.kind, f.variant_id, f.old_value, v, left(f.title, 200) || ' · ' || f.rule, f.id, who) returning id into cid;
    update public.product_fixes set status = 'approved', new_value = v, change_id = cid, decided_by = who, decided_at = now(), error = null where id = f.id;
    out := out || cid;
  end loop;
  return out;
end $$;
revoke all on function public.approve_fixes(bigint[], jsonb) from public, anon;
grant execute on function public.approve_fixes(bigint[], jsonb) to authenticated;

-- Undo an applied fix (owner): queues the old value back. The app sends it like any other change.
create or replace function public.undo_fix(p_id bigint) returns bigint
language plpgsql security definer set search_path = public as $$
declare f public.product_fixes; cid bigint;
begin
  if public.my_role() is distinct from 'owner' then raise exception 'Only the owner sends changes to Shopify'; end if;
  select * into f from public.product_fixes where id = p_id and status = 'applied';
  if f.id is null then raise exception 'Only an applied fix can be undone'; end if;
  if coalesce(f.old_value,'') = '' and f.kind in ('cost','price') then raise exception 'There was no earlier value to put back'; end if;
  insert into public.shopify_changes (kind, variant_id, old_value, new_value, note, created_by)
    values (f.kind, f.variant_id, f.new_value, coalesce(f.old_value,''), 'Undo: ' || left(f.title, 200), lower(auth.jwt() ->> 'email')) returning id into cid;
  update public.product_fixes set status = 'dismissed', error = 'Undone' where id = f.id;
  return cid;
end $$;
revoke all on function public.undo_fix(bigint) from public, anon;
grant execute on function public.undo_fix(bigint) to authenticated;

-- Turn a rule's automatic fixing on or off (owner). Automatic fixes skip low-confidence estimates and edition picks.
create or replace function public.set_fix_rule(p_rule text, p_auto boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.my_role() is distinct from 'owner' then raise exception 'Only the owner decides what fixes itself'; end if;
  if p_rule !~ '^[a-z0-9-]{2,40}$' or p_rule like 'check%' then raise exception 'Unknown rule'; end if;
  insert into public.product_fix_rules (rule, auto, set_by, set_at) values (p_rule, p_auto, lower(auth.jwt() ->> 'email'), now())
  on conflict (rule) do update set auto = excluded.auto, set_by = excluded.set_by, set_at = excluded.set_at;
end $$;
revoke all on function public.set_fix_rule(text, boolean) from public, anon;
grant execute on function public.set_fix_rule(text, boolean) to authenticated;

-- When shopify-sync sends a change that came from a fix, the fix shows the result.
create or replace function public.product_fix_follow() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.fix_id is not null and new.status is distinct from old.status then
    update public.product_fixes set status = case new.status when 'applied' then 'applied' when 'failed' then 'failed' when 'dropped' then 'open' else status end,
      error = new.error where id = new.fix_id;
  end if;
  return new;
end $$;
drop trigger if exists product_fix_follow on public.shopify_changes;
create trigger product_fix_follow after update of status on public.shopify_changes for each row execute function public.product_fix_follow();

-- Counts for the owner's Home card and the fixer screen (manager+).
create or replace function public.product_fix_summary() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.role_rank(public.my_role()) >= 3 then jsonb_build_object(
    'open', (select count(*) from public.product_fixes where status = 'open' and kind <> 'check'),
    'high', (select count(*) from public.product_fixes where status = 'open' and kind <> 'check' and confidence = 'high'),
    'checks', (select count(*) from public.product_fixes where status = 'open' and kind = 'check'),
    'applied_7', (select count(*) from public.product_fixes where status = 'applied' and decided_at > now() - interval '7 days'),
    'by_rule', (select coalesce(jsonb_object_agg(rule, n), '{}'::jsonb) from (select rule, count(*) n from public.product_fixes where status = 'open' group by rule) x),
    'faire_lines', (select count(*) from public.faire_order_lines),
    'faire_latest', (select max(day) from public.faire_order_lines),
    'last', (select jsonb_build_object('at', at, 'ok', ok, 'note', note) from public.shopify_sync_log where kind like 'fix%' order by id desc limit 1))
  else null end $$;
revoke all on function public.product_fix_summary() from public, anon;
grant execute on function public.product_fix_summary() to authenticated;

-- The hourly timer (20 past). Uses the same secret key as the Shopify timer.
create or replace function public.product_fix_tick() returns void
language plpgsql security definer set search_path = public as $$
declare k text; s text;
begin
  select cron_key, access_token into k, s from public.shopify_conn where id = 1;
  if s is null or public.fn_url('') is null then return; end if;
  perform net.http_post(
    url := public.fn_url('product-fix'),
    headers := jsonb_build_object('Content-Type','application/json','x-sync-key', k),
    body := '{"action":"tick"}'::jsonb, timeout_milliseconds := 120000);
end $$;
revoke all on function public.product_fix_tick() from public, anon, authenticated;
select cron.unschedule(jobid) from cron.job where jobname = 'product-fix';
select cron.schedule('product-fix', '20 * * * *', 'select public.product_fix_tick()');

-- ======================================================================
-- online-store.sql
-- ======================================================================
-- Curated online store for Downtown Stube (Supabase project "shop-steady").
-- Run after shopify.sql: Supabase > SQL Editor > New query > paste > Run. Running it again is safe.
--
-- What it does: every product in Shopify stays available to the register (POS), but the Online Store channel only
-- shows a product when it passes the owner's rules: active, stock tracked, enough on hand that the last copy stays
-- on the shelf, a price, a photo, an ISBN or barcode for books, and not a no-ship kind (food, candy, plants,
-- classes, gift cards, 18+). The shopify-sync function compares every product to the rules after each product
-- export and switches it on or off for the Online Store. Nothing changes until the owner turns the rules on; the
-- owner chooses between "Apply when I tap" and "Run on its own".
--
-- Two Shopify tags override the rules for a single product (they show in Shopify too):
--   online      : show it whenever at least 1 is available, even without a photo or ISBN.
--   not-online  : never show it online.
-- Undo on a change adds the matching tag, so the next run does not switch it back.
--
-- The Shopify connection needs the read_publications and write_publications permissions. Connect again once
-- (Shopify page > Reconnect) after deploying the new shopify-auth function.

alter table public.shopify_variants add column if not exists tags text not null default '';
alter table public.shopify_variants add column if not exists category text not null default '';
alter table public.shopify_variants add column if not exists has_photo boolean;
alter table public.shopify_variants add column if not exists online boolean;   -- null: not known yet
alter table public.shopify_conn add column if not exists online_pub_id text;

create table if not exists public.online_rules (
  id              int primary key default 1 check (id = 1),
  enabled         boolean not null default false,  -- false: the app only shows what it would do
  auto            boolean not null default false,  -- true: each run applies the changes by itself
  min_available   int not null default 2 check (min_available >= 1),
  need_photo      boolean not null default true,
  need_isbn       boolean not null default true,
  skip_types      text[] not null default '{Food & Beverage,Plant,Class,Herbal Ice Cream,Gift Card}',
  skip_categories text[] not null default '{Food,Services,Mature,Gift Cards}',
  skip_tags       text[] not null default '{Menu,Side Dish,Main Dish,Snack,Herbs,Herbal,Catering,Ice Cream,Forage,Classes,Classes - Hands On,18+}',
  skip_vendors    text[] not null default '{Cow Crack Wholesale,Global Bite Co,Grandpa Joe''s Candy Shop,Top Land Trading,Pacific Trading}',
  per_run         int not null default 300 check (per_run between 1 and 2000),
  updated_by      text,
  updated_at      timestamptz not null default now()
);
insert into public.online_rules (id) values (1) on conflict do nothing;

create table if not exists public.online_changes (
  id          bigint generated always as identity primary key,
  product_id  bigint not null,
  title       text,
  action      text not null check (action in ('show','hide')),
  reason      text,
  status      text not null check (status in ('applied','failed','undone')),
  error       text,
  by_whom     text,
  at          timestamptz not null default now()
);
create index if not exists online_changes_at on public.online_changes (at desc);

alter table public.online_rules enable row level security;
alter table public.online_changes enable row level security;
revoke all on public.online_rules, public.online_changes from anon;
revoke insert, update, delete on public.online_rules, public.online_changes from authenticated;
grant select on public.online_rules, public.online_changes to authenticated;
drop policy if exists "managers read online rules" on public.online_rules;
create policy "managers read online rules" on public.online_rules for select to authenticated using (public.role_rank(public.my_role()) >= 3);
drop policy if exists "managers read online changes" on public.online_changes;
create policy "managers read online changes" on public.online_changes for select to authenticated using (public.role_rank(public.my_role()) >= 3);

-- Is this text one of the comma-separated tags? (case-insensitive)
create or replace function public.has_tag(tags text, t text) returns boolean
language sql immutable as $$
  select exists (select 1 from unnest(string_to_array(coalesce(tags, ''), ',')) x where lower(trim(x)) = lower(trim(t))) $$;

-- One row per product: what the rules want, why, and what Shopify shows now.
-- Called by the shopify-sync function (service key) and, through online_review, by managers.
create or replace function public.online_plan_rows()
returns table (product_id bigint, title text, vendor text, available int, online boolean, want boolean, reason text)
language sql stable security definer set search_path = public as $$
  with r as (select * from public.online_rules where id = 1),
  p as (
    select v.product_id, max(v.product_title) as title, max(v.vendor) as vendor, max(v.product_type) as ptype,
           max(v.category) as category, max(v.tags) as tags, max(v.status) as status,
           bool_and(coalesce(v.tracked, false)) as tracked, sum(greatest(coalesce(v.available, 0), 0))::int as available,
           min(v.price) as price, bool_or(coalesce(v.has_photo, false)) as has_photo,
           bool_or(coalesce(nullif(trim(v.barcode), ''), '') <> '') as has_code, bool_or(v.online) as online
    from public.shopify_variants v where v.product_id is not null group by v.product_id),
  j as (
    select p.*, case
      when public.has_tag(p.tags, 'not-online') then 'Tagged not-online'
      when upper(p.status) <> 'ACTIVE' then 'Not active'
      when public.has_tag(p.tags, 'online') then case when p.available >= 1 then null else 'None available' end
      when p.ptype = any(r.skip_types) or p.vendor = any(r.skip_vendors)
        or exists (select 1 from unnest(r.skip_categories) c where p.category ilike c || '%')
        or exists (select 1 from unnest(r.skip_tags) t where public.has_tag(p.tags, t)) then 'Does not ship (food, plants, classes, 18+)'
      when not p.tracked then 'Stock not tracked'
      when p.available < r.min_available then 'Fewer than ' || r.min_available || ' available'
      when coalesce(p.price, 0) <= 0 then 'No price'
      when r.need_photo and not p.has_photo then 'No photo'
      when r.need_isbn and not p.has_code and (p.ptype ilike 'book%' or p.category ilike 'Media%') then 'Book with no ISBN'
      else null end as why
    from p cross join r)
  select j.product_id, j.title, j.vendor, j.available, j.online, j.why is null, coalesce(j.why, 'Passes every rule') from j $$;
revoke all on function public.online_plan_rows() from public, anon, authenticated;
grant execute on function public.online_plan_rows() to service_role;

-- Summary for the app (manager+): counts, the reasons, and samples of what would change.
create or replace function public.online_review() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare out jsonb;
begin
  if public.role_rank(public.my_role()) < 3 then return null; end if;
  with x as (select * from public.online_plan_rows())
  select jsonb_build_object(
    'rules', (select to_jsonb(r) from public.online_rules r where id = 1),
    'connected_channel', (select online_pub_id is not null from public.shopify_conn where id = 1),
    'known', (select count(*) from x where online is not null),
    'products', (select count(*) from x),
    'want', (select count(*) from x where want),
    'online', (select count(*) from x where online),
    'to_show', (select count(*) from x where want and online is false),
    'to_hide', (select count(*) from x where not want and online is true),
    'reasons', (select coalesce(jsonb_object_agg(reason, n), '{}') from (select reason, count(*) n from x where not want and online is true group by reason) q),
    'show_sample', (select coalesce(jsonb_agg(s), '[]') from (select product_id, title, vendor, available from x where want and online is false order by title limit 40) s),
    'hide_sample', (select coalesce(jsonb_agg(s), '[]') from (select product_id, title, vendor, available, reason from x where not want and online is true order by reason, title limit 40) s)
  ) into out;
  return out;
end $$;
revoke all on function public.online_review() from public, anon;
grant execute on function public.online_review() to authenticated;

-- Owner saves the rules.
create or replace function public.online_save_rules(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.my_role() is distinct from 'owner' then raise exception 'owner-only'; end if;
  update public.online_rules set
    enabled = coalesce((p->>'enabled')::boolean, enabled),
    auto = coalesce((p->>'auto')::boolean, auto),
    min_available = greatest(1, coalesce((p->>'min_available')::int, min_available)),
    need_photo = coalesce((p->>'need_photo')::boolean, need_photo),
    need_isbn = coalesce((p->>'need_isbn')::boolean, need_isbn),
    skip_types = coalesce((select array_agg(trim(x)) from jsonb_array_elements_text(p->'skip_types') x where trim(x) <> ''), case when p ? 'skip_types' then '{}' else skip_types end),
    skip_categories = coalesce((select array_agg(trim(x)) from jsonb_array_elements_text(p->'skip_categories') x where trim(x) <> ''), case when p ? 'skip_categories' then '{}' else skip_categories end),
    skip_tags = coalesce((select array_agg(trim(x)) from jsonb_array_elements_text(p->'skip_tags') x where trim(x) <> ''), case when p ? 'skip_tags' then '{}' else skip_tags end),
    skip_vendors = coalesce((select array_agg(trim(x)) from jsonb_array_elements_text(p->'skip_vendors') x where trim(x) <> ''), case when p ? 'skip_vendors' then '{}' else skip_vendors end),
    updated_by = lower(coalesce(auth.jwt() ->> 'email', '')), updated_at = now()
  where id = 1;
end $$;
revoke all on function public.online_save_rules(jsonb) from public, anon;
grant execute on function public.online_save_rules(jsonb) to authenticated;

-- The same rule on the table itself. Timers and the server are not affected.
create or replace function public.online_rules_owner_only() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(auth.jwt() ->> 'role', '') in ('anon', 'authenticated') and public.my_role() is distinct from 'owner' then
    raise exception 'owner-only'; end if;
  return new;
end $$;
revoke all on function public.online_rules_owner_only() from public, anon, authenticated;
drop trigger if exists online_rules_owner_only on public.online_rules;
create trigger online_rules_owner_only before insert or update on public.online_rules
  for each row execute function public.online_rules_owner_only();

-- ======================================================================
-- records.sql
-- ======================================================================
-- Business records for Downtown Stube (Supabase project "shop-steady"). OWNER ONLY.
-- Run after setup.sql: Supabase > SQL Editor > New query > paste > Run. Running it again is safe.
-- It does not change save_doc or any shared area, so it can run before or after the other SQL files.
--
--   owner_records : the store's papers sorted by the "Import records" screen: leases, loans, insurance, licenses,
--                   tax forms, bank statements, contracts, building papers and anything else for the owner.
--                   Key facts and dates only (payment, rate, renews on, ends on). The files themselves stay where
--                   they are (the owner's computer or drive); the app keeps the file name and folder so they can be found.
--   records_ai    : the paid "AI onboarding" allowance: how many files the AI may still read and sort.
--                   The owner cannot raise it from the app; it is set here (or later by the payment webhook).
-- Only the owner can read or change either. Store managers and staff never receive them.
-- Receipts, vendors and HR paperwork go to the screens that already hold those (Expenses, Vendors, HR files).
-- Medical papers are never stored or sent anywhere: the import screen keeps them out.

create or replace function public.is_owner() returns boolean language sql stable security definer set search_path = public as $$
  select public.is_desk_member() and public.my_role() = 'owner' $$;
revoke all on function public.is_owner() from public, anon;
grant execute on function public.is_owner() to authenticated;

create table if not exists public.owner_records (
  id          uuid primary key default gen_random_uuid(),
  site        text,
  kind        text not null check (kind in ('lease','loan','insurance','license','tax','bank','contract','property','hr','other')),
  title       text not null check (length(title) between 1 and 200),
  party       text,                 -- landlord, lender, insurer, agency, bank, other side of the contract
  doc_date    date,
  amount      numeric(14,2),        -- the main money figure: monthly rent or payment, premium, balance, tax due
  renews_on   date,                 -- renewal or due date to be reminded of
  ends_on     date,                 -- lease end, loan payoff, policy end, license expiry
  facts       jsonb not null default '{}'::jsonb, -- rate, term, policy type, account last 4 only, notes
  file_name   text,
  file_path   text,                 -- where the original is, e.g. "Business/2025/Insurance/policy.pdf"
  file_key    text,                 -- name + size + date, so the same file is not imported twice
  sorted_by   text not null default 'owner' check (sorted_by in ('owner','rules','ai')),
  created_at  timestamptz not null default now(),
  created_by  text not null default lower(coalesce(auth.jwt() ->> 'email',''))
);
create index if not exists owner_records_kind on public.owner_records (kind);
-- A full unique index (not partial): the app saves with upsert onConflict file_key, and Postgres ON CONFLICT never
-- matches a partial index. Several rows may still have no file_key, because NULLs never clash.
drop index if exists public.owner_records_file_key;
create unique index owner_records_file_key on public.owner_records (file_key);

create table if not exists public.records_ai (
  id          int primary key default 1 check (id = 1),  -- one row per store database
  files_left  int not null default 0 check (files_left >= 0),
  files_used  int not null default 0,
  note        text,
  updated_at  timestamptz not null default now()
);
insert into public.records_ai (id) values (1) on conflict (id) do nothing;

alter table public.owner_records enable row level security;
alter table public.records_ai enable row level security;
revoke all on public.owner_records, public.records_ai from anon;
revoke insert, update, delete on public.records_ai from authenticated;
grant select, insert, update, delete on public.owner_records to authenticated;
grant select on public.records_ai to authenticated;

drop policy if exists "owner records" on public.owner_records;
create policy "owner records" on public.owner_records for all to authenticated using (public.is_owner()) with check (public.is_owner());
drop policy if exists "owner reads ai allowance" on public.records_ai;
create policy "owner reads ai allowance" on public.records_ai for select to authenticated using (public.is_owner());

-- Called by the records-import function after the AI has read one file. Takes one file from the allowance.
create or replace function public.records_ai_take() returns int
language plpgsql security definer set search_path = public as $$
declare left_now int;
begin
  if not public.is_owner() then raise exception 'owner-only'; end if;
  update public.records_ai set files_left = files_left - 1, files_used = files_used + 1, updated_at = now()
    where id = 1 and files_left > 0 returning files_left into left_now;
  return coalesce(left_now, -1); -- -1: nothing left
end $$;
revoke all on function public.records_ai_take() from public, anon;
grant execute on function public.records_ai_take() to authenticated;

-- To switch on AI onboarding for this store (for example after it is paid for), run one line, changing 1000:
--   update public.records_ai set files_left = files_left + 1000, note = 'AI onboarding' where id = 1;

select public.is_owner() as you_are_owner, (select files_left from public.records_ai where id = 1) as ai_files_left;

-- ======================================================================
-- hr.sql
-- ======================================================================
-- HR files and decision planners for Downtown Stube (Supabase project "shop-steady").
-- Run after staff-safety.sql: Supabase > SQL Editor > New query > paste > Run. Running it again is safe.
-- If private-areas.sql or staff-safety.sql is run again later, run this file again after them (all define save_doc).
-- payroll.sql and opportunities.sql also define these, so run them again after this file if this file is run again.
--
--   hr        : each person's file: start date, paperwork checklist, reviews, coaching and write-ups.
--               Store manager and owner only.
--   decisions : decision planners (hire someone, add a category, change hours...). Store manager and owner only.
--   Medical papers are kept out of the app on purpose (a separate locked folder).
-- The app only shares these areas once this file has run (it asks the database first), so nothing private is
-- ever saved where staff could read it.

create or replace function public.private_doc(k text) returns boolean language sql immutable as $$
  select k in ('pay','trips','writeoffs','costs','safe','staffnotes','hr','decisions','payroll','opps','handmoney','exp','cashflow','custmem','compare','checkup','stays','household','bizplan','building','loanready') $$;
grant execute on function public.private_doc(text) to authenticated;

drop policy if exists "members read app data" on public.app_docs;
create policy "members read app data" on public.app_docs for select to authenticated
  using (public.is_desk_member()
         and (not public.private_doc(key) or public.role_rank(public.my_role()) >= 3));

create or replace function public.save_doc(p_key text, p_data jsonb, p_base bigint) returns bigint
language plpgsql security definer set search_path = public as $$
declare v bigint; who text := lower(coalesce(auth.jwt() ->> 'email',''));
begin
  if not public.is_desk_member() then raise exception 'not-member'; end if;
  if p_key in ('setup','mods') and public.my_role() is distinct from 'owner' then raise exception 'owner-only'; end if;
  if public.private_doc(p_key) and public.role_rank(public.my_role()) < 3 then raise exception 'manager-only'; end if;
  if p_key = 'shifts' then p_data := public.strip_pins(p_data); end if;          -- PINs live in desk_pins only
  if p_key = 'notes' then p_data := public.notes_split(p_data, false); end if;    -- employee notes live in staffnotes
  if p_key = 'voice' then who := 'team'; end if;                                  -- anonymous posts stay anonymous
  select version into v from public.app_docs where key = p_key for update;
  if v is null then
    insert into public.app_docs (key, data, version, updated_by) values (p_key, p_data, 1, who); return 1;
  end if;
  if v <> coalesce(p_base, 0) then return -v; end if; -- someone saved first: the app merges and tries again
  update public.app_docs set data = p_data, version = v + 1, updated_at = now(), updated_by = who where key = p_key;
  return v + 1;
end $$;
revoke all on function public.save_doc(text,jsonb,bigint) from public, anon;
grant execute on function public.save_doc(text,jsonb,bigint) to authenticated;

select public.private_doc('hr') as hr_private, public.private_doc('decisions') as decisions_private;

-- ======================================================================
-- payroll.sql
-- ======================================================================
-- Payroll for Downtown Stube (Supabase project "shop-steady").
-- Run after hr.sql (or morning-run.sql): Supabase > SQL Editor > New query > paste > Run. Running it again is safe.
-- If private-areas.sql, staff-safety.sql or hr.sql is run again later, run this file again after them (all define save_doc).
--
--   payroll : pay runs, what each run cost, payroll setup and the new-hire paperwork checklist.
--             OWNER ONLY: store managers can't read or save it (they still see hours and rates on Timesheets).
-- The app only shares this area once this file has run (it asks the database first); until then it stays on the
-- owner's device.

create or replace function public.private_doc(k text) returns boolean language sql immutable as $$
  select k in ('pay','trips','writeoffs','costs','safe','staffnotes','hr','decisions','payroll','opps','handmoney','exp','cashflow','custmem','compare','checkup','stays','household','bizplan','building','loanready') $$;
grant execute on function public.private_doc(text) to authenticated;

create or replace function public.owner_doc(k text) returns boolean language sql immutable as $$
  select k in ('payroll','duties','household','bizplan','building','loanready') $$;
grant execute on function public.owner_doc(text) to authenticated;

drop policy if exists "members read app data" on public.app_docs;
create policy "members read app data" on public.app_docs for select to authenticated
  using (public.is_desk_member()
         and (not public.private_doc(key) or public.role_rank(public.my_role()) >= 3)
         and (not public.owner_doc(key) or public.my_role() = 'owner'));

create or replace function public.save_doc(p_key text, p_data jsonb, p_base bigint) returns bigint
language plpgsql security definer set search_path = public as $$
declare v bigint; who text := lower(coalesce(auth.jwt() ->> 'email',''));
begin
  if not public.is_desk_member() then raise exception 'not-member'; end if;
  if (p_key in ('setup','mods') or public.owner_doc(p_key)) and public.my_role() is distinct from 'owner' then raise exception 'owner-only'; end if;
  if public.private_doc(p_key) and public.role_rank(public.my_role()) < 3 then raise exception 'manager-only'; end if;
  if p_key = 'shifts' then p_data := public.strip_pins(p_data); end if;          -- PINs live in desk_pins only
  if p_key = 'notes' then p_data := public.notes_split(p_data, false); end if;    -- employee notes live in staffnotes
  if p_key = 'voice' then who := 'team'; end if;                                  -- anonymous posts stay anonymous
  select version into v from public.app_docs where key = p_key for update;
  if v is null then
    insert into public.app_docs (key, data, version, updated_by) values (p_key, p_data, 1, who); return 1;
  end if;
  if v <> coalesce(p_base, 0) then return -v; end if; -- someone saved first: the app merges and tries again
  update public.app_docs set data = p_data, version = v + 1, updated_at = now(), updated_by = who where key = p_key;
  return v + 1;
end $$;
revoke all on function public.save_doc(text,jsonb,bigint) from public, anon;
grant execute on function public.save_doc(text,jsonb,bigint) to authenticated;

select public.owner_doc('payroll') as payroll_owner_only;

-- ======================================================================
-- opportunities.sql
-- ======================================================================
-- Opportunities (grants, loans, tax credits, rebates) for Downtown Stube (Supabase project "shop-steady").
-- Run after hr.sql: Supabase > SQL Editor > New query > paste > Run. Running it again is safe.
-- If private-areas.sql or hr.sql is run again later, run this file again after them (they define private_doc).
--
--   opps : the store's answers (location, downtown, owns building...), which programs it is tracking, reminders,
--          notes and its own added programs. Store manager and owner only, because it shows loans and plans.
-- The app keeps 'opps' on the device until this has run (it asks private_doc('opps') first).

create or replace function public.private_doc(k text) returns boolean language sql immutable as $$
  select k in ('pay','trips','writeoffs','costs','safe','staffnotes','hr','decisions','payroll','opps','handmoney','exp','cashflow','custmem','compare','checkup','stays','household','bizplan','building','loanready') $$;
grant execute on function public.private_doc(text) to authenticated;

select public.private_doc('opps') as opps_private, public.private_doc('decisions') as decisions_private;

-- ======================================================================
-- jot.sql
-- ======================================================================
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

-- ======================================================================
-- rewards.sql
-- ======================================================================
-- Store rewards ("Fig Rewards" for The Blessed Fig Tree) for Downtown Stube (Supabase project "shop-steady").
-- Run after sync.sql and shopify.sql: Supabase > SQL Editor > New query > paste > Run. Running it again is safe.
--
-- What customers get (app/rewards.html, added to their phone's home screen):
--   a member card, points from every purchase, a points bar to the next reward, tiers for regulars, store deals,
--   one-time discount codes for rewards, and "hold a book for me" requests.
-- How it stays automatic:
--   - Earning: staff add the customer to the sale in Shopify POS (by email or phone), as they do today. A phone counts
--     once it was checked at the counter (rewards_confirm_phone) or Shopify has it for that email. The
--     shopify-sync function (every 15 minutes) matches the order to the member and writes one ledger row per order.
--     If the order is refunded or cancelled later, the same row is updated, so points follow the real sale.
--   - Redeeming: the customer taps a reward; the rewards function takes the points and creates a single-use Shopify
--     discount code. Staff type or scan it into POS > Discount. Unused codes expire and the points come back.
--
-- Tables (customers never read tables directly; they use the rewards_* functions below, which only return their own rows):
--   rewards_program : the store's settings (one row): points per dollar, welcome points, tiers, reward ladder, deals.
--   rewards_members : one row per customer who joined (linked to their sign-in), with how to find them in Shopify.
--   rewards_ledger  : every points change: orders, welcome, birthday, rewards taken, staff fixes (with a reason).
--   rewards_codes   : the discount codes made for rewards, and whether they were used.
--   rewards_holds   : "hold a book for me" requests from customers, for staff to turn into special orders.
-- Customers are NOT on desk_members, so they can never see staff data (every staff table checks is_desk_member()).

create table if not exists public.rewards_program (
  id                int primary key default 1 check (id = 1),
  name              text not null default 'Fig Rewards',
  store_name        text not null default 'The Blessed Fig Tree',
  on_air            boolean not null default true,
  points_per_dollar numeric not null default 1 check (points_per_dollar >= 0 and points_per_dollar <= 100),
  welcome_points    int not null default 50 check (welcome_points between 0 and 10000),
  birthday_points   int not null default 100 check (birthday_points between 0 and 10000),
  code_days         int not null default 60 check (code_days between 1 and 365),
  -- tiers by points earned this calendar year; mult = points multiplier for that tier
  tiers   jsonb not null default '[{"name":"Reader","min":0,"mult":1},{"name":"Regular","min":300,"mult":1.25},{"name":"Patron","min":800,"mult":1.5}]'::jsonb,
  -- the ladder: kind "amount" = dollars off, "percent" = percent off one order
  rewards jsonb not null default '[{"id":"r5","points":100,"title":"$5 off","kind":"amount","value":5},{"id":"r12","points":200,"title":"$12 off","kind":"amount","value":12},{"id":"r20p","points":350,"title":"20% off one order","kind":"percent","value":20}]'::jsonb,
  -- deals feed: [{id,title,body,until}] shown on the customer's home screen
  deals   jsonb not null default '[{"id":"d1","title":"Double points on used books","body":"All month, used books earn twice the points.","until":null}]'::jsonb,
  how_to  text not null default 'Give your email or phone at the counter so your points land here.',
  updated_at timestamptz not null default now(),
  check (pg_column_size(tiers) + pg_column_size(rewards) + pg_column_size(deals) < 60000)
);
insert into public.rewards_program (id) values (1) on conflict do nothing;
alter table public.rewards_program add column if not exists store_name text not null default 'The Blessed Fig Tree';

create table if not exists public.rewards_members (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  email       text not null unique check (email = lower(email)),
  name        text check (char_length(name) <= 80),
  phone       text check (char_length(phone) <= 20),      -- digits only, last 10 used for matching
  birthday    text check (birthday ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'), -- MM-DD, no year
  member_no   text not null unique default lpad((floor(random()*1e8))::bigint::text, 8, '0'),
  shopify_customer_id bigint,
  email_ok    boolean not null default false,               -- may the store email them deals
  joined_at   timestamptz not null default now(),
  birthday_year int                                          -- the last year birthday points were given
);
create index if not exists rewards_members_phone on public.rewards_members (right(phone, 10));
create index if not exists rewards_members_shopify on public.rewards_members (shopify_customer_id);

create table if not exists public.rewards_ledger (
  id        bigint generated always as identity primary key,
  user_id   uuid not null references public.rewards_members(user_id) on delete cascade,
  kind      text not null check (kind in ('order','welcome','birthday','redeem','return','adjust')),
  points    int not null,
  order_id  bigint,          -- Shopify order (kind order)
  order_name text,
  amount    numeric,         -- the order's net before tax (kind order)
  code_id   bigint,          -- rewards_codes row (kind redeem / return)
  note      text check (char_length(note) <= 200),
  by_email  text,            -- staff member who made a fix (kind adjust)
  at        timestamptz not null default now()
);
create unique index if not exists rewards_ledger_order on public.rewards_ledger (user_id, order_id) where kind = 'order';
create unique index if not exists rewards_ledger_once on public.rewards_ledger (user_id) where kind = 'welcome';
create index if not exists rewards_ledger_user on public.rewards_ledger (user_id, at desc);

-- phone_ok: is this really their number? A number a customer types themselves earns nothing until staff check it at the
-- counter (rewards_confirm_phone) or Shopify's own customer list has it next to their email. Otherwise anyone could type a
-- neighbor's number and collect that person's points (Dec 24 2026).
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'rewards_members' and column_name = 'phone_ok') then
    alter table public.rewards_members add column phone_ok boolean not null default false;
    alter table public.rewards_members add column phone_ok_by text;
    alter table public.rewards_members add column phone_ok_at timestamptz;
    -- once, for people already in: a number that already earned points or is tied to a Shopify customer keeps working
    update public.rewards_members m set phone_ok = true, phone_ok_by = 'before Dec 24', phone_ok_at = now()
     where coalesce(m.phone, '') <> '' and (m.shopify_customer_id is not null or exists (select 1 from public.rewards_ledger l where l.user_id = m.user_id and l.kind = 'order'));
  end if;
end $$;

create table if not exists public.rewards_codes (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.rewards_members(user_id) on delete cascade,
  reward_id   text not null,
  title       text not null,
  points      int not null,
  code        text not null unique,
  shopify_id  text,
  status      text not null default 'making' check (status in ('making','active','used','expired','failed')),
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  used_order  text
);
create index if not exists rewards_codes_user on public.rewards_codes (user_id, created_at desc);

create table if not exists public.rewards_holds (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.rewards_members(user_id) on delete cascade,
  title      text not null check (char_length(title) between 2 and 200),
  note       text check (char_length(note) <= 500),
  status     text not null default 'new' check (status in ('new','ordered','ready','picked up','cannot get')),
  staff_note text check (char_length(staff_note) <= 300),
  at         timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists rewards_holds_user on public.rewards_holds (user_id, at desc);

alter table public.rewards_program enable row level security;
alter table public.rewards_members enable row level security;
alter table public.rewards_ledger  enable row level security;
alter table public.rewards_codes   enable row level security;
alter table public.rewards_holds   enable row level security;
revoke all on public.rewards_program, public.rewards_members, public.rewards_ledger, public.rewards_codes, public.rewards_holds from anon, authenticated;
-- Staff read access (lead and up see members and holds; changes go through the functions below)
grant select on public.rewards_program, public.rewards_members, public.rewards_ledger, public.rewards_codes, public.rewards_holds to authenticated;
drop policy if exists "staff read program" on public.rewards_program;
create policy "staff read program" on public.rewards_program for select to authenticated using (public.is_desk_member());
drop policy if exists "leads read members" on public.rewards_members;
create policy "leads read members" on public.rewards_members for select to authenticated using (public.role_rank(public.my_role()) >= 2);
drop policy if exists "leads read ledger" on public.rewards_ledger;
create policy "leads read ledger" on public.rewards_ledger for select to authenticated using (public.role_rank(public.my_role()) >= 2);
drop policy if exists "leads read codes" on public.rewards_codes;
create policy "leads read codes" on public.rewards_codes for select to authenticated using (public.role_rank(public.my_role()) >= 2);
drop policy if exists "leads read holds" on public.rewards_holds;
create policy "leads read holds" on public.rewards_holds for select to authenticated using (public.role_rank(public.my_role()) >= 2);

-- ---------- shared math ----------
create or replace function public.rewards_balance(p_user uuid) returns int language sql stable security definer set search_path = public as $$
  select coalesce(sum(points), 0)::int from public.rewards_ledger where user_id = p_user $$;
-- points earned (not spent) this calendar year, for tiers
create or replace function public.rewards_year_points(p_user uuid) returns int language sql stable security definer set search_path = public as $$
  select coalesce(sum(points), 0)::int from public.rewards_ledger
  where user_id = p_user and kind in ('order','welcome','birthday','adjust') and points > 0
    and at >= date_trunc('year', now() at time zone 'America/Chicago') $$;
create or replace function public.rewards_tier(p_user uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select t from public.rewards_program p, jsonb_array_elements(p.tiers) t
                   where (t->>'min')::int <= public.rewards_year_points(p_user)
                   order by (t->>'min')::int desc limit 1), '{"name":"Member","min":0,"mult":1}'::jsonb) $$;
revoke all on function public.rewards_balance(uuid), public.rewards_year_points(uuid), public.rewards_tier(uuid) from public, anon, authenticated;

-- ---------- customer side (each customer sees only their own rows) ----------
create or replace function public.rewards_me() returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); m public.rewards_members; p public.rewards_program; today text; y int;
begin
  select * into p from public.rewards_program where id = 1;
  if uid is null then return jsonb_build_object('member', null); end if;
  select * into m from public.rewards_members where user_id = uid;
  if m.user_id is null then return jsonb_build_object('member', null, 'program', jsonb_build_object('name', p.name, 'on_air', p.on_air)); end if;
  -- birthday points, once a year, on or after the birthday
  today := to_char(now() at time zone 'America/Chicago', 'MM-DD'); y := extract(year from now() at time zone 'America/Chicago');
  if p.on_air and m.birthday is not null and p.birthday_points > 0 and m.birthday <= today and coalesce(m.birthday_year, 0) < y
     and m.joined_at < now() - interval '30 days' then
    -- mark the year first: of several requests at the same moment only one gets to, so the points come once
    update public.rewards_members set birthday_year = y where user_id = uid and coalesce(birthday_year, 0) < y;
    if found then insert into public.rewards_ledger (user_id, kind, points, note) values (uid, 'birthday', p.birthday_points, 'Happy birthday!'); end if;
  end if;
  -- codes past their date: expire them and give the points back
  perform public.rewards_expire_codes(uid);
  return jsonb_build_object(
    'member', jsonb_build_object('name', m.name, 'email', m.email, 'phone', m.phone, 'phone_ok', m.phone_ok, 'birthday', m.birthday, 'member_no', m.member_no,
                                 'email_ok', m.email_ok, 'joined_at', m.joined_at),
    'balance', public.rewards_balance(uid),
    'year_points', public.rewards_year_points(uid),
    'tier', public.rewards_tier(uid),
    'program', jsonb_build_object('name', p.name, 'store_name', p.store_name, 'welcome_points', p.welcome_points, 'birthday_points', p.birthday_points, 'on_air', p.on_air, 'points_per_dollar', p.points_per_dollar, 'tiers', p.tiers,
                                  'rewards', p.rewards, 'deals', p.deals, 'how_to', p.how_to, 'code_days', p.code_days),
    'codes', coalesce((select jsonb_agg(to_jsonb(c) - 'user_id' - 'shopify_id' order by c.created_at desc) from public.rewards_codes c
                       where c.user_id = uid and c.status in ('active','used') and c.created_at > now() - interval '120 days'), '[]'::jsonb),
    'history', coalesce((select jsonb_agg(jsonb_build_object('kind', l.kind, 'points', l.points, 'order_name', l.order_name, 'amount', l.amount, 'note', l.note, 'at', l.at) order by l.at desc)
                         from (select * from public.rewards_ledger where user_id = uid order by at desc limit 40) l), '[]'::jsonb),
    'holds', coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'title', h.title, 'note', h.note, 'status', h.status, 'staff_note', h.staff_note, 'at', h.at) order by h.at desc)
                       from (select * from public.rewards_holds where user_id = uid order by at desc limit 20) h), '[]'::jsonb));
end $$;

create or replace function public.rewards_expire_codes(p_user uuid) returns void language plpgsql security definer set search_path = public as $$
declare c record;
begin
  for c in update public.rewards_codes set status = 'expired' where user_id = p_user and status = 'active' and expires_at < now() returning * loop
    insert into public.rewards_ledger (user_id, kind, points, code_id, note) values (c.user_id, 'return', c.points, c.id, c.title || ' code expired, points returned');
  end loop;
end $$;
revoke all on function public.rewards_expire_codes(uuid) from public, anon, authenticated;

create or replace function public.rewards_update_me(p_name text, p_phone text, p_birthday text, p_email_ok boolean) returns void
language plpgsql security definer set search_path = public as $$
declare digits text := right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10);
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if digits <> '' and length(digits) < 10 then raise exception 'Use a 10-digit phone number'; end if;
  -- a number that is on another card too is simply not confirmed; saying so here would tell a stranger who is a member
  update public.rewards_members set name = nullif(trim(coalesce(p_name, '')), ''), phone = nullif(digits, ''),
    phone_ok = phone_ok and coalesce(right(phone, 10), '') = digits and digits <> '', -- a new number has to be checked again
    birthday = case when birthday is null then nullif(p_birthday, '') else birthday end, -- birthday can be set once
    email_ok = coalesce(p_email_ok, false)
  where user_id = auth.uid();
  perform public.rewards_claim_pending(auth.uid());
end $$;

-- Shopify's own customer list says this number belongs to this email, and to nobody else there: then it is theirs.
create or replace function public.rewards_phone_match(p_user uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if to_regclass('public.shopify_customers') is null then return; end if; -- customers.sql has not run yet
  update public.rewards_members m set phone_ok = true, phone_ok_by = 'shopify', phone_ok_at = now()
   where m.user_id = p_user and not m.phone_ok and length(right(m.phone, 10)) = 10
     and exists (select 1 from public.shopify_customers c where lower(c.email) = m.email and right(regexp_replace(coalesce(c.phone, ''), '\D', '', 'g'), 10) = right(m.phone, 10))
     and not exists (select 1 from public.shopify_customers c where lower(coalesce(c.email, '')) <> m.email and right(regexp_replace(coalesce(c.phone, ''), '\D', '', 'g'), 10) = right(m.phone, 10))
     and not exists (select 1 from public.rewards_members x where x.user_id <> m.user_id and x.phone_ok and right(x.phone, 10) = right(m.phone, 10));
end $$;
revoke all on function public.rewards_phone_match(uuid) from public, anon, authenticated;

create or replace function public.rewards_request_hold(p_title text, p_note text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.rewards_members where user_id = auth.uid()) then raise exception 'Join first'; end if;
  if (select count(*) from public.rewards_holds where user_id = auth.uid() and status in ('new','ordered')) >= 10 then
    raise exception 'You have 10 requests open. Ask at the counter for more.'; end if;
  insert into public.rewards_holds (user_id, title, note) values (auth.uid(), trim(p_title), nullif(trim(coalesce(p_note, '')), ''));
end $$;

revoke all on function public.rewards_me(), public.rewards_update_me(text,text,text,boolean), public.rewards_request_hold(text,text) from public, anon;
grant execute on function public.rewards_me(), public.rewards_update_me(text,text,text,boolean), public.rewards_request_hold(text,text) to authenticated;

-- what anyone sees before joining: the program, the ladder and the deals (no customer data)
create or replace function public.rewards_public() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('name', name, 'store_name', store_name, 'on_air', on_air, 'points_per_dollar', points_per_dollar,
    'welcome_points', welcome_points, 'birthday_points', birthday_points, 'tiers', tiers, 'rewards', rewards, 'deals', deals, 'how_to', how_to)
  from public.rewards_program where id = 1 $$;
revoke all on function public.rewards_public() from public;
grant execute on function public.rewards_public() to anon, authenticated;

-- ---------- staff side ----------
-- Anyone on the team, at the counter: the customer shows their card and says their number (or their phone rings when you call
-- it). Type the card number and the phone number: from then on sales with that phone land on that card, and any from the
-- last days that were waiting are added. Not for your own card, unless you are the owner. Returns the name on the card.
create or replace function public.rewards_confirm_phone(p_member_no text, p_phone text) returns text
language plpgsql security definer set search_path = public as $$
declare m public.rewards_members; digits text := right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10); me text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if not public.is_desk_member() then raise exception 'not-member'; end if;
  if length(digits) < 10 then raise exception 'Type the 10-digit phone number'; end if;
  select * into m from public.rewards_members where member_no = regexp_replace(coalesce(p_member_no, ''), '\D', '', 'g') for update;
  if m.user_id is null then raise exception 'No card has that number'; end if;
  if (m.user_id = auth.uid() or m.email = me) and public.my_role() is distinct from 'owner' then raise exception 'Someone else on the team has to check your own card'; end if;
  if m.phone is not null and right(m.phone, 10) <> digits then raise exception 'That is not the number on this card. The customer can change it in their app.'; end if;
  if exists (select 1 from public.rewards_members where user_id <> m.user_id and phone_ok and right(phone, 10) = digits) then
    raise exception 'That number is already checked on another card. Ask a manager.'; end if;
  update public.rewards_members set phone = digits, phone_ok = true, phone_ok_by = me, phone_ok_at = now() where user_id = m.user_id;
  perform public.rewards_claim_pending(m.user_id);
  return coalesce(m.name, 'Card ' || m.member_no);
end $$;
revoke all on function public.rewards_confirm_phone(text, text) from public, anon;
grant execute on function public.rewards_confirm_phone(text, text) to authenticated;

-- lead and up: fix a customer's points (always with a reason), update a hold
create or replace function public.rewards_adjust(p_user uuid, p_points int, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare me text := lower(coalesce(auth.jwt() ->> 'email', '')); day_max int := case when public.role_rank(public.my_role()) < 3 then 500 else 10000 end;
begin
  if public.role_rank(public.my_role()) < 2 then raise exception 'Shift lead and up only'; end if;
  if coalesce(trim(p_note), '') = '' then raise exception 'Add a reason'; end if;
  if abs(p_points) > 5000 then raise exception 'That is a lot of points. Ask the owner.'; end if;
  if public.role_rank(public.my_role()) < 3 and abs(p_points) > 200 then raise exception 'Leads can fix up to 200 points. Ask a manager.'; end if;
  if public.my_role() is distinct from 'owner' then
    if p_user = auth.uid() or exists (select 1 from public.rewards_members where user_id = p_user and email = me) then raise exception 'You can''t change the points on your own card. Ask the owner.'; end if;
    -- and a daily total, so many small ones don't add up to a big one
    perform pg_advisory_xact_lock(hashtext('rewards_adjust:' || me));
    if (select coalesce(sum(abs(points)), 0) from public.rewards_ledger where kind = 'adjust' and by_email = me
        and at >= date_trunc('day', now() at time zone 'America/Chicago') at time zone 'America/Chicago') + abs(p_points) > day_max then
      raise exception 'That is over your % points for one day. Ask %.', day_max, case when day_max = 500 then 'a manager' else 'the owner' end; end if;
  end if;
  insert into public.rewards_ledger (user_id, kind, points, note, by_email) values (p_user, 'adjust', p_points, trim(p_note), me);
end $$;
create or replace function public.rewards_set_hold(p_id bigint, p_status text, p_staff_note text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.role_rank(public.my_role()) < 2 then raise exception 'Shift lead and up only'; end if;
  update public.rewards_holds set status = p_status, staff_note = nullif(trim(coalesce(p_staff_note, '')), ''), updated_at = now() where id = p_id;
end $$;
-- manager and owner: the program settings
create or replace function public.rewards_save_program(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.role_rank(public.my_role()) < 3 then raise exception 'Store manager and owner only'; end if;
  if jsonb_typeof(p->'tiers') <> 'array' or jsonb_typeof(p->'rewards') <> 'array' or jsonb_typeof(p->'deals') <> 'array' then raise exception 'Bad settings'; end if;
  if exists (select 1 from jsonb_array_elements(p->'rewards') r where coalesce((r->>'points')::int, 0) < 1 or coalesce((r->>'value')::numeric, 0) <= 0
             or coalesce(r->>'kind', '') not in ('amount','percent') or (r->>'kind' = 'percent' and (r->>'value')::numeric > 50)) then
    raise exception 'Each reward needs points, a value, and percent rewards stay at 50%% or less'; end if;
  -- dollars off: at most $50 for a manager, $500 for the owner. One already in the program can stay.
  if exists (select 1 from jsonb_array_elements(p->'rewards') r where r->>'kind' = 'amount' and (r->>'value')::numeric > case when public.my_role() = 'owner' then 500 else 50 end
             and not exists (select 1 from public.rewards_program g, jsonb_array_elements(g.rewards) x where g.id = 1 and x->>'kind' = 'amount'
                               and (x->>'value')::numeric >= (r->>'value')::numeric and (x->>'points')::int <= (r->>'points')::int)) then
    raise exception 'A dollar reward can be at most $%. %', case when public.my_role() = 'owner' then 500 else 50 end, case when public.my_role() = 'owner' then 'Use a smaller amount.' else 'Ask the owner for a bigger one.' end; end if;
  update public.rewards_program set name = coalesce(nullif(trim(p->>'name'), ''), name), store_name = coalesce(nullif(trim(p->>'store_name'), ''), store_name), on_air = coalesce((p->>'on_air')::boolean, on_air),
    points_per_dollar = coalesce((p->>'points_per_dollar')::numeric, points_per_dollar), welcome_points = coalesce((p->>'welcome_points')::int, welcome_points),
    birthday_points = coalesce((p->>'birthday_points')::int, birthday_points), code_days = coalesce((p->>'code_days')::int, code_days),
    tiers = p->'tiers', rewards = p->'rewards', deals = p->'deals', how_to = coalesce(p->>'how_to', how_to), updated_at = now()
  where id = 1;
end $$;
-- one list for the staff screen: members with balance and tier
drop function if exists public.rewards_members_list(); -- phone_ok was added Dec 24, and Postgres can't change a list's columns in place
create or replace function public.rewards_members_list() returns table(user_id uuid, email text, name text, phone text, member_no text,
  joined_at timestamptz, balance int, year_points int, tier text, last_order timestamptz, linked boolean, phone_ok boolean)
language sql stable security definer set search_path = public as $$
  select m.user_id, m.email, m.name, m.phone, m.member_no, m.joined_at, public.rewards_balance(m.user_id), public.rewards_year_points(m.user_id),
         public.rewards_tier(m.user_id)->>'name', (select max(at) from public.rewards_ledger l where l.user_id = m.user_id and l.kind = 'order'),
         m.shopify_customer_id is not null, m.phone_ok
  from public.rewards_members m where public.role_rank(public.my_role()) >= 2 order by m.joined_at desc limit 2000 $$;

revoke all on function public.rewards_adjust(uuid,int,text), public.rewards_set_hold(bigint,text,text), public.rewards_save_program(jsonb), public.rewards_members_list() from public, anon;
grant execute on function public.rewards_adjust(uuid,int,text), public.rewards_set_hold(bigint,text,text), public.rewards_save_program(jsonb), public.rewards_members_list() to authenticated;

-- ---------- called by the shopify-sync function (service key only) ----------
-- Sales from the last 2 days that matched no member yet, so someone who signs up right after paying still gets
-- the points (claimed in rewards_claim_pending). Older rows are deleted on every sync (see the end of rewards_earn).
create table if not exists public.rewards_pending (
  order_id    bigint primary key,
  order_name  text,
  at          timestamptz not null,
  email       text,
  phone       text,
  customer_id bigint,
  net         numeric not null default 0,
  cancelled   boolean not null default false
);
alter table public.rewards_pending enable row level security;
revoke all on public.rewards_pending from anon, authenticated;

-- orders: [{order_id, order_name, at, email, phone, customer_id, net, cancelled, used_codes:[...]}]
create or replace function public.rewards_earn(orders jsonb) returns int language plpgsql security definer set search_path = public as $$
declare o jsonb; m public.rewards_members; p public.rewards_program; pts int; n int := 0; digits text;
begin
  select * into p from public.rewards_program where id = 1;
  for o in select * from jsonb_array_elements(orders) loop
    m := null; digits := right(regexp_replace(coalesce(o->>'phone', ''), '\D', '', 'g'), 10);
    -- the email on the sale first (the member signed in with it), then the Shopify customer, then a phone that was checked
    if coalesce(o->>'email', '') <> '' then select * into m from public.rewards_members where email = lower(o->>'email'); end if;
    if m.user_id is null and o->>'customer_id' is not null then select * into m from public.rewards_members where shopify_customer_id = (o->>'customer_id')::bigint limit 1; end if;
    if m.user_id is null and length(digits) = 10 then select * into m from public.rewards_members where phone_ok and right(phone, 10) = digits limit 1; end if;
    -- a reward code used on this order is marked used, whoever's sale it was
    update public.rewards_codes set status = 'used', used_order = o->>'order_name'
      where status = 'active' and upper(code) in (select upper(x) from jsonb_array_elements_text(coalesce(o->'used_codes', '[]'::jsonb)) x);
    if m.user_id is null then
      if (o->>'at')::timestamptz > now() - interval '2 days' and (coalesce(o->>'email','') <> '' or length(digits) = 10) then
        insert into public.rewards_pending values ((o->>'order_id')::bigint, o->>'order_name', (o->>'at')::timestamptz, lower(nullif(o->>'email','')),
          nullif(digits,''), (o->>'customer_id')::bigint, coalesce((o->>'net')::numeric, 0), coalesce((o->>'cancelled')::boolean, false))
        on conflict (order_id) do update set net = excluded.net, cancelled = excluded.cancelled;
      end if;
      continue;
    end if;
    -- a Shopify customer tied to the wrong card (by a typed phone, before Dec 24) moves to the card with their email
    if m.email = lower(o->>'email') and o->>'customer_id' is not null then
      update public.rewards_members set shopify_customer_id = null where shopify_customer_id = (o->>'customer_id')::bigint and user_id <> m.user_id; end if;
    if m.shopify_customer_id is null and o->>'customer_id' is not null then
      update public.rewards_members set shopify_customer_id = (o->>'customer_id')::bigint where user_id = m.user_id; end if;
    -- purchases from the day before joining count (people often sign up right after paying)
    if (o->>'at')::timestamptz < m.joined_at - interval '1 day' then continue; end if;
    pts := case when not p.on_air or coalesce((o->>'cancelled')::boolean, false) then 0
                else floor(greatest((o->>'net')::numeric, 0) * p.points_per_dollar * coalesce((public.rewards_tier(m.user_id)->>'mult')::numeric, 1)) end;
    insert into public.rewards_ledger (user_id, kind, points, order_id, order_name, amount, at)
      values (m.user_id, 'order', pts, (o->>'order_id')::bigint, o->>'order_name', (o->>'net')::numeric, (o->>'at')::timestamptz)
    on conflict (user_id, order_id) where kind = 'order'
      do update set amount = excluded.amount,
        -- refunds lower the points; the tier bonus that was given at the time is kept
        points = least(public.rewards_ledger.points, excluded.points);
    n := n + 1;
  end loop;
  -- a sale whose phone is on a card but not checked yet waits up to 30 days, so checking it at the counter still adds it
  delete from public.rewards_pending r where at < now() - interval '30 days' or (at < now() - interval '2 days'
    and not exists (select 1 from public.rewards_members x where not x.phone_ok and right(x.phone, 10) = r.phone));
  return n;
end $$;
revoke all on function public.rewards_earn(jsonb) from public, anon, authenticated;

-- ---------- joining ----------
-- The rewards function makes the sign-in for a new customer (so the project can keep open sign-ups off) and logs it
-- here to slow down anyone trying to flood it. After the emailed code, the customer's page calls rewards_enroll().
create table if not exists public.rewards_join_log (
  id    bigint generated always as identity primary key,
  email text not null,
  at    timestamptz not null default now()
);
alter table public.rewards_join_log enable row level security;
revoke all on public.rewards_join_log from anon, authenticated;

create or replace function public.rewards_enroll(p_name text default null) returns void
language plpgsql security definer set search_path = public as $$
declare em text := lower(coalesce(auth.jwt() ->> 'email', '')); p public.rewards_program;
begin
  if auth.uid() is null or em = '' then raise exception 'Sign in first'; end if;
  select * into p from public.rewards_program where id = 1;
  insert into public.rewards_members (user_id, email, name) values (auth.uid(), em, nullif(trim(coalesce(p_name, '')), ''))
  on conflict (user_id) do nothing;
  if p.welcome_points > 0 then
    insert into public.rewards_ledger (user_id, kind, points, note) values (auth.uid(), 'welcome', p.welcome_points, 'Welcome to ' || p.name)
    on conflict do nothing;
  end if;
  perform public.rewards_claim_pending(auth.uid());
end $$;
revoke all on function public.rewards_enroll(text) from public, anon;
grant execute on function public.rewards_enroll(text) to authenticated;

-- the rewards function takes the points and books the code in one step (service key only)
create or replace function public.rewards_start_redeem(p_user uuid, p_reward_id text, p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p public.rewards_program; r jsonb; cid bigint; bal int;
begin
  select * into p from public.rewards_program where id = 1;
  if not p.on_air then raise exception 'Rewards are paused right now'; end if;
  select x into r from jsonb_array_elements(p.rewards) x where x->>'id' = p_reward_id;
  if r is null then raise exception 'That reward is no longer offered'; end if;
  perform 1 from public.rewards_members where user_id = p_user for update; -- one redeem at a time per customer
  perform public.rewards_expire_codes(p_user);
  if (select count(*) from public.rewards_codes where user_id = p_user and status in ('making','active')) >= 3 then
    raise exception 'You have 3 codes ready to use. Use one first.'; end if;
  bal := public.rewards_balance(p_user);
  if bal < (r->>'points')::int then raise exception 'Not enough points yet'; end if;
  insert into public.rewards_codes (user_id, reward_id, title, points, code, expires_at)
    values (p_user, p_reward_id, r->>'title', (r->>'points')::int, p_code, now() + make_interval(days => p.code_days)) returning id into cid;
  insert into public.rewards_ledger (user_id, kind, points, code_id, note) values (p_user, 'redeem', -(r->>'points')::int, cid, r->>'title');
  return jsonb_build_object('id', cid, 'reward', r, 'expires_at', now() + make_interval(days => p.code_days), 'program', p.name);
end $$;
create or replace function public.rewards_finish_redeem(p_id bigint, p_ok boolean, p_shopify_id text) returns void
language plpgsql security definer set search_path = public as $$
declare c public.rewards_codes;
begin
  update public.rewards_codes set status = case when p_ok then 'active' else 'failed' end, shopify_id = p_shopify_id
    where id = p_id and status = 'making' returning * into c;
  if not p_ok and c.id is not null then
    insert into public.rewards_ledger (user_id, kind, points, code_id, note) values (c.user_id, 'return', c.points, c.id, 'Code could not be made, points returned');
  end if;
end $$;
revoke all on function public.rewards_start_redeem(uuid,text,text), public.rewards_finish_redeem(bigint,boolean,text) from public, anon, authenticated;

-- a new member (or one who just added a phone) picks up their sales from the last 2 days
create or replace function public.rewards_claim_pending(p_user uuid) returns void language plpgsql security definer set search_path = public as $$
declare m public.rewards_members; x jsonb;
begin
  perform public.rewards_phone_match(p_user);
  select * into m from public.rewards_members where user_id = p_user;
  if m.user_id is null then return; end if;
  select jsonb_agg(jsonb_build_object('order_id', order_id, 'order_name', order_name, 'at', at, 'email', email, 'phone', phone,
                   'customer_id', customer_id, 'net', net, 'cancelled', cancelled)) into x
  from public.rewards_pending where email = m.email or (m.phone_ok and phone = right(m.phone, 10));
  if x is not null then
    delete from public.rewards_pending where email = m.email or (m.phone_ok and phone = right(m.phone, 10));
    perform public.rewards_earn(x);
  end if;
end $$;
revoke all on function public.rewards_claim_pending(uuid) from public, anon, authenticated;

-- ======================================================================
-- phone.sql
-- ======================================================================
-- Phone order line for Downtown Stube (Supabase project "shop-steady"): "order anything" by phone, run by a
-- cheerful robot that says up front it is a robot. Run after catalog.sql: Supabase > SQL Editor > New query > paste > Run.
-- Running it again is safe. Setup steps and costs: docs/PHONE-LINE.md.
--
-- How it fits together:
--   phone_settings : one row per store: on/off, the store's phone line number, fee and deposit rules, how sassy the
--                    robot is, and the auto-order spending limit. Owner and store managers, from the app.
--   phone_callers  : people who have called, by phone number, so the robot can greet them by name and remember
--                    what they ordered last time.
--   phone_calls    : one row per call, with what was said (so the owner can read any call back).
--   phone_requests : what a caller asked for, priced from the title catalog, with fee, deposit and where it stands:
--                    new (owner looks) > quoted > waiting on deposit > paid > ordered > arrived > picked up.
--   phone_outbox   : texts and robo-calls waiting to go out ("your deposit link", "it's here!"). Sent by the
--                    phone-line function every 5 minutes.
-- Day-off mode (Dec 7 2026): phone_settings says when the owner is off (a switch with an end date, or regular days
-- off), what the robot tells callers (back when, who's at the counter, store hours), whether sales calls are turned
-- away, and who may ring the owner's cell (emergencies, and callers marked "always ring"). Messages, sales calls and
-- orders taken on a day off are phone_requests marked while_away, for the owner's "While you were away" list.
-- Nobody can read these tables from the web directly. The phone-line function (server key) and the functions below
-- (owner or store manager only) are the only ways in.
--
-- The safety rail: an order is placed by itself ONLY when (1) auto-ordering is on, (2) the caller has paid the
-- deposit, (3) the title matched the catalog with a cost from an Active vendor, and (4) cost x quantity is at or
-- under the owner's limit. Anything else waits for one tap in the app. "Placed" means the title goes on that
-- vendor's open order in the app, marked for the caller; sending the order to the vendor works as it does today.

create table if not exists public.phone_settings (
  site          text primary key check (site ~ '^[a-z0-9_-]{1,30}$'),
  line_on       boolean not null default false,
  line_number   text unique check (line_number ~ '^\+1[0-9]{10}$'),   -- the Twilio number callers dial, +17155550100
  store_name    text not null default 'the store' check (length(store_name) <= 80),
  owner_name    text not null default 'the owner' check (length(owner_name) <= 40),
  service_name  text not null default 'the order-anything line' check (length(service_name) <= 60),
  spice         text not null default 'medium' check (spice in ('mild','medium','spicy')),
  fee_rule      text not null default 'greater' check (fee_rule in ('flat','pct','greater')),
  fee_flat      numeric(8,2) not null default 5 check (fee_flat between 0 and 500),
  fee_pct       numeric(5,4) not null default 0.15 check (fee_pct between 0 and 1),
  deposit_pct   numeric(5,4) not null default 0.5 check (deposit_pct between 0 and 1),
  deposit_min   numeric(8,2) not null default 10 check (deposit_min between 0 and 1000),
  auto_order    boolean not null default false,
  auto_limit    numeric(10,2) not null default 75 check (auto_limit between 0 and 5000),
  texts_on      boolean not null default true,
  callback_when text not null default 'within one business day' check (length(callback_when) <= 80),
  pickup_note   text not null default 'Pick it up at the counter.' check (length(pickup_note) <= 200),
  updated_at    timestamptz not null default now(),
  updated_by    text
);

create table if not exists public.phone_callers (
  id         uuid primary key default gen_random_uuid(),
  site       text not null,
  phone      text not null check (phone ~ '^\+[0-9]{8,15}$'),
  name       text check (length(name) <= 80),
  nickname   text check (length(nickname) <= 40),   -- what the robot calls them, if they said ("call me Abe")
  notes      text check (length(notes) <= 400),     -- owner's notes the robot may use ("prefers a phone call, no texts")
  text_ok    boolean,                               -- null = never asked
  calls      int not null default 0,
  first_call timestamptz not null default now(),
  last_call  timestamptz,
  unique (site, phone)
);

create table if not exists public.phone_calls (
  sid        text primary key check (length(sid) <= 64),
  site       text not null,
  caller_id  uuid references public.phone_callers(id) on delete set null,
  from_phone text,
  started_at timestamptz not null default now(),
  ended_at   timestamptz,
  turns      int not null default 0,
  quiet      int not null default 0,                -- how many times in a row nobody spoke
  messages   jsonb not null default '[]'::jsonb,    -- [{role:'robot'|'caller', text}]
  outcome    text check (outcome in ('request','voicemail','hangup','no-speech','test','error')),
  test       boolean not null default false
);
create index if not exists phone_calls_site on public.phone_calls (site, started_at desc);

create table if not exists public.phone_requests (
  id           uuid primary key default gen_random_uuid(),
  site         text not null,
  kind         text not null default 'order' check (kind in ('order','voicemail')),
  call_sid     text references public.phone_calls(sid) on delete set null,
  caller_id    uuid references public.phone_callers(id) on delete set null,
  name         text check (length(name) <= 80),
  phone        text check (length(phone) <= 20),
  item         text not null check (length(item) between 1 and 400),  -- in the caller's words, or the voicemail text
  qty          int not null default 1 check (qty between 1 and 99),
  budget       numeric(10,2),
  need_by      text check (length(need_by) <= 80),
  notes        text check (length(notes) <= 600),
  text_ok      boolean not null default false,       -- the caller said yes to texts on this call
  -- matched and priced (from the title catalog; the owner can change the match in the app)
  item_key     text references public.catalog_titles(item_key) on delete set null,
  title        text check (length(title) <= 400),
  vendor_id    uuid references public.vendors(id) on delete set null,
  in_store     int,                                  -- copies on the shelf when the call came in
  unit_cost    numeric(10,2),
  price        numeric(10,2),                        -- each, before the fee
  fee          numeric(10,2),
  total        numeric(10,2),                        -- price x qty + fee (before sales tax)
  deposit      numeric(10,2),
  status       text not null default 'new' check (status in
                 ('new','quoted','awaiting_deposit','paid','ordered','arrived','picked_up','declined','set_aside','done')),
  pay_session  text,
  pay_url      text,
  link_sent_at timestamptz,
  paid_at      timestamptz,
  paid_how     text check (paid_how in ('link','counter')),
  po_id        uuid references public.purchase_orders(id) on delete set null,
  po_line_id   uuid references public.purchase_order_lines(id) on delete set null,
  ordered_at   timestamptz,
  arrived_at   timestamptz,
  done_at      timestamptz,
  auto_note    text check (length(auto_note) <= 300),  -- why it did or didn't order by itself
  owner_note   text check (length(owner_note) <= 400),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists phone_requests_site on public.phone_requests (site, created_at desc);
create index if not exists phone_requests_line on public.phone_requests (po_line_id) where po_line_id is not null;

create table if not exists public.phone_outbox (
  id         bigint generated always as identity primary key,
  site       text not null,
  request_id uuid references public.phone_requests(id) on delete cascade,
  to_phone   text not null check (to_phone ~ '^\+[0-9]{8,15}$'),
  channel    text not null check (channel in ('sms','call')),
  body       text not null check (length(body) between 1 and 900),
  created_at timestamptz not null default now(),
  sent_at    timestamptz,
  tries      int not null default 0,
  error      text
);
create index if not exists phone_outbox_waiting on public.phone_outbox (created_at) where sent_at is null;

alter table public.phone_settings enable row level security;
alter table public.phone_callers  enable row level security;
alter table public.phone_calls    enable row level security;
alter table public.phone_requests enable row level security;
alter table public.phone_outbox   enable row level security;
revoke all on public.phone_settings, public.phone_callers, public.phone_calls, public.phone_requests, public.phone_outbox from anon, authenticated;

-- ---------- day-off mode (added Dec 7 2026; safe to run again) ----------
alter table public.phone_settings
  add column if not exists dayoff_on      boolean not null default false,           -- "I'm off" switch
  add column if not exists dayoff_until   date,                                      -- last day off (null: until switched back)
  add column if not exists dayoff_days    int[] not null default '{}' check (dayoff_days <@ array[0,1,2,3,4,5,6]), -- regular days off, 0 = Sunday
  add column if not exists back_note      text check (length(back_note) <= 80),      -- "Tuesday at 10" (else worked out from the dates)
  add column if not exists on_shift_note  text check (length(on_shift_note) <= 160), -- "Sam is at the counter until 5"
  add column if not exists hours_note     text check (length(hours_note) <= 200),    -- store hours, as the robot says them
  add column if not exists ring_number    text check (ring_number ~ '^\+1[0-9]{10}$'), -- the owner's cell (owner only)
  add column if not exists ring_for       text not null default 'emergency_vip' check (ring_for in ('emergency_vip','emergency','nothing')),
  add column if not exists filter_pitches boolean not null default true,             -- turn sales calls away politely
  add column if not exists tz             text not null default 'America/Chicago' check (length(tz) <= 40);
alter table public.phone_callers add column if not exists vip boolean not null default false; -- always ring the owner, even on a day off
alter table public.phone_requests
  add column if not exists while_away boolean not null default false,
  add column if not exists urgent     boolean not null default false,
  add column if not exists seen_at    timestamptz;
alter table public.phone_requests drop constraint if exists phone_requests_kind_check;
alter table public.phone_requests add constraint phone_requests_kind_check check (kind in ('order','voicemail','message','pitch'));
alter table public.phone_calls drop constraint if exists phone_calls_outcome_check;
alter table public.phone_calls add constraint phone_calls_outcome_check
  check (outcome in ('request','voicemail','hangup','no-speech','test','error','message','pitch','rang-owner'));
create index if not exists phone_requests_away on public.phone_requests (site, created_at desc) where while_away and seen_at is null;

-- ---------- money ----------
-- Price each: the same margin tiers as special orders (special_order_price), without the sign-in check so the
-- phone line can use it. The fee and deposit come from the store's phone settings.
create or replace function public.phone_price(p_cost numeric) returns numeric
language plpgsql stable security definer set search_path = public as $$
declare base numeric := coalesce(p_cost,0); tiers jsonb; t jsonb; m numeric; raw numeric;
begin
  if p_cost is null or p_cost <= 0 then return null; end if;
  select data->'margin'->'tiers' into tiers from public.app_docs where key = 'people';
  if tiers is null or jsonb_typeof(tiers) <> 'array' or jsonb_array_length(tiers) = 0 then
    tiers := '[[50,0.45],[200,0.35],[500,0.28],[1000000000,0.22]]'::jsonb; end if;
  for t in select * from jsonb_array_elements(tiers) loop
    m := (t->>1)::numeric; exit when base <= (t->>0)::numeric;
  end loop;
  raw := greatest(base / (1 - m), base + 3);
  return round(floor(raw) + case when raw - floor(raw) <= 0.49 then 0.49 else 0.99 end, 2);
end $$;

create or replace function public.phone_money(p_site text, p_price numeric, p_qty int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s public.phone_settings; sub numeric; fee numeric; tot numeric;
begin
  select * into s from public.phone_settings where site = p_site;
  if s.site is null then s.fee_rule := 'greater'; s.fee_flat := 5; s.fee_pct := 0.15; s.deposit_pct := 0.5; s.deposit_min := 10; end if;
  if p_price is null then return null; end if;
  sub := p_price * greatest(coalesce(p_qty,1),1);
  fee := case s.fee_rule when 'flat' then s.fee_flat when 'pct' then round(sub * s.fee_pct, 2) else greatest(s.fee_flat, round(sub * s.fee_pct, 2)) end;
  tot := sub + fee;
  return jsonb_build_object('subtotal', sub, 'fee', fee, 'total', tot,
    'deposit', least(tot, greatest(s.deposit_min, round(tot * s.deposit_pct, 2))));
end $$;

-- ---------- lookup during a call ----------
-- Up to 3 titles that match what the caller said (or an ISBN), each with the best vendor, the price each, copies on
-- the shelf and how long it usually takes. Best vendor: Active first, then in stock, then lowest cost.
create or replace function public.phone_lookup(p_site text, p_q text) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare q text := trim(regexp_replace(left(coalesce(p_q,''), 200), '\m(by|written|called|book|the book)\M', ' ', 'gi'));
        k text := regexp_replace(coalesce(p_q,''), '[^0-9Xx]', '', 'g'); inv jsonb;
begin
  if length(q) < 2 then return '[]'::jsonb; end if;
  if length(k) = 10 then -- an ISBN-10 read out: make it ISBN-13
    k := '978' || left(k, 9);
    k := k || ((10 - (select sum(substr(k,i,1)::int * case when i % 2 = 0 then 3 else 1 end) from generate_series(1,12) i) % 10) % 10)::text;
  end if;
  select data -> p_site into inv from public.app_docs where key = 'inv';
  return coalesce((select jsonb_agg(r) from (
    select jsonb_build_object('item_key', c.item_key, 'title', c.title, 'by', c.contributors, 'format', c.format, 'list_price', c.list_price,
      'vendor_id', b.vendor_id, 'vendor', b.vname, 'vendor_active', b.active, 'availability', b.availability, 'cost', b.cost,
      'price', public.phone_price(b.cost), 'lead_days', b.lead_days,
      'in_store', (select sum(coalesce((x->>'have')::numeric,0))::int from jsonb_array_elements(case when jsonb_typeof(inv) = 'array' then inv else '[]'::jsonb end) x
                   where x->>'isbn' = c.item_key or lower(x->>'t') = lower(c.title))) r
    from public.catalog_titles c
    left join lateral (
      select o.vendor_id, v.name as vname, v.status = 'Active' as active, o.availability, v.lead_days, public.offer_cost(o, c, v, 1) as cost
      from public.vendor_offers o join public.vendors v on v.id = o.vendor_id
      where o.item_key = c.item_key and v.status not in ('Not using','Paused') and o.availability not in ('out_of_print','not_available')
      order by (v.status = 'Active') desc, (o.availability in ('in_stock','low')) desc, public.offer_cost(o, c, v, 1) nulls last limit 1) b on true
    where (length(k) = 13 and c.item_key = k)
       or (length(k) < 10 and (c.search @@ websearch_to_tsquery('simple', q) or c.title % q))
    order by (c.item_key = k) desc, ts_rank(c.search, websearch_to_tsquery('simple', q)) + similarity(c.title, q) desc, b.cost is null, c.pub_date desc nulls last
    limit 3) x), '[]'::jsonb);
end $$;

-- ---------- placing the order ----------
-- Puts the request's title on its vendor's open order, marked for the caller (same as Add to order in the app).
create or replace function public.phone_place_order(p_id uuid, p_who text) returns text
language plpgsql security definer set search_path = public as $$
declare r public.phone_requests; po uuid; line uuid;
begin
  select * into r from public.phone_requests where id = p_id for update;
  if r.id is null then return 'missing'; end if;
  if r.item_key is null or r.vendor_id is null then return 'no-match'; end if;
  if r.po_line_id is not null then return 'already'; end if;
  select id into po from public.purchase_orders where vendor_id = r.vendor_id and status = 'draft';
  if po is null then insert into public.purchase_orders (vendor_id, created_by) values (r.vendor_id, p_who) returning id into po; end if;
  insert into public.purchase_order_lines as l (po_id, item_key, qty, unit_cost, note, customer, added_by)
  values (po, r.item_key, r.qty, r.unit_cost, 'Phone order', left(coalesce(r.name, 'Phone caller') || ' ' || coalesce(r.phone,''), 80), p_who)
  on conflict (po_id, item_key) do update set qty = least(l.qty + excluded.qty, 9999),
    customer = left(coalesce(nullif(concat_ws('; ', l.customer, excluded.customer), ''), l.customer), 80)
  returning id into line;
  update public.purchase_orders set updated_at = now() where id = po;
  update public.phone_requests set po_id = po, po_line_id = line, status = 'ordered', ordered_at = now(), updated_at = now() where id = p_id;
  return 'ordered';
end $$;

-- After a deposit is paid (by the link, or at the counter): order it by itself if every rule allows, else say why.
create or replace function public.phone_after_paid(p_id uuid, p_how text default 'link') returns text
language plpgsql security definer set search_path = public as $$
declare r public.phone_requests; s public.phone_settings; v public.vendors; why text; res text;
begin
  if exists (select 1 from public.phone_requests where id = p_id and paid_at is not null) then return 'already'; end if; -- a repeat (webhook retry)
  update public.phone_requests set paid_at = coalesce(paid_at, now()), paid_how = coalesce(paid_how, p_how),
         status = case when status in ('new','quoted','awaiting_deposit') then 'paid' else status end, updated_at = now()
   where id = p_id returning * into r;
  if r.id is null then return 'missing'; end if;
  if r.status <> 'paid' then return r.status; end if;
  select * into s from public.phone_settings where site = r.site;
  select * into v from public.vendors where id = r.vendor_id;
  why := case
    when not coalesce(s.auto_order, false) then 'Auto-ordering is off. Tap Order it.'
    when r.item_key is null then 'No catalog match yet. Pick the title, then Order it.'
    when v.id is null or v.status <> 'Active' then 'The vendor is not an Active account. Pick a vendor, then Order it.'
    when r.unit_cost is null then 'No cost on file. Check the price, then Order it.'
    when r.unit_cost * r.qty > s.auto_limit then 'Costs $' || (r.unit_cost * r.qty) || ', over your $' || s.auto_limit || ' auto limit. Tap Order it if it looks right.'
    else null end;
  if why is not null then
    update public.phone_requests set auto_note = why where id = p_id; return 'waiting';
  end if;
  res := public.phone_place_order(p_id, 'phone line (auto)');
  update public.phone_requests set auto_note = 'Ordered by itself: deposit paid, $' || (r.unit_cost * r.qty) || ' is under your $' || s.auto_limit || ' limit, on ' || v.name || '''s open order.'
   where id = p_id and res = 'ordered';
  return res;
end $$;

-- Queue a text (if the caller said texts are OK) or a short robo-call (landlines, no texts).
create or replace function public.phone_tell(p_id uuid, p_sms text, p_call text) returns void
language plpgsql security definer set search_path = public as $$
declare r public.phone_requests; s public.phone_settings;
begin
  select * into r from public.phone_requests where id = p_id;
  if r.id is null or coalesce(r.phone,'') !~ '^\+[0-9]{8,15}$' then return; end if;
  select * into s from public.phone_settings where site = r.site;
  if r.text_ok and coalesce(s.texts_on, true) then
    insert into public.phone_outbox (site, request_id, to_phone, channel, body) values (r.site, r.id, r.phone, 'sms', left(p_sms, 900));
  else
    insert into public.phone_outbox (site, request_id, to_phone, channel, body) values (r.site, r.id, r.phone, 'call', left(p_call, 900));
  end if;
end $$;

-- When receiving checks the order in (by hand or from Shopify), every phone request on that line is "arrived"
-- and the caller hears about it.
create or replace function public.phone_line_received() returns trigger
language plpgsql security definer set search_path = public as $$
declare r public.phone_requests; s public.phone_settings;
begin
  if new.qty_received >= new.qty and coalesce(old.qty_received, 0) < new.qty then
    for r in select * from public.phone_requests where po_line_id = new.id and status = 'ordered' loop
      update public.phone_requests set status = 'arrived', arrived_at = now(), updated_at = now() where id = r.id;
      select * into s from public.phone_settings where site = r.site;
      perform public.phone_tell(r.id,
        'It''s here! ' || coalesce(r.title, r.item) || ' came in at ' || coalesce(s.store_name, 'the store') || '. ' || coalesce(s.pickup_note, '') ||
          case when r.deposit is not null and r.total is not null then ' Left to pay: $' || greatest(r.total - r.deposit, 0) || ' plus tax.' else '' end || ' (Beep boop, from the order robot.)',
        'Hello, this is the order robot from ' || coalesce(s.store_name, 'the store') || '. Good news for ' || coalesce(r.name, 'you') || '. ' ||
          coalesce(r.title, r.item) || ' has arrived. ' || coalesce(s.pickup_note, '') || ' That is all. I would wave, but I do not have hands.');
    end loop;
  end if;
  return new;
end $$;
drop trigger if exists phone_line_received on public.purchase_order_lines;
create trigger phone_line_received after update of qty_received on public.purchase_order_lines
  for each row execute function public.phone_line_received();

revoke all on function public.phone_price(numeric), public.phone_money(text, numeric, int), public.phone_lookup(text, text),
  public.phone_place_order(uuid, text), public.phone_after_paid(uuid, text), public.phone_tell(uuid, text, text), public.phone_line_received()
  from public, anon, authenticated;
grant execute on function public.phone_price(numeric), public.phone_money(text, numeric, int), public.phone_lookup(text, text),
  public.phone_place_order(uuid, text), public.phone_after_paid(uuid, text), public.phone_tell(uuid, text, text) to service_role;

-- ---------- the app: owner and store managers ----------
-- "(715) 555-0100" or "1-715-555-0100" -> +17155550100. Blank -> null. Anything else is refused.
create or replace function public.phone_e164(p text) returns text language plpgsql immutable as $$
declare d text := regexp_replace(coalesce(p,''), '[^0-9]', '', 'g');
begin
  if d = '' then return null; end if;
  if length(d) = 10 then return '+1' || d; end if;
  if length(d) = 11 and left(d,1) = '1' then return '+' || d; end if;
  raise exception 'Order line number: a US number with area code, like (715) 555-0100';
end $$;

create or replace function public.phone_settings_get(p_site text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s public.phone_settings;
begin
  if public.role_rank(public.my_role()) < 3 then raise exception 'manager-only'; end if;
  select * into s from public.phone_settings where site = p_site;
  if s.site is null then return jsonb_build_object('site', p_site, 'new', true); end if;
  if public.my_role() is distinct from 'owner' then return to_jsonb(s) - 'ring_number'; end if; -- the owner's cell stays theirs
  return to_jsonb(s);
end $$;

create or replace function public.phone_settings_save(p_site text, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.role_rank(public.my_role()) < 3 then raise exception 'manager-only'; end if;
  if coalesce(p_site,'') !~ '^[a-z0-9_-]{1,30}$' then raise exception 'bad-site'; end if;
  if (p ? 'auto_order' or p ? 'auto_limit') and public.my_role() is distinct from 'owner' then raise exception 'owner-only: auto-order'; end if;
  if (p ? 'ring_number' or p ? 'ring_for') and public.my_role() is distinct from 'owner' then raise exception 'owner-only: who rings your cell'; end if;
  insert into public.phone_settings (site) values (p_site) on conflict (site) do nothing;
  update public.phone_settings set
    line_on       = coalesce((p->>'line_on')::boolean, line_on),
    line_number   = case when p ? 'line_number' then public.phone_e164(p->>'line_number') else line_number end,
    store_name    = coalesce(nullif(trim(p->>'store_name'), ''), store_name),
    owner_name    = coalesce(nullif(trim(p->>'owner_name'), ''), owner_name),
    service_name  = coalesce(nullif(trim(p->>'service_name'), ''), service_name),
    spice         = coalesce(p->>'spice', spice),
    fee_rule      = coalesce(p->>'fee_rule', fee_rule),
    fee_flat      = coalesce((p->>'fee_flat')::numeric, fee_flat),
    fee_pct       = coalesce((p->>'fee_pct')::numeric, fee_pct),
    deposit_pct   = coalesce((p->>'deposit_pct')::numeric, deposit_pct),
    deposit_min   = coalesce((p->>'deposit_min')::numeric, deposit_min),
    auto_order    = coalesce((p->>'auto_order')::boolean, auto_order),
    auto_limit    = coalesce((p->>'auto_limit')::numeric, auto_limit),
    texts_on      = coalesce((p->>'texts_on')::boolean, texts_on),
    callback_when = coalesce(nullif(trim(p->>'callback_when'), ''), callback_when),
    pickup_note   = coalesce(nullif(trim(p->>'pickup_note'), ''), pickup_note),
    dayoff_on     = coalesce((p->>'dayoff_on')::boolean, dayoff_on),
    dayoff_until  = case when p ? 'dayoff_until' then nullif(p->>'dayoff_until', '')::date else dayoff_until end,
    dayoff_days   = case when p ? 'dayoff_days' then coalesce((select array_agg(distinct x::int order by x::int) from jsonb_array_elements_text(p->'dayoff_days') x), '{}') else dayoff_days end,
    back_note     = case when p ? 'back_note' then nullif(trim(p->>'back_note'), '') else back_note end,
    on_shift_note = case when p ? 'on_shift_note' then nullif(trim(p->>'on_shift_note'), '') else on_shift_note end,
    hours_note    = case when p ? 'hours_note' then nullif(trim(p->>'hours_note'), '') else hours_note end,
    ring_number   = case when p ? 'ring_number' then public.phone_e164(p->>'ring_number') else ring_number end,
    ring_for      = coalesce(p->>'ring_for', ring_for),
    filter_pitches = coalesce((p->>'filter_pitches')::boolean, filter_pitches),
    updated_at = now(), updated_by = lower(coalesce(auth.jwt() ->> 'email', ''))
  where site = p_site;
end $$;

create or replace function public.phone_requests_list(p_site text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if public.role_rank(public.my_role()) < 3 then raise exception 'manager-only'; end if;
  return coalesce((select jsonb_agg(to_jsonb(r) || jsonb_build_object('vendor', v.name, 'po_number', o.po_number, 'po_status', o.status,
      'call', (select c.messages from public.phone_calls c where c.sid = r.call_sid)) order by r.created_at desc)
    from (select * from public.phone_requests where site = p_site
          and (status not in ('picked_up','declined','done') or updated_at > now() - interval '30 days') order by created_at desc limit 200) r
    left join public.vendors v on v.id = r.vendor_id left join public.purchase_orders o on o.id = r.po_id), '[]'::jsonb);
end $$;

create or replace function public.phone_calls_list(p_site text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if public.role_rank(public.my_role()) < 3 then raise exception 'manager-only'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('sid', c.sid, 'from', c.from_phone, 'name', k.name, 'started_at', c.started_at,
      'ended_at', c.ended_at, 'outcome', c.outcome, 'messages', c.messages, 'test', c.test) order by c.started_at desc)
    from (select * from public.phone_calls where site = p_site order by started_at desc limit 50) c
    left join public.phone_callers k on k.id = c.caller_id), '[]'::jsonb);
end $$;

create or replace function public.phone_callers_list(p_site text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if public.role_rank(public.my_role()) < 3 then raise exception 'manager-only'; end if;
  return coalesce((select jsonb_agg(to_jsonb(k) order by k.last_call desc nulls last) from public.phone_callers k where site = p_site), '[]'::jsonb);
end $$;

create or replace function public.phone_caller_save(p_id uuid, p_name text, p_nickname text, p_notes text, p_text_ok boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.role_rank(public.my_role()) < 3 then raise exception 'manager-only'; end if;
  update public.phone_callers set name = left(nullif(trim(p_name),''),80), nickname = left(nullif(trim(p_nickname),''),40),
    notes = left(nullif(trim(p_notes),''),400), text_ok = p_text_ok where id = p_id;
end $$;

create or replace function public.phone_caller_forget(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.role_rank(public.my_role()) < 3 then raise exception 'manager-only'; end if;
  update public.phone_requests set caller_id = null where caller_id = p_id;
  update public.phone_calls set caller_id = null, from_phone = null where caller_id = p_id;
  delete from public.phone_callers where id = p_id;
end $$;

-- One-tap actions on a request: match (pick the title and vendor, re-priced), order, paid at counter, arrived,
-- set aside (it was on the shelf), picked up, decline, note.
create or replace function public.phone_request_act(p_id uuid, p_action text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r public.phone_requests; who text := lower(coalesce(auth.jwt() ->> 'email','')); c numeric; m jsonb; res text;
        t public.catalog_titles; v public.vendors; o public.vendor_offers;
begin
  if public.role_rank(public.my_role()) < 3 then raise exception 'manager-only'; end if;
  select * into r from public.phone_requests where id = p_id for update;
  if r.id is null then raise exception 'missing'; end if;
  if p_action = 'match' then
    select * into t from public.catalog_titles where item_key = p->>'item_key';
    if t.item_key is null then raise exception 'unknown title'; end if;
    select * into v from public.vendors where id = nullif(p->>'vendor_id','')::uuid;
    if v.id is not null then select * into o from public.vendor_offers where vendor_id = v.id and item_key = t.item_key; end if;
    c := coalesce(nullif(p->>'unit_cost','')::numeric, case when o.vendor_id is not null then public.offer_cost(o, t, v, r.qty) end,
                  case when v.default_discount is not null and t.list_price is not null then round(t.list_price * (1 - v.default_discount), 2) end);
    m := public.phone_money(r.site, public.phone_price(c), r.qty);
    update public.phone_requests set item_key = t.item_key, title = t.title, vendor_id = v.id, unit_cost = c, price = public.phone_price(c),
      fee = (m->>'fee')::numeric, total = (m->>'total')::numeric, deposit = (m->>'deposit')::numeric,
      status = case when status = 'new' then 'quoted' else status end, updated_at = now() where id = p_id;
  elsif p_action = 'order' then
    res := public.phone_place_order(p_id, who);
    if res not in ('ordered','already') then raise exception '%', case res when 'no-match' then 'Pick the title and vendor first' else res end; end if;
  elsif p_action = 'paid' then
    res := public.phone_after_paid(p_id, 'counter');
  elsif p_action = 'arrived' then
    update public.phone_requests set status = 'arrived', arrived_at = now(), updated_at = now() where id = p_id;
    if coalesce((p->>'tell')::boolean, true) then
      perform public.phone_tell(p_id, 'It''s here! ' || coalesce(r.title, r.item) || ' is waiting for you at the counter. (Beep boop, from the order robot.)',
        'Hello, this is the order robot. Good news for ' || coalesce(r.name, 'you') || '. ' || coalesce(r.title, r.item) || ' has arrived and is waiting at the counter. I would wave, but I do not have hands.');
    end if;
  elsif p_action = 'set_aside' then
    update public.phone_requests set status = 'set_aside', updated_at = now() where id = p_id;
  elsif p_action in ('picked_up','declined','done') then
    update public.phone_requests set status = p_action, done_at = now(), updated_at = now() where id = p_id;
  elsif p_action = 'reopen' then
    update public.phone_requests set status = case when po_line_id is not null then 'ordered' when paid_at is not null then 'paid' when price is not null then 'quoted' else 'new' end,
      done_at = null, updated_at = now() where id = p_id;
  elsif p_action = 'seen' then
    update public.phone_requests set seen_at = coalesce(seen_at, now()) where id = p_id;
  elsif p_action = 'note' then
    update public.phone_requests set owner_note = left(nullif(trim(p->>'note'),''), 400), updated_at = now() where id = p_id;
  else raise exception 'unknown action';
  end if;
  return (select to_jsonb(x) from public.phone_requests x where id = p_id);
end $$;

-- Day off: the owner marks a caller "always ring me" (family, the alarm company, a key vendor). Owner only.
create or replace function public.phone_caller_vip(p_id uuid, p_vip boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.my_role() is distinct from 'owner' then raise exception 'owner-only: always-ring list'; end if;
  update public.phone_callers set vip = coalesce(p_vip, false) where id = p_id;
end $$;

-- "While you were away": mark everything from the day off as looked over, in one tap.
create or replace function public.phone_away_seen(p_site text) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if public.role_rank(public.my_role()) < 3 then raise exception 'manager-only'; end if;
  update public.phone_requests set seen_at = now() where site = p_site and while_away and seen_at is null;
  get diagnostics n = row_count; return n;
end $$;

revoke all on function public.phone_caller_vip(uuid, boolean), public.phone_away_seen(text) from public, anon;
grant execute on function public.phone_caller_vip(uuid, boolean), public.phone_away_seen(text) to authenticated;

revoke all on function public.phone_settings_get(text), public.phone_settings_save(text, jsonb), public.phone_requests_list(text),
  public.phone_calls_list(text), public.phone_callers_list(text), public.phone_caller_save(uuid, text, text, text, boolean),
  public.phone_caller_forget(uuid), public.phone_request_act(uuid, text, jsonb) from public, anon;
grant execute on function public.phone_settings_get(text), public.phone_settings_save(text, jsonb), public.phone_requests_list(text),
  public.phone_calls_list(text), public.phone_callers_list(text), public.phone_caller_save(uuid, text, text, text, boolean),
  public.phone_caller_forget(uuid), public.phone_request_act(uuid, text, jsonb) to authenticated;

-- ---------- timer: send waiting texts and robo-calls every 5 minutes ----------
create or replace function public.phone_tick() returns void
language plpgsql security definer set search_path = public as $$
declare k text;
begin
  if not exists (select 1 from public.phone_outbox where sent_at is null and tries < 3) then return; end if;
  select cron_key into k from public.shopify_conn where id = 1;
  if k is null or public.fn_url('') is null then return; end if;
  perform net.http_post(
    url := public.fn_url('phone-line?step=tick'),
    headers := jsonb_build_object('Content-Type','application/json','x-sync-key', k),
    body := '{}'::jsonb, timeout_milliseconds := 60000);
end $$;
revoke all on function public.phone_tick() from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'phone-line';
    perform cron.schedule('phone-line', '*/5 * * * *', 'select public.phone_tick()');
  end if;
end $$;

-- ======================================================================
-- extension.sql
-- ======================================================================
-- Browser helper (the "Downtown Stube Helper" extension for Chrome, Edge and Firefox), Supabase project "shop-steady".
-- Run after catalog.sql (and phone.sql if you use the phone line): Supabase > SQL Editor > New query > paste > Run.
-- Running it again is safe. It is also part of go-live.sql.
--
-- What it adds:
--   business_profile      : the store's business details for vendor forms (legal name, address, EIN, seller's permit,
--                           SAN...). ONE row. Nobody reads the table directly; only the owner, through
--                           business_profile_get(), and every read is logged with the website it was for.
--   business_profile_uses : that log (when, who, which site). The owner sees it in the app.
--   vendors.sites         : extra web addresses a vendor orders through (e.g. Faire's, PRH Self-Service), so the
--                           helper knows which vendor's site is open.
--   ext_vendor_for_host() : which vendor a website belongs to.
--   ext_lookup()          : everything the store knows about the item on a vendor page, in one call: on the shelf,
--                           price, sales (manager and owner), cost and margin (manager and owner), open orders and
--                           customers waiting for it.
--   ext_add_to_order()    : put the item on that vendor's open order in the app (adds the title to the catalog first
--                           if the store has never had it). Never sends anything to the vendor.
--   ext_link_site()       : manager or owner: "this website is vendor X".
--
-- Never stored here: vendor passwords, bank or card numbers, Social Security numbers. The helper never logs in to a
-- vendor site and never presses a vendor's Submit or Checkout button.

-- 1. Business details (owner only)
create table if not exists public.business_profile (
  id              int primary key default 1 check (id = 1),
  legal_name      text check (length(legal_name) <= 160),
  dba             text check (length(dba) <= 160),      -- "doing business as" / store name
  entity_type     text check (length(entity_type) <= 60), -- LLC, sole proprietor, corporation...
  contact_name    text check (length(contact_name) <= 80),
  contact_first   text check (length(contact_first) <= 40),
  contact_last    text check (length(contact_last) <= 40),
  contact_title   text check (length(contact_title) <= 60),
  email           text check (length(email) <= 120),
  phone           text check (length(phone) <= 40),
  website         text check (length(website) <= 200),
  street          text check (length(street) <= 160),
  street2         text check (length(street2) <= 160),
  city            text check (length(city) <= 80),
  state           text check (length(state) <= 40),
  zip             text check (length(zip) <= 20),
  country         text check (length(country) <= 60) default 'United States',
  ship_same       boolean not null default true,       -- ship-to address is the same as above
  ship_street     text check (length(ship_street) <= 160),
  ship_city       text check (length(ship_city) <= 80),
  ship_state      text check (length(ship_state) <= 40),
  ship_zip        text check (length(ship_zip) <= 20),
  ein             text check (ein is null or ein ~ '^[0-9]{2}-?[0-9]{7}$'),
  seller_permit   text check (length(seller_permit) <= 40),  -- state seller's permit / sales tax number (WI: on the S-211)
  resale_state    text check (length(resale_state) <= 40) default 'WI',
  san             text check (san is null or san ~ '^[0-9-]{7,12}$'), -- the store's Standard Address Number (book trade)
  duns            text check (duns is null or duns ~ '^[0-9-]{9,11}$'),
  year_started    int check (year_started between 1800 and 2100),
  store_type      text check (length(store_type) <= 80) default 'Independent bookstore',
  square_feet     int check (square_feet between 0 and 1000000),
  notes           text check (length(notes) <= 600),        -- anything else vendor forms often ask
  updated_at      timestamptz not null default now(),
  updated_by      text default lower(auth.jwt() ->> 'email')
);
comment on table public.business_profile is 'Business details for vendor forms. Owner only, through business_profile_get(). Never passwords, bank, card or SSN.';
alter table public.business_profile enable row level security;
revoke all on public.business_profile from anon, authenticated;

create table if not exists public.business_profile_uses (
  id      bigint generated always as identity primary key,
  at      timestamptz not null default now(),
  by      text not null default lower(coalesce(auth.jwt() ->> 'email','')),
  site    text check (length(site) <= 200),
  purpose text check (length(purpose) <= 40)
);
alter table public.business_profile_uses enable row level security;
revoke all on public.business_profile_uses from anon, authenticated;

-- is_owner() also lives in books.sql and records.sql; same definition, so running any of them again is safe.
create or replace function public.is_owner() returns boolean language sql stable security definer set search_path = public as $$
  select public.is_desk_member() and public.my_role() = 'owner' $$;
revoke all on function public.is_owner() from public, anon;
grant execute on function public.is_owner() to authenticated;

-- Read the details. p_site is the website the details are about to be filled into (logged), or 'app' when the owner
-- opens them in the app.
create or replace function public.business_profile_get(p_site text default 'app', p_purpose text default 'view') returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  if not public.is_owner() then raise exception 'owner-only'; end if;
  insert into public.business_profile_uses (site, purpose)
  values (left(coalesce(nullif(trim(p_site),''),'app'),200), left(coalesce(nullif(trim(p_purpose),''),'view'),40));
  delete from public.business_profile_uses where at < now() - interval '2 years';
  select to_jsonb(b) - 'id' into r from public.business_profile b where id = 1;
  return coalesce(r, '{}'::jsonb);
end $$;
revoke all on function public.business_profile_get(text, text) from public, anon;
grant execute on function public.business_profile_get(text, text) to authenticated;

-- Save the details. Blank fields are saved as blank (the form always sends every field).
create or replace function public.business_profile_save(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare f text; v text;
begin
  if not public.is_owner() then raise exception 'owner-only'; end if;
  insert into public.business_profile (id) values (1) on conflict (id) do nothing;
  foreach f in array array['legal_name','dba','entity_type','contact_name','contact_first','contact_last','contact_title','email','phone',
      'website','street','street2','city','state','zip','country','ship_street','ship_city','ship_state','ship_zip','ein','seller_permit',
      'resale_state','san','duns','store_type','notes'] loop
    if p ? f then
      v := nullif(trim(p->>f), '');
      execute format('update public.business_profile set %I = $1 where id = 1', f) using v;
    end if;
  end loop;
  if p ? 'ship_same' then update public.business_profile set ship_same = coalesce((p->>'ship_same')::boolean, true) where id = 1; end if;
  if p ? 'year_started' then update public.business_profile set year_started = case when p->>'year_started' ~ '^\d{4}$' then (p->>'year_started')::int end where id = 1; end if;
  if p ? 'square_feet' then update public.business_profile set square_feet = case when p->>'square_feet' ~ '^\d{1,7}$' then (p->>'square_feet')::int end where id = 1; end if;
  update public.business_profile set updated_at = now(), updated_by = lower(auth.jwt() ->> 'email') where id = 1;
end $$;
revoke all on function public.business_profile_save(jsonb) from public, anon;
grant execute on function public.business_profile_save(jsonb) to authenticated;

create or replace function public.business_profile_log(p_limit int default 50) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_owner() then raise exception 'owner-only'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('at', u.at, 'by', u.by, 'site', u.site, 'purpose', u.purpose) order by u.at desc)
    from (select * from public.business_profile_uses order by at desc limit least(greatest(coalesce(p_limit,50),1),500)) u), '[]'::jsonb);
end $$;
revoke all on function public.business_profile_log(int) from public, anon;
grant execute on function public.business_profile_log(int) to authenticated;

-- 2. Which vendor is this website?
alter table public.vendors add column if not exists sites text[] not null default '{}';

create or replace function public.ext_host(p_url text) returns text language sql immutable as $$
  select nullif(regexp_replace(regexp_replace(lower(split_part(split_part(regexp_replace(coalesce(p_url,''), '^[a-z]+://', '', 'i'), '/', 1), ':', 1)),
    '^www\.', ''), '[^a-z0-9.-]', '', 'g'), '') $$;

-- A host matches a vendor when it is the same as, or a subdomain of, one of the vendor's sites or links.
-- The longest (most specific) match wins, so "selfservice.penguinrandomhouse.biz" can belong to a different vendor
-- than "penguinrandomhouse.com".
create or replace function public.ext_vendor_for_host(p_host text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare h text := public.ext_host(p_host); r jsonb;
begin
  if not public.is_desk_member() then raise exception 'not-member'; end if;
  if h is null then return null; end if;
  select jsonb_build_object('id', v.id, 'name', v.name, 'status', v.status, 'order_method', v.order_method, 'lead_days', v.lead_days,
           'how_to_order', v.how_to_order, 'min_order', v.min_order,
           'free_freight_over', case when public.role_rank(public.my_role()) >= 3 then v.free_freight_over end,
           'default_discount', case when public.role_rank(public.my_role()) >= 3 then v.default_discount end,
           'matched', s.site)
    into r
    from public.vendors v
    cross join lateral unnest(v.sites || array[public.ext_host(v.website), public.ext_host(v.order_url), public.ext_host(v.stock_check_url),
                                              public.ext_host(v.apply_url)]) as s(site)
    where s.site is not null and s.site <> '' and (h = s.site or h like '%.' || s.site)
    order by length(s.site) desc, (v.status = 'Active') desc, v.name
    limit 1;
  return r;
end $$;
revoke all on function public.ext_vendor_for_host(text) from public, anon;
grant execute on function public.ext_vendor_for_host(text) to authenticated;

create or replace function public.ext_link_site(p_vendor uuid, p_host text) returns void
language plpgsql security definer set search_path = public as $$
declare h text := public.ext_host(p_host);
begin
  if public.role_rank(public.my_role()) < 3 then raise exception 'manager-only'; end if;
  if h is null or h !~ '^[a-z0-9-]+(\.[a-z0-9-]+)+$' then raise exception 'not a website'; end if;
  update public.vendors set sites = array(select distinct s from unnest(array_remove(sites, h)) s) where id <> p_vendor and h = any(sites);
  update public.vendors set sites = array(select distinct s from unnest(sites || h) s order by s), updated_at = now() where id = p_vendor;
  if not found then raise exception 'unknown vendor'; end if;
end $$;
revoke all on function public.ext_link_site(uuid, text) from public, anon;
grant execute on function public.ext_link_site(uuid, text) to authenticated;

-- Fill in the usual ordering sites for vendors the store already has, matched by name. Only adds, never removes.
do $$
declare m record;
begin
  for m in select * from (values
    ('faire', array['faire.com']),
    ('amazon', array['amazon.com']),
    ('penguin', array['penguinrandomhouse.biz','penguinrandomhouse.com','prhcatalog.com']),
    ('prh', array['penguinrandomhouse.biz','penguinrandomhouse.com']),
    ('macmillan', array['us.macmillan.com','macmillan.com','mpsvirginia.com']),
    ('lunar', array['lunardistribution.com']),
    ('simon', array['simonandschuster.com','simonandschuster.biz','simonandschuster.net']),
    ('scholastic', array['scholastic.com']),
    ('bookazine', array['bookazine.com']),
    ('hachette', array['hachettebookgroup.com','hbgusa.com']),
    ('harpercollins', array['harpercollins.com']),
    ('sourcebooks', array['sourcebooks.com']),
    ('norton', array['wwnorton.com']),
    ('ipg', array['ipgbook.com']),
    ('libro', array['libro.fm']),
    ('edelweiss', array['edelweiss.plus'])
  ) as t(word, hosts) loop
    update public.vendors set sites = array(select distinct s from unnest(sites || m.hosts) s order by s)
     where lower(name) like '%' || m.word || '%' and not (sites @> m.hosts);
  end loop;
end $$;

-- 3. Everything about the item on a vendor page, in one call.
--   p_codes : ISBNs, UPCs or SKUs found on the page (best first). ISBN-10s are turned into ISBN-13s.
--   p_title : the product name on the page, used when no code matches (returns a short "did you mean" list).
--   p_host  : the vendor website, to show cost and the open order at THAT vendor.
--   p_cost  : the wholesale price shown on the page, if the helper found one (manager and owner see margin from it).
-- Staff see stock, price, open orders and who is waiting. Managers and the owner also see sales and cost.
create or replace function public.ext_isbn13(p text) returns text language plpgsql immutable as $$
declare d text := upper(regexp_replace(coalesce(p,''), '[^0-9Xx]', '', 'g')); s int := 0; i int;
begin
  if d ~ '^97[89][0-9]{10}$' then return d; end if;
  if d ~ '^[0-9]{9}[0-9X]$' then
    d := '978' || left(d, 9);
    for i in 1..12 loop s := s + substr(d,i,1)::int * case when i % 2 = 0 then 3 else 1 end; end loop;
    return d || ((10 - s % 10) % 10)::text;
  end if;
  return null;
end $$;

create or replace function public.ext_lookup(p_codes text[], p_title text default null, p_host text default null, p_cost numeric default null)
returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
declare see_cost boolean := public.role_rank(public.my_role()) >= 3;
        k text; c text; t public.catalog_titles; vend jsonb; vid uuid; variants bigint[]; st jsonb; sales jsonb;
        shop_cost numeric; price numeric; offer jsonb; orders jsonb; waiting jsonb; guesses jsonb; q text := trim(coalesce(p_title,''));
begin
  if not public.is_desk_member() then raise exception 'not-member'; end if;
  vend := public.ext_vendor_for_host(p_host); vid := (vend->>'id')::uuid;

  -- Find the item: a catalog title, else a Shopify product with that barcode or SKU.
  foreach c in array coalesce(p_codes, '{}') loop
    exit when k is not null;
    c := trim(c); continue when c is null or c = '' or length(c) > 80;
    if public.ext_isbn13(c) is not null and exists (select 1 from public.catalog_titles where item_key = public.ext_isbn13(c)) then k := public.ext_isbn13(c);
    elsif exists (select 1 from public.catalog_titles where upc = regexp_replace(c,'[^0-9]','','g') and length(regexp_replace(c,'[^0-9]','','g')) >= 8) then
      select item_key into k from public.catalog_titles where upc = regexp_replace(c,'[^0-9]','','g') limit 1;
    elsif exists (select 1 from public.catalog_titles where item_key = 'sku:' || c) then k := 'sku:' || c;
    elsif exists (select 1 from public.vendor_offers where vendor_sku = c and (vid is null or vendor_id = vid)) then
      select item_key into k from public.vendor_offers where vendor_sku = c and (vid is null or vendor_id = vid) limit 1;
    elsif exists (select 1 from public.shopify_variants sv where sv.barcode = c or sv.sku = c
                   or (public.ext_isbn13(c) is not null and public.shopify_item_key(sv.barcode, sv.sku) = public.ext_isbn13(c))) then
      select public.shopify_item_key(sv.barcode, sv.sku) into k from public.shopify_variants sv
        where sv.barcode = c or sv.sku = c or (public.ext_isbn13(c) is not null and public.shopify_item_key(sv.barcode, sv.sku) = public.ext_isbn13(c))
        order by sv.status = 'active' desc limit 1;
    end if;
  end loop;

  if k is null then
    -- Nothing matched by code: a short list of likely matches by name, so the person can pick one.
    if length(q) >= 3 then
      select jsonb_agg(g) into guesses from (
        select jsonb_build_object('item_key', x.item_key, 'title', x.title, 'by', x.contributors, 'on_hand', (public.store_stock(x.item_key))->'on_hand') g
        from (select c2.item_key, c2.title, c2.contributors, similarity(c2.title, q) as sim from public.catalog_titles c2
              where c2.title % q or c2.search @@ websearch_to_tsquery('simple', q)
              order by similarity(c2.title, q) desc limit 6) x) y;
    end if;
    return jsonb_build_object('found', false, 'vendor', vend, 'guesses', coalesce(guesses, '[]'::jsonb),
      'isbn', (select public.ext_isbn13(x) from unnest(coalesce(p_codes,'{}')) x where public.ext_isbn13(x) is not null limit 1),
      'role', public.my_role());
  end if;

  select * into t from public.catalog_titles where item_key = k;
  select array_agg(sv.variant_id), max(sv.price) into variants, price from public.shopify_variants sv where public.shopify_item_key(sv.barcode, sv.sku) = k;
  st := public.store_stock(k);
  if see_cost then
    select jsonb_build_object(
        'd30',  coalesce(sum(l.qty) filter (where l.day >= current_date - 30), 0),
        'd90',  coalesce(sum(l.qty) filter (where l.day >= current_date - 90), 0),
        'd365', coalesce(sum(l.qty) filter (where l.day >= current_date - 365), 0),
        'net365', round(coalesce(sum(l.net) filter (where l.day >= current_date - 365), 0), 2),
        'last_sold', max(l.day))
      into sales from public.shopify_order_lines l where l.variant_id = any(coalesce(variants,'{}')) and not l.cancelled;
    select max(sc.cost) into shop_cost from public.shopify_variants sv join public.shopify_costs sc on sc.inventory_item_id = sv.inventory_item_id
      where sv.variant_id = any(coalesce(variants,'{}'));
  end if;
  if vid is not null then
    select jsonb_build_object('availability', o.availability, 'qty', o.qty_available, 'checked_at', o.checked_at, 'vendor_sku', o.vendor_sku,
        'cost', case when see_cost then public.offer_cost(o, t, v, 1) end)
      into offer from public.vendor_offers o join public.vendors v on v.id = o.vendor_id where o.vendor_id = vid and o.item_key = k;
  end if;
  select jsonb_agg(jsonb_build_object('po_number', po.po_number, 'vendor', v.name, 'status', po.status, 'qty', l.qty, 'customer', l.customer,
           'this_vendor', po.vendor_id = vid, 'at', coalesce(po.sent_at, po.created_at)) order by (po.status = 'draft') desc, po.created_at desc)
    into orders from public.purchase_order_lines l join public.purchase_orders po on po.id = l.po_id join public.vendors v on v.id = po.vendor_id
    where l.item_key = k and po.status in ('draft','sent','confirmed') and l.qty_received < l.qty;
  -- Customers waiting: special orders not yet in, and phone-line requests not picked up.
  select jsonb_agg(w) into waiting from (
    select jsonb_build_object('who', l.customer, 'qty', l.qty - l.qty_received, 'how', 'special order ' || po.po_number, 'since', l.added_at) w
      from public.purchase_order_lines l join public.purchase_orders po on po.id = l.po_id
      where l.item_key = k and l.customer is not null and po.status <> 'cancelled' and l.qty_received < l.qty) x;
  if to_regclass('public.phone_requests') is not null then
    execute $q$ select coalesce($1, '[]'::jsonb) || coalesce((select jsonb_agg(jsonb_build_object('who', coalesce(r.name, 'Phone caller'), 'qty', r.qty,
                  'how', 'phone line (' || replace(r.status, '_', ' ') || ')', 'since', r.created_at))
              from public.phone_requests r where r.item_key = $2 and r.status in ('new','quoted','awaiting_deposit','paid','ordered')), '[]'::jsonb) $q$
      into waiting using waiting, k;
  end if;

  return jsonb_build_object(
    'found', true, 'item_key', k, 'role', public.my_role(), 'vendor', vend,
    'title', coalesce(t.title, (select max(sv.product_title) from public.shopify_variants sv where sv.variant_id = any(coalesce(variants,'{}')))),
    'by', t.contributors, 'publisher', t.publisher, 'format', t.format, 'list_price', t.list_price, 'in_catalog', t.item_key is not null,
    'store', st, 'price', price, 'sales', sales,
    'cost', case when see_cost then jsonb_build_object(
        'shopify', shop_cost,
        'this_vendor', offer->'cost',
        'page', p_cost,
        'margin_page', case when p_cost > 0 and price > 0 then round(1 - p_cost / price, 3) end,
        'margin_shopify', case when shop_cost > 0 and price > 0 then round(1 - shop_cost / price, 3) end,
        'special_order_price', case when coalesce(p_cost, (offer->>'cost')::numeric) > 0
                                then public.special_order_price(coalesce(p_cost, (offer->>'cost')::numeric))->'price' end) end,
    'offer', offer, 'orders', coalesce(orders, '[]'::jsonb), 'waiting', coalesce(waiting, '[]'::jsonb));
end $$;
revoke all on function public.ext_lookup(text[], text, text, numeric) from public, anon;
grant execute on function public.ext_lookup(text[], text, text, numeric) to authenticated;

-- 4. Add the item on the page to that vendor's open order in the app. Nothing is sent to the vendor.
--   p : {vendor_id, item_key (from ext_lookup) or isbn/code, title, by, publisher, list_price, cost, vendor_sku, qty, note, customer, url}
-- A title the store has never had is added to the catalog first (ISBN-13, or "sku:<code>" for gifts and sidelines).
-- The page's wholesale price is kept as this vendor's cost for the item only when a manager or the owner adds it.
create or replace function public.ext_add_to_order(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare vid uuid; k text := nullif(trim(p->>'item_key'),''); code text := nullif(trim(p->>'code'),''); po uuid; pon text;
        n_qty int := case when p->>'qty' ~ '^\d{1,4}$' then (p->>'qty')::int else 1 end; cost numeric; lp numeric;
begin
  if not public.is_desk_member() then raise exception 'not-member'; end if;
  begin vid := (p->>'vendor_id')::uuid; exception when others then vid := null; end;
  if vid is null or not exists (select 1 from public.vendors where id = vid) then raise exception 'pick the vendor first'; end if;
  cost := case when p->>'cost' ~ '^\d{1,6}(\.\d{1,2})?$' then (p->>'cost')::numeric end;
  lp := case when p->>'list_price' ~ '^\d{1,6}(\.\d{1,2})?$' then (p->>'list_price')::numeric end;
  if k is null then
    k := coalesce(public.ext_isbn13(p->>'isbn'), public.ext_isbn13(code));
    if k is null and code is not null then k := 'sku:' || left(regexp_replace(code, '\s+', '', 'g'), 80); end if;
  end if;
  if k is null or k !~ '^(97[89][0-9]{10}|sku:.{1,80})$' then raise exception 'no ISBN or item code on this page'; end if;
  if not exists (select 1 from public.catalog_titles where item_key = k) then
    if nullif(trim(p->>'title'),'') is null then raise exception 'needs a title to add a new item'; end if;
    insert into public.catalog_titles (item_key, title, contributors, publisher, list_price, source)
    values (k, left(trim(p->>'title'),400), left(nullif(trim(p->>'by'),''),400), left(nullif(trim(p->>'publisher'),''),160), lp, 'extension')
    on conflict (item_key) do nothing;
  end if;
  -- Remember that this vendor carries it (and, for managers and the owner, the cost on the page). Without a cost or a
  -- vendor SKU a new offer is not made, so the order line is costed from the vendor's usual discount instead of list price.
  if public.role_rank(public.my_role()) < 3 then cost := null; end if;
  if cost is not null or nullif(trim(p->>'vendor_sku'),'') is not null or exists (select 1 from public.vendor_offers where vendor_id = vid and item_key = k) then
  insert into public.vendor_offers as o (vendor_id, item_key, vendor_sku, unit_cost, checked_at, source)
  values (vid, k, left(nullif(trim(p->>'vendor_sku'),''),80), cost, now(), 'extension')
  on conflict (vendor_id, item_key) do update set
    vendor_sku = coalesce(excluded.vendor_sku, o.vendor_sku),
    unit_cost  = coalesce(excluded.unit_cost, o.unit_cost),
    checked_at = now(), updated_at = now();
  end if;
  po := public.add_to_order(vid, k, greatest(n_qty,1), left(nullif(trim(p->>'note'),''),200), left(nullif(trim(p->>'customer'),''),80));
  select po_number into pon from public.purchase_orders where id = po;
  return jsonb_build_object('po_id', po, 'po_number', pon, 'item_key', k,
    'lines', (select count(*) from public.purchase_order_lines l where l.po_id = po),
    'qty', (select l.qty from public.purchase_order_lines l where l.po_id = po and l.item_key = k));
end $$;
revoke all on function public.ext_add_to_order(jsonb) from public, anon;
grant execute on function public.ext_add_to_order(jsonb) to authenticated;

-- 5. The open order at a vendor (for the helper's "Open order" tab).
create or replace function public.ext_open_order(p_vendor uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare see_cost boolean := public.role_rank(public.my_role()) >= 3;
begin
  if not public.is_desk_member() then raise exception 'not-member'; end if;
  return (select jsonb_build_object('po_number', po.po_number, 'po_id', po.id, 'lines', coalesce((select jsonb_agg(jsonb_build_object(
        'item_key', l.item_key, 'title', c.title, 'qty', l.qty, 'customer', l.customer, 'note', l.note, 'vendor_sku', o.vendor_sku,
        'unit_cost', case when see_cost then l.unit_cost end) order by c.title)
      from public.purchase_order_lines l join public.catalog_titles c on c.item_key = l.item_key
      left join public.vendor_offers o on o.vendor_id = po.vendor_id and o.item_key = l.item_key where l.po_id = po.id), '[]'::jsonb))
    from public.purchase_orders po where po.vendor_id = p_vendor and po.status = 'draft');
end $$;
revoke all on function public.ext_open_order(uuid) from public, anon;
grant execute on function public.ext_open_order(uuid) to authenticated;

-- 6. "Bring this page into the app" (AI assist). The helper sends the page's text to the page-assist function, which
--    says what the page is (an order confirmation, invoice, product, price list, form...) and lays out what it would
--    save. The person checks it and presses a button; only then do the functions below save anything.
--    A daily cap keeps the AI cost bounded (default 200 page reads a day for the whole store; change it in page_assist_cap).
create table if not exists public.page_assist_cap (id int primary key default 1 check (id = 1), per_day int not null default 200);
insert into public.page_assist_cap (id) values (1) on conflict (id) do nothing;
create table if not exists public.page_assist_uses (
  id   bigint generated always as identity primary key,
  at   timestamptz not null default now(),
  by   text not null default lower(coalesce(auth.jwt() ->> 'email','')),
  site text check (length(site) <= 200),
  kind text check (length(kind) <= 40)
);
alter table public.page_assist_cap enable row level security;
alter table public.page_assist_uses enable row level security;
revoke all on public.page_assist_cap, public.page_assist_uses from anon, authenticated;

-- Takes one read from today's allowance. Returns how many are left, or raises when none are. Shift leads and up.
create or replace function public.page_assist_take(p_site text, p_kind text default null) returns int
language plpgsql security definer set search_path = public as $$
declare cap int; used int;
begin
  if public.role_rank(public.my_role()) < 2 then raise exception 'lead-only'; end if;
  select per_day into cap from public.page_assist_cap where id = 1;
  select count(*) into used from public.page_assist_uses where at > now() - interval '1 day';
  if used >= coalesce(cap, 200) then raise exception 'daily-limit'; end if;
  insert into public.page_assist_uses (site, kind) values (left(p_site,200), left(p_kind,40));
  delete from public.page_assist_uses where at < now() - interval '90 days';
  return coalesce(cap, 200) - used - 1;
end $$;
revoke all on function public.page_assist_take(text, text) from public, anon;
grant execute on function public.page_assist_take(text, text) to authenticated;

-- Record an order the vendor confirmed (order confirmation, invoice or shipping notice on their site) as a SENT order
-- in the app, so receiving can check it in. Shift leads and up.
--   p : {vendor_id or vendor (name), ref (their order number), day (YYYY-MM-DD), received (true = it already arrived),
--        rows: [{code (ISBN/UPC/SKU), title, by, qty, cost, list_price}], take_off_draft (default true)}
-- The same vendor + order number twice is caught and not recorded again. Items on that vendor's open (draft) order are
-- taken off it, so they are not ordered twice.
create or replace function public.ext_record_order(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare vid uuid; po uuid; pon text; r jsonb; k text; n int := 0; q int; c numeric; lp numeric; dr uuid; took int := 0;
        ref text := left(nullif(trim(p->>'ref'),''),60); see_cost boolean := public.role_rank(public.my_role()) >= 3;
begin
  if public.role_rank(public.my_role()) < 2 then raise exception 'lead-only'; end if;
  begin vid := (p->>'vendor_id')::uuid; exception when others then vid := null; end;
  if vid is null and nullif(trim(p->>'vendor'),'') is not null then vid := public.find_vendor(p->>'vendor'); end if;
  if vid is null or not exists (select 1 from public.vendors where id = vid) then raise exception 'pick the vendor first'; end if;
  if jsonb_typeof(p->'rows') <> 'array' or jsonb_array_length(p->'rows') = 0 then raise exception 'no items to record'; end if;
  if ref is not null then
    select id, po_number into po, pon from public.purchase_orders where vendor_id = vid and vendor_ref = ref and status <> 'cancelled' limit 1;
    if po is not null then return jsonb_build_object('po_id', po, 'po_number', pon, 'lines', 0, 'already', true); end if;
  end if;
  insert into public.purchase_orders (vendor_id, status, method, vendor_ref, sent_at, sent_by, notes)
  values (vid, case when coalesce((p->>'received')::boolean, false) then 'received' else 'sent' end, 'site', ref,
          case when p->>'day' ~ '^\d{4}-\d{2}-\d{2}$' then (p->>'day')::date::timestamptz else now() end,
          lower(coalesce(auth.jwt() ->> 'email','')), 'Recorded from the vendor''s site with the browser helper')
  returning id, po_number into po, pon;
  select id into dr from public.purchase_orders where vendor_id = vid and status = 'draft';
  for r in select * from jsonb_array_elements(p->'rows') loop
    k := coalesce(public.ext_isbn13(r->>'code'), case when nullif(trim(r->>'code'),'') is not null then 'sku:' || left(regexp_replace(trim(r->>'code'),'\s+','','g'),80) end);
    q := case when r->>'qty' ~ '^\d{1,4}$' then (r->>'qty')::int else 0 end;
    continue when k is null or q < 1;
    c := case when r->>'cost' ~ '^\d{1,6}(\.\d{1,4})?$' then round((r->>'cost')::numeric, 2) end;
    lp := case when r->>'list_price' ~ '^\d{1,6}(\.\d{1,4})?$' then round((r->>'list_price')::numeric, 2) end;
    insert into public.catalog_titles (item_key, title, contributors, list_price, source)
    values (k, left(coalesce(nullif(trim(r->>'title'),''), k), 400), left(nullif(trim(r->>'by'),''),400), lp, 'extension')
    on conflict (item_key) do update set list_price = coalesce(public.catalog_titles.list_price, excluded.list_price);
    insert into public.purchase_order_lines as l (po_id, item_key, qty, unit_cost, qty_received)
    values (po, k, least(q, 9999), c, case when coalesce((p->>'received')::boolean, false) then least(q, 9999) else 0 end)
    on conflict (po_id, item_key) do update set qty = least(l.qty + excluded.qty, 9999), qty_received = least(l.qty_received + excluded.qty_received, 9999);
    if c is not null and see_cost then
      insert into public.vendor_offers as o (vendor_id, item_key, unit_cost, checked_at, source) values (vid, k, c, now(), 'extension')
      on conflict (vendor_id, item_key) do update set unit_cost = excluded.unit_cost, checked_at = now(), updated_at = now();
    end if;
    -- carry the customer over from the draft line, then take it off the draft
    if dr is not null and coalesce((p->>'take_off_draft')::boolean, true) then
      update public.purchase_order_lines l set customer = coalesce(l.customer, d.customer), note = coalesce(l.note, d.note)
        from public.purchase_order_lines d where l.po_id = po and l.item_key = k and d.po_id = dr and d.item_key = k;
      delete from public.purchase_order_lines where po_id = dr and item_key = k and qty <= q;
      if found then took := took + 1; end if;
      update public.purchase_order_lines set qty = qty - q where po_id = dr and item_key = k and qty > q;
    end if;
    n := n + 1;
  end loop;
  if n = 0 then raise exception 'no item had a code and a quantity'; end if;
  if dr is not null and not exists (select 1 from public.purchase_order_lines where po_id = dr) then delete from public.purchase_orders where id = dr; end if;
  return jsonb_build_object('po_id', po, 'po_number', pon, 'lines', n, 'off_draft', took);
end $$;
revoke all on function public.ext_record_order(jsonb) from public, anon;
grant execute on function public.ext_record_order(jsonb) to authenticated;

-- Save a vendor's costs from a price list, catalog or cart page (manager and owner). Rows: [{code, title, by, cost, list_price}].
create or replace function public.ext_save_costs(p_vendor uuid, p_rows jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare r jsonb; k text; c numeric; lp numeric; n int := 0;
begin
  if public.role_rank(public.my_role()) < 3 then raise exception 'manager-only'; end if;
  if not exists (select 1 from public.vendors where id = p_vendor) then raise exception 'unknown vendor'; end if;
  for r in select * from jsonb_array_elements(coalesce(p_rows,'[]'::jsonb)) loop
    k := coalesce(public.ext_isbn13(r->>'code'), case when nullif(trim(r->>'code'),'') is not null then 'sku:' || left(regexp_replace(trim(r->>'code'),'\s+','','g'),80) end);
    c := case when r->>'cost' ~ '^\d{1,6}(\.\d{1,4})?$' then round((r->>'cost')::numeric, 2) end;
    lp := case when r->>'list_price' ~ '^\d{1,6}(\.\d{1,4})?$' then round((r->>'list_price')::numeric, 2) end;
    continue when k is null or c is null;
    insert into public.catalog_titles (item_key, title, contributors, list_price, source)
    values (k, left(coalesce(nullif(trim(r->>'title'),''), k), 400), left(nullif(trim(r->>'by'),''),400), lp, 'extension')
    on conflict (item_key) do update set list_price = coalesce(public.catalog_titles.list_price, excluded.list_price);
    insert into public.vendor_offers as o (vendor_id, item_key, unit_cost, list_price, checked_at, source) values (p_vendor, k, c, lp, now(), 'extension')
    on conflict (vendor_id, item_key) do update set unit_cost = excluded.unit_cost, list_price = coalesce(excluded.list_price, o.list_price), checked_at = now(), updated_at = now();
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.ext_save_costs(uuid, jsonb) from public, anon;
grant execute on function public.ext_save_costs(uuid, jsonb) to authenticated;

-- Quick numbers for many items at once (the little badges the helper puts next to each ISBN on a list page).
create or replace function public.ext_badges(p_codes text[]) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare see boolean := public.role_rank(public.my_role()) >= 3;
begin
  if not public.is_desk_member() then raise exception 'not-member'; end if;
  return coalesce((select jsonb_object_agg(x.code, x.j) from (
    select c.code, jsonb_build_object(
      'title', coalesce((select t.title from public.catalog_titles t where t.item_key = c.k),
                        (select max(sv.product_title) from public.shopify_variants sv where public.shopify_item_key(sv.barcode, sv.sku) = c.k)),
      'on_hand', (select sum(sv.on_hand) from public.shopify_variants sv where public.shopify_item_key(sv.barcode, sv.sku) = c.k),
      'sold30', case when see then (select coalesce(sum(l.qty),0) from public.shopify_order_lines l join public.shopify_variants sv on sv.variant_id = l.variant_id
                 where public.shopify_item_key(sv.barcode, sv.sku) = c.k and l.day >= current_date - 30 and not l.cancelled) end,
      'on_order', (select coalesce(sum(l.qty - l.qty_received),0) from public.purchase_order_lines l join public.purchase_orders po on po.id = l.po_id
                 where l.item_key = c.k and po.status in ('draft','sent','confirmed')),
      'waiting', (select count(*) from public.purchase_order_lines l join public.purchase_orders po on po.id = l.po_id
                 where l.item_key = c.k and l.customer is not null and po.status <> 'cancelled' and l.qty_received < l.qty),
      'known', exists (select 1 from public.catalog_titles t where t.item_key = c.k)
               or exists (select 1 from public.shopify_variants sv where public.shopify_item_key(sv.barcode, sv.sku) = c.k)) as j
    from (select distinct code, public.ext_isbn13(code) as k from unnest(p_codes[1:60]) code) c where c.k is not null) x), '{}'::jsonb);
end $$;
revoke all on function public.ext_badges(text[]) from public, anon;
grant execute on function public.ext_badges(text[]) to authenticated;

-- ======================================================================
-- social.sql
-- ======================================================================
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

-- ======================================================================
-- handover.sql
-- ======================================================================
-- Hand-over and first days (app/takeover.js, app/ramp.js). Run after hr.sql and opportunities.sql:
-- Supabase > SQL Editor > New query > paste > Run. Running it again is safe. (Also part 15 of go-live.sql.)
--
-- Shared areas this adds (no table changes, they live in app_docs like the rest):
--   handbook  : "How this store runs": hours, the weekly rhythm, who to call, what only the old manager knew. Everyone reads it.
--   ramp      : each new person's first-days plan and what they have ticked off. Everyone reads it.
--   handmoney : the money picture (sales, rent, payroll, bills, cash, loans). STORE MANAGER AND OWNER ONLY.
-- The app keeps 'handmoney' on the device until this file has run (it asks private_doc('handmoney') first).
-- Every file that defines private_doc lists 'handmoney' too, so running an older file again keeps it private.

create or replace function public.private_doc(k text) returns boolean language sql immutable as $$
  select k in ('pay','trips','writeoffs','costs','safe','staffnotes','hr','decisions','payroll','opps','handmoney','exp','cashflow','custmem','compare','checkup','stays','household','bizplan','building','loanready') $$;
grant execute on function public.private_doc(text) to authenticated;

select public.private_doc('handmoney') as handmoney_private;

-- ======================================================================
-- checkout.sql
-- ======================================================================
-- Checkout: every Shopify POS (and online) sale as a receipt, for the Checkout screen in Downtown Stube.
-- Run after shopify.sql: Supabase > SQL Editor > New query > paste > Run. Running it again is safe.
--
--   shopify_orders : one row per order: when, where (POS location), customer (when the app may read customers),
--                    items, sales after discounts, discounts, tax, tips, total, refunds, and how it was paid
--                    (cash, card, gift card, ...) net of change given and refunds. Store manager and owner only.
--   The line items stay in shopify_order_lines (shopify.sql), joined by order_id.
-- Payments stay in Shopify. This is a read-only copy; nothing here charges a card or changes an order.
-- The first sync after this runs goes back 59 days (Shopify's limit) to fill in receipts, a few hundred orders a run.
-- It also moves the Shopify timer from every 15 to every 5 minutes, so the screen is never far behind.

create table if not exists public.shopify_orders (
  order_id   bigint primary key,
  name       text,                         -- #1234
  day        date not null,                -- the store's local day
  at         timestamptz not null,
  updated_at timestamptz,
  source     text,                         -- pos, web, shopify_draft_order, ...
  location   text,                         -- the POS location
  customer   text,
  items      int not null default 0,
  sales      numeric not null default 0,   -- after discounts, before tax and tips (current, after returns)
  discounts  numeric not null default 0,
  tax        numeric not null default 0,
  tips       numeric not null default 0,
  shipping   numeric not null default 0,
  total      numeric not null default 0,   -- what the customer paid in the end
  refunded   numeric not null default 0,
  status     text,                         -- PAID, REFUNDED, PARTIALLY_REFUNDED, PENDING, ...
  cancelled  boolean not null default false,
  payments   jsonb not null default '[]',  -- [{"method":"Cash","amount":12.50}, ...] after change and refunds
  codes      text[] not null default '{}'  -- discount codes used
);
create index if not exists shopify_orders_day on public.shopify_orders (day);
create index if not exists shopify_orders_at on public.shopify_orders (at desc);

alter table public.shopify_orders enable row level security;
revoke all on public.shopify_orders from anon;
revoke insert, update, delete on public.shopify_orders from authenticated;
grant select on public.shopify_orders to authenticated;
drop policy if exists "managers read orders" on public.shopify_orders;
create policy "managers read orders" on public.shopify_orders for select to authenticated using (public.role_rank(public.my_role()) >= 3);

-- null = receipts not filled in yet: the next sync goes back 59 days once, then sets this.
alter table public.shopify_conn add column if not exists checkout_from timestamptz;

-- Every 5 minutes (was 15). Products still refresh hourly; only sales are checked this often.
select cron.unschedule(jobid) from cron.job where jobname = 'shopify-sync';
select cron.schedule('shopify-sync', '*/5 * * * *', 'select public.shopify_tick()');

-- ======================================================================
-- receipts.sql
-- ======================================================================
-- Receipt photos for Expenses (store managers and the owner). Run once in Supabase > SQL Editor, after sync.sql.
-- Safe to run again. A photo is shrunk on the phone to about 100 KB before it is saved here, one per expense.
-- Kept out of the shared 'exp' area so the expense list stays small and quick to sync.
create table if not exists public.receipts (
  exp_id     text primary key,
  site       text,
  image      text not null check (image like 'data:image/%' and length(image) < 600000),
  taken_by   text not null default lower(coalesce(auth.jwt() ->> 'email', '')),
  created_at timestamptz not null default now()
);
alter table public.receipts enable row level security;
revoke all on public.receipts from anon;
grant select, insert, update, delete on public.receipts to authenticated;
drop policy if exists "managers and owner read receipts" on public.receipts;
create policy "managers and owner read receipts" on public.receipts for select to authenticated
  using (public.is_desk_member() and public.role_rank(public.my_role()) >= 3);
drop policy if exists "managers and owner add receipts" on public.receipts;
create policy "managers and owner add receipts" on public.receipts for insert to authenticated
  with check (public.is_desk_member() and public.role_rank(public.my_role()) >= 3);
drop policy if exists "managers and owner replace receipts" on public.receipts;
create policy "managers and owner replace receipts" on public.receipts for update to authenticated
  using (public.is_desk_member() and public.role_rank(public.my_role()) >= 3)
  with check (public.is_desk_member() and public.role_rank(public.my_role()) >= 3);
drop policy if exists "owner removes receipts" on public.receipts;
create policy "owner removes receipts" on public.receipts for delete to authenticated
  using (public.is_desk_member() and public.my_role() = 'owner');

select count(*) as receipts_saved from public.receipts;

-- ======================================================================
-- server-access.sql
-- ======================================================================
-- Let the server functions (Shopify connect and sync, invites, Ask) read and write the app's tables.
-- Found Dec 2 2026: the server key had no rights on any public table, so "Connect Shopify" lost its sign-in
-- check and came back "expired". Only the server key gets these rights; nothing changes for the web app.
-- Supabase > SQL Editor > New query > paste > Run. Running it again is safe.
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;

-- ======================================================================
-- arrivals.sql
-- ======================================================================
-- "Are my orders all in?": each vendor's claim window, so the app can say "claim by <date>" for anything short or damaged.
-- Run after catalog.sql (it is also inside go-live.sql). Supabase > SQL Editor > New query > paste > Run. Running it again is safe.
--   claim_days : days the vendor gives you to report short or damaged books (counted from claim_from).
--   claim_from : 'receipt' (the day the box arrived) or 'invoice' (the invoice date).
--   claim_how  : one or two lines on where and how to file, shown next to the date.
-- The ship notices themselves stay in the store's own app data ('arrivals'); they carry no prices.

alter table public.vendors add column if not exists claim_days int;
alter table public.vendors add column if not exists claim_from text not null default 'receipt';
alter table public.vendors add column if not exists claim_how text;
do $$ begin
  alter table public.vendors add constraint vendors_claim_days_ck check (claim_days is null or claim_days between 1 and 365);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.vendors add constraint vendors_claim_from_ck check (claim_from in ('receipt','invoice'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.vendors add constraint vendors_claim_how_ck check (claim_how is null or length(claim_how) <= 400);
exception when duplicate_object then null; end $$;

-- Penguin Random House: their order confirmations say 30 days after the books arrive, but older terms said 10.
-- Remind at 10 to be safe; the note keeps the 30 in view. Only fills it in if nobody has set it yet.
update public.vendors
   set claim_days = 10,
       claim_how = 'Report within 10 days to be safe (PRH confirmations say 30 days after the books arrive). In PRH Self-Service open the invoice and click Place Claim at the top; tick Replacement on each line you want resent, no tick means a refund. Help: https://selfservice-help.penguinrandomhouse.biz/invoices-credits-and-claims/'
 where name ilike '%penguin%' and claim_days is null;

-- Staff screens read vendors through vendor_directory; add the claim window (not secret, so everyone signed in sees it).
drop view if exists public.vendor_directory;
create view public.vendor_directory as
  select id, name, kind, status, covers, how_to_order, website, stock_check_url, contact, email, phone,
         min_order, lead_days, notes,
         case when public.role_rank(public.my_role()) >= 3 then terms end as terms,
         case when public.role_rank(public.my_role()) >= 3 then default_discount end as default_discount,
         returnable, free_freight_over, updated_at, order_method, order_url,
         claim_days, claim_from, claim_how
  from public.vendors where public.is_desk_member();
-- Read only. Supabase gives new views every right, and a write to this view would land in vendors as its owner.
revoke all on public.vendor_directory from anon, authenticated;
grant select on public.vendor_directory to authenticated;

-- ======================================================================
-- vendor-feeds.sql
-- ======================================================================
-- Feed inbox: vendor files that arrive on their own (Penguin Random House's daily ONIX title file and in-stock file).
-- Run after catalog.sql (it is also inside go-live.sql). Supabase > SQL Editor > New query > paste > Run. Running it again is safe.
--
-- How it works
--   A private storage bucket 'vendor-feeds', one folder per vendor (prh/, faire/ ...). The vendor delivers into it through
--   Supabase Storage's S3 connection, with an access key the owner creates (Project Settings > Storage > S3 connection).
--   No vendor password is stored anywhere. When a manager or the owner opens the app, new files load into Title search
--   (app/catalog.js, "Feed inbox"), and each file is remembered by its path so it loads once.
--   Free Supabase projects cap one upload at 50 MB; ask the vendor for daily changes (a "delta" feed) rather than the full list.

insert into storage.buckets (id, name, public)
values ('vendor-feeds', 'vendor-feeds', false)
on conflict (id) do nothing;

drop policy if exists "vendor feeds: managers read" on storage.objects;
create policy "vendor feeds: managers read" on storage.objects for select to authenticated
  using (bucket_id = 'vendor-feeds' and public.role_rank(public.my_role()) >= 3);
drop policy if exists "vendor feeds: managers add" on storage.objects;
create policy "vendor feeds: managers add" on storage.objects for insert to authenticated
  with check (bucket_id = 'vendor-feeds' and public.role_rank(public.my_role()) >= 3);

alter table public.catalog_imports add column if not exists feed_path text;
do $$ begin
  alter table public.catalog_imports add constraint catalog_imports_feed_path_len check (feed_path is null or length(feed_path) <= 300);
exception when duplicate_object then null; end $$;
create unique index if not exists catalog_imports_feed_path_key on public.catalog_imports (feed_path) where feed_path is not null;

-- After a feed file has loaded, remember its path so it is not loaded again.
create or replace function public.mark_feed_import(p_import uuid, p_path text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.role_rank(public.my_role()) < 3 then raise exception 'manager-only'; end if;
  update public.catalog_imports set feed_path = null where feed_path = left(p_path, 300) and id <> p_import;
  update public.catalog_imports set feed_path = left(p_path, 300) where id = p_import;
end $$;
revoke all on function public.mark_feed_import(uuid, text) from public, anon;
grant execute on function public.mark_feed_import(uuid, text) to authenticated;

-- ======================================================================
-- order-watch.sql
-- ======================================================================
-- Order and bill emails read automatically, and received stock added to Shopify only after someone confirms the box.
-- Run after catalog.sql, shopify.sql and arrivals.sql (it is also inside go-live.sql). Supabase > SQL Editor > New query >
-- paste > Run. Running it again is safe.
--
-- How it works
--   1. Every 30 minutes the "mailbox" Edge Function (already on its timer, see catalog.sql section 14) also looks for
--      order, shipping, receipt and bill emails from Faire, Penguin Random House, Amazon, eBay, AbeBooks and the banks,
--      in every mailbox that is connected: Zoho Mail (ZOHO_* secrets) and Gmail (GMAIL_* secrets). It only reads.
--      Each new email is kept once in public.order_mail (raw text, 45 days back).
--   2. When a manager or the owner opens the app, app/mailwatch.js reads each new email with the same readers the
--      "Are my orders all in?" and "Bills and accounts" screens use, adds what it found, and marks the email read here.
--      So there is one reader per vendor, and the paste boxes and the automatic path can't disagree.
--   3. Shopify counts change only from "Add to Shopify now" on a box someone checked in. Each add is logged in
--      public.stock_adds under one key per box and title, so pressing it twice never adds twice.
-- Nothing here sends, moves or deletes mail, and no mailbox password is stored (Zoho and Google give a read-only token).

create table if not exists public.order_mail (
  id          uuid primary key default gen_random_uuid(),
  source_id   text not null unique check (length(source_id) <= 200),  -- 'zoho:<message id>' or 'gmail:<message id>'
  mailbox     text not null check (mailbox in ('zoho','gmail')),
  sender      text check (length(sender) <= 200),
  subject     text check (length(subject) <= 300),
  received_at timestamptz not null,
  body        text check (length(body) <= 300000),
  read_at     timestamptz,
  read_by     text,
  result      text check (length(result) <= 500),
  created_at  timestamptz not null default now()
);
create index if not exists order_mail_new on public.order_mail (received_at) where read_at is null;
alter table public.order_mail enable row level security;
revoke all on public.order_mail from anon, authenticated;
grant select on public.order_mail to authenticated;
drop policy if exists "managers read order mail" on public.order_mail;
create policy "managers read order mail" on public.order_mail for select to authenticated using (public.role_rank(public.my_role()) >= 3);

-- The app marks emails read (with what it found) after it has added them.
create or replace function public.order_mail_read(p jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if public.role_rank(public.my_role()) < 3 then raise exception 'manager-only'; end if;
  with x as (select (e->>'id')::uuid id, left(coalesce(e->>'result',''), 500) result from jsonb_array_elements(coalesce(p, '[]'::jsonb)) e limit 500)
  update public.order_mail m set read_at = now(), read_by = lower(auth.jwt() ->> 'email'), result = x.result
    from x where m.id = x.id and m.read_at is null;
  get diagnostics n = row_count; return n;
end $$;
revoke all on function public.order_mail_read(jsonb) from public, anon;
grant execute on function public.order_mail_read(jsonb) to authenticated;

-- Bodies are only needed until they are read; keep the list (sender, subject, what was found) and drop old bodies.
create or replace function public.order_mail_trim() returns void
language sql security definer set search_path = public as $$
  update public.order_mail set body = null where read_at is not null and read_at < now() - interval '30 days' and body is not null;
  delete from public.order_mail where received_at < now() - interval '400 days';
$$;
revoke all on function public.order_mail_trim() from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'order-mail-trim';
    perform cron.schedule('order-mail-trim', '17 4 * * *', 'select public.order_mail_trim()');
  end if;
end $$;

-- Stock added to Shopify from a checked-in box: one row per box and title, so it can't be added twice.
create table if not exists public.stock_adds (
  key         text primary key check (length(key) <= 200),         -- '<box id>:<ISBN or SKU>'
  item_key    text not null check (length(item_key) <= 80),
  qty         int not null check (qty between 1 and 9999),
  ref         text check (length(ref) <= 120),                      -- vendor and order number, for the Shopify history
  variant_id  bigint,
  before_qty  int,
  ok          boolean not null default false,
  note        text check (length(note) <= 300),
  by_email    text default lower(auth.jwt() ->> 'email'),
  at          timestamptz not null default now()
);
alter table public.stock_adds enable row level security;
revoke all on public.stock_adds from anon, authenticated;
grant select on public.stock_adds to authenticated;
drop policy if exists "managers read stock adds" on public.stock_adds;
create policy "managers read stock adds" on public.stock_adds for select to authenticated using (public.role_rank(public.my_role()) >= 3);

-- ======================================================================
-- shelf.sql
-- ======================================================================
-- Shelf count (app/shelf.js): counts read from shelf photos, set in Shopify only after a manager or the owner confirms.
-- Run after order-watch.sql (it is also inside go-live.sql). Supabase > SQL Editor > New query > paste > Run.
-- Running it again is safe. Also run secure.sql again once, so the shelf reader gets its own daily limit (250 photos).
--
-- How it works
--   1. A photo of one shelf goes to the doc-import Edge Function (mode "shelf"). The AI only lists the spines it can
--      read and the ones it can't. Nothing is saved on the server and the photo is not kept.
--   2. The app matches the spines to Shopify titles and shows count differences, gaps, books out of place and the
--      spines to scan by hand. A person fixes anything wrong.
--   3. "Set these counts in Shopify" (shopify-sync action "count", manager or owner) sets each ticked title's on-hand
--      count to what was counted. Each title is logged here once per count, so pressing twice never changes it twice,
--      and a title that sold since the photo is skipped and flagged for a recount.

create table if not exists public.stock_counts (
  key         text primary key check (length(key) <= 200),         -- 'shelf:<count id>:<ISBN or SKU>'
  item_key    text not null check (length(item_key) <= 80),
  section     text check (length(section) <= 80),
  counted     int not null check (counted between 0 and 9999),
  before_qty  int,                                                  -- Shopify on hand just before the change
  variant_id  bigint,
  ok          boolean not null default false,
  note        text check (length(note) <= 300),
  by_email    text default lower(auth.jwt() ->> 'email'),
  at          timestamptz not null default now()
);
alter table public.stock_counts enable row level security;
revoke all on public.stock_counts from anon, authenticated;
grant select on public.stock_counts to authenticated;
drop policy if exists "managers read stock counts" on public.stock_counts;
create policy "managers read stock counts" on public.stock_counts for select to authenticated using (public.role_rank(public.my_role()) >= 3);


-- ######################################################################
-- books.sql
-- ######################################################################
-- Tax-year books for Downtown Stube (Supabase project "shop-steady"). OWNER ONLY.
-- Run after shopify.sql: Supabase > SQL Editor > New query > paste > Run. Running it again is safe.
-- It does not change save_doc or any shared area, so it can run before or after the other SQL files.
--
--   books_years      : one row per tax year: beginning/ending inventory, sales typed in or imported for months
--                      before the Shopify sync started, how each purchase counts (owner's changes), tax rate guess.
--   books_assets     : equipment, fixtures, computers, vehicles and building work, depreciated over years.
--   books_inventory  : what the stock was worth at cost, taken automatically at the end of every month
--                      (Dec 31 is the one the tax return uses) or by the owner any time.
--   books_loans      : Shopify Capital, bank loans, lines of credit and money you put in; books_loan_payments
--                      splits each payment into the deductible fee or interest and the principal.
--   books_sales_month: Shopify sales per month, from the synced sales lines, with the cost of what sold.
-- Only the owner can read or change any of these. Store managers and staff never receive them.
-- Everything here is an estimate to hand to the accountant, not tax advice.

create or replace function public.is_owner() returns boolean language sql stable security definer set search_path = public as $$
  select public.is_desk_member() and public.my_role() = 'owner' $$;
revoke all on function public.is_owner() from public, anon;
grant execute on function public.is_owner() to authenticated;

create table if not exists public.books_years (
  year        int primary key check (year between 2000 and 2100),
  data        jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now(),
  updated_by  text not null default lower(coalesce(auth.jwt() ->> 'email',''))
);
create table if not exists public.books_assets (
  id           uuid primary key default gen_random_uuid(),
  site         text,
  name         text not null check (length(name) between 1 and 160),
  vendor       text,
  bought       date,
  in_service   date not null,
  cost         numeric(12,2) not null check (cost >= 0),
  business_pct numeric(5,2) not null default 100 check (business_pct between 0 and 100),
  class        text not null check (class in ('computer','furniture','vehicle','improvement','building','software','land','systems')),
  method       text not null check (method in ('deminimis','s179','bonus','macrs')),
  exp_id       text,                 -- the expense it came from, if it was logged in Expenses first
  sold_on      date,
  note         text,
  created_at   timestamptz not null default now(),
  created_by   text not null default lower(coalesce(auth.jwt() ->> 'email',''))
);
create table if not exists public.books_inventory (
  id          bigint generated always as identity primary key,
  as_of       date not null,
  kind        text not null default 'auto' check (kind in ('auto','owner','count')),
  units       int not null default 0,
  value_cost  numeric(14,2) not null default 0,
  no_cost     int not null default 0,       -- items in stock with no cost in Shopify (counted as $0)
  note        text,
  taken_at    timestamptz not null default now()
);
create index if not exists books_inventory_as_of on public.books_inventory (as_of);

alter table public.books_years enable row level security;
alter table public.books_assets enable row level security;
alter table public.books_inventory enable row level security;
revoke all on public.books_years, public.books_assets, public.books_inventory from anon;
grant select, insert, update, delete on public.books_years, public.books_assets to authenticated;
grant select, insert, delete on public.books_inventory to authenticated;

drop policy if exists "owner books years" on public.books_years;
create policy "owner books years" on public.books_years for all to authenticated using (public.is_owner()) with check (public.is_owner());
drop policy if exists "owner books assets" on public.books_assets;
create policy "owner books assets" on public.books_assets for all to authenticated using (public.is_owner()) with check (public.is_owner());
drop policy if exists "owner books inventory" on public.books_inventory;
create policy "owner books inventory" on public.books_inventory for all to authenticated using (public.is_owner()) with check (public.is_owner() and kind in ('owner','count'));

-- Loans, advances and money put in: Shopify Capital, bank loans, lines of credit, owner contributions.
--   kind     : capital (Shopify Capital or another advance with one fixed fee), loan (interest), line (line of credit),
--              card (business credit card balance), owner (your own money put in; not income, never deductible)
--   fee      : the fixed fee for an advance (payback = amount + fee). rate: yearly interest rate for a loan, in %.
-- Payments split into interest or fee (deductible as paid) and principal (not deductible).
create table if not exists public.books_loans (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind in ('capital','loan','line','card','owner')),
  lender      text not null check (length(lender) between 1 and 120),
  started     date not null,
  amount      numeric(12,2) not null check (amount >= 0),
  fee         numeric(12,2) not null default 0 check (fee >= 0),
  rate        numeric(6,3) not null default 0 check (rate >= 0 and rate <= 100),
  holdback    numeric(5,2),          -- Shopify Capital: % of daily sales taken for payback
  use_for     text,                  -- what the money paid for (stock, equipment, building work...)
  closed_on   date,
  note        text,
  created_at  timestamptz not null default now()
);
create table if not exists public.books_loan_payments (
  id          uuid primary key default gen_random_uuid(),
  loan_id     uuid not null references public.books_loans(id) on delete cascade,
  paid_on     date not null,
  amount      numeric(12,2) not null,                -- a refund back to you is negative
  interest    numeric(12,2) check (interest >= 0),   -- blank = the app estimates it
  note        text,
  created_at  timestamptz not null default now()
);
create index if not exists books_loan_payments_loan on public.books_loan_payments (loan_id, paid_on);
alter table public.books_loans enable row level security;
alter table public.books_loan_payments enable row level security;
revoke all on public.books_loans, public.books_loan_payments from anon;
grant select, insert, update, delete on public.books_loans, public.books_loan_payments to authenticated;
drop policy if exists "owner books loans" on public.books_loans;
create policy "owner books loans" on public.books_loans for all to authenticated using (public.is_owner()) with check (public.is_owner());
drop policy if exists "owner books loan payments" on public.books_loan_payments;
create policy "owner books loan payments" on public.books_loan_payments for all to authenticated using (public.is_owner()) with check (public.is_owner());

-- Shopify Capital repayments taken straight from Shopify Payments by the shopify-sync function (owner only).
alter table public.shopify_conn add column if not exists capital_at timestamptz;
alter table public.books_loan_payments add column if not exists source_id text;
create unique index if not exists books_loan_payments_source on public.books_loan_payments (source_id) where source_id is not null;
create table if not exists public.shopify_capital_txns (
  id      bigint primary key,
  at      timestamptz not null,
  type    text not null,               -- LENDING_CAPITAL_REMITTANCE, ..._REFUND, ..._REVERSAL
  amount  numeric(12,2) not null       -- as Shopify reports it (a repayment is negative)
);
alter table public.shopify_capital_txns enable row level security;
revoke all on public.shopify_capital_txns from anon;
grant select on public.shopify_capital_txns to authenticated;
drop policy if exists "owner capital txns" on public.shopify_capital_txns;
create policy "owner capital txns" on public.shopify_capital_txns for select to authenticated using (public.is_owner());

-- Adds synced repayments to the owner's Shopify Capital loan that was running on that day. Only days after the
-- newest payment already recorded for that loan are added, so a history typed or loaded by hand is not counted twice.
create or replace function public.books_capital_from_shopify() returns int
language plpgsql security definer set search_path = public as $$
declare n int := 0; r record; lid uuid; last date;
begin
  for r in select t.*, (t.at at time zone 'America/Chicago')::date as day from public.shopify_capital_txns t
           where not exists (select 1 from public.books_loan_payments p where p.source_id = 'shopify:' || t.id) order by t.at loop
    select id into lid from public.books_loans where kind = 'capital' and lender ilike 'Shopify Capital%' and started <= r.day
      order by started desc limit 1;
    if lid is null then continue; end if;
    select max(paid_on) into last from public.books_loan_payments where loan_id = lid and source_id is null;
    if last is not null and r.day <= last then continue; end if;
    insert into public.books_loan_payments (loan_id, paid_on, amount, note, source_id)
      values (lid, r.day, case when r.type in ('LENDING_CAPITAL_REMITTANCE','LENDING_CAPITAL_REFUND_REVERSAL') then abs(r.amount) else -abs(r.amount) end,
              'From Shopify Payments (' || lower(replace(r.type, 'LENDING_CAPITAL_', '')) || ')', 'shopify:' || r.id);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.books_capital_from_shopify() from public, anon, authenticated;

-- Stock value at cost right now, from the Shopify copy (on hand, so items sold but not picked up still count).
create or replace function public.books_stock_value() returns table(units int, value_cost numeric, no_cost int)
language sql stable security definer set search_path = public as $$
  select coalesce(sum(greatest(v.on_hand, 0)), 0)::int,
         round(coalesce(sum(greatest(v.on_hand, 0) * coalesce(c.cost, 0)), 0), 2),
         (count(*) filter (where v.on_hand > 0 and (c.cost is null or c.cost = 0)))::int
  from public.shopify_variants v left join public.shopify_costs c on c.inventory_item_id = v.inventory_item_id
  where coalesce(v.tracked, true) $$;
revoke all on function public.books_stock_value() from public, anon, authenticated;

-- The owner taps "Record stock value now".
create or replace function public.books_snapshot(p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if not public.is_owner() then raise exception 'owner-only'; end if;
  select * into r from public.books_stock_value();
  insert into public.books_inventory (as_of, kind, units, value_cost, no_cost, note)
    values ((now() at time zone 'America/Chicago')::date, 'owner', r.units, r.value_cost, r.no_cost, left(p_note, 200));
  return jsonb_build_object('units', r.units, 'value_cost', r.value_cost, 'no_cost', r.no_cost);
end $$;
revoke all on function public.books_snapshot(text) from public, anon;
grant execute on function public.books_snapshot(text) to authenticated;

-- The timer: last day of every month, late evening store time. Nobody has to remember Dec 31.
create or replace function public.books_month_end() returns void
language plpgsql security definer set search_path = public as $$
declare r record; d date := ((now() at time zone 'America/Chicago') - interval '2 hours')::date;
begin
  if not exists (select 1 from public.shopify_variants) then return; end if;
  select * into r from public.books_stock_value();
  insert into public.books_inventory (as_of, kind, units, value_cost, no_cost, note)
    values (d, 'auto', r.units, r.value_cost, r.no_cost, 'Month-end value from Shopify (on hand x cost)');
end $$;
revoke all on function public.books_month_end() from public, anon, authenticated;
select cron.unschedule(jobid) from cron.job where jobname = 'books-month-end';
-- 05:50 UTC on the 1st = 11:50 PM on the last day in winter (CST), 12:50 AM in summer (CDT). Dated the last day either way.
select cron.schedule('books-month-end', '50 5 1 * *', 'select public.books_month_end()');

-- Shopify sales per month for one year, with what the sold items cost (today's Shopify cost; lines with no cost
-- are counted separately). Owner only.
create or replace function public.books_sales_year(p_year int) returns table(month text, orders int, units int, gross numeric, net numeric, cost numeric, net_with_cost numeric, lines_no_cost int, first_day date, last_day date)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_owner() then raise exception 'owner-only'; end if;
  return query
  select to_char(l.day, 'YYYY-MM'), count(distinct l.order_id)::int, coalesce(sum(l.qty), 0)::int,
         round(coalesce(sum(l.gross), 0), 2), round(coalesce(sum(l.net), 0), 2),
         round(coalesce(sum(l.qty * c.cost) filter (where c.cost > 0), 0), 2),
         round(coalesce(sum(l.net) filter (where c.cost > 0), 0), 2),
         (count(*) filter (where l.net <> 0 and coalesce(c.cost, 0) = 0))::int,
         min(l.day), max(l.day)
  from public.shopify_order_lines l
  left join public.shopify_variants v on v.variant_id = l.variant_id
  left join public.shopify_costs c on c.inventory_item_id = v.inventory_item_id
  where not l.cancelled and l.day >= make_date(p_year, 1, 1) and l.day < make_date(p_year + 1, 1, 1)
  group by 1 order by 1;
end $$;
revoke all on function public.books_sales_year(int) from public, anon;
grant execute on function public.books_sales_year(int) to authenticated;

select public.is_owner() as you_are_owner, (select count(*) from cron.job where jobname = 'books-month-end') as month_end_timer;

-- ######################################################################
-- handover.sql
-- ######################################################################
-- Hand-over and first days (app/takeover.js, app/ramp.js). Run after hr.sql and opportunities.sql:
-- Supabase > SQL Editor > New query > paste > Run. Running it again is safe. (Also part 15 of go-live.sql.)
--
-- Shared areas this adds (no table changes, they live in app_docs like the rest):
--   handbook  : "How this store runs": hours, the weekly rhythm, who to call, what only the old manager knew. Everyone reads it.
--   ramp      : each new person's first-days plan and what they have ticked off. Everyone reads it.
--   handmoney : the money picture (sales, rent, payroll, bills, cash, loans). STORE MANAGER AND OWNER ONLY.
-- The app keeps 'handmoney' on the device until this file has run (it asks private_doc('handmoney') first).
-- Every file that defines private_doc lists 'handmoney' too, so running an older file again keeps it private.

create or replace function public.private_doc(k text) returns boolean language sql immutable as $$
  select k in ('pay','trips','writeoffs','costs','safe','staffnotes','hr','decisions','payroll','opps','handmoney','exp','cashflow','custmem','compare','checkup','stays','household','bizplan','building','loanready') $$;
grant execute on function public.private_doc(text) to authenticated;

select public.private_doc('handmoney') as handmoney_private;

-- ######################################################################
-- secure.sql
-- ######################################################################
-- Security pass, Dec 3 2026, for Downtown Stube (Supabase project "shop-steady").
-- Run LAST, after go-live.sql and every other file: Supabase > SQL Editor > New query > paste > Run.
-- All or nothing, and running it again is safe. If setup.sql or sync.sql is ever run again, run this file again
-- after it (they define older versions of is_desk_member() and my_role()).
--
-- What it adds:
--   1. Two-step sign-in (a 6-digit code from an authenticator app) for the owner and store managers.
--      Anyone can turn it on for their own login under Settings > Sign-in safety. The owner can then REQUIRE it:
--      a manager or owner login that has not finished the second step is treated as Staff by the database
--      (no private areas, money, HR, payroll, business details or owner tools) until it does.
--      The owner can only switch the requirement on or off from a login that has finished two-step sign-in, so the
--      owner can't lock themselves out by accident and a stolen password alone can't switch it off. Locked out anyway (lost phone)? In this SQL Editor run:
--        update public.security_settings set require_mfa = false;
--   2. Staff and shift-lead saves can't wipe out a shared area: a save that throws away more than half of an area
--      bigger than 4 KB is refused (a store manager or the owner can still do big clean-ups, and every earlier copy is
--      kept for the owner under lockdown.sql).
--   3. Time clock records are protected: a staff or shift-lead login can add a punch for right now and clock out or
--      take a break on an open punch, but can't remove, backdate or change a finished punch. Managers still fix
--      punches in the app, and the fix keeps the original times. A time that is too old or runs into another one (a phone
--      that was offline) is not refused: it waits for a manager's OK, and the rest of the save goes through.
--   4. Daily AI limits for "Polish this note" and "Read a document" (doc-import), per person, like Ask.
--   5. security_status(): the owner's checklist in the app shows which protections are live in this database.
--   6. Front desk logins no longer see other people's clock hours, item costs or expenses (read_docs()).
--   7. Dec 24: below store manager, a login also no longer gets coworkers' old Team voice posts and check-ins, incident
--      reports, or finished drawer counts. Its saves keep what it couldn't see. Team levels, clock settings, managers'
--      own times and own pay are held by the database too: a change that isn't theirs to make is quietly put back.


-- 1. Two-step sign-in --------------------------------------------------------------------------------------------
create table if not exists public.security_settings (
  id          int primary key default 1 check (id = 1),
  require_mfa boolean not null default false,
  changed_at  timestamptz,
  changed_by  text
);
insert into public.security_settings (id) values (1) on conflict (id) do nothing;
alter table public.security_settings enable row level security;
revoke all on public.security_settings from anon, authenticated;

-- Connected AI apps (Claude, ChatGPT; supabase/ai-connect.sql). What such an app holds is the person's own sign-in, marked
-- with a client_id. By itself it now counts as nobody here: no records, files or functions. Only store-mcp, our own server
-- function with its short list of tools, adds the pass below, which the AI app never sees. So an AI app can't go around
-- store-mcp, the owner's switch or the level cap. To change the pass: delete the row, then run this file again.
create table if not exists public.ai_pass (
  id   int primary key default 1 check (id = 1),
  pass text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') check (length(pass) >= 40)
);
insert into public.ai_pass (id) values (1) on conflict (id) do nothing;
alter table public.ai_pass enable row level security;
revoke all on public.ai_pass from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then grant select on public.ai_pass to service_role; end if;
end $$;
create or replace function public.ai_app() returns boolean language sql stable as $$ select auth.jwt() ? 'client_id' $$;
create or replace function public.ai_app_ok() returns boolean language plpgsql stable security definer set search_path = public as $$
begin
  if not coalesce(public.ai_app(), false) then return true; end if; -- a person in the app
  return coalesce((select p.pass = nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-store-pass' from public.ai_pass p where p.id = 1), false);
exception when others then return false;
end $$;
revoke all on function public.ai_app(), public.ai_app_ok() from public, anon;
grant execute on function public.ai_app() to authenticated;

-- the role on the access list, whatever the sign-in strength
create or replace function public.listed_role() returns text language sql stable security definer set search_path = public as $$
  select role from public.desk_members where email = lower(coalesce(auth.jwt() ->> 'email', '')) and public.ai_app_ok() $$;
create or replace function public.is_desk_member() returns boolean language sql stable security definer set search_path = public as $$
  select public.listed_role() is not null $$;
revoke all on function public.listed_role() from public, anon;

create or replace function public.mfa_done() returns boolean language sql stable as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2' $$;

-- Every check in the database goes through my_role(). With the requirement on, a manager or owner who has not
-- finished the second step counts as staff.
create or replace function public.my_role() returns text language sql stable security definer set search_path = public as $$
  select case
    when r in ('manager','owner') and not public.mfa_done()
         and coalesce((select require_mfa from public.security_settings where id = 1), false) then 'staff'
    else r end
  from (select public.listed_role() as r) x $$;
revoke all on function public.my_role() from public, anon;
grant execute on function public.my_role() to authenticated;

-- what the app shows on Sign-in safety
create or replace function public.mfa_status() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'required', coalesce((select require_mfa from public.security_settings where id = 1), false),
    'listed_role', public.listed_role(),
    'role', public.my_role(),
    'done', public.mfa_done())
  where public.is_desk_member() $$;
revoke all on function public.mfa_status() from public, anon;
grant execute on function public.mfa_status() to authenticated;

create or replace function public.set_require_mfa(p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.listed_role() is distinct from 'owner' then raise exception 'owner-only'; end if;
  -- both ways need a finished second step: a stolen password alone can't switch it off
  if not public.mfa_done() then raise exception 'mfa-first'; end if;
  update public.security_settings set require_mfa = coalesce(p_on, false), changed_at = now(),
         changed_by = lower(coalesce(auth.jwt() ->> 'email', '')) where id = 1;
end $$;
revoke all on function public.set_require_mfa(boolean) from public, anon;
grant execute on function public.set_require_mfa(boolean) to authenticated;

-- 2 and 3. Guards on saves by staff and shift leads ----------------------------------------------------------------
-- a time, or null when it isn't one (one odd old record must not stop everyone else's saves)
create or replace function public.ts_of(t text) returns timestamptz language plpgsql stable as $$
begin return t::timestamptz; exception when others then return null; end $$;

-- is this person on that team list? t is one location's list
create or replace function public.team_has(t jsonb, pid text) returns boolean language sql immutable as $$
  select exists (select 1 from jsonb_array_elements(case when jsonb_typeof(t) = 'array' then t else '[]'::jsonb end) x where x ->> 'id' = pid) $$;

-- do two punches belong to the same person? By team id. A punch with no id, or an id nobody on the team has, goes by name,
-- the way Timesheets counts it. Two people with one name stay two people.
create or replace function public.same_puncher(a jsonb, b jsonb, t jsonb) returns boolean language sql immutable as $$
  select case when a ->> 'pid' = b ->> 'pid' then true
    when public.team_has(t, a ->> 'pid') and public.team_has(t, b ->> 'pid') then false
    else lower(trim(a ->> 'who')) = lower(trim(b ->> 'who')) end $$;

-- how long a new punch runs into this person's other punches (an open one runs until now)
create or replace function public.punch_overlap(q jsonb, others jsonb, t jsonb) returns interval language sql stable as $$
  select coalesce(sum(greatest(interval '0',
      least(coalesce(public.ts_of(q ->> 'out'), now()), coalesce(public.ts_of(x.value ->> 'out'), now()))
      - greatest(public.ts_of(q ->> 'in'), public.ts_of(x.value ->> 'in')))), interval '0')
  from jsonb_array_elements(others) x
  -- punches that ended long before this one started are skipped by their date alone (reading a time costs more)
  where (x.value ->> 'out' is null or x.value ->> 'out' !~ '^\d{4}-\d\d-\d\dT' or left(x.value ->> 'out', 10) >= (select to_char(public.ts_of(q ->> 'in') - interval '2 days', 'YYYY-MM-DD')))
    and public.same_puncher(q, x.value, t) $$;

-- What is left on each side once identical punches are paired up: {old: [punch], new: [{p: punch, i: place, from 1}]}.
-- One sort, so a clock with years of punches on it still saves in well under a second.
create or replace function public.punch_diff(ol jsonb, nl jsonb) returns jsonb language sql immutable as $$
  with e as (select 1 side, value p, i from jsonb_array_elements(ol) with ordinality x(value, i) union all select 2, value, i from jsonb_array_elements(nl) with ordinality x(value, i)),
  k as (select side, p, i, row_number() over (partition by p, side order by i) rn from e),
  c as (select side, p, i, count(*) over (partition by p, rn) both_sides from k)
  select jsonb_build_object('old', coalesce(jsonb_agg(p order by i) filter (where side = 1), '[]'::jsonb),
    'new', coalesce(jsonb_agg(jsonb_build_object('p', p, 'i', i) order by i) filter (where side = 2), '[]'::jsonb)) from c where both_sides = 1 $$;

-- A clock time the way the app writes it: whole, with its time zone ("...T15:04:05.000Z"). Without the zone the same text is
-- a different hour here and on the screen, and a word like "now" stops a screen. Anything else is null.
create or replace function public.clock_ts(t text) returns timestamptz language sql stable as $$
  select case when t ~ '^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d:[0-5]\d(\.\d+)?(Z|[+-]\d\d:\d\d)$' then public.ts_of(t) end $$;
create or replace function public.clock_text(t timestamptz) returns text language sql immutable as $$
  select to_char(t at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') $$;

-- the breaks on a punch after a save. A finished break already there stays as it was (30 minutes or more is unpaid), one
-- still running can be ended but not dropped, and clocking out ends it, like the app does.
create or replace function public.breaks_keep(ob jsonb, nb jsonb, tout text) returns jsonb language sql stable as $$
  with o as (select value v, i from jsonb_array_elements(case when jsonb_typeof(ob) = 'array' then ob else '[]'::jsonb end) with ordinality x(value, i)),
  n as (select value v, i from jsonb_array_elements(case when jsonb_typeof(nb) = 'array' then nb else '[]'::jsonb end) with ordinality x(value, i)),
  a as (select n.v, n.i from n where exists (select 1 from o where o.v = n.v)
          or (public.clock_ts(n.v ->> 's') is not null and (n.v ->> 'e' is null or public.clock_ts(n.v ->> 'e') >= public.clock_ts(n.v ->> 's'))
              and not exists (select 1 from o where o.v ->> 's' = n.v ->> 's' and o.v ->> 'e' is not null))),
  k as (select v, i from a union all select o.v, 100000 + o.i from o
         where not exists (select 1 from a where a.v = o.v or (o.v ->> 'e' is null and a.v ->> 's' = o.v ->> 's')))
  select case when nb is null and not exists (select 1 from k) then null else
    coalesce(jsonb_agg(case when tout is not null and v ->> 'e' is null and jsonb_typeof(v) = 'object' then v || jsonb_build_object('e', tout) else v end order by i), '[]'::jsonb) end from k $$;

-- are the times on this punch fit to store? p: the same punch before, whose own odd old times may stay
create or replace function public.clock_ok(q jsonb, p jsonb) returns boolean language sql stable as $$
  select (public.clock_ts(q ->> 'in') is not null or coalesce(q ->> 'in' = p ->> 'in', false))
     and (q ->> 'out' is null or public.clock_ts(q ->> 'out') is not null or coalesce(q ->> 'out' = p ->> 'out', false))
     and not exists (select 1 from jsonb_array_elements(case when jsonb_typeof(q -> 'breaks') = 'array' then q -> 'breaks' else '[]'::jsonb end) b
        where (public.clock_ts(b.value ->> 's') is null or (b.value ->> 'e' is not null and public.clock_ts(b.value ->> 'e') is null)) and not coalesce(p -> 'breaks' @> jsonb_build_array(b.value), false)) $$;

-- the same person's punches at the other locations. Two people with one name, each on their own location's list, stay two.
create or replace function public.punch_elsewhere(q jsonb, a jsonb, s text, team jsonb) returns jsonb language sql stable as $$
  select coalesce(jsonb_agg(x.value), '[]'::jsonb) from jsonb_each(a) e, jsonb_array_elements(case when jsonb_typeof(e.value) = 'array' then e.value else '[]'::jsonb end) x
   where e.key <> s and (x.value ->> 'pid' = q ->> 'pid' or (lower(trim(x.value ->> 'who')) = lower(trim(q ->> 'who'))
     and not (public.team_has(team -> s, q ->> 'pid') and public.team_has(team -> e.key, x.value ->> 'pid')))) $$;

-- A clock time that can't go straight in, as an ask on the "waiting for an OK" list (app/shifts.js okList), or null when
-- there is nothing to ask. kind: add (a new punch q) or fix (p changed to q). theirs: a manager's own, only the owner answers.
create or replace function public.clock_ask(kind text, p jsonb, q jsonb, pid text, who text, theirs boolean, note text) returns jsonb language plpgsql volatile as $$
declare i timestamptz := coalesce(public.clock_ts(q ->> 'in'), public.ts_of(q ->> 'in')); o timestamptz := coalesce(public.clock_ts(q ->> 'out'), public.ts_of(q ->> 'out'));
        ti text; tou text; soon timestamptz := now() + interval '5 minutes'; why text := coalesce(q #>> '{edits,-1,why}', q #>> '{added,why}', '');
begin
  if i is null or (q ->> 'out' is not null and o is null) then return null; end if;
  if i in ('infinity', '-infinity') or o in ('infinity', '-infinity') then return null; end if;
  ti := case when public.clock_ts(q ->> 'in') is null then public.clock_text(i) else q ->> 'in' end; tou := case when public.clock_ts(q ->> 'out') is null then public.clock_text(o) else q ->> 'out' end;
  if i > soon and o is null then return null; end if; -- the device's clock is ahead: the app says so, and they clock in again
  if o > soon then
    if i > soon then i := now() - (o - i); ti := public.clock_text(i); end if;
    tou := public.clock_text(now()); o := now(); note := 'The clock on that device was ahead. Check the times with them.'; end if;
  if o <= i then return null; end if;
  -- the same clock-out from two devices, a minute or two apart, is not worth asking about
  if kind = 'fix' and not theirs and public.ts_of(p ->> 'in') is not null and abs(extract(epoch from i - public.ts_of(p ->> 'in'))) <= 300
     and (o is null or abs(extract(epoch from o - public.ts_of(p ->> 'out'))) <= 300) then return null; end if;
  if kind = 'fix' and theirs and q ->> 'in' is not distinct from p ->> 'in' and q ->> 'out' is not distinct from p ->> 'out' then return null; end if;
  return jsonb_build_object('id', 'ask-' || gen_random_uuid(), 'kind', kind, 'pu', case kind when 'fix' then p ->> 'id' else nullif(q ->> 'id', '') end,
    'pid', pid, 'who', case kind when 'fix' then p ->> 'who' else q ->> 'who' end, 'in', ti, 'out', tou,
    'why', case when why = '' and not theirs then note else why end, 'by', who, 'at', public.clock_text(now())) || case when theirs then '{}'::jsonb else '{"late":true}'::jsonb end;
end $$;

-- The time clock after a save by someone below owner. o, n: every location's punches before and after; s: this location.
--   staff, shift lead : clock in now (or up to 16 hours ago, for a device that was offline), take a break, clock out.
--   store manager     : anyone's times, except their own finished ones and time added for themselves (mine: their team ids,
--                       names: their names).
-- Nothing is refused, because one odd punch would take the good ones in the same save with it. What can't go straight in (too
-- old, on top of other time, no time zone, a finished punch changed) is taken out, the old one stays, and it becomes an ask.
-- Returns {punches, asks}. One sort and a few passes, so years of punches still save in well under a second.
create or replace function public.clock_keep(o jsonb, n jsonb, s text, team jsonb, r int, mine text[], names text[], who text) returns jsonb language plpgsql volatile as $$
declare ol jsonb := case when jsonb_typeof(o -> s) = 'array' then o -> s else '[]'::jsonb end; nl jsonb := case when jsonb_typeof(n -> s) = 'array' then n -> s else '[]'::jsonb end;
        t jsonb := team -> s; fix jsonb := '{}'::jsonb; asks jsonb := '[]'::jsonb; fresh jsonb := '[]'::jsonb; gone jsonb; rest jsonb; near jsonb; d jsonb; e record; q jsonb; p jsonb; b jsonb; hit int;
        theirs boolean; soon timestamptz := now() + interval '5 minutes'; tin timestamptz; tout timestamptz; note text;
        again constant text := 'Two devices have different times for this one, or it was sent late.';
        free constant text[] := array['out','outVia','outBy','breaks']; -- fix: place in the list, and what goes there instead (null: nothing)
begin
  if ol = nl then return jsonb_build_object('punches', nl, 'asks', asks); end if;
  d := public.punch_diff(ol, nl); gone := d -> 'old';
  -- 1. punches that were there before
  for e in select value -> 'p' as q, (value ->> 'i')::int as i from jsonb_array_elements(d -> 'new') loop
    q := e.q; hit := null;
    if jsonb_typeof(q) is distinct from 'object' then fix := fix || jsonb_build_object(e.i::text, null); continue; end if;
    -- by id; an old open punch with no id by everything else on it
    select x.i::int - 1, x.value into hit, p from jsonb_array_elements(gone) with ordinality x(value, i) where jsonb_typeof(x.value) = 'object'
       and case when coalesce(q ->> 'id', '') <> '' then x.value ->> 'id' = q ->> 'id' else coalesce(x.value ->> 'id', '') = '' and x.value ->> 'out' is null and (x.value - free) = (q - free) end
     order by (x.value ->> 'out' is null and (x.value - free) = (q - free)) desc, x.i limit 1;
    if hit is null then fresh := fresh || jsonb_build_array(jsonb_build_object('p', q, 'i', e.i)); continue; end if;
    gone := gone - hit; theirs := r = 3 and (public.punch_is(p, t, mine, names) or public.punch_is(q, t, mine, names));
    if r = 3 and not theirs then
      if public.clock_ok(q, p) then continue; end if;
    elsif p ->> 'out' is null and (q - free) = (p - free) then
      tin := public.ts_of(p ->> 'in'); tout := public.clock_ts(q ->> 'out');
      if q ->> 'out' is null or (tout >= coalesce(tin, tout) and tout <= soon) then
        b := public.breaks_keep(p -> 'breaks', q -> 'breaks', q ->> 'out');
        if b is distinct from q -> 'breaks' then fix := fix || jsonb_build_object(e.i::text, q || jsonb_build_object('breaks', b)); end if;
        continue;
      end if;
    end if;
    fix := fix || jsonb_build_object(e.i::text, p);
    -- a coworker's punch handed to themselves is just put back
    if theirs and not public.punch_is(p, t, mine, names) then continue; end if;
    b := public.clock_ask('fix', p, q, coalesce(p ->> 'pid', case when theirs then mine[1] end), who, theirs, again); if b is not null then asks := asks || jsonb_build_array(b); end if;
  end loop;
  -- what went missing goes back (a manager may take out somebody else's)
  if r = 3 then select coalesce(jsonb_agg(value order by i), '[]'::jsonb) into gone from jsonb_array_elements(gone) with ordinality x(value, i) where public.punch_is(value, t, mine, names); end if;
  -- 2. new ones, the earliest first
  if fresh <> '[]'::jsonb then
    select coalesce(jsonb_agg(coalesce(fix -> x.i::text, x.value)), '[]'::jsonb) || gone into rest from jsonb_array_elements(nl) with ordinality x(value, i)
     where x.i not in (select (f.value ->> 'i')::bigint from jsonb_array_elements(fresh) f) and fix -> x.i::text is distinct from 'null'::jsonb;
    for e in select value -> 'p' as q, (value ->> 'i')::int as i from jsonb_array_elements(fresh) order by value #>> '{p,in}', (value ->> 'i')::int loop
      q := e.q; theirs := r = 3 and public.punch_is(q, t, mine, names); p := null;
      if r = 3 and not theirs and public.clock_ok(q, null) then rest := rest || jsonb_build_array(q); continue; end if;
      if coalesce(q ->> 'id', '') <> '' then select x.value into p from jsonb_array_elements(rest) x where x.value ->> 'id' = q ->> 'id' limit 1; end if;
      if p is not null then -- that id is taken: the one already there stays
        fix := fix || jsonb_build_object(e.i::text, null);
        if theirs and not public.punch_is(p, t, mine, names) then continue; end if;
        b := public.clock_ask('fix', p, q, coalesce(p ->> 'pid', case when theirs then mine[1] end), who, theirs, again); if b is not null then asks := asks || jsonb_build_array(b); end if;
        continue;
      end if;
      tin := public.clock_ts(q ->> 'in'); tout := public.clock_ts(q ->> 'out'); note := null;
      if coalesce(q ->> 'id', '') = '' or q ? 'edits' or q ? 'added' or tin is null or (q ->> 'out' is not null and tout is null) then note := 'This one came in without all its details. Check the times with them.';
      elsif tin > soon or tout > soon or tout < tin then note := 'The times on that device look wrong. Check them with them.';
      elsif tin < now() - interval '16 hours' then note := 'Sent late, from a device that was offline.';
      else
        near := rest || public.punch_elsewhere(q, n, s, team);
        if (tout is null and exists (select 1 from jsonb_array_elements(near) x where x.value ->> 'out' is null and public.same_puncher(q, x.value, t)))
           or public.punch_overlap(q, near, t) > interval '5 minutes' then note := 'It runs into another clock-in of theirs. An OK pays both.'; end if;
      end if;
      if note is null then
        b := public.breaks_keep(null, q -> 'breaks', q ->> 'out');
        if b is distinct from q -> 'breaks' then q := q || jsonb_build_object('breaks', b); fix := fix || jsonb_build_object(e.i::text, q); end if;
        rest := rest || jsonb_build_array(q); continue;
      end if;
      fix := fix || jsonb_build_object(e.i::text, null);
      b := public.clock_ask('add', null, q, coalesce(q ->> 'pid', case when theirs then mine[1] end), who, theirs, note); if b is not null then asks := asks || jsonb_build_array(b); end if;
    end loop;
  end if;
  if fix <> '{}'::jsonb then
    select coalesce(jsonb_agg(coalesce(fix -> x.i::text, x.value) order by x.i) filter (where fix -> x.i::text is distinct from 'null'::jsonb), '[]'::jsonb)
      into nl from jsonb_array_elements(nl) with ordinality x(value, i); end if;
  return jsonb_build_object('punches', nl || gone, 'asks', asks);
end $$;

-- The team list after a save by someone below owner. Levels on the shared tablet come from this list, so a clerk must not be
-- able to make themselves the owner. Nothing is refused: what isn't theirs to change keeps its old value.
--   staff, shift lead : people already on the list stay as they were (only the leaving-checklist mark may change). Someone new is staff.
--   store manager     : can't make anyone owner, or change or remove an owner. Their own entry can't be taken off or renamed (a
--                       login that isn't linked is known by that name), and its old "rate" stays. Once they are marked as left, or
--                       have a last day, only someone else can take that off. A new manager needs the owner's OK
--                       (the app asks), so someone added or raised to manager here is a shift lead or keeps their level, unless
--                       the list has no manager or owner yet.
create or replace function public.team_keep(ol jsonb, nl jsonb, r int, mine text[]) returns jsonb language sql immutable as $$
  with o as (select e.value p, e.i, e.value ->> 'id' id, lower(trim(e.value ->> 'n')) nm from jsonb_array_elements(case when jsonb_typeof(ol) = 'array' then ol else '[]'::jsonb end) with ordinality e(value, i)),
  n as (select distinct on (coalesce(e.value ->> 'id', '#' || e.i)) e.value p, e.i, e.value ->> 'id' id, lower(trim(e.value ->> 'n')) nm
        from jsonb_array_elements(case when jsonb_typeof(nl) = 'array' then nl else '[]'::jsonb end) with ordinality e(value, i)
        where jsonb_typeof(e.value) = 'object' order by coalesce(e.value ->> 'id', '#' || e.i), e.i),
  first as (select not exists (select 1 from o where o.p ->> 'tier' in ('manager','owner') and coalesce(o.p ->> 'left', '') in ('', 'false')) yes),
  held as (select o.*, n.p np, n.i ni from o left join n on n.id = o.id or (o.id is null and n.id is null and n.nm = o.nm)),
  x as (
    select coalesce(h.ni::numeric, h.i + 0.5) ord,
      case when r < 3 or h.p ->> 'tier' = 'owner' then h.p || coalesce((select jsonb_build_object('accessList', h.np -> 'accessList') where h.np ? 'accessList'), '{}'::jsonb)
           else (case when h.np ->> 'tier' = 'owner' or (h.np ->> 'tier' = 'manager' and h.p ->> 'tier' is distinct from 'manager' and not first.yes) then (h.np - 'tier') || coalesce((select jsonb_build_object('tier', h.p -> 'tier') where h.p ? 'tier'), '{}'::jsonb) else h.np end)
                - (case when h.id = any(mine) then 'rate' else '' end)
                || case when h.id = any(mine) and h.p ? 'rate' then jsonb_build_object('rate', h.p -> 'rate') else '{}'::jsonb end
                || case when h.id = any(mine) and h.p ? 'n' then jsonb_build_object('n', h.p -> 'n') else '{}'::jsonb end
                || case when h.id = any(mine) then (select coalesce(jsonb_object_agg(k, h.p -> k), '{}'::jsonb) from unnest(array['left','leaving']) k where coalesce(h.p ->> k, '') not in ('', 'false')) else '{}'::jsonb end end p
    from (select h.p, h.i, h.id, h.nm, h.ni, case when h.np is null and r = 3 and h.id = any(mine) then h.p else h.np end np from held h) h, first
   where h.np is not null or r < 3 or h.p ->> 'tier' = 'owner'
    union all
    -- new people; the same person sent back under a new id is not new
    select n.i, case when r < 3 then (n.p - 'rate') || '{"tier":"staff"}'::jsonb when n.p ->> 'tier' in ('owner','manager') then n.p || jsonb_build_object('tier', case when first.yes then 'manager' else 'lead' end) else n.p end
    from n, first where not exists (select 1 from o where o.id = n.id or (o.id is null and n.id is null and o.nm = n.nm))
      and not (r < 3 and exists (select 1 from held h where h.np is null and h.nm = n.nm)))
  select coalesce(jsonb_agg(p order by ord), '[]'::jsonb) from x $$;

-- is this punch theirs? by team id, or by name when it has no id the team knows
create or replace function public.punch_is(p jsonb, t jsonb, mine text[], names text[]) returns boolean language sql immutable as $$
  select coalesce(p ->> 'pid' = any(mine), false) or (lower(trim(p ->> 'who')) = any(names) and not public.team_has(t, p ->> 'pid')) $$;

-- The "waiting for an OK" list. Staff and leads don't touch it. A manager can add an ask, and answers the ones about other
-- people's late clock times ("late"); their own only the owner answers. add: the asks this save itself made. The same one sent
-- again is not asked twice, and a later time for the same punch replaces the ask that still waits.
create or replace function public.asks_keep(ol jsonb, nl jsonb, r int, t jsonb, mine text[], names text[], who text, add jsonb) returns jsonb language plpgsql stable as $$
declare out jsonb; a jsonb; hit int; was jsonb;
begin
  ol := case when jsonb_typeof(ol) = 'array' then ol else '[]'::jsonb end; nl := case when r = 3 and jsonb_typeof(nl) = 'array' then nl else '[]'::jsonb end;
  select coalesce(jsonb_agg(case when y.value ->> 'late' = 'true' and y.value ->> 'done' is null and x.v ->> 'done' in ('ok','no') and not public.punch_is(y.value, t, mine, names)
      then y.value || jsonb_build_object('done', x.v -> 'done', 'doneBy', who, 'doneAt', public.clock_text(now())) else y.value end order by y.i), '[]'::jsonb) into out
    from jsonb_array_elements(ol) with ordinality y(value, i) left join lateral (select z.value v from jsonb_array_elements(nl) z where z.value ->> 'id' = y.value ->> 'id' limit 1) x on true;
  select out || coalesce(jsonb_agg(x.value - array['done','doneBy','doneAt','late'] order by x.i), '[]'::jsonb) into out from jsonb_array_elements(nl) with ordinality x(value, i)
   where jsonb_typeof(x.value) = 'object' and not exists (select 1 from jsonb_array_elements(ol) y where y.value ->> 'id' = x.value ->> 'id');
  for a in select value from jsonb_array_elements(coalesce(add, '[]'::jsonb)) loop
    if exists (select 1 from jsonb_array_elements(out) y where y.value ->> 'kind' = a ->> 'kind' and y.value ->> 'pu' is not distinct from a ->> 'pu' and y.value ->> 'who' is not distinct from a ->> 'who'
        and y.value ->> 'in' = a ->> 'in' and y.value ->> 'out' is not distinct from a ->> 'out') then continue; end if;
    select y.i::int - 1, y.value into hit, was from jsonb_array_elements(out) with ordinality y(value, i)
     where y.value ->> 'done' is null and y.value ->> 'kind' = a ->> 'kind' and y.value ->> 'pu' = a ->> 'pu' and y.value ->> 'by' = a ->> 'by' limit 1;
    if found then out := jsonb_set(out, array[hit::text], a || jsonb_build_object('id', was -> 'id')); else out := out || jsonb_build_array(a); end if;
  end loop;
  return out;
end $$;

-- the team list by location. An old flat list is the first location's.
create or replace function public.team_map(t jsonb) returns jsonb language sql immutable as $$
  select case jsonb_typeof(t) when 'object' then t when 'array' then jsonb_build_object('main', t) else '{}'::jsonb end $$;

-- Small jobs and extra sales that can end up on a pay run (area 'quests'): done and extra are what people say they did.
--   below manager : adds their own, waiting for a check, at the points, bonus or cut the store set. Nothing checked changes or
--                   goes away, and the list of jobs and the settings stay as they are (a new store's first list may be added).
--   store manager : checks them. The cut (settings.<store>.cut) is the owner's.
create or replace function public.quests_keep(o jsonb, n jsonb, r int) returns jsonb language plpgsql immutable as $$
declare s text; k text; f text; todo text; a jsonb; b jsonb; x jsonb; p jsonb; q jsonb; was jsonb; out jsonb[];
        os jsonb := case when jsonb_typeof(o -> 'settings') = 'object' then o -> 'settings' else '{}'::jsonb end;
        ns jsonb := case when jsonb_typeof(n -> 'settings') = 'object' then n -> 'settings' else '{}'::jsonb end;
        ol jsonb := case when jsonb_typeof(o -> 'list') = 'array' then o -> 'list' else '[]'::jsonb end;
begin
  if jsonb_typeof(n) is distinct from 'object' then n := '{}'::jsonb; end if;
  if r < 3 then ns := ns || os; end if;
  for s in select jsonb_object_keys(ns) loop
    if jsonb_typeof(ns -> s) = 'object' then ns := ns || jsonb_build_object(s, ((ns -> s) - 'cut') || case when os -> s ? 'cut' then jsonb_build_object('cut', os -> s -> 'cut') else '{}'::jsonb end); end if;
  end loop;
  for s in select jsonb_object_keys(os) loop
    if os -> s ? 'cut' and not ns ? s then ns := ns || jsonb_build_object(s, os -> s); end if;
  end loop;
  if n ? 'settings' or ns <> '{}'::jsonb then n := n || jsonb_build_object('settings', ns); end if;
  if r >= 3 then return n; end if;
  if ol <> '[]'::jsonb then n := n || jsonb_build_object('list', ol);
  elsif jsonb_typeof(n -> 'list') = 'array' then
    select coalesce(jsonb_agg(value), '[]'::jsonb) into ol from jsonb_array_elements(n -> 'list')
     where value ->> 'id' like 'qs-%' and case when jsonb_typeof(value -> 'bonus') = 'number' then (value ->> 'bonus')::numeric <= 3 else not value ? 'bonus' end;
    n := n || jsonb_build_object('list', ol);
  end if;
  foreach k in array array['done','extra'] loop
    a := case when jsonb_typeof(o -> k) = 'array' then o -> k else '[]'::jsonb end; b := case when jsonb_typeof(n -> k) = 'array' then n -> k else '[]'::jsonb end;
    if a = b then continue; end if;
    if k = 'done' then f := 'status'; todo := 'waiting'; else f := 'st'; todo := 'wait'; end if; out := '{}';
    select coalesce(jsonb_object_agg(value ->> 'id', value), '{}'::jsonb) into was from jsonb_array_elements(a) where jsonb_typeof(value) = 'object' and coalesce(value ->> 'id', '') <> '';
    for x in select z.value from (select distinct on (value ->> 'id') value, i from jsonb_array_elements(b) with ordinality e(value, i)
                                   where jsonb_typeof(value) = 'object' and coalesce(value ->> 'id', '') <> '' order by value ->> 'id', i) z order by z.i loop
      p := was -> (x ->> 'id');
      if p is not null and (p = x or p ->> f is distinct from todo) then out := array_append(out, p); continue; end if;
      x := (x - array['okBy','okAt','checkedBy','checkedAt']) || jsonb_build_object(f, todo);
      if p is not null then x := x || jsonb_build_object('by', p -> 'by') || case when p ? 'pid' then jsonb_build_object('pid', p -> 'pid') else '{}'::jsonb end; end if;
      if k = 'done' then
        select value into q from jsonb_array_elements(ol) where value ->> 'id' = x ->> 'qid' limit 1;
        x := x || jsonb_build_object('pts', coalesce(p -> 'pts', q -> 'pts', '0'::jsonb), 'bonus', coalesce(p -> 'bonus', q -> 'bonus', '0'::jsonb));
      else
        q := ns -> (x ->> 'site') -> 'cut';
        x := x || jsonb_build_object('pct', coalesce(p -> 'pct', case when q ->> 'on' = 'true' then q -> 'pct' end, '0'::jsonb));
      end if;
      out := array_append(out, x);
    end loop;
    -- checked ones that went missing go back; one still waiting may be taken back by whoever logged it
    select out || coalesce(array_agg(y.value order by y.i), '{}') into out from jsonb_array_elements(a) with ordinality y(value, i)
     where y.value ->> f is distinct from todo and not exists (select 1 from unnest(out) z(v) where z.v ->> 'id' = y.value ->> 'id');
    n := n || jsonb_build_object(k, to_jsonb(out));
  end loop;
  return n;
end $$;

-- "Out sick and time off" for one location, after a store manager's save. Paid hours in it are pay, so for themselves (mine:
-- their team ids, names: their names) only the owner grants them: a record of theirs with hours stays as it was, and hours on
-- a new one are kept as hoursAsk, which pay does not count. Everyone else's records are the manager's to add, change or remove.
create or replace function public.away_keep(ol jsonb, nl jsonb, t jsonb, mine text[], names text[]) returns jsonb language sql immutable as $$
  with o as (select e.value v, e.i, coalesce('i:' || (e.value ->> 'id'), 'j:' || e.value::text) k, coalesce(public.punch_is(e.value, t, mine, names), false) own, coalesce(e.value ->> 'hours', '') not in ('', '0') paid
               from jsonb_array_elements(case when jsonb_typeof(ol) = 'array' then ol else '[]'::jsonb end) with ordinality e(value, i) where jsonb_typeof(e.value) = 'object'),
  n as (select e.value v, e.i, coalesce('i:' || (e.value ->> 'id'), 'j:' || e.value::text) k, coalesce(public.punch_is(e.value, t, mine, names), false) own, coalesce(e.value ->> 'hours', '') not in ('', '0') paid
          from jsonb_array_elements(case when jsonb_typeof(nl) = 'array' then nl else '[]'::jsonb end) with ordinality e(value, i) where jsonb_typeof(e.value) = 'object'),
  o1 as (select distinct on (k) * from o order by k, i), n1 as (select distinct on (k) * from n order by k, i),
  x as (
    select n1.i::numeric ord, case when not n1.own and not coalesce(o1.own and o1.paid, false) then n1.v
        when o1.paid or not o1.own then o1.v
        else (n1.v - 'hours') || case when n1.paid then jsonb_build_object('hoursAsk', n1.v -> 'hours') else '{}'::jsonb end end v
      from n1 left join o1 using (k)
    union all
    select o1.i - 0.5, o1.v from o1 where o1.own and o1.paid and not exists (select 1 from n1 where n1.k = o1.k))
  select coalesce(jsonb_agg(v order by ord), '[]'::jsonb) from x $$;

-- Pay after a store manager's save (o, n: pay.people before and after; mine: their own ids, already put back). A manager may
-- change pay, and the owner is told: the database makes sure of the line the owner's notice reads (app/shifts.js payTold),
-- with who, the old and the new rate. Nobody is dropped, and lines already there stay. A first rate is not a
-- change; a rate after one was cleared is.
create or replace function public.pay_told(o jsonb, n jsonb, mine text[], who text) returns jsonb language plpgsql volatile as $$
declare s text; a jsonb; b jsonb; al jsonb; bl jsonb; ah jsonb; bh jsonb; prev jsonb; l jsonb; back text; at text; was jsonb; now_is jsonb; frm text;
begin
  for s in select jsonb_object_keys(o) loop
    a := o -> s; b := n -> s; back := null;
    if s = any(mine) or jsonb_typeof(a) is distinct from 'object' or a = b then continue; end if;
    if jsonb_typeof(b) is distinct from 'object' then n := n || jsonb_build_object(s, a); continue; end if;
    al := case when jsonb_typeof(a -> 'log') = 'array' then a -> 'log' else '[]'::jsonb end; bl := case when jsonb_typeof(b -> 'log') = 'array' then b -> 'log' else '[]'::jsonb end;
    ah := case when coalesce(a -> 'hist', '[]'::jsonb) in ('[]'::jsonb, 'null'::jsonb) then jsonb_build_array(jsonb_build_object('rate', a -> 'rate', 'from', '')) else a -> 'hist' end;
    bh := case when coalesce(b -> 'hist', '[]'::jsonb) in ('[]'::jsonb, 'null'::jsonb) then jsonb_build_array(jsonb_build_object('rate', b -> 'rate', 'from', '')) else b -> 'hist' end;
    if al = '[]'::jsonb and nullif(a -> 'rate', 'null'::jsonb) is null and coalesce(a -> 'hist', '[]'::jsonb) in ('[]'::jsonb, 'null'::jsonb) then ah := bh; end if;
    l := null;
    if ah is distinct from bh or (nullif(a -> 'rate', 'null'::jsonb) is not null and a -> 'rate' is distinct from b -> 'rate') then
      -- Undo puts the rate back to what the newest line says it was: that line is marked, no new one
      prev := al -> 0 -> 'prev';
      if prev is not null and not al -> 0 ? 'undone' and al -> 0 -> 'now' in (a -> 'rate', ah -> -1 -> 'rate') and prev -> 'rate' = b -> 'rate' and nullif(prev -> 'hist', 'null'::jsonb) is not distinct from nullif(b -> 'hist', 'null'::jsonb) then back := al -> 0 ->> 'at';
      else
        -- what changed: the rate in the history that wasn't there before, and what it was on that day
        was := coalesce(nullif(a -> 'rate', 'null'::jsonb), '0'::jsonb); now_is := coalesce(nullif(b -> 'rate', 'null'::jsonb), '0'::jsonb); frm := bh -> -1 ->> 'from';
        select coalesce(nullif(e -> 'rate', 'null'::jsonb), now_is), e ->> 'from' into now_is, frm from (select x.value e from jsonb_array_elements(case when jsonb_typeof(bh) = 'array' then bh else '[]'::jsonb end) with ordinality x(value, i)
          where jsonb_typeof(x.value) = 'object' and not exists (select 1 from jsonb_array_elements(case when jsonb_typeof(ah) = 'array' then ah else '[]'::jsonb end) y where y.value = x.value)
          order by case when x.value ->> 'rate' ~ '^\d{1,9}(\.\d+)?$' then (x.value ->> 'rate')::numeric else 0 end desc, x.i desc limit 1) z;
        if was = now_is then was := coalesce((select y.value -> 'rate' from jsonb_array_elements(case when jsonb_typeof(ah) = 'array' then ah else '[]'::jsonb end) with ordinality y(value, i) where coalesce(y.value ->> 'from', '') <= coalesce(frm, '') order by y.i desc limit 1), was); end if;
        l := case when jsonb_typeof(bl -> 0) = 'object' and coalesce(bl -> 0 ->> 'at', '') <> '' and not exists (select 1 from jsonb_array_elements(al) y where y.value ->> 'at' = bl -> 0 ->> 'at') then bl -> 0 else '{}'::jsonb end;
        at := l ->> 'at'; l := (l - array['seen','undone']) || jsonb_build_object('at', coalesce(at, public.clock_text(now())), 'by', who, 'mgr', true, 'was', was, 'now', now_is,
          'prev', jsonb_build_object('rate', a -> 'rate', 'hist', a -> 'hist', 'oppUntil', a -> 'oppUntil'));
        l := (l - 'from') || case when coalesce(frm, '') <> '' then jsonb_build_object('from', frm) else '{}'::jsonb end;
      end if;
    end if;
    with x as (select l v, 0::bigint i where l is not null
      union all select (y.value - array['seen','prev']) || jsonb_build_object('by', who, 'mgr', true), y.i from jsonb_array_elements(bl) with ordinality y(value, i) where jsonb_typeof(y.value) = 'object' and y.value ->> 'at' is distinct from l ->> 'at' and not exists (select 1 from jsonb_array_elements(al) z where z.value ->> 'at' = y.value ->> 'at')
      union all select case when y.value ->> 'at' = back then y.value || jsonb_build_object('undone', jsonb_build_object('by', who, 'at', public.clock_text(now()))) else y.value end, 1000 + y.i from jsonb_array_elements(al) with ordinality y(value, i)),
    k as (select v, row_number() over (order by i) rn from x)
    select coalesce(jsonb_agg(v order by rn), '[]'::jsonb) into bl from k where rn <= 100 or (v ->> 'mgr' = 'true' and not v ? 'seen' and not v ? 'undone');
    if bl <> '[]'::jsonb then b := b || jsonb_build_object('log', bl); end if;
    n := n || jsonb_build_object(s, b);
  end loop;
  return n;
end $$;

-- One location of the cash drawer after a save below store manager (app/till.js). The settings (allow, float, cap, mode) are a
-- manager's. A finished count keeps its numbers. What can still be added: a late cash sale, a note, and one recount, whose first figures
-- come from the count itself. A recount later than the screen allows (15 minutes) goes to the manager's list (afterOut). "Reviewed" is a
-- manager's word. Late counts for a missed day (missFix) are only added.
create or replace function public.till_keep(o jsonb, n jsonb) returns jsonb language plpgsql stable as $$
declare k text; d record; ol jsonb; out jsonb := '[]'::jsonb; e record; p jsonb; q jsonb; v numeric; lf numeric; rc jsonb; ra timestamptz; ca timestamptz; mf jsonb := '{}'::jsonb;
        boss constant text[] := array['reviewed','note','fixes'];
begin
  if jsonb_typeof(o) is distinct from 'object' then o := '{}'::jsonb; end if; if jsonb_typeof(n) is distinct from 'object' then n := '{}'::jsonb; end if;
  foreach k in array array['allow','float','cap','mode'] loop n := (n - k) || case when o ? k then jsonb_build_object(k, o -> k) else '{}'::jsonb end; end loop;
  ol := case when jsonb_typeof(o -> 'sessions') = 'array' then o -> 'sessions' else '[]'::jsonb end;
  if jsonb_typeof(n -> 'sessions') = 'array' and n -> 'sessions' <> ol then
    for e in select x.value as x, y.p from jsonb_array_elements(n -> 'sessions') with ordinality x(value, i)
               left join (select distinct on (value ->> 'id') value ->> 'id' id, value p from jsonb_array_elements(ol) order by value ->> 'id') y on y.id = x.value ->> 'id' order by x.i loop
      p := e.p; q := e.x;
      if jsonb_typeof(q) is distinct from 'object' then continue; end if;
      if p is null or coalesce(p ->> 'closeAt', '') = '' then -- new, or still open
        q := (q - boss) || (select coalesce(jsonb_object_agg(f, p -> f), '{}'::jsonb) from unnest(boss) f where p ? f);
      elsif p <> q then
        rc := q -> 'recountOut'; ca := public.ts_of(p ->> 'closeAt'); ra := coalesce(public.ts_of(rc ->> 'at'), now());
        if jsonb_typeof(q -> 'late') = 'array' then
          p := p || jsonb_build_object('late', coalesce(p -> 'late', '[]'::jsonb) || (select coalesce(jsonb_agg(l.value order by l.i), '[]'::jsonb) from jsonb_array_elements(q -> 'late') with ordinality l(value, i) where not coalesce(p -> 'late', '[]'::jsonb) @> jsonb_build_array(l.value))); end if;
        if coalesce(q ->> 'staffNote', '') <> '' and coalesce(p ->> 'staffNote', '') = '' then p := p || jsonb_build_object('staffNote', left(q ->> 'staffNote', 200)); end if;
        if jsonb_typeof(rc) = 'object' and not p ? 'recountOut' and jsonb_typeof(q -> 'outTotal') = 'number' and jsonb_typeof(p -> 'outTotal') = 'number' and jsonb_typeof(p -> 'expected') = 'number'
           and (q ->> 'outTotal')::numeric >= 0 and ra between ca and ca + interval '18 hours' then
          v := round((q ->> 'outTotal')::numeric, 2); lf := least(v, case when jsonb_typeof(o -> 'float') = 'number' then (o ->> 'float')::numeric else 150 end);
          p := p || jsonb_build_object('outTotal', v, 'diff', round(v - (p ->> 'expected')::numeric, 2), 'left', lf, 'toSafe', round(v - lf, 2),
            'recountOut', rc || jsonb_build_object('was', p -> 'outTotal', 'wasAt', p -> 'closeAt', 'want', p -> 'expected', 'at', public.clock_text(ra))
              || case when ra > ca + interval '16 minutes' and not rc ? 'afterOut' then jsonb_build_object('afterOut', public.clock_text(ra)) else '{}'::jsonb end);
        end if;
        q := p;
      end if;
      out := out || jsonb_build_array(q);
    end loop;
    n := n || jsonb_build_object('sessions', out);
  end if;
  if o ? 'missFix' or n ? 'missFix' then
    for d in select z.k from (select jsonb_object_keys(case when jsonb_typeof(o -> 'missFix') = 'object' then o -> 'missFix' else '{}'::jsonb end) k union select jsonb_object_keys(case when jsonb_typeof(n -> 'missFix') = 'object' then n -> 'missFix' else '{}'::jsonb end)) z loop
      ol := case when jsonb_typeof(o #> array['missFix', d.k]) = 'array' then o #> array['missFix', d.k] else '[]'::jsonb end;
      mf := mf || jsonb_build_object(d.k, ol || (select coalesce(jsonb_agg(x.value - array['reviewed','fixes','seen'] order by x.i), '[]'::jsonb)
        from jsonb_array_elements(case when jsonb_typeof(n #> array['missFix', d.k]) = 'array' then n #> array['missFix', d.k] else '[]'::jsonb end) with ordinality x(value, i)
       where jsonb_typeof(x.value) = 'object' and not exists (select 1 from jsonb_array_elements(ol) y where y.value ->> 'at' is not distinct from x.value ->> 'at' and y.value ->> 'by' is not distinct from x.value ->> 'by')));
    end loop;
    n := n || jsonb_build_object('missFix', mf);
  end if;
  return n;
end $$;

-- Gift cards, store credit and used-book visits (Jan 1 2027) ----------------------------------------------------------
-- A manager's or the owner's PIN typed on a login, so the save guard can tell a real OK from a typed name (pins.sql adds them).
create table if not exists public.desk_pin_oks (
  login     text not null,
  site      text not null,
  person_id text not null,
  at        timestamptz not null default now()
);
create index if not exists desk_pin_oks_login on public.desk_pin_oks (login, at);
alter table public.desk_pin_oks enable row level security;
revoke all on public.desk_pin_oks from public, anon, authenticated;
-- was a manager's PIN typed on this login around then (or just now, for a device whose clock is off)?
create or replace function public.pin_okd(p_site text, p_at timestamptz) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.desk_pin_oks where login = lower(coalesce(auth.jwt() ->> 'email', '')) and site = p_site
    and (at between p_at - interval '15 minutes' and p_at + interval '5 minutes' or at > now() - interval '15 minutes')) $$;
revoke all on function public.pin_okd(text, timestamptz) from public, anon, authenticated;

-- an amount of money, or null when it isn't a plain number of a sensible size
create or replace function public.money_of(j jsonb) returns numeric language sql immutable as $$
  select case when jsonb_typeof(j) = 'number' and abs((j #>> '{}')::numeric) <= 100000 then round((j #>> '{}')::numeric, 2) end $$;
create or replace function public.list_of(j jsonb) returns jsonb language sql immutable as $$ select case when jsonb_typeof(j) = 'array' then j else '[]'::jsonb end $$;
-- what is left on a card: the starting amount and every line
create or replace function public.gift_left(c jsonb) returns numeric language sql immutable as $$
  select coalesce(public.money_of(c -> 'amt'), 0) + coalesce((select sum(public.money_of(x.value -> 'amt')) from jsonb_array_elements(public.list_of(c -> 'hist')) x), 0) $$;
-- what the database itself writes on a card, a line or a visit: the login it came from (lg), when it got here if that was later (late),
-- why a manager should look (chk), and who looked (seen). Only managers and the owner get these.
create or replace function public.gift_stamp(x jsonb, who text, why text) returns jsonb language sql stable as $$
  select (x - array['lg','late','chk','seen']) || jsonb_build_object('lg', who)
    || case when public.clock_ts(x ->> 'at') is null or public.clock_ts(x ->> 'at') > now() + interval '5 minutes' then jsonb_build_object('at', public.clock_text(now())) else '{}'::jsonb end
    || case when public.clock_ts(x ->> 'at') < now() - interval '30 minutes' then jsonb_build_object('late', public.clock_text(now())) else '{}'::jsonb end
    || case when why is null then '{}'::jsonb else jsonb_build_object('chk', why) end $$;

-- The lines a save adds to one card. c: the card as it is, without them; q: the card as it was sent. A line once there is never
-- changed or taken out. Below store manager a line takes money off, or puts back one use, whole and once (Undo). Two devices that
-- both used the last of a card both did it, so both lines stay and the card shows less than nothing: chk says over.
create or replace function public.gift_lines(c jsonb, q jsonb, r int, who text, s text, top numeric) returns jsonb language plpgsql stable as $$
declare h jsonb := public.list_of(c -> 'hist'); had int := jsonb_array_length(public.list_of(c -> 'hist')); left_now numeric; x jsonb; t jsonb; a numeric; ti timestamptz; why text;
begin
  if not exists (select 1 from jsonb_array_elements(public.list_of(q -> 'hist')) y where not exists (select 1 from jsonb_array_elements(h) z where z.value ->> 'id' = y.value ->> 'id')) then return c; end if;
  left_now := public.gift_left(c);
  for x in select value from jsonb_array_elements(public.list_of(q -> 'hist')) with ordinality e(value, i) order by i loop
    if jsonb_typeof(x) is distinct from 'object' then continue; end if;
    if coalesce(x ->> 'id', '') = '' then x := x || jsonb_build_object('id', 'g' || gen_random_uuid()); end if;
    if exists (select 1 from jsonb_array_elements(h) z where z.value ->> 'id' = x ->> 'id') then continue; end if;
    a := public.money_of(x -> 'amt'); ti := coalesce(public.clock_ts(x ->> 'at'), now()); why := null;
    if a is null then continue; end if;
    if r < 3 then
      x := x - array['fix','mistake','unmistake']; -- "typed by mistake" takes a card off the list: managers only
      if a = 0 then continue;
      elsif a > 0 then
        select z.value into t from jsonb_array_elements(h) z where z.value ->> 'id' = x ->> 'undo';
        if t is null or public.money_of(t -> 'amt') is distinct from -a or t ? 'void' or t ? 'fix'
           or exists (select 1 from jsonb_array_elements(h) z where z.value ->> 'undo' = x ->> 'undo') then continue; end if;
        if ti > coalesce(public.clock_ts(t ->> 'at'), ti) + interval '10 minutes' then why := 'undo'; end if;
      elsif x ? 'void' then
        if ti > coalesce(public.clock_ts(c ->> 'at'), ti) + interval '10 minutes' then why := 'void'; end if;
      elsif -a > top and not public.pin_okd(s, ti) then why := 'ok'; end if;
    end if;
    if a < 0 and left_now + a < 0 then why := 'over'; end if;
    left_now := left_now + a;
    h := h || jsonb_build_array(public.gift_stamp(x || jsonb_build_object('amt', a), who, why) || case when x ? 'note' then jsonb_build_object('note', left(x ->> 'note', 200)) else '{}'::jsonb end);
  end loop;
  return c || jsonb_build_object('hist', h);
end $$;

-- One location of 'gift' after a save below owner. The limits (set) are the owner's. A card stays as it was made, and none goes away;
-- a manager can change the name on it, and tick off one that was marked for a look (not their own).
-- A new card is money the store owes. Nothing here can tell if the customer paid, so what doesn't match is kept and marked (chk):
--   ok: over the limit for a new one and no manager's PIN. kind: an old paper card or a free one, which managers make. twice: a number already in use.
--   visit, return: store credit with no used-book visit or no refund decision of that amount, inside the limit, behind it.
create or replace function public.gift_keep(o jsonb, n jsonb, r int, who text, s text, visits jsonb, decided jsonb, refund numeric) returns jsonb language plpgsql stable as $$
declare out jsonb[] := '{}'; e record; p jsonb; q jsonb; c jsonb; a numeric; why text; use_top numeric; new_top numeric; num text;
begin
  if jsonb_typeof(o) is distinct from 'object' then o := '{}'::jsonb; end if; if jsonb_typeof(n) is distinct from 'object' then n := '{}'::jsonb; end if;
  use_top := coalesce(nullif(greatest(public.money_of(o #> '{set,useMax}'), 0), 0), 50); new_top := coalesce(nullif(greatest(public.money_of(o #> '{set,newMax}'), 0), 0), 200);
  for e in
    with a as (select distinct on (k) * from (select value v, i, value ->> 'id' k from jsonb_array_elements(public.list_of(o -> 'cards')) with ordinality x(value, i) where coalesce(value ->> 'id', '') <> '') z order by k, i),
         b as (select distinct on (k) * from (select value v, i, value ->> 'id' k from jsonb_array_elements(public.list_of(n -> 'cards')) with ordinality x(value, i) where jsonb_typeof(value) = 'object' and coalesce(value ->> 'id', '') <> '') z order by k, i)
    select a.v p, b.v q from a full join b using (k) order by a.i nulls last, b.i
  loop
    p := e.p; q := e.q;
    if p is not null then
      if q is null or q = p then out := out || p; continue; end if;
      c := p;
      if r = 3 then
        if p ->> 'kind' is distinct from 'credit' or not q ? 'who' then c := (c - 'who') || case when q ? 'who' then jsonb_build_object('who', left(q ->> 'who', 80)) else '{}'::jsonb end; end if;
        if p ? 'chk' and not p ? 'seen' and q ? 'seen' and p ->> 'lg' is distinct from who then c := c || jsonb_build_object('seen', who); end if;
        -- a name written in an old line moves to the private area; a marked line is ticked off
        c := c || jsonb_build_object('hist', (select coalesce(jsonb_agg(h.value
            || case when h.value ->> 'note' like 'Name: %' and y.v ->> 'note' = 'Name changed' then '{"note":"Name changed"}'::jsonb else '{}'::jsonb end
            || case when h.value ? 'chk' and not h.value ? 'seen' and y.v ? 'seen' and h.value ->> 'lg' is distinct from who then jsonb_build_object('seen', who) else '{}'::jsonb end order by h.i), '[]'::jsonb)
          from jsonb_array_elements(public.list_of(p -> 'hist')) with ordinality h(value, i) left join lateral (select z.value v from jsonb_array_elements(public.list_of(q -> 'hist')) z where z.value ->> 'id' = h.value ->> 'id' limit 1) y on true));
      end if;
      out := out || public.gift_lines(c, q, r, who, s, use_top); continue;
    end if;
    a := public.money_of(q -> 'amt'); why := null; if a is null or a <= 0 then continue; end if;
    if r < 3 then
      if q ->> 'from' = 'usedbuy' and not exists (select 1 from jsonb_array_elements(visits) v where 'uv-' || (v.value ->> 'id') = q ->> 'id' and v.value ->> 'status' = 'done' and public.money_of(v.value #> '{cost,credit}') = a) then why := 'visit';
      elsif q ->> 'from' = 'return' and (a > refund or not exists (select 1 from jsonb_array_elements(decided) d where 'rt-' || (d.value ->> 'id') = q ->> 'id' and d.value ->> 'how' = 'credit' and d.value ->> 'ok' = 'true' and coalesce(d.value ->> 'undone', '') = '' and public.money_of(d.value -> 'amt') = a)) then why := 'return';
      elsif coalesce(q ->> 'from', '') not in ('sold','usedbuy','return') then why := 'kind'; end if;
      if why is null and a > new_top and not public.pin_okd(s, coalesce(public.clock_ts(q ->> 'at'), now())) then why := 'ok'; end if;
      num := upper(regexp_replace(coalesce(q ->> 'no', ''), '[^A-Za-z0-9]', '', 'g'));
      -- "#088", "88" and "GC 88" are one card (gift.js noKey); a gift card and a store credit may share a number
      if why is null and exists (select 1 from unnest(out) y, upper(regexp_replace(coalesce(y ->> 'no', ''), '[^A-Za-z0-9]', '', 'g')) k where k = num
        or (y ->> 'kind' is not distinct from q ->> 'kind' and regexp_replace(k, '^((GC|SC)(?=[0-9]))?0*(?=.)', '') = regexp_replace(num, '^((GC|SC)(?=[0-9]))?0*(?=.)', ''))) then why := 'twice'; end if;
    end if;
    c := public.gift_stamp(q - 'hist', who, why) || jsonb_build_object('amt', a, 'hist', '[]'::jsonb);
    if c ->> 'kind' = 'credit' then c := c - 'who'; end if;
    out := out || public.gift_lines(c, q, r, who, s, use_top);
  end loop;
  return (o || n - 'set') || case when o ? 'set' then jsonb_build_object('set', o -> 'set') else '{}'::jsonb end || jsonb_build_object('cards', to_jsonb(out));
end $$;

-- One location of 'usedin' after a save below owner: what may be offered and paid in cash is the owner's to set. A buying visit stays
-- as it was written (seller, books, money, who), and none goes away; a cash buy over the limit waits for the owner's OK.
-- So does one that takes this login's cash buys of the day (the store's day, by when the database got them) over the day limit
-- (dayMax; starter: twice the visit limit), so small visits one after another don't get round it (Jan 1 2027).
-- The owner's rules "For a set time" (set.tmp: from, to, buyMax, dayMax; Jan 1 2027) are the owner's too, and from the first
-- day to the last one (the store's day) their cash limits are the ones used; a blank one keeps the usual.
-- fixp10 (security read v453): "the store's day" is the store's own time zone (store_tz: the phone line's setting for this
-- location, phone_settings.tz, the one time zone the database keeps per store). A location with no row there, or a
-- zone Postgres doesn't know, uses America/Chicago. No screen in the app sets phone_settings.tz yet, so until one does
-- (or it is set by hand in Supabase) every store still goes by Chicago time.
create or replace function public.store_tz(p_site text) returns text language plpgsql stable security definer set search_path = public as $$
declare t text;
begin
  begin
    select nullif(trim(p.tz), '') into t from public.phone_settings p where p.site = p_site;
    if t is not null then perform now() at time zone t; end if;
  exception when others then t := null; -- no phone_settings table, or a zone Postgres doesn't know
  end;
  return coalesce(t, 'America/Chicago');
end $$;
revoke all on function public.store_tz(text) from public, anon, authenticated;
drop function if exists public.usedin_keep(jsonb, jsonb, int, text);
create or replace function public.usedin_keep(o jsonb, n jsonb, r int, who text, site text) returns jsonb language plpgsql stable as $$
declare top numeric; day_top numeric; had numeric; mine constant text[] := array['buyMax','buyAt','dayMax','dayAt','offerCash','offerCredit','offerAt','tmp']; v jsonb; t jsonb; d text;
  tz constant text := public.store_tz(site);
begin
  if jsonb_typeof(o) is distinct from 'object' then o := '{}'::jsonb; end if; if jsonb_typeof(n) is distinct from 'object' then n := '{}'::jsonb; end if;
  if jsonb_typeof(n -> 'set') = 'object' or o #> '{set}' ?| mine then
    n := n || jsonb_build_object('set', ((case when jsonb_typeof(n -> 'set') = 'object' then n -> 'set' else '{}'::jsonb end) - mine) || (select coalesce(jsonb_object_agg(f, o #> array['set', f]), '{}'::jsonb) from unnest(mine) f where (o -> 'set') ? f)); end if;
  if not o ? 'visits' and not n ? 'visits' then return n; end if;
  top := coalesce(public.money_of(o #> '{set,buyMax}'), 20); day_top := coalesce(nullif(public.money_of(o #> '{set,dayMax}'), 0), 2 * top);
  t := o #> '{set,tmp}'; d := to_char(now() at time zone tz, 'YYYY-MM-DD');
  if jsonb_typeof(t) = 'object' and t ->> 'from' ~ '^\d{4}-\d{2}-\d{2}$' and t ->> 'to' ~ '^\d{4}-\d{2}-\d{2}$' and d between t ->> 'from' and t ->> 'to' then
    if public.money_of(t -> 'buyMax') is not null then top := public.money_of(t -> 'buyMax'); day_top := coalesce(nullif(public.money_of(t -> 'dayMax'), 0), 2 * top);
    elsif public.money_of(t -> 'dayMax') is not null then day_top := coalesce(nullif(public.money_of(t -> 'dayMax'), 0), 2 * top); end if;
  end if;
  had := (select coalesce(sum(greatest(public.money_of(x.value #> '{cost,cash}'), 0)), 0) from jsonb_array_elements(public.list_of(o -> 'visits')) x
    where jsonb_typeof(x.value) = 'object' and x.value ->> 'lg' = who and x.value ->> 'status' = 'done'
      and (coalesce(public.clock_ts(x.value ->> 'late'), public.clock_ts(x.value ->> 'at')) at time zone tz)::date = (now() at time zone tz)::date);
  with a as (select distinct on (k) * from (select value v, i, value ->> 'id' k from jsonb_array_elements(public.list_of(o -> 'visits')) with ordinality x(value, i)) z order by k, i),
       b as (select distinct on (k) * from (select value v, i, value ->> 'id' k from jsonb_array_elements(public.list_of(n -> 'visits')) with ordinality x(value, i) where jsonb_typeof(value) = 'object' and coalesce(value ->> 'id', '') <> '') z order by k, i),
       c as (select a.v av, b.v bv, a.i ai, b.i bi, m.cash,
                    sum(case when a.v is null then m.cash else 0 end) over (order by b.i nulls last) run
               from a full join b using (k)
               -- an amount that can't be read, is below zero or is left off a cash buy counts as over the limit
               cross join lateral (select case when public.money_of(b.v #> '{cost,cash}') >= 0 then public.money_of(b.v #> '{cost,cash}')
                 when b.v #>> '{cost,cash}' is null and b.v ->> 'deal' is distinct from 'cash' then 0 else 100000 end cash) m)
  select coalesce(jsonb_agg(case
      when av is not null then av || case when r = 3 and bv ->> 'exp' is not null and not av ? 'exp' then jsonb_build_object('exp', bv -> 'exp') else '{}'::jsonb end
      else public.gift_stamp(bv - array['okBy','okAt','noAt'] - case when r = 3 then '' else 'exp' end, who, null)
        || case when cash > top or (cash > 0 and had + run > day_top) then '{"status":"ask"}'::jsonb when bv ->> 'status' in ('ask','done') then '{}'::jsonb else '{"status":"ask"}'::jsonb end end
      order by coalesce(bi::numeric, ai - 0.5)), '[]'::jsonb) into v from c;
  return n || jsonb_build_object('visits', v);
end $$;

-- Cash paid out for used books (Jan 1 2027), after a save below store manager: one location of 'till' (o as it was, n as sent) and
-- that location's used-book visits. A payout waiting for Quick close (outLater) stays as it was until a closing count takes it in; one
-- tied to a visit (visit: its id) stays on a drawer that is still open. When a count closes, each payout it took from the waiting
-- list, or tied to a visit, is checked: with no visit that paid that much cash it is marked (chk 'visit'), and the owner sees
-- "not from a visit". A payout kept as it was also keeps the count's expected cash right.
create or replace function public.payout_keep(o jsonb, n jsonb, visits jsonb) returns jsonb language plpgsql stable as $$
declare ol jsonb; hl jsonb; ss jsonb[] := '{}'; q jsonb; p jsonb; ev jsonb; e jsonb; pe jsonb; took text[] := '{}'; ch boolean; shut boolean;
begin
  if jsonb_typeof(n) is distinct from 'object' then return n; end if;
  if jsonb_typeof(o) is distinct from 'object' then o := '{}'::jsonb; end if;
  ol := public.list_of(o -> 'outLater'); hl := public.list_of(o -> 'held');
  for q in select x.value from jsonb_array_elements(public.list_of(n -> 'sessions')) with ordinality x(value, i) order by x.i loop
    if jsonb_typeof(q) = 'object' then
      p := (select x.value from jsonb_array_elements(public.list_of(o -> 'sessions')) x where x.value ->> 'id' = q ->> 'id' limit 1);
      if p is null or coalesce(p ->> 'closeAt', '') = '' then
        ev := '[]'::jsonb; ch := false; shut := coalesce(q ->> 'closeAt', '') <> '';
        for e in select x.value from jsonb_array_elements(public.list_of(q -> 'events')) with ordinality x(value, i) order by x.i loop
          if jsonb_typeof(e) = 'object' and e ->> 'k' = 'payout' then
            pe := (select x.value from jsonb_array_elements(ol) x where x.value ->> 'id' = e ->> 'id' limit 1);
            if pe is not null and shut then took := took || (e ->> 'id'); end if;
            pe := coalesce(pe, (select x.value from jsonb_array_elements(public.list_of(p -> 'events')) x where x.value ->> 'id' = e ->> 'id' and x.value ? 'visit' limit 1),
              (select x.value from jsonb_array_elements(hl) x where x.value ->> 'id' = e ->> 'id' limit 1));
            if pe is not null or e ? 'visit' or e ? 'chk' then
              pe := coalesce(pe, e) - 'chk';
              if shut and not exists (select 1 from jsonb_array_elements(visits) v where v.value ->> 'id' = pe ->> 'visit' and v.value ->> 'status' = 'done'
                  and public.money_of(v.value #> '{cost,cash}') = public.money_of(pe -> 'amt'))
                -- one visit is paid once: also marked when another payout already has it
                or shut and (exists (select 1 from jsonb_array_elements(ev) y where y.value ->> 'k' = 'payout' and y.value ->> 'visit' = pe ->> 'visit')
                  or exists (select 1 from jsonb_array_elements(public.list_of(o -> 'sessions')) z, jsonb_array_elements(public.list_of(z.value -> 'events')) y
                    where z.value ->> 'id' is distinct from q ->> 'id' and y.value ->> 'k' = 'payout' and y.value ->> 'visit' = pe ->> 'visit')) then pe := pe || '{"chk":"visit"}'::jsonb; end if;
              if pe is distinct from e then ch := true; e := pe; end if;
            end if;
          end if;
          ev := ev || jsonb_build_array(e);
        end loop;
        -- a payout tied to a visit, left out of a drawer still open
        e := (select coalesce(jsonb_agg(x.value order by x.i), '[]'::jsonb) from jsonb_array_elements(public.list_of(p -> 'events')) with ordinality x(value, i)
               where jsonb_typeof(x.value) = 'object' and x.value ? 'visit' and not exists (select 1 from jsonb_array_elements(ev) y where y.value ->> 'id' = x.value ->> 'id'));
        if e <> '[]'::jsonb then ev := ev || e; ch := true; end if;
        if ch then
          q := q || jsonb_build_object('events', ev);
          if shut and jsonb_typeof(q -> 'inTotal') = 'number' and jsonb_typeof(q -> 'outTotal') = 'number' then
            q := q || jsonb_build_object('expected', round((q ->> 'inTotal')::numeric + coalesce(public.money_of(q -> 'sales'), 0) - coalesce(public.money_of(q -> 'refunds'), 0)
              - (select coalesce(sum(public.money_of(x.value -> 'amt')), 0) from jsonb_array_elements(ev) x where x.value ->> 'k' in ('payout','drop')), 2));
            q := q || jsonb_build_object('diff', round((q ->> 'outTotal')::numeric - (q ->> 'expected')::numeric, 2));
          end if;
        end if;
      end if;
    end if;
    ss := ss || q;
  end loop;
  if n ? 'sessions' then n := n || jsonb_build_object('sessions', to_jsonb(ss)); end if;
  if n ? 'outLater' or ol <> '[]'::jsonb then
    n := n || jsonb_build_object('outLater',
      (select coalesce(jsonb_agg(x.value order by x.i), '[]'::jsonb) from jsonb_array_elements(ol) with ordinality x(value, i) where not coalesce(x.value ->> 'id', '') = any(took))
      || (select coalesce(jsonb_agg(x.value - 'chk' order by x.i), '[]'::jsonb) from jsonb_array_elements(public.list_of(n -> 'outLater')) with ordinality x(value, i)
           where jsonb_typeof(x.value) = 'object' and coalesce(x.value ->> 'id', '') <> '' and not x.value ->> 'id' = any(took)
             and not exists (select 1 from jsonb_array_elements(ol) y where y.value ->> 'id' = x.value ->> 'id')));
  end if;
  -- cash paid out before the count-in (held) waits the same way, until a drawer has it on its list
  if hl <> '[]'::jsonb then
    took := (select coalesce(array_agg(y.value ->> 'id'), '{}') from unnest(ss) z, jsonb_array_elements(public.list_of(z -> 'events')) y where y.value ->> 'id' is not null);
    hl := (select coalesce(jsonb_agg(x.value order by x.i), '[]'::jsonb) from jsonb_array_elements(hl) with ordinality x(value, i) where not coalesce(x.value ->> 'id', '') = any(took))
      || (select coalesce(jsonb_agg(x.value order by x.i), '[]'::jsonb) from jsonb_array_elements(public.list_of(n -> 'held')) with ordinality x(value, i)
           where jsonb_typeof(x.value) = 'object' and coalesce(x.value ->> 'id', '') <> '' and not x.value ->> 'id' = any(took)
             and not exists (select 1 from jsonb_array_elements(hl) y where y.value ->> 'id' = x.value ->> 'id'));
    n := (n - 'held') || case when hl = '[]'::jsonb then '{}'::jsonb else jsonb_build_object('held', hl) end;
  end if;
  return n;
end $$;
revoke all on function public.payout_keep(jsonb, jsonb, jsonb) from public, anon, authenticated;

-- Events (area 'events', one list for every location) after a save below owner (Jan 1 2027). An event or a sign-up, once saved,
-- stays. Below store manager nothing comes off and nothing is marked gone, a store can't be taken off an event, and Front desk
-- changes only "Paid?", "Has the book", "Here" and the copies wanted on a sign-up, and adds walk-ins (pass 8, p20: ticks and walk-ins at the
-- door were thrown away). A walk-in, once saved, stays, with only its name, how many, who and when. The log of how it went
-- comes only from the person named in "Who runs it" (names: this login's own names, my_names). A store manager's removal
-- is kept as a mark: an event becomes
-- {id, gone: who and when, was: the event}, with no store on it, so no list shows it; a sign-up moves to its event's "out" list.
-- Marks stay as they are, so a list can't be emptied without a trace. o, n: the list as it was and as it was sent.
-- fixp10 (security read v453): "was" keeps only what the event was and its counts (event_was): id, title, date, kind, and
-- how many signed up, walked in, came and could come. No sign-up names, phones or emails, no "who runs it", no notes. A mark
-- saved before this keeps its id and "gone", and its "was" is cut down the same way at the next save.
create or replace function public.event_was(p jsonb) returns jsonb language sql immutable as $$
  select jsonb_strip_nulls(jsonb_build_object('id', p -> 'id',
    'title', case when jsonb_typeof(p -> 'title') = 'string' then to_jsonb(left(p ->> 'title', 200)) end,
    'date', case when jsonb_typeof(p -> 'date') = 'string' then to_jsonb(left(p ->> 'date', 10)) end,
    'kind', case when jsonb_typeof(p -> 'kind') = 'string' then to_jsonb(left(p ->> 'kind', 40)) end,
    'people', case when jsonb_typeof(p -> 'people') = 'number' then p -> 'people' end,
    'cap', case when jsonb_typeof(p -> 'cap') = 'number' then p -> 'cap' end,
    'nSign', case when jsonb_typeof(p -> 'nSign') = 'number' then p -> 'nSign' when jsonb_typeof(p -> 'signups') = 'array' then to_jsonb(jsonb_array_length(p -> 'signups')) end,
    'nWalk', case when jsonb_typeof(p -> 'nWalk') = 'number' then p -> 'nWalk' when jsonb_typeof(p -> 'walk') = 'array' then to_jsonb(jsonb_array_length(p -> 'walk')) end)) $$;
create or replace function public.event_mark(p jsonb) returns jsonb language sql immutable as $$
  select jsonb_build_object('id', p -> 'id', 'gone', p -> 'gone') || case when jsonb_typeof(p -> 'was') = 'object' then jsonb_build_object('was', public.event_was(p -> 'was')) else '{}'::jsonb end $$;
drop function if exists public.events_keep(jsonb, jsonb, int, text);
create or replace function public.events_keep(o jsonb, n jsonb, r int, who text, names text[]) returns jsonb language plpgsql stable as $$
declare out jsonb[] := '{}'; e record; p jsonb; q jsonb; gone jsonb := jsonb_build_object('by', who, 'at', public.clock_text(now())); ps jsonb; qs jsonb; po jsonb; qo jsonb; wk jsonb;
begin
  for e in
    with a as (select distinct on (k) * from (select value v, i, coalesce('i:' || (value ->> 'id'), 'j:' || value::text) k from jsonb_array_elements(public.list_of(o)) with ordinality x(value, i) where jsonb_typeof(value) = 'object') z order by k, i),
         b as (select distinct on (k) * from (select value v, i, coalesce('i:' || (value ->> 'id'), 'j:' || value::text) k from jsonb_array_elements(public.list_of(n)) with ordinality x(value, i) where jsonb_typeof(value) = 'object') z order by k, i)
    select a.v p, b.v q from a full join b using (k) order by coalesce(b.i::numeric, a.i - 0.5)
  loop
    p := e.p; q := e.q;
    if p = q and not p ? 'gone' then out := out || p; continue; end if;
    if p is null then q := case when r < 3 then q - array['gone','out'] when q ? 'gone' then public.event_mark(q) else q end;
    elsif p ? 'gone' then q := public.event_mark(p);
    elsif q is null then q := case when r < 3 then p else jsonb_build_object('id', p -> 'id', 'gone', gone, 'was', public.event_was(p)) end;
    elsif q ? 'gone' then q := case when r < 3 then p else jsonb_build_object('id', p -> 'id', 'gone', gone, 'was', public.event_was(p)) end;
    else
      if r = 1 then
        wk := public.list_of(p -> 'walk');
        wk := wk || (select coalesce(jsonb_agg((select jsonb_object_agg(f.key, f.value) from jsonb_each(x.value) f where f.key in ('id','n','qty','by','at')) order by x.i), '[]'::jsonb)
          from jsonb_array_elements(public.list_of(q -> 'walk')) with ordinality x(value, i) where jsonb_typeof(x.value) = 'object' and coalesce(x.value ->> 'id', '') <> ''
            and not exists (select 1 from jsonb_array_elements(wk) y where y.value ->> 'id' = x.value ->> 'id'));
        q := p || case when q ? 'signups' then jsonb_build_object('signups', q -> 'signups') else '{}'::jsonb end
          || case when p ? 'walk' or q ? 'walk' then jsonb_build_object('walk', wk) else '{}'::jsonb end
          || case when lower(trim(regexp_replace(coalesce(p ->> 'run', ''), '\s+', ' ', 'g'))) = any(coalesce(names, '{}')) then (select coalesce(jsonb_object_agg(f.key, f.value), '{}'::jsonb) from jsonb_each(q) f
               where f.key in ('people','sales','copiesSold','partners','raised','note','planNote','loggedAt','editAt') or (f.key = 'plan' and f.value = 'false'::jsonb)) else '{}'::jsonb end;
      elsif r = 2 then q := q || jsonb_build_object('site', p -> 'site'); end if;
      ps := public.list_of(p -> 'signups'); po := public.list_of(p -> 'out'); qo := public.list_of(q -> 'out');
      -- the sign-ups as sent, and the ones left out: put back in their place below store manager, else moved to "out".
      -- Front desk's of the ones already there keep everything but "Paid?", "Has the book", "Here" and the copies wanted,
      -- and the head count ("qty") on one they took or at an event they run.
      -- One sign-up per id; ones without an id pair up by what they say, so sending a list again never makes it longer.
      with a as (select distinct on (k) * from (select value v, i, coalesce('i:' || (value ->> 'id'), 'j:' || value::text || '#' || row_number() over (partition by value order by i)) k
             from jsonb_array_elements(ps) with ordinality s(value, i) where jsonb_typeof(value) = 'object') z order by k, i),
           b as (select distinct on (k) * from (select value v, i, coalesce('i:' || (value ->> 'id'), 'j:' || value::text || '#' || row_number() over (partition by value order by i)) k
             from jsonb_array_elements(public.list_of(q -> 'signups')) with ordinality x(value, i) where jsonb_typeof(value) = 'object') z order by k, i),
           m as (select a.v av, b.v bv, coalesce(b.i::numeric, a.i - 0.5) ord from a full join b using (k))
      select coalesce(jsonb_agg(case when bv is null then av when r = 1 and av is not null then (av - array['paid','got','here','want']) || (select coalesce(jsonb_object_agg(f.key, f.value), '{}'::jsonb) from jsonb_each(bv) f where (f.key in ('paid','got','here') and jsonb_typeof(f.value) in ('boolean','string','null') or f.key = 'want' and jsonb_typeof(f.value) = 'number'
                 -- the head count: whoever runs the event, or took that sign-up (security read v461)
                 or f.key = 'qty' and f.value::text ~ '^[1-9][0-9]{0,2}$' and (lower(trim(regexp_replace(coalesce(p ->> 'run', ''), '\s+', ' ', 'g'))) = any(coalesce(names, '{}'))
                   or lower(trim(regexp_replace(coalesce(av ->> 'by', ''), '\s+', ' ', 'g'))) = any(coalesce(names, '{}')))) and length(f.value::text) <= 40) else bv end order by ord)
               filter (where bv is not null or r < 3), '[]'::jsonb),
             coalesce(jsonb_agg(av || jsonb_build_object('gone', gone) order by ord) filter (where bv is null and r = 3), '[]'::jsonb)
        into qs, ps from m;
      if r < 3 then qo := po;
      else
        qo := po || (select coalesce(jsonb_agg((x.value - 'gone') || jsonb_build_object('gone', gone) order by x.i), '[]'::jsonb) from jsonb_array_elements(qo) with ordinality x(value, i)
                      where jsonb_typeof(x.value) = 'object' and not exists (select 1 from jsonb_array_elements(po) y where y.value ->> 'id' is not distinct from x.value ->> 'id'))
          || (select coalesce(jsonb_agg(s.value order by s.i), '[]'::jsonb) from jsonb_array_elements(ps) with ordinality s(value, i)
                where not exists (select 1 from jsonb_array_elements(qo) y where y.value ->> 'id' is not distinct from s.value ->> 'id'));
      end if;
      if p ? 'signups' or q ? 'signups' then q := q || jsonb_build_object('signups', qs); end if;
      q := q - 'out' || case when qo = '[]'::jsonb and not p ? 'out' then '{}'::jsonb else jsonb_build_object('out', qo) end;
    end if;
    out := out || q;
  end loop;
  return to_jsonb(out);
end $$;
revoke all on function public.events_keep(jsonb, jsonb, int, text, text[]) from public, anon, authenticated;
revoke all on function public.event_was(jsonb) from public, anon, authenticated;
revoke all on function public.event_mark(jsonb) from public, anon, authenticated;

-- what someone below manager gets of these two: no names on cards, none of the marks above; no seller or money on a visit
create or replace function public.gift_mask(d jsonb) returns jsonb language sql immutable as $$
  select coalesce(jsonb_object_agg(s.key, case when jsonb_typeof(s.value -> 'cards') = 'array' then s.value || jsonb_build_object('cards',
    (select coalesce(jsonb_agg(case when jsonb_typeof(c.value -> 'hist') = 'array' then (c.value - array['who','lg','late','chk','seen']) || jsonb_build_object('hist',
        (select coalesce(jsonb_agg((h.value - array['lg','late','chk','seen']) || case when h.value ->> 'note' like 'Name: %' then '{"note":"Name changed"}'::jsonb else '{}'::jsonb end order by h.i), '[]'::jsonb) from jsonb_array_elements(c.value -> 'hist') with ordinality h(value, i)))
      else c.value - array['who','lg','late','chk','seen'] end order by c.i), '[]'::jsonb) from jsonb_array_elements(s.value -> 'cards') with ordinality c(value, i) where jsonb_typeof(c.value) = 'object')) else s.value end), '{}'::jsonb) from jsonb_each(d) s $$;
create or replace function public.visit_mask(d jsonb) returns jsonb language sql immutable as $$
  select coalesce(jsonb_object_agg(s.key, case when jsonb_typeof(s.value -> 'visits') = 'array' then s.value || jsonb_build_object('visits',
    (select coalesce(jsonb_agg(v.value - array['cost','lg','late'] order by v.i), '[]'::jsonb) from jsonb_array_elements(s.value -> 'visits') with ordinality v(value, i) where jsonb_typeof(v.value) = 'object')) else s.value end), '{}'::jsonb) from jsonb_each(d) s $$;
revoke all on function public.gift_keep(jsonb, jsonb, int, text, text, jsonb, jsonb, numeric), public.gift_lines(jsonb, jsonb, int, text, text, numeric) from public, anon, authenticated;

-- "While you were away" (handbook.<location>.awayLog) after a save below store manager. What someone decided at the counter
-- stays: who, when, what, the amount, the limit and whether the owner looked at it. They can still send it to the owner, add
-- a note or the customer's phone, and take it back. That it was given as store credit instead (gc, repl) comes from a manager. The newest 200 are kept, and every one the owner hasn't looked at yet;
-- one save adds 200 at most.
create or replace function public.decided_keep(ol jsonb, nl jsonb) returns jsonb language sql immutable as $$
  with a as (select distinct on (k) * from (select e.value v, e.i, coalesce('i:' || (e.value ->> 'id'), 'j:' || e.value::text) k from jsonb_array_elements(case when jsonb_typeof(ol) = 'array' then ol else '[]'::jsonb end) with ordinality e(value, i) where jsonb_typeof(e.value) = 'object') z order by k, i),
  b as (select distinct on (k) * from (select e.value v, e.i, coalesce('i:' || (e.value ->> 'id'), 'j:' || e.value::text) k from jsonb_array_elements(case when jsonb_typeof(nl) = 'array' then nl else '[]'::jsonb end) with ordinality e(value, i) where jsonb_typeof(e.value) = 'object') z order by k, i),
  x as (
    select coalesce(b.i::numeric, a.i - 0.5) ord, case when a.v is null then (b.v - array['gc','repl']) || '{"seen":false}'::jsonb when b.v is null or a.v = b.v then a.v
      else a.v || (b.v - array['id','at','by','sit','amt','ok','lim','again','seen','seenBy','seenAt','gc','repl'])
        || (select coalesce(jsonb_object_agg(f, a.v -> f), '{}'::jsonb) from unnest(array['note','undone','sent','askId','cashAsk','phone'] || case when coalesce(a.v ->> 'sent', '') <> '' then array['how','paid','ans','res','stop'] else '{}'::text[] end) f where coalesce(a.v ->> f, '') not in ('', 'false')) end v,
      a.v is not null and coalesce(a.v ->> 'seen', 'false') <> 'true' waits, a.v is null fresh
      from a full join b using (k)),
  y as (select *, row_number() over (order by ord) rn, row_number() over (partition by fresh order by ord) nth from x)
  select coalesce(jsonb_agg(v order by rn), '[]'::jsonb) from y where waits or case when fresh then nth <= 200 else rn <= 200 end $$;

-- Social posts (area 'social') after a save below store manager. The settings are the owner's; someone on the social team still
-- marks comments done. A post needs an OK: written or changed here it waits, unless the owner lets this person post without one
-- at that store (me: their login and names); moved to another store, at both. One that has the OK can be marked as posted.
create or replace function public.social_keep(o jsonb, n jsonb, me text[]) returns jsonb language plpgsql immutable as $$
declare os jsonb := case when jsonb_typeof(o -> 'settings') = 'object' then o -> 'settings' else '{}'::jsonb end; ns jsonb := n -> 'settings'; s text; h jsonb; out jsonb := '[]'::jsonb; e record; p jsonb; q jsonb; st text; free boolean; nm text;
        what constant text[] := array['caption','photo','nets','item','kind','site'];
begin
  for s in select jsonb_object_keys(os) loop
    h := ns #> array[s, 'hub'];
    if jsonb_typeof(os #> array[s, 'hub']) = 'object' and jsonb_typeof(h) = 'object' then
      os := jsonb_set(os, array[s, 'hub'], (os #> array[s, 'hub']) || (select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) from jsonb_each(h) where key in ('done','seen'))); end if;
  end loop;
  n := (n - 'settings') || case when o ? 'settings' then jsonb_build_object('settings', os) else '{}'::jsonb end;
  if jsonb_typeof(n -> 'posts') is distinct from 'array' then return n; end if;
  for e in select x.value as x, y.p from jsonb_array_elements(n -> 'posts') with ordinality x(value, i)
             left join (select distinct on (value ->> 'id') value ->> 'id' id, value p from jsonb_array_elements(case when jsonb_typeof(o -> 'posts') = 'array' then o -> 'posts' else '[]'::jsonb end) order by value ->> 'id') y on y.id = x.value ->> 'id' order by x.i loop
    p := e.p; q := e.x;
    if jsonb_typeof(q) = 'object' and p is distinct from q then
      st := coalesce(q ->> 'status', 'waiting'); free := true;
      foreach s in array array[coalesce(p ->> 'site', q ->> 'site', ''), coalesce(q ->> 'site', '')] loop
        h := os #> array[s, 'hub']; nm := null;
        select coalesce(nullif(trim(t.value ->> 'who'), ''), me[1]) into nm from jsonb_array_elements(case when jsonb_typeof(h -> 'team') = 'array' then h -> 'team' else '[]'::jsonb end) t
         where t.value ->> 'post' = 'true' and (lower(trim(t.value ->> 'email')) = any(me) or lower(trim(t.value ->> 'who')) = any(me)) limit 1;
        free := free and h ->> 'on' is distinct from 'false' and nm is not null;
      end loop;
      if st in ('approved','posted') and p ->> 'status' in ('approved','posted') and not exists (select 1 from unnest(what) f where coalesce(q -> f, 'null'::jsonb) <> coalesce(p -> f, 'null'::jsonb)) then
        q := q || case when p ->> 'status' = 'posted' then '{"status":"posted"}'::jsonb else '{}'::jsonb end;
      elsif st in ('approved','posted') and free then q := q || jsonb_build_object('okBy', nm || ' (no OK needed)');
      elsif st = 'waiting' or p is null or p ->> 'status' in ('approved','posted') then q := q || '{"status":"waiting"}'::jsonb;
      else q := q || jsonb_build_object('status', coalesce(p -> 'status', '"waiting"'::jsonb)); end if;
      if not (q ->> 'status' in ('approved','posted') and free) then
        q := (q - array['okBy','okAt']) || (select coalesce(jsonb_object_agg(f, p -> f), '{}'::jsonb) from unnest(array['okBy','okAt']) f where p ? f); end if;
    end if;
    out := out || jsonb_build_array(q);
  end loop;
  return n || jsonb_build_object('posts', out);
end $$;

-- Teach your store (area 'knowhow': items, places, skip, asks, learn) after a save below owner (Jan 1 2027).
-- An ask ("I need the owner", an over-limit refund) stays as it was written: who asked, what, when. Only a time fix its own person
-- adds to may change while it waits. What counts as an answer is marked by the database (ansRank: 4 the owner's login, 3 a store
-- manager's, 1 closed by the person who asked or by Front desk), and repliedBy is someone that login may write as.
--   below store manager : how-tos, places and answers stay as they are. They may ask, take their own ask back, close one
--                         ("Solved it myself", "I gave the cash"; not a time fix or a day off) and undo that.
--   store manager       : answers asks, but not their own time fix or day off, and never changes an answer of the owner's.
--   lessons (learn)     : a level only goes up; the sign-off (4) is a store manager's.
-- An answered ask left out of a save (the app keeps about 50) goes away once it is 30 days old.
-- mine: this login's own names; others: names on Team that are surely someone else's; floor: names below store manager.
create or replace function public.ask_open(x jsonb) returns boolean language sql immutable as $$ select coalesce(x ->> 'done', '') = '' $$;
create or replace function public.ask_time(x jsonb) returns boolean language sql immutable as $$
  select coalesce(x ->> 'q', '') ~ '^(TODAY: )?TIME FIX:' or coalesce(x ->> 'off', '') <> '' $$;
create or replace function public.know_keep(ol jsonb, nl jsonb, r int, who text, mine text[], others text[], floor text[]) returns jsonb language plpgsql stable as $$
declare out jsonb[] := '{}'; e record; p jsonb; q jsonb; c jsonb; own boolean; notme boolean; tm boolean; nm text; t timestamptz; pr int;
        ans constant text[] := array['done','reply','repliedBy','repliedAt','offOk','offNo','ansRank']; fixed constant text[] := ans || array['id','site','by','back','off','offTo','pid','test','auto'];
begin
  for e in
    with a as (select distinct on (k) * from (select value v, i, coalesce('i:' || (value ->> 'id'), 'j:' || value::text) k from jsonb_array_elements(public.list_of(ol)) with ordinality x(value, i) where jsonb_typeof(value) = 'object') z order by k, i),
         b as (select distinct on (k) * from (select value v, i, coalesce('i:' || (value ->> 'id'), 'j:' || value::text) k from jsonb_array_elements(public.list_of(nl)) with ordinality x(value, i) where jsonb_typeof(value) = 'object') z order by k, i)
    select a.v p, b.v q from a full join b using (k) order by coalesce(b.i::numeric, a.i - 0.5)
  loop
    p := e.p; q := e.q;
    if p = q then out := out || p; continue; end if;
    pr := case when jsonb_typeof(p -> 'ansRank') = 'number' then (p ->> 'ansRank')::numeric::int end;
    if q is null then
      t := coalesce(public.clock_ts(p ->> 'repliedAt'), public.clock_ts(p ->> 'at'));
      if public.ask_open(p) or coalesce(t, now()) > now() - interval '30 days' then if r < 3 or pr = 4 then out := out || p; end if; end if;
      continue;
    end if;
    c := coalesce(p, q - ans - 'back'); nm := lower(trim(coalesce(c ->> 'by', '')));
    own := nm = any(mine) or nm = lower(who); notme := nm = any(others); tm := public.ask_time(c);
    if p is not null and public.ask_open(p) and tm and public.ask_time(q) and not notme then c := p || (q - fixed); end if;
    -- the answer
    if coalesce(q ->> 'done', '') not in ('', 'back') then
      if (select coalesce(jsonb_object_agg(f, q -> f), '{}'::jsonb) from unnest(array_remove(ans, 'ansRank')) f where q ? f) is distinct from
         (select coalesce(jsonb_object_agg(f, p -> f), '{}'::jsonb) from unnest(array_remove(ans, 'ansRank')) f where p ? f)
         and (p is null or public.ask_open(p) or (coalesce(pr, 0) <> 4 and (r = 3 or pr = 1)))
         and ((r < 3 and not tm and q ->> 'done' = 'reply') or (r = 3 and not (own and tm))) then
        t := public.clock_ts(q ->> 'repliedAt'); nm := trim(coalesce(q ->> 'repliedBy', ''));
        c := (c - ans) || jsonb_build_object('done', left(q ->> 'done', 60), 'ansRank', case when r = 3 and not own then 3 else 1 end,
            'repliedBy', case when nm <> '' and (lower(nm) = any(mine) or lower(nm) = lower(who) or (r < 3 and lower(nm) = any(floor))) then nm else who end,
            'repliedAt', case when t is null or t > now() + interval '5 minutes' then public.clock_text(now()) else q ->> 'repliedAt' end)
          || case when q ? 'reply' then jsonb_build_object('reply', left(q ->> 'reply', 1200)) else '{}'::jsonb end
          || case when r = 3 then (select coalesce(jsonb_object_agg(f, true), '{}'::jsonb) from unnest(array['offOk','offNo']) f where q ->> f = 'true') else '{}'::jsonb end;
      end if;
    elsif p is not null and not public.ask_open(p) and coalesce(q ->> 'done', '') = '' and coalesce(p ->> 'back', '') = '' and (pr = 1 or (r = 3 and coalesce(pr, 0) <> 4)) then c := c - ans; -- Undo
    end if;
    -- taken back by the person who asked
    if coalesce(q ->> 'back', '') <> '' and coalesce(c ->> 'back', '') = '' and not notme then
      c := c || jsonb_build_object('back', left(q ->> 'back', 40)) || case when public.ask_open(c) then '{"done":"back"}'::jsonb else '{}'::jsonb end; end if;
    out := out || c;
  end loop;
  return to_jsonb(out);
end $$;
create or replace function public.learn_keep(o jsonb, n jsonb, r int, others text[]) returns jsonb language sql immutable as $$
  with a as (select p.key nm, l.key id, l.value v from jsonb_each(case when jsonb_typeof(o) = 'object' then o else '{}'::jsonb end) p, jsonb_each(case when jsonb_typeof(p.value) = 'object' then p.value else '{}'::jsonb end) l),
       b as (select p.key nm, l.key id, l.value v, case when jsonb_typeof(l.value -> 'lvl') = 'number' then (l.value ->> 'lvl')::numeric else 0 end lv
              from jsonb_each(case when jsonb_typeof(n) = 'object' then n else '{}'::jsonb end) p, jsonb_each(case when jsonb_typeof(p.value) = 'object' then p.value else '{}'::jsonb end) l),
       c as (select nm, id, case when b.v is null or b.lv not in (1, 2, 3, 4) or (r < 3 and (b.lv = 4 or lower(trim(nm)) = any(others)))
                or (a.v is not null and b.lv <= case when jsonb_typeof(a.v -> 'lvl') = 'number' then (a.v ->> 'lvl')::numeric else 0 end) then a.v else b.v end v from a full join b using (nm, id)),
       d as (select nm, jsonb_object_agg(id, v) v from c where v is not null group by nm)
  select coalesce(jsonb_object_agg(nm, v), '{}'::jsonb) from d $$;
-- the owner's own save: an answer given or changed here is the owner's
create or replace function public.know_owner(ol jsonb, nl jsonb) returns jsonb language sql immutable as $$
  select coalesce(jsonb_agg(case when jsonb_typeof(x.value) is distinct from 'object' then x.value
      when public.ask_open(x.value) or x.value ->> 'done' = 'back' then x.value - 'ansRank'
      when p.v is not null and (p.v ->> 'done', p.v ->> 'reply', p.v ->> 'repliedBy', p.v ->> 'repliedAt') is not distinct from (x.value ->> 'done', x.value ->> 'reply', x.value ->> 'repliedBy', x.value ->> 'repliedAt')
        then (x.value - 'ansRank') || case when p.v ? 'ansRank' then jsonb_build_object('ansRank', p.v -> 'ansRank') else '{}'::jsonb end
      else x.value || '{"ansRank":4}'::jsonb end order by x.i), '[]'::jsonb)
    from jsonb_array_elements(public.list_of(nl)) with ordinality x(value, i)
      left join (select distinct on (value ->> 'id') value ->> 'id' id, value v from jsonb_array_elements(public.list_of(ol)) where jsonb_typeof(value) = 'object') p on p.id = x.value ->> 'id' $$;
revoke all on function public.know_keep(jsonb, jsonb, int, text, text[], text[], text[]), public.learn_keep(jsonb, jsonb, int, text[]), public.know_owner(jsonb, jsonb) from public, anon, authenticated;

-- fixp14 (p29): a call-out on a short day. Below store manager, the person in charge today (shifts.charge[site][the store's
-- day], named with their own login's team id) or a shift lead may mark that someone else on today's schedule called out
-- (out sick or out: the shift stays, open), and take back a mark they made themselves. That day's out record (Timesheets)
-- comes with it, never with paid hours. Nothing else on the schedule, no other day, and never their own shift. w: the shifts
-- area as it was; n: as sent. Returns sched and away as kept (only when something was allowed), stamped by the database.
create or replace function public.callout_keep(w jsonb, n jsonb, r int, mine text[], names text[], me text) returns jsonb language plpgsql stable as $$
declare s text; d text; c jsonb; os jsonb; ns jsonb; x jsonb; y jsonb; o jsonb; L jsonb; marked text[]; cleared text[]; ch boolean := false;
  sched jsonb := case when jsonb_typeof(w -> 'sched') = 'object' then w -> 'sched' end;
  away jsonb := case when jsonb_typeof(w -> 'away') = 'object' then w -> 'away' else '{}'::jsonb end;
  ts constant text := to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
begin
  if sched is null or r not in (1, 2) or jsonb_typeof(n) is distinct from 'object' then return '{}'::jsonb; end if;
  for s in select jsonb_object_keys(sched) loop
    d := to_char(now() at time zone public.store_tz(s), 'YYYY-MM-DD'); c := w #> array['charge', s, d];
    if not (r = 2 or (jsonb_typeof(c) = 'object' and (c ->> 'pid' = any(mine) or (coalesce(c ->> 'pid', '') = '' and lower(trim(c ->> 'n')) = any(names))))) then continue; end if;
    os := sched -> s; ns := n #> array['sched', s];
    if jsonb_typeof(os) is distinct from 'array' or jsonb_typeof(ns) is distinct from 'array' then continue; end if;
    L := '[]'::jsonb; marked := '{}'; cleared := '{}';
    for x in select e.value from jsonb_array_elements(os) e loop
      y := null;
      if jsonb_typeof(x) = 'object' and x ->> 'date' = d and coalesce(x ->> 'id', '') <> '' then
        select e.value into y from jsonb_array_elements(ns) e where jsonb_typeof(e.value) = 'object' and e.value ->> 'id' = x ->> 'id' limit 1; end if;
      if y is null or (y - array['who','out']) is distinct from (x - array['who','out']) then null;
      -- marked out: someone else's shift, not marked yet
      elsif coalesce(x ->> 'who', '') <> '' and not x ? 'out' and lower(trim(x ->> 'who')) <> all(names) and coalesce(y ->> 'who', '') = ''
          and jsonb_typeof(y -> 'out') = 'object' and y #>> '{out,who}' = x ->> 'who' and y #>> '{out,why}' in ('sick', 'other') then
        x := x || jsonb_build_object('who', null, 'out', jsonb_build_object('who', x ->> 'who', 'why', y #>> '{out,why}', 'at', ts, 'by', me));
        marked := marked || lower(trim(x #>> '{out,who}')); ch := true;
      -- Undo: a mark this login made, the shift back to the same person
      elsif coalesce(x ->> 'who', '') = '' and jsonb_typeof(x -> 'out') = 'object' and lower(trim(x #>> '{out,by}')) = any(names)
          and y ->> 'who' = x #>> '{out,who}' and not y ? 'out' then
        cleared := cleared || lower(trim(x #>> '{out,who}')); x := (x - 'out') || jsonb_build_object('who', x #>> '{out,who}'); ch := true;
      end if;
      L := L || jsonb_build_array(x);
    end loop;
    if marked = '{}' and cleared = '{}' then continue; end if;
    sched := sched || jsonb_build_object(s, L);
    -- the day's out record: a mark taken back takes its own record (made today by this login, no hours) with it
    o := case when jsonb_typeof(away -> s) = 'array' then away -> s else '[]'::jsonb end;
    select coalesce(jsonb_agg(e.value order by e.i), '[]'::jsonb) into L from jsonb_array_elements(o) with ordinality e(value, i)
     where not (jsonb_typeof(e.value) = 'object' and e.value ->> 'date' = d and lower(trim(e.value ->> 'who')) = any(cleared)
       and lower(trim(e.value ->> 'by')) = any(names) and coalesce(e.value ->> 'hours', '') in ('', '0') and not e.value ? 'hoursAsk');
    -- a new mark adds one record for that person and day, when none is there yet; only these fields, no hours
    select L || coalesce(jsonb_agg(z.v), '[]'::jsonb) into L from (
      select distinct on (lower(trim(e.value ->> 'who'))) jsonb_strip_nulls(jsonb_build_object('id', left(e.value ->> 'id', 40), 'who', e.value ->> 'who',
               'pid', (select t.id from public.team_rows() t where t.site = s and t.id = e.value ->> 'pid' and t.n = lower(trim(e.value ->> 'who'))),
               'date', d, 'why', e.value ->> 'why', 'start', left(e.value ->> 'start', 5), 'end', left(e.value ->> 'end', 5), 'at', ts, 'by', me)) v
        from jsonb_array_elements(case when jsonb_typeof(n #> array['away', s]) = 'array' then n #> array['away', s] else '[]'::jsonb end) e
       where jsonb_typeof(e.value) = 'object' and e.value ->> 'date' = d and coalesce(e.value ->> 'id', '') <> '' and e.value ->> 'why' in ('sick', 'other')
         and lower(trim(e.value ->> 'who')) = any(marked)
         and not exists (select 1 from jsonb_array_elements(L) q where q.value ->> 'id' = e.value ->> 'id' or (q.value ->> 'date' = d and lower(trim(q.value ->> 'who')) = lower(trim(e.value ->> 'who'))))) z;
    away := away || jsonb_build_object(s, L);
  end loop;
  return case when ch then jsonb_build_object('sched', sched, 'away', away) else '{}'::jsonb end;
end $$;
revoke all on function public.callout_keep(jsonb, jsonb, int, text[], text[], text) from public, anon, authenticated;

-- Times written down on the store tablet with no internet (shifts.offClock) are wage records. A save below owner can add
-- them, but not change one, and one that goes missing without being in that person's hours (or waiting for an OK) is kept in
-- shifts.offGone with who and when. ow, nw: written down before and after; og, ng: taken off before and after.
-- Returns {wait, gone}.
create or replace function public.wrote_keep(ow jsonb, nw jsonb, og jsonb, ng jsonb, pun jsonb, ok jsonb, r int, who text) returns jsonb language sql volatile as $$
  with o as (select value v from jsonb_array_elements(public.list_of(ow)) where jsonb_typeof(value) = 'object'),
       -- a new one needs an id, a person, in or out, and a real time, and keeps only those
       n as (select coalesce(o.v, jsonb_build_object('id', x.value -> 'id', 'pid', x.value -> 'pid', 'n', x.value -> 'n', 'kind', x.value -> 'kind', 'at', x.value -> 'at')) v, x.i
               from jsonb_array_elements(public.list_of(nw)) with ordinality x(value, i) left join lateral (select o.v from o where o.v ->> 'id' = x.value ->> 'id' limit 1) o on true
              where jsonb_typeof(x.value) = 'object' and (o.v is not null or (
                (select bool_and(jsonb_typeof(x.value -> f) is not distinct from 'string' and length(trim(x.value ->> f)) between 1 and 80) from unnest(array['id','pid','n','kind','at']) f)
                and x.value ->> 'kind' in ('in', 'out') and public.clock_ts(x.value ->> 'at') is not null))),
       g as (select value v from jsonb_array_elements(public.list_of(og)) where jsonb_typeof(value) = 'object'),
       had as (select value v from jsonb_array_elements(public.list_of(pun) || public.list_of(ok)) where jsonb_typeof(value) = 'object'),
       lost as (select o.v from o where coalesce(o.v ->> 'id', '') <> '' and public.clock_ts(o.v ->> 'at') is not null and not exists (select 1 from n where n.v ->> 'id' = o.v ->> 'id')
         and not exists (select 1 from g where g.v ->> 'id' = o.v ->> 'id')
         and not exists (select 1 from had h where h.v ->> 'pid' = o.v ->> 'pid' and public.ts_of(h.v ->> 'in') <= public.ts_of(o.v ->> 'at')
           and (h.v ->> 'out' is null and o.v ->> 'kind' = 'in' or public.ts_of(h.v ->> 'out') >= public.ts_of(o.v ->> 'at'))))
  select jsonb_build_object(
    'wait', coalesce((select jsonb_agg(n.v order by n.i) from n), '[]'::jsonb),
    -- a manager's Undo puts it back on the list and takes it off this one
    'gone', coalesce((select jsonb_agg(g.v) from g where not (r = 3 and exists (select 1 from n where n.v ->> 'id' = g.v ->> 'id'))), '[]'::jsonb)
      || coalesce((select jsonb_agg(l.v || jsonb_build_object('no', jsonb_build_object('by', coalesce(nullif(who, ''), 'this tablet'), 'at', public.clock_text(now())))) from lost l), '[]'::jsonb)) $$;
revoke all on function public.wrote_keep(jsonb, jsonb, jsonb, jsonb, jsonb, jsonb, int, text) from public, anon, authenticated;

create or replace function public.app_docs_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare r int := public.role_rank(public.my_role()); was jsonb := '{}'::jsonb; o int; n int; s text; ot jsonb; nt jsonb; mine text[]; names text[]; own jsonb; pun jsonb; ask jsonb := '{}'::jsonb; me text; em text; sent jsonb;
begin
  -- signed-in staff, shift leads and (for their own pay, time and levels) store managers; the owner, the add-only note link
  -- and timers are not limited here
  if r = 4 and new.key = 'knowhow' and jsonb_typeof(new.data -> 'asks') = 'array' and coalesce(current_setting('stube.restoring', true), '') <> 'on' then
    new.data := new.data || jsonb_build_object('asks', public.know_owner(case when tg_op = 'UPDATE' then old.data -> 'asks' end, new.data -> 'asks')); end if;
  if r not in (1, 2, 3) then return new; end if;
  -- the very first save of an area is checked against an empty one, so later saves don't protect something made up
  if tg_op = 'UPDATE' then
    if old.data is not distinct from new.data then return new; end if;
    was := case when jsonb_typeof(old.data) = 'object' then old.data else '{}'::jsonb end;
    if r < 3 then
      o := length(old.data::text); n := length(new.data::text);
      if o > 4000 and n < o / 2 then raise exception 'big-removal' using hint = 'Ask a store manager to make big clean-ups.'; end if;
    end if;
  end if;
  if new.key = 'shifts' then
    mine := public.my_own_ids(); names := public.my_names(false); me := coalesce(public.my_name(), '');
    -- levels
    if jsonb_typeof(new.data) is distinct from 'object' then new.data := '{}'::jsonb; end if;
    ot := public.team_map(was -> 'team'); nt := public.team_map(new.data -> 'team');
    if was ? 'team' or new.data ? 'team' then
      select coalesce(jsonb_object_agg(z.k, public.team_keep(ot -> z.k, nt -> z.k, r, mine)), '{}'::jsonb) into nt
        from (select jsonb_object_keys(ot) k union select jsonb_object_keys(nt)) z;
      new.data := new.data || jsonb_build_object('team', nt);
    end if;
    -- clock settings (phone clock-in, tablet lock time) are a manager's
    if r < 3 then new.data := (new.data - 'opts') || coalesce((select jsonb_build_object('opts', was -> 'opts') where was ? 'opts'), '{}'::jsonb); end if;
    -- so are the schedule, its closed days and "Opening alone" (staff ask on their phone, and a manager answers), and who was out
    -- sick or off: its paid hours are pay (Dec 31); and who is in charge today (Jan 1 2027, app/shifts.js chargePick)
    -- (fixp14: except a call-out today by the person in charge or a shift lead, callout_keep)
    if r < 3 then
      sent := new.data;
      new.data := (new.data - array['away','closed','openNote','sched','charge']) || case when new.data ? 'sched' then '{"sched":{}}'::jsonb else '{}'::jsonb end
        || (select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) from jsonb_each(was) where key in ('away','closed','openNote','sched','charge'))
        || public.callout_keep(was, sent, r, mine, names, me);
    elsif new.data ? 'away' or was ? 'away' then
      ot := case when jsonb_typeof(was -> 'away') = 'object' then was -> 'away' else '{}'::jsonb end; pun := case when jsonb_typeof(new.data -> 'away') = 'object' then new.data -> 'away' else '{}'::jsonb end;
      select coalesce(jsonb_object_agg(z.k, public.away_keep(ot -> z.k, pun -> z.k, nt -> z.k, mine, names)), '{}'::jsonb) into pun from (select jsonb_object_keys(ot) k union select jsonb_object_keys(pun)) z;
      new.data := new.data || jsonb_build_object('away', pun);
    end if;
    -- the time clock
    ot := case when jsonb_typeof(was -> 'punches') = 'object' then was -> 'punches' else '{}'::jsonb end; pun := case when jsonb_typeof(new.data -> 'punches') = 'object' then new.data -> 'punches' else '{}'::jsonb end;
    for s in select z.k from (select jsonb_object_keys(ot) k union select jsonb_object_keys(pun)) z order by 1 loop
      own := public.clock_keep(ot, pun, s, nt, r, mine, names, me);
      pun := pun || jsonb_build_object(s, own -> 'punches');
      if own -> 'asks' <> '[]'::jsonb then ask := ask || jsonb_build_object(s, own -> 'asks'); end if;
    end loop;
    if new.data ? 'punches' or pun <> '{}'::jsonb then new.data := new.data || jsonb_build_object('punches', pun); end if;
    -- the asks for an OK
    if new.data ? 'pendOK' or was ? 'pendOK' or ask <> '{}'::jsonb then
      ot := case when jsonb_typeof(was -> 'pendOK') = 'object' then was -> 'pendOK' else '{}'::jsonb end; pun := case when jsonb_typeof(new.data -> 'pendOK') = 'object' then new.data -> 'pendOK' else '{}'::jsonb end;
      select coalesce(jsonb_object_agg(z.k, public.asks_keep(ot -> z.k, pun -> z.k, r, nt -> z.k, mine, names, me, ask -> z.k)), '{}'::jsonb) into pun
        from (select jsonb_object_keys(ot) k union select jsonb_object_keys(pun) union select jsonb_object_keys(ask)) z;
      new.data := new.data || jsonb_build_object('pendOK', pun);
    end if;
    -- times written down with no internet
    if was ? 'offClock' or was ? 'offGone' or new.data ? 'offClock' or new.data ? 'offGone' then
      ot := '{}'::jsonb; pun := '{}'::jsonb;
      for s in select distinct k from (select was -> 'offClock' d union all select was -> 'offGone' union all select new.data -> 'offClock') z, jsonb_object_keys(case when jsonb_typeof(z.d) = 'object' then z.d else '{}'::jsonb end) k loop
        own := public.wrote_keep(was #> array['offClock', s], new.data #> array['offClock', s], was #> array['offGone', s], new.data #> array['offGone', s],
          new.data #> array['punches', s], new.data #> array['pendOK', s], r, me);
        ot := ot || jsonb_build_object(s, own -> 'wait'); if own -> 'gone' <> '[]'::jsonb then pun := pun || jsonb_build_object(s, own -> 'gone'); end if;
      end loop;
      new.data := (new.data - 'offGone') || jsonb_build_object('offClock', ot) || case when pun <> '{}'::jsonb then jsonb_build_object('offGone', pun) else '{}'::jsonb end;
    end if;
  end if;
  -- the owner's settings on Need a decision? (limits, I'm away, who's in charge) are the owner's alone (Dec 25):
  -- anyone else's save keeps them as they were (the app hides the forms too)
  if new.key = 'handbook' then
    if jsonb_typeof(new.data) is distinct from 'object' then new.data := '{}'::jsonb; end if;
    -- also a location left out of the save, so leaving it out isn't a way around the limits
    for s in select z.k from (select key k from jsonb_each(new.data) where jsonb_typeof(value) = 'object' union select key from jsonb_each(was) where jsonb_typeof(value) = 'object' and value ? 'away') z loop
      new.data := jsonb_set(new.data, array[s], ((case when jsonb_typeof(new.data -> s) = 'object' then new.data -> s else '{}'::jsonb end) - 'away')
        || coalesce((select jsonb_build_object('away', was -> s -> 'away') where jsonb_typeof(was -> s) = 'object' and was -> s ? 'away'), '{}'::jsonb));
    end loop;
    -- below store manager also who to call when stuck, and what was already decided at the counter (Dec 31)
    if r < 3 then
      for s in select z.k from (select key k from jsonb_each(new.data) where jsonb_typeof(value) = 'object' union select key from jsonb_each(was) where jsonb_typeof(value) = 'object' and value ?| array['awayLog','stuck']) z loop
        ot := case when jsonb_typeof(was -> s) = 'object' then was -> s else '{}'::jsonb end; nt := case when jsonb_typeof(new.data -> s) = 'object' then new.data -> s else '{}'::jsonb end;
        nt := (nt - 'stuck') || case when ot ? 'stuck' then jsonb_build_object('stuck', ot -> 'stuck') else '{}'::jsonb end;
        if (ot ? 'awayLog' or nt ? 'awayLog') and ot -> 'awayLog' is distinct from nt -> 'awayLog' then nt := nt || jsonb_build_object('awayLog', public.decided_keep(ot -> 'awayLog', nt -> 'awayLog')); end if;
        new.data := new.data || jsonb_build_object(s, nt);
      end loop;
    end if;
  end if;
  -- a manager's own pay: only the owner sets it (Team hides the button too)
  if new.key = 'pay' and r = 3 then
    if jsonb_typeof(new.data) is distinct from 'object' then new.data := '{}'::jsonb; end if;
    ot := case when jsonb_typeof(was -> 'people') = 'object' then was -> 'people' else '{}'::jsonb end; em := lower(coalesce(auth.jwt() ->> 'email', ''));
    nt := case when jsonb_typeof(new.data -> 'people') = 'object' then new.data -> 'people' else '{}'::jsonb end;
    mine := public.my_people();
    if mine <> '{}' then
      foreach s in array mine loop nt := nt || jsonb_build_object(s, ot -> s); end loop;
      -- their login stays on their own entry: not moved onto someone else's
      for s in select key from jsonb_each(nt) where not key = any(mine) and lower(trim(value ->> 'email')) = em loop
        nt := jsonb_set(nt, array[s, 'email'], coalesce(ot #> array[s, 'email'], 'null'::jsonb)); end loop;
    else -- their login isn't linked on Team yet: known by name, so they can be linked (to that entry), but the rate stays
      mine := public.my_own_ids();
      for s in select key from jsonb_each(nt) where lower(trim(value ->> 'email')) = em loop
        if mine = '{}' or s = any(mine) then mine := mine || s; else nt := jsonb_set(nt, array[s, 'email'], coalesce(ot #> array[s, 'email'], 'null'::jsonb)); end if; end loop;
      foreach s in array mine loop
        if jsonb_typeof(nt -> s) is distinct from 'object' then nt := nt || coalesce((select jsonb_build_object(s, ot -> s) where ot ? s), '{}'::jsonb);
        -- Dec 28 security read: the whole old entry stays (rate AND hist, the rate history A.rateOn reads first); only the login comes from the save
        else nt := nt || jsonb_build_object(s, coalesce(case when jsonb_typeof(ot -> s) = 'object' then ot -> s end, '{}'::jsonb) || coalesce((select jsonb_build_object('email', nt #> array[s, 'email']) where nt -> s ? 'email'), '{}'::jsonb)); end if;
      end loop;
    end if;
    -- nobody else is linked to the owner's login: the server would take them for the owner
    for s in select key from jsonb_each(nt) where lower(trim(value ->> 'email')) is distinct from lower(trim(ot -> key ->> 'email'))
        and exists (select 1 from public.desk_members m where m.role = 'owner' and m.email = lower(trim(value ->> 'email'))) loop
      nt := jsonb_set(nt, array[s, 'email'], coalesce(ot #> array[s, 'email'], 'null'::jsonb)); end loop;
    -- every other store manager's and the owner's pay is the owner's to set too (Jan 2 2027): rate, history, tips and the pay lines stay as they were
    for s in select z.k from (select jsonb_object_keys(ot) k union select jsonb_object_keys(nt)) z where not z.k = any(mine)
        and (exists (select 1 from public.desk_members m where m.role in ('owner','manager') and m.email = lower(trim(ot -> z.k ->> 'email'))) -- by their login's level or Team's: linking another login first changes nothing
          or z.k in (select t.id from public.team_rows() t where t.p ->> 'tier' in ('manager','owner'))) loop
      nt := nt || jsonb_build_object(s, (case when jsonb_typeof(nt -> s) = 'object' then nt -> s when jsonb_typeof(ot -> s) = 'object' then ot -> s else '{}'::jsonb end) - array['rate','hist','oppUntil','tipped','log']
        || (select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) from jsonb_each(case when jsonb_typeof(ot -> s) = 'object' then ot -> s else '{}'::jsonb end) where key in ('rate','hist','oppUntil','tipped','log'))); end loop;
    -- pay changed for somebody else always leaves the line the owner is told by, and nobody drops off the list (Dec 31)
    nt := public.pay_told(ot, nt, mine, coalesce(nullif(public.my_name(), ''), em));
    new.data := new.data || jsonb_build_object('people', nt);
    -- the pay schedule and the record of its changes are the owner's (Dec 31): a manager's save keeps both as they were
    new.data := (new.data - 'period' - 'setLog') || (select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) from jsonb_each(case when jsonb_typeof(was) = 'object' then was else '{}'::jsonb end) where key in ('period', 'setLog'));
  end if;
  -- what a manager may order each month without asking (cashflow.<location>.stockMoney) is the owner's to set (Jan 2 2027)
  if new.key = 'cashflow' and jsonb_typeof(new.data) = 'object' then
    for s in select z.k from (select key k from jsonb_each(new.data) where jsonb_typeof(value) = 'object' union select key from jsonb_each(was) where jsonb_typeof(value) = 'object' and value ? 'stockMoney') z loop
      new.data := new.data || jsonb_build_object(s, ((case when jsonb_typeof(new.data -> s) = 'object' then new.data -> s else '{}'::jsonb end) - 'stockMoney')
        || coalesce((select jsonb_build_object('stockMoney', was -> s -> 'stockMoney') where jsonb_typeof(was -> s) = 'object' and was -> s ? 'stockMoney'), '{}'::jsonb));
    end loop;
  end if;
  if new.key = 'quests' then new.data := public.quests_keep(was, new.data, r); end if;
  -- the cash drawer: "already trained" is the owner's mark; the rest is a manager's (till_keep)
  if new.key = 'till' then
    if jsonb_typeof(new.data) is distinct from 'object' then new.data := '{}'::jsonb; end if;
    new.data := (new.data - 'vouched') || case when was ? 'vouched' then jsonb_build_object('vouched', was -> 'vouched') else '{}'::jsonb end;
    if r < 3 then
      ot := case when jsonb_typeof(was -> 'sites') = 'object' then was -> 'sites' else '{}'::jsonb end; nt := case when jsonb_typeof(new.data -> 'sites') = 'object' then new.data -> 'sites' else '{}'::jsonb end;
      -- and cash paid out for used books (payout_keep)
      select coalesce(jsonb_object_agg(z.k, public.payout_keep(ot -> z.k, public.till_keep(ot -> z.k, nt -> z.k),
          public.list_of((select d.data #> array[z.k, 'visits'] from public.app_docs d where d.key = 'usedin')))), '{}'::jsonb) into nt
        from (select jsonb_object_keys(ot) k union select jsonb_object_keys(nt)) z;
      new.data := new.data || jsonb_build_object('sites', nt);
    end if;
  end if;
  if new.key in ('gift','usedin') then
    if jsonb_typeof(new.data) is distinct from 'object' then new.data := '{}'::jsonb; end if;
    me := coalesce(nullif(public.my_name(), ''), lower(auth.jwt() ->> 'email'));
    for s in select z.k from (select jsonb_object_keys(was) k union select jsonb_object_keys(new.data)) z loop
      new.data := new.data || jsonb_build_object(s, case when new.key = 'usedin' then public.usedin_keep(was -> s, new.data -> s, r, me, s) else public.gift_keep(was -> s, new.data -> s, r, me, s,
        public.list_of((select d.data #> array[s, 'visits'] from public.app_docs d where d.key = 'usedin')), public.list_of((select d.data #> array[s, 'awayLog'] from public.app_docs d where d.key = 'handbook')),
        coalesce(public.money_of((select d.data #> array[s, 'away', 'lim', 'refund'] from public.app_docs d where d.key = 'handbook')), 25)) end);
    end loop;
  end if;
  -- events and their sign-ups: nothing comes off without a trace (events_keep, Jan 1 2027)
  if new.key = 'events' and tg_op = 'UPDATE' then new.data := public.events_keep(old.data, new.data, r, coalesce(nullif(public.my_name(), ''), lower(auth.jwt() ->> 'email')), public.my_names(false)); end if;
  -- how-tos, the asks with their answers, and who learned what (know_keep, Jan 1 2027)
  if new.key = 'knowhow' then
    if jsonb_typeof(new.data) is distinct from 'object' then new.data := '{}'::jsonb; end if;
    me := coalesce(nullif(public.my_name(), ''), lower(auth.jwt() ->> 'email')); mine := public.my_people(); names := public.my_names(false);
    em := lower(trim(me));
    new.data := (case when r < 3 then was else new.data end) || jsonb_build_object(
      'asks', public.know_keep(was -> 'asks', new.data -> 'asks', r, me, names,
        array(select t.n from public.team_rows() t where mine <> '{}' and t.n <> em and not t.n in (select y.n from public.team_rows() y where y.id = any(mine))),
        array(select t.n from public.team_rows() t where coalesce(t.p ->> 'tier', 'staff') not in ('manager','owner')
          and not t.n in (select y.n from public.team_rows() y where y.p ->> 'tier' in ('manager','owner')))),
      'learn', public.learn_keep(was -> 'learn', new.data -> 'learn', r,
        array(select t.n from public.team_rows() t where mine <> '{}' and t.n <> em and not t.n in (select y.n from public.team_rows() y where y.id = any(mine)))));
  end if;
  if new.key = 'social' and r < 3 then
    if jsonb_typeof(new.data) is distinct from 'object' then new.data := '{}'::jsonb; end if;
    new.data := public.social_keep(was, new.data, array[lower(coalesce(auth.jwt() ->> 'email', ''))] || public.my_names(false));
  end if;
  return new;
end $$;
drop trigger if exists app_docs_guard on public.app_docs;
create trigger app_docs_guard before insert or update on public.app_docs for each row execute function public.app_docs_guard();
drop function if exists public.punch_check(jsonb, jsonb, jsonb); drop function if exists public.own_time_keep(jsonb, jsonb, jsonb, text[], text[], text); drop function if exists public.asks_keep(jsonb, jsonb, int);

-- 4. Daily AI limits for note-polish and doc-import -------------------------------------------------------------------
create table if not exists public.ai_usage (
  email text not null,
  day   date not null,
  kind  text not null check (length(kind) <= 30),
  n     int  not null default 0,
  primary key (email, day, kind)
);
alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from anon, authenticated;

-- Counts one use for the signed-in person (store's local day). Owner gets double. Returns {ok, used, limit}.
create or replace function public.ai_take(p_kind text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me text := lower(coalesce(auth.jwt() ->> 'email', '')); d date := (now() at time zone 'America/Chicago')::date;
        lim int; used int;
begin
  if not public.is_desk_member() then raise exception 'not-member'; end if;
  lim := case p_kind when 'note-polish' then 60 when 'doc-import' then 40 when 'order-listen' then 100 when 'hear' then 1500 when 'shelf' then 250 else 20 end; -- shelf: one photo per shelf, a whole store is a few hundred. hear: one per pause in the talk
  if public.my_role() = 'owner' then lim := lim * 2; end if;
  -- counted first and only while under the limit, so calls sent at the same moment can't slip past it
  insert into public.ai_usage as u (email, day, kind, n) values (me, d, left(p_kind, 30), 1)
  on conflict (email, day, kind) do update set n = u.n + 1 where u.n < lim returning n into used;
  if used is null then return jsonb_build_object('ok', false, 'limit', lim, 'used', lim); end if;
  delete from public.ai_usage where day < d - 90;
  return jsonb_build_object('ok', true, 'limit', lim, 'used', used);
end $$;
revoke all on function public.ai_take(text) from public, anon;
grant execute on function public.ai_take(text) to authenticated;

-- 5. What is live (owner only) ----------------------------------------------------------------------------------------
create or replace function public.security_status() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare out jsonb;
begin
  if public.listed_role() is distinct from 'owner' then raise exception 'owner-only'; end if;
  select jsonb_build_object(
    'require_mfa',   (select require_mfa from public.security_settings where id = 1),
    'history',       to_regclass('public.app_docs_history') is not null,
    'pins_server',   to_regclass('public.desk_pins') is not null,
    'guard',         exists (select 1 from pg_trigger where tgname = 'app_docs_guard' and not tgisinternal),
    'private_hr',    public.private_doc('hr') and public.private_doc('handmoney'),
    'payroll_owner', coalesce(to_regprocedure('public.owner_doc(text)') is not null, false),
    'ask_limit',     to_regprocedure('public.ask_take()') is not null,
    'ai_limit',      true,
    'staff_private', exists (select 1 from pg_proc where proname = 'read_docs'),
    'members',       (select jsonb_object_agg(role, n) from (select role, count(*) n from public.desk_members group by role) x),
    -- tables anyone on the web could reach if Row Level Security were off (should be none)
    'no_rls',        (select coalesce(jsonb_agg(c.relname), '[]'::jsonb) from pg_class c join pg_namespace s on s.oid = c.relnamespace
                       where s.nspname = 'public' and c.relkind in ('r','p') and not c.relrowsecurity)
  ) into out;
  return out;
end $$;
revoke all on function public.security_status() from public, anon;
grant execute on function public.security_status() to authenticated;

-- 6. Staff logins don't see private numbers (Dec 4 2026) ---------------------------------------------------------------
-- Before this, a Front desk login could read every clock punch, every item cost and every expense.
-- custmem   : customer memory (Dec 4 2026, app/custmem.js): notes, likes, notify-me and not-paid lists, manager and owner only.
--   exp        : expenses are store manager and owner only (like pay and the safe). So is the cash forecast (cashflow).
--   inv, receiving : a Front desk login reads them without "cost" (what the store pays). Its saves keep the costs.
--   usedin, oneoff, intake : the same for used books, one-off items and old and rare books (Dec 9, Dec 17): no "cost" for Front desk; saves keep it.
--   shifts     : a Front desk login sees its own clock punches and who is clocked in right now, not other people's
--                finished hours. Its saves keep everyone else's punches.
-- Below store manager (front desk and shift leads, Dec 24 2026):
--   voice      : the old Team voice posts and check-ins (new ones have their own table): only the ones they wrote.
--   staysafe   : incident reports sent to the manager: only the ones they sent.
--   till       : other people's finished drawer counts are gone. The last one, and today's, stay without the money details,
--                because the next count-in needs what was left in the drawer.
--   intake     : not the owner's private notes on a book.
--   usedin     : the books whole for a shift lead, but not who sold them to us or what that visit cost (Jan 1 2027).
--   gift       : gift cards and store credit by number, with what is left; no names (Jan 1 2027).
-- "They wrote" goes by name, so the login must be linked to a person on Team, and a name two people share hides it.
-- Apart from that, shift leads, managers and the owner see everything as before. The app reads through read_docs(), which does the
-- hiding; Front desk logins can't read those three areas straight from the table any more.
create or replace function public.private_doc(k text) returns boolean language sql immutable as $$
  select k in ('pay','trips','writeoffs','costs','safe','staffnotes','hr','decisions','payroll','opps','handmoney','exp','cashflow','custmem','compare','checkup','stays','household','bizplan','building','loanready') $$;
grant execute on function public.private_doc(text) to authenticated;
-- phones that already hold these areas in full should fetch the shorter copy: count them as changed, once
do $$ begin
  if to_regprocedure('public.mask_rank(text)') is null then
    update public.app_docs set version = version + 1 where key in ('voice','staysafe','till','intake');
  end if;
end $$;
-- the lowest level that gets an area whole (null: everyone who may read it does)
-- Owner draws (Jan 1 2027): an expense in "Owner draw or personal" is the owner's own money. Only the owner's login gets those rows
-- of 'exp' (a store manager's login got them and the app only hid them); a manager's save keeps them as they were (app_docs_unmask).
-- Managers' phones that hold them already fetch the shorter copy: count 'exp' as changed, once.
do $$ begin
  if to_regprocedure('public.draws_mask(jsonb)') is null then update public.app_docs set version = version + 1 where key = 'exp'; end if;
end $$;
create or replace function public.draw_row(x jsonb) returns boolean language sql immutable as $$
  select coalesce(jsonb_typeof(x) = 'object' and x ->> 'cat' = 'Owner draw or personal', false) $$;
create or replace function public.draws_mask(d jsonb) returns jsonb language sql immutable as $$
  select case when jsonb_typeof(d) = 'array' then (select coalesce(jsonb_agg(x.value order by x.i), '[]'::jsonb) from jsonb_array_elements(d) with ordinality x(value, i) where not public.draw_row(x.value)) else d end $$;
create or replace function public.mask_rank(k text) returns int language sql immutable as $$
  select case when k in ('exp','hr','staffnotes','handmoney') then 4 when k in ('voice','staysafe','till','intake','gift','usedin','handbook') then 3 when k in ('inv','receiving','shifts','oneoff') then 2 end $$;
grant execute on function public.mask_rank(text) to authenticated;
create or replace function public.masked_doc(k text) returns boolean language sql immutable as $$
  select public.mask_rank(k) is not null $$;
grant execute on function public.masked_doc(text) to authenticated;
-- the fields a level doesn't get, at any depth
create or replace function public.mask_keys(k text, r int) returns text[] language sql immutable as $$
  select case when k in ('inv','receiving','usedin','oneoff','intake') and r < 2 then array['cost','unitCost','margin'] else '{}'::text[] end
      || case when k = 'intake' and r < 3 then array['ownerNotes'] else '{}'::text[] end $$;

-- removes these keys from every object, at any depth
create or replace function public.strip_keys(j jsonb, ks text[]) returns jsonb language sql immutable as $$
  select case jsonb_typeof(j)
    when 'object' then (select coalesce(jsonb_object_agg(e.key, public.strip_keys(e.value, ks)), '{}'::jsonb) from jsonb_each(j) e where not e.key = any(ks))
    when 'array'  then (select coalesce(jsonb_agg(public.strip_keys(e.value, ks) order by e.i), '[]'::jsonb) from jsonb_array_elements(j) with ordinality e(value, i))
    else j end $$;

-- a record's identity inside a list: its id, else its ISBN/SKU/code (inventory items have no id)
create or replace function public.rec_key(j jsonb) returns text language sql immutable as $$
  select case when jsonb_typeof(j) = 'object' then coalesce(j ->> 'id', nullif(j ->> 'isbn', ''), nullif(j ->> 'sku', ''), nullif(j ->> 'code', '')) end $$;

-- puts back the keys a masked save couldn't see: walks n next to o and copies any of ks that o has. Someone who isn't shown a
-- number doesn't change it either (Dec 31); one that was still empty can be filled in.
create or replace function public.restore_keys(o jsonb, n jsonb, ks text[]) returns jsonb language plpgsql stable as $$
declare out jsonb; k text; e record;
begin
  if o is null or n is null or jsonb_typeof(o) <> jsonb_typeof(n) then return n; end if;
  if jsonb_typeof(n) = 'object' then
    if o - ks = n then return o; end if; -- untouched, like nearly every row of a list
    out := '{}'::jsonb;
    for e in select * from jsonb_each(n) loop out := out || jsonb_build_object(e.key, public.restore_keys(o -> e.key, e.value, ks)); end loop;
    foreach k in array ks loop if o ? k and (not n ? k or coalesce(o ->> k, '') <> '') then out := out || jsonb_build_object(k, o -> k); end if; end loop;
    return out;
  elsif jsonb_typeof(n) = 'array' then
    return public.restore_rows(o, n, ks);
  end if;
  return n;
end $$;

-- The same for a list. Which old row is which new one? The one that is the same but for these keys, when an id or ISBN is on
-- two rows, before or after (one of them may have been sold, or a second copy was just added); else the first, second... row with that id or ISBN (or that title, when it has neither); else, for a
-- corrected ISBN, a left-over row with the same title, in the same place first.
-- (Planned without nested loops: a store's whole inventory is one list, and those took 20 seconds on 8,000 items.)
create or replace function public.restore_rows(o jsonb, n jsonb, ks text[]) returns jsonb language sql stable set enable_nestloop = off as $$
  with a as (select x.value v, x.i, coalesce(x.value ->> 't', x.value ->> 'title', x.value ->> 'n', x.value ->> 'name') ttl, coalesce(public.rec_key(x.value), 't:' || coalesce(x.value ->> 't', x.value ->> 'title', x.value ->> 'n', x.value ->> 'name'), 'c:' || (x.value - ks)::text) rk
    from jsonb_array_elements(o) with ordinality x(value, i) where jsonb_typeof(x.value) = 'object'),
  b as (select x.value v, x.i, coalesce(x.value ->> 't', x.value ->> 'title', x.value ->> 'n', x.value ->> 'name') ttl, coalesce(public.rec_key(x.value), 't:' || coalesce(x.value ->> 't', x.value ->> 'title', x.value ->> 'n', x.value ->> 'name'), 'c:' || (x.value - ks)::text) rk
    from jsonb_array_elements(n) with ordinality x(value, i) where jsonb_typeof(x.value) = 'object'),
  many as (select a.rk from a group by 1 having count(*) > 1 union select b.rk from b group by 1 having count(*) > 1),
  a1 as (select v - ks c, min(i) i from a where rk in (select many.rk from many) group by 1 having count(*) = 1),
  b1 as (select v - ks c, min(i) i from b where rk in (select many.rk from many) group by 1 having count(*) = 1),
  m1 as (select a1.i ai, b1.i bi from a1 join b1 using (c)),
  a2 as (select rk, i, row_number() over (partition by rk order by i) rn from a where i not in (select ai from m1)),
  b2 as (select rk, i, row_number() over (partition by rk order by i) rn from b where i not in (select bi from m1)),
  m2 as (select * from m1 union all select a2.i, b2.i from a2 join b2 using (rk, rn)),
  a3 as (select ttl, i from a where coalesce(trim(ttl), '') <> '' and i not in (select ai from m2)),
  b3 as (select ttl, i from b where coalesce(trim(ttl), '') <> '' and i not in (select bi from m2)),
  m3 as (select a3.i ai, b3.i bi from a3 join b3 using (ttl, i)),
  a4 as (select ttl, i, row_number() over (partition by ttl order by i) rn from a3 where i not in (select ai from m3)),
  b4 as (select ttl, i, row_number() over (partition by ttl order by i) rn from b3 where i not in (select bi from m3)),
  m as (select * from m2 union all select * from m3 union all select a4.i, b4.i from a4 join b4 using (ttl, rn))
  select coalesce(jsonb_agg(case when a.v is null then x.value else public.restore_keys(a.v, x.value, ks) end order by x.i), '[]'::jsonb)
    from jsonb_array_elements(n) with ordinality x(value, i) left join m on m.bi = x.i left join a on a.i = m.ai $$;

-- the team ids and names that belong to the signed-in login (linked on Team: pay.people.<id>.email)
create or replace function public.my_people() returns text[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(p.key), '{}') from public.app_docs d, jsonb_each(coalesce(d.data -> 'people', '{}'::jsonb)) p
  where d.key = 'pay' and lower(p.value ->> 'email') = lower(coalesce(auth.jwt() ->> 'email', '')) $$;
revoke all on function public.my_people() from public, anon;

-- every person on the team list, as (location, id, name, level)
create or replace function public.team_rows() returns table(site text, id text, n text, p jsonb) language sql stable security definer set search_path = public as $$
  select e.key, t.value ->> 'id', lower(trim(t.value ->> 'n')), t.value
    from public.app_docs d, jsonb_each(case jsonb_typeof(d.data -> 'team') when 'object' then d.data -> 'team' when 'array' then jsonb_build_object('main', d.data -> 'team') else '{}'::jsonb end) e,
         jsonb_array_elements(case when jsonb_typeof(e.value) = 'array' then e.value else '[]'::jsonb end) t
   where d.key = 'shifts' $$;
revoke all on function public.team_rows() from public, anon, authenticated;

-- The names this login writes under, small letters: its name on the access list and its name on Team. A name that also
-- belongs to someone else is left out. p_linked: nothing at all unless the login is linked to a person on Team (the
-- store tablet's login isn't, and everybody writes from it).
create or replace function public.my_names(p_linked boolean) returns text[] language sql stable security definer set search_path = public as $$
  with me as (select lower(coalesce(auth.jwt() ->> 'email', '')) em, public.my_people() ids), t as (select * from public.team_rows()),
  c as (select lower(trim(public.my_name())) n union select me.em from me where me.em <> '' union select t.n from t, me where t.id = any(me.ids))
  select coalesce(array_agg(c.n), '{}') from c, me
   where coalesce(c.n, '') <> '' and (me.ids <> '{}' or not p_linked)
     and not exists (select 1 from public.desk_members m where m.email <> me.em and lower(trim(coalesce(nullif(m.name, ''), m.email))) = c.n)
     and not exists (select 1 from t where t.n = c.n group by t.site having count(*) > 1)
     and (me.ids = '{}' or not exists (select 1 from t where t.n = c.n and not t.id = any(me.ids)) or exists (select 1 from t where t.n = c.n and t.id = any(me.ids))) $$;
revoke all on function public.my_names(boolean) from public, anon, authenticated;

-- their own team ids, for the rules on a manager's own time and pay: the linked ones, else the person with their name
create or replace function public.my_own_ids() returns text[] language sql stable security definer set search_path = public as $$
  select case when public.my_people() <> '{}' then public.my_people() else
    (select coalesce(array_agg(distinct t.id), '{}') from public.team_rows() t where t.id is not null and t.n = lower(trim(public.my_name()))) end $$;
revoke all on function public.my_own_ids() from public, anon, authenticated;

-- the rows of a list that carry one of these names in "by"
create or replace function public.rows_by(l jsonb, names text[]) returns jsonb language sql immutable as $$
  select coalesce(jsonb_agg(x.value order by i), '[]'::jsonb) from jsonb_array_elements(case when jsonb_typeof(l) = 'array' then l else '[]'::jsonb end) with ordinality x(value, i)
   where lower(trim(x.value ->> 'by')) = any(names) and coalesce(x.value ->> 'anon', 'false') <> 'true' $$;

-- Owner-only parts of shared areas (Jan 2 2027, p30: an owner stepping back). A store manager's login reads these areas
-- without (and its saves keep as they were, app_docs_unmask):
--   hr         : the owner's own HR file; "Owner only" notes on any file (onotes); and, on their own file, the reviews and
--                coaching the owner hasn't marked "shared with them" (shared), the "performance or personal?" checks (fair)
--                and the decisions about them not explained yet (calls without told).
--   staffnotes : employee file notes about themselves or the owner.
--   handmoney  : the owner's "If I can't run the store" plan (access.plan: will, who takes over, lawyer, emergency kit).
--   handbook   : below store manager, the store rules marked "Only managers and the owner see this" (mgr).
-- Phones that hold these areas whole fetch the shorter copy: count them as changed, once.
do $$ begin
  if to_regprocedure('public.hr_mask(jsonb,text[],text[])') is null then
    update public.app_docs set version = version + 1 where key in ('hr','staffnotes','handmoney','handbook');
  end if;
end $$;
-- the team ids of the owner: the owner's level on Team, or linked to an owner's login
create or replace function public.owner_team_ids() returns text[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct z.x), '{}') from (
    select t.id x from public.team_rows() t where t.p ->> 'tier' = 'owner' and t.id is not null
    union select p.key from public.app_docs d, jsonb_each(case when jsonb_typeof(d.data -> 'people') = 'object' then d.data -> 'people' else '{}'::jsonb end) p
     where d.key = 'pay' and exists (select 1 from public.desk_members m where m.role = 'owner' and m.email = lower(trim(p.value ->> 'email')))) z $$;
revoke all on function public.owner_team_ids() from public, anon, authenticated;
-- the names (small letters) of these team ids, every location, names shared with someone else included
create or replace function public.team_names(ids text[]) returns text[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct t.n), '{}') from public.team_rows() t where t.id = any(ids) and coalesce(t.n, '') <> '' $$;
revoke all on function public.team_names(text[]) from public, anon, authenticated;
-- whose file counts as the signed-in manager's own here: their team ids; a login the team list can't place (not linked, no
-- such name) could be any of the managers, so every manager's file is treated as theirs until it is linked on Team
create or replace function public.hr_self_ids() returns text[] language sql stable security definer set search_path = public as $$
  select case when public.my_own_ids() <> '{}' then public.my_own_ids()
    else (select coalesce(array_agg(distinct t.id), '{}') from public.team_rows() t where t.id is not null and t.p ->> 'tier' = 'manager') end $$;
revoke all on function public.hr_self_ids() from public, anon, authenticated;
-- "shared with them" on a review or coaching entry is the owner's tick: a manager's save keeps it as it was
create or replace function public.share_keep(ol jsonb, nl jsonb) returns jsonb language sql immutable as $$
  select case when jsonb_typeof(nl) is distinct from 'array' then nl else (select coalesce(jsonb_agg(case when jsonb_typeof(x.value) <> 'object' then x.value else (x.value - 'shared')
      || coalesce((select jsonb_build_object('shared', y.value -> 'shared') from jsonb_array_elements(public.list_of(ol)) y
           where jsonb_typeof(y.value) = 'object' and y.value ? 'shared' and (y.value = x.value or y.value ->> 'id' = x.value ->> 'id') limit 1), '{}'::jsonb) end order by x.i), '[]'::jsonb)
    from jsonb_array_elements(nl) with ordinality x(value, i)) end $$;
-- the rows of a list the owner marked shared
create or replace function public.shared_rows(l jsonb) returns jsonb language sql immutable as $$
  select case when jsonb_typeof(l) <> 'array' then l else (select coalesce(jsonb_agg(x.value order by x.i), '[]'::jsonb)
    from jsonb_array_elements(l) with ordinality x(value, i) where jsonb_typeof(x.value) = 'object' and x.value ->> 'shared' = 'true') end $$;
-- a list after a save by someone shown only part of it (seen): what they sent, less anything with the id of a row they
-- weren't shown, then the rows they weren't shown, as they were
create or replace function public.hidden_keep(o jsonb, seen jsonb, n jsonb) returns jsonb language sql immutable as $$
  with hid as (select x.value v, x.i from jsonb_array_elements(public.list_of(o)) with ordinality x(value, i)
               where not exists (select 1 from jsonb_array_elements(public.list_of(seen)) z where z.value = x.value))
  select case when not exists (select 1 from hid) then n else
    (select coalesce(jsonb_agg(y.value order by y.i), '[]'::jsonb) from jsonb_array_elements(public.list_of(n)) with ordinality y(value, i)
      where not exists (select 1 from hid where hid.v = y.value or (hid.v ->> 'id' is not null and hid.v ->> 'id' = y.value ->> 'id')))
    || (select jsonb_agg(hid.v order by hid.i) from hid) end $$;
create or replace function public.hr_mask(d jsonb, mine text[], boss text[]) returns jsonb language sql immutable as $$
  select case when jsonb_typeof(d) <> 'object' then d else d
    || case when jsonb_typeof(d -> 'people') = 'object' then jsonb_build_object('people', (select coalesce(jsonb_object_agg(p.key,
         case when jsonb_typeof(p.value) <> 'object' then p.value
              when p.key = any(mine) then (p.value - array['onotes','fair'])
                || case when p.value ? 'reviews' then jsonb_build_object('reviews', public.shared_rows(p.value -> 'reviews')) else '{}'::jsonb end
                || case when p.value ? 'actions' then jsonb_build_object('actions', public.shared_rows(p.value -> 'actions')) else '{}'::jsonb end
              else p.value - 'onotes' end), '{}'::jsonb) from jsonb_each(d -> 'people') p where not p.key = any(boss))) else '{}'::jsonb end
    || case when jsonb_typeof(d -> 'calls') = 'array' then jsonb_build_object('calls', (select coalesce(jsonb_agg(c.value order by c.i), '[]'::jsonb)
         from jsonb_array_elements(d -> 'calls') with ordinality c(value, i) where not (coalesce(c.value ->> 'pid', '') = any(mine || boss) and coalesce(c.value ->> 'told', '') = ''))) else '{}'::jsonb end end $$;
-- hr after a manager's save: the owner's file and "Owner only" notes as they were; on their own file, every review, coaching entry and check as it was
create or replace function public.hr_keep(o jsonb, n jsonb, mine text[], boss text[]) returns jsonb language plpgsql immutable as $$
declare op jsonb := case when jsonb_typeof(o -> 'people') = 'object' then o -> 'people' else '{}'::jsonb end; np jsonb; f jsonb; k text; seen jsonb := public.hr_mask(o, mine, boss);
begin
  if jsonb_typeof(n) is distinct from 'object' then n := '{}'::jsonb; end if;
  np := case when jsonb_typeof(n -> 'people') = 'object' then n -> 'people' else '{}'::jsonb end;
  for k in select jsonb_object_keys(np) union select jsonb_object_keys(op) loop
    if k = any(boss) then
      np := (np - k) || coalesce((select jsonb_build_object(k, op -> k) where op ? k), '{}'::jsonb); continue;
    end if;
    if jsonb_typeof(op -> k) <> 'object' then
      if jsonb_typeof(np -> k) = 'object' then np := np || jsonb_build_object(k, ((np -> k) - 'onotes' - case when k = any(mine) then array['fair','reviews','actions'] else '{}'::text[] end)
        || case when k = any(mine) then '{}'::jsonb else (select coalesce(jsonb_object_agg(z, public.share_keep(null, np -> k -> z)), '{}'::jsonb) from unnest(array['reviews','actions']) z where np -> k ? z) end); end if;
      continue;
    end if;
    f := case when jsonb_typeof(np -> k) = 'object' then np -> k else '{}'::jsonb end;
    f := (f - 'onotes') || coalesce((select jsonb_build_object('onotes', op -> k -> 'onotes') where op -> k ? 'onotes'), '{}'::jsonb);
    if k = any(mine) then
      -- what is written about them is written by others: reviews, coaching and checks stay as they were, shared ones too
      f := (f - array['fair','reviews','actions']) || (select coalesce(jsonb_object_agg(z, op -> k -> z), '{}'::jsonb) from unnest(array['fair','reviews','actions']) z where op -> k ? z);
    else
      f := f || (select coalesce(jsonb_object_agg(z, public.share_keep(op -> k -> z, f -> z)), '{}'::jsonb) from unnest(array['reviews','actions']) z where f ? z);
    end if;
    if np ? k or f <> '{}'::jsonb then np := np || jsonb_build_object(k, f); end if;
  end loop;
  n := n || jsonb_build_object('people', np);
  if o ? 'calls' then n := n || jsonb_build_object('calls', public.hidden_keep(o -> 'calls', seen -> 'calls', n -> 'calls')); end if;
  return n;
end $$;
create or replace function public.notes_mask(l jsonb, names text[]) returns jsonb language sql immutable as $$
  select case when jsonb_typeof(l) <> 'array' then l else (select coalesce(jsonb_agg(x.value order by x.i), '[]'::jsonb)
    from jsonb_array_elements(l) with ordinality x(value, i) where not coalesce(lower(trim(x.value ->> 'about')) = any(names), false)) end $$;
-- handmoney without any location's access.plan; handbook without the rules marked for managers
create or replace function public.plan_mask(d jsonb) returns jsonb language sql immutable as $$
  select case when jsonb_typeof(d) <> 'object' then d else (select coalesce(jsonb_object_agg(s.key, case when jsonb_typeof(s.value -> 'access') = 'object' and s.value -> 'access' ? 'plan'
    then jsonb_set(s.value, '{access}', (s.value -> 'access') - 'plan') else s.value end), '{}'::jsonb) from jsonb_each(d) s) end $$;
create or replace function public.rules_mask(d jsonb) returns jsonb language sql immutable as $$
  select case when jsonb_typeof(d) <> 'object' then d else (select coalesce(jsonb_object_agg(s.key, case when jsonb_typeof(s.value -> 'rules') = 'array'
    then s.value || jsonb_build_object('rules', (select coalesce(jsonb_agg(r.value order by r.i), '[]'::jsonb) from jsonb_array_elements(s.value -> 'rules') with ordinality r(value, i)
      where coalesce(r.value ->> 'mgr', '') <> 'true')) else s.value end), '{}'::jsonb) from jsonb_each(d) s) end $$;
-- the owner's plan after a manager's save: as it was, at every location (one they sent is dropped)
create or replace function public.plan_keep(o jsonb, n jsonb) returns jsonb language plpgsql immutable as $$
declare s record;
begin
  if jsonb_typeof(n) is distinct from 'object' then n := '{}'::jsonb; end if;
  n := public.plan_mask(n);
  for s in select * from jsonb_each(case when jsonb_typeof(o) = 'object' then o else '{}'::jsonb end) where jsonb_typeof(value -> 'access') = 'object' and value -> 'access' ? 'plan' loop
    n := n || jsonb_build_object(s.key, (case when jsonb_typeof(n -> s.key) = 'object' then n -> s.key else '{}'::jsonb end)
      || jsonb_build_object('access', (case when jsonb_typeof(n -> s.key -> 'access') = 'object' then n -> s.key -> 'access' else '{}'::jsonb end) || jsonb_build_object('plan', s.value -> 'access' -> 'plan')));
  end loop;
  return n;
end $$;
-- the rules marked for managers after a save below store manager: as they were
create or replace function public.rules_keep(o jsonb, n jsonb) returns jsonb language plpgsql immutable as $$
declare s record; seen jsonb := public.rules_mask(o);
begin
  if jsonb_typeof(n) is distinct from 'object' then n := '{}'::jsonb; end if;
  for s in select * from jsonb_each(case when jsonb_typeof(o) = 'object' then o else '{}'::jsonb end) where jsonb_typeof(value -> 'rules') = 'array' and (value -> 'rules') <> (seen -> key -> 'rules') loop
    n := n || jsonb_build_object(s.key, (case when jsonb_typeof(n -> s.key) = 'object' then n -> s.key else '{}'::jsonb end)
      || jsonb_build_object('rules', public.hidden_keep(s.value -> 'rules', seen -> s.key -> 'rules', n -> s.key -> 'rules')));
  end loop;
  return n;
end $$;

-- Finished drawer counts as someone below manager gets them: their own whole (by name, or counted out on this login within
-- 18 hours, so the store tablet can still show the result), today's and the very last one without the money details.
create or replace function public.till_mask(l jsonb, names text[], me text) returns jsonb language sql stable as $$
  with x as (select e.value v, e.i, coalesce(e.value ->> 'closeAt', '') <> '' shut, coalesce(public.ts_of(e.value ->> 'closeAt') > now() - interval '18 hours', false) fresh
             from jsonb_array_elements(case when jsonb_typeof(l) = 'array' then l else '[]'::jsonb end) with ordinality e(value, i)),
  y as (select x.*, x.i = (select max(z.i) from x z where z.shut) newest,
               lower(trim(v ->> 'who')) = any(names) or lower(trim(v ->> 'closedBy')) = any(names) or (fresh and v ->> 'lg' = me) own from x)
  select coalesce(jsonb_agg(case when not shut or own then v else
      (select jsonb_object_agg(f.key, f.value) from jsonb_each(v) f where f.key in ('id','site','who','closedBy','inAt','closeAt','left','late','closingIn')) end order by i), '[]'::jsonb)
    from y where not shut or own or fresh or newest $$;

-- what a login below manager may see of an area
create or replace function public.mask_doc(k text, d jsonb) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare ids text[]; names text[]; out jsonb; s record; r int := public.role_rank(public.my_role()); me text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if r >= coalesce(public.mask_rank(k), 0) or d is null then return d; end if;
  if public.mask_keys(k, r) <> '{}' then return public.strip_keys(d, public.mask_keys(k, r)); end if;
  if k = 'exp' then return public.draws_mask(d); end if;
  if k = 'hr' then return public.hr_mask(d, public.hr_self_ids(), public.owner_team_ids()); end if;
  if k = 'staffnotes' then return public.notes_mask(d, array_remove(public.team_names(public.hr_self_ids() || public.owner_team_ids()) || lower(trim(coalesce(public.my_name(), ''))), '')); end if;
  if k = 'handmoney' then return public.plan_mask(d); end if;
  if k = 'handbook' then return public.rules_mask(d); end if;
  if jsonb_typeof(d) <> 'object' then return d; end if;
  if k = 'gift' then return public.gift_mask(d); end if;
  if k = 'usedin' then return public.visit_mask(d); end if;
  if k = 'voice' then
    names := public.my_names(true); out := d;
    if d ? 'staff' then out := out || jsonb_build_object('staff', public.rows_by(d -> 'staff', names)); end if;
    if d ? 'checkins' then out := out || jsonb_build_object('checkins', public.rows_by(d -> 'checkins', names)); end if;
    return out;
  end if;
  if k = 'staysafe' then
    names := public.my_names(true); out := d;
    for s in select * from jsonb_each(d) where jsonb_typeof(value) = 'object' loop
      if s.value ? 'reports' then out := jsonb_set(out, array[s.key, 'reports'], public.rows_by(s.value -> 'reports', names)); end if;
    end loop;
    return out;
  end if;
  if k = 'till' then
    names := public.my_names(false); out := d;
    for s in select * from jsonb_each(case when jsonb_typeof(d -> 'sites') = 'object' then d -> 'sites' else '{}'::jsonb end) where jsonb_typeof(value) = 'object' loop
      if s.value ? 'sessions' then out := jsonb_set(out, array['sites', s.key, 'sessions'], public.till_mask(s.value -> 'sessions', names, me)); end if;
    end loop;
    return out;
  end if;
  -- shifts: keep my own punches and anyone still clocked in; drop other people's finished punches, and the asks waiting for
  -- an OK except about my own time, or just sent from this login (so the device can say its late clock time waits)
  if k <> 'shifts' then return d; end if;
  d := d - 'offGone'; -- who turned down whose time is for managers
  ids := public.my_people();
  if d ? 'pendOK' then
    me := public.my_name(); out := '{}'::jsonb;
    for s in select * from jsonb_each(case when jsonb_typeof(d -> 'pendOK') = 'object' then d -> 'pendOK' else '{}'::jsonb end) loop
      out := out || jsonb_build_object(s.key, (select coalesce(jsonb_agg(x.value order by x.i), '[]'::jsonb) from jsonb_array_elements(case when jsonb_typeof(s.value) = 'array' then s.value else '[]'::jsonb end) with ordinality x(value, i)
        where x.value ->> 'pid' = any(ids) or (x.value ->> 'late' = 'true' and x.value ->> 'done' is null and x.value ->> 'by' = me)));
    end loop;
    d := d || jsonb_build_object('pendOK', out);
  end if;
  -- the team list is kept per location ({"main":[...]}); older copies had one flat list (Dec 8 fix: reading the
  -- per-location list as a flat one made every Front desk read fail, so staff devices could not sync at all)
  select coalesce(array_agg(t ->> 'n'), '{}') into names from (
      select t from jsonb_each(case when jsonb_typeof(d -> 'team') = 'object' then d -> 'team' else '{}'::jsonb end) e,
                    jsonb_array_elements(case when jsonb_typeof(e.value) = 'array' then e.value else '[]'::jsonb end) t
      union all
      select t from jsonb_array_elements(case when jsonb_typeof(d -> 'team') = 'array' then d -> 'team' else '[]'::jsonb end) t) z
    where t ->> 'id' = any(ids);
  out := '{}'::jsonb;
  for s in select * from jsonb_each(case when jsonb_typeof(d -> 'punches') = 'object' then d -> 'punches' else '{}'::jsonb end) loop
    out := out || jsonb_build_object(s.key, public.punch_mask(s.value, ids, names));
  end loop;
  return case when d ? 'punches' then jsonb_set(d, '{punches}', out) else d end;
end $$;
revoke all on function public.mask_doc(text, jsonb) from public, anon;

create or replace function public.punch_mask(l jsonb, ids text[], names text[]) returns jsonb language sql immutable as $$
  select coalesce(jsonb_agg(p order by i), '[]'::jsonb) from jsonb_array_elements(case when jsonb_typeof(l) = 'array' then l else '[]'::jsonb end) with ordinality x(p, i)
   where p ->> 'out' is null or p ->> 'pid' = any(ids) or (p ->> 'pid' is null and p ->> 'who' = any(names)) $$;

-- the app's read: the areas this login may see, with Front desk masking applied
create or replace function public.read_docs(p_keys text[]) returns table(key text, data jsonb, version bigint)
language sql stable security definer set search_path = public as $$
  select d.key, public.mask_doc(d.key, d.data), d.version from public.app_docs d
  where public.is_desk_member() and d.key = any(p_keys)
    and (not public.private_doc(d.key) or public.role_rank(public.my_role()) >= 3)
    and (not public.owner_doc(d.key) or public.my_role() = 'owner') $$;
revoke all on function public.read_docs(text[]) from public, anon;
grant execute on function public.read_docs(text[]) to authenticated;

-- The same reading, for the check every 30 seconds: p_have is {area: the version this device has, or null}. An area whose
-- version is the same comes back without its contents, so an unchanged store costs a few hundred bytes, not every record.
create or replace function public.read_new_docs(p_have jsonb) returns table(key text, data jsonb, version bigint)
language sql stable security definer set search_path = public as $$
  select d.key, case when d.version::text is distinct from p_have ->> d.key then public.mask_doc(d.key, d.data) end, d.version from public.app_docs d
  where public.is_desk_member() and p_have ? d.key
    and (not public.private_doc(d.key) or public.role_rank(public.my_role()) >= 3)
    and (not public.owner_doc(d.key) or public.my_role() = 'owner') $$;
revoke all on function public.read_new_docs(jsonb) from public, anon;
grant execute on function public.read_new_docs(jsonb) to authenticated;

-- save_doc, also saying when the shared copy is not what was sent (the guard kept an older value): {v, kept, data}. v is what
-- save_doc returns; data is the area as this login may read it, so the device shows the truth at once. Older apps use save_doc.
create or replace function public.save_doc_kept(p_key text, p_data jsonb, p_base bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare nv bigint := public.save_doc(p_key, p_data, p_base); d jsonb;
begin
  if nv <= 0 then return jsonb_build_object('v', nv); end if;
  select public.mask_doc(a.key, a.data) into d from public.app_docs a where a.key = p_key;
  return jsonb_build_object('v', nv) || case when d is distinct from p_data then jsonb_build_object('kept', true, 'data', d) else '{}'::jsonb end;
end $$;
revoke all on function public.save_doc_kept(text, jsonb, bigint) from public, anon;
grant execute on function public.save_doc_kept(text, jsonb, bigint) to authenticated;

drop policy if exists "members read app data" on public.app_docs;
create policy "members read app data" on public.app_docs for select to authenticated
  using (public.is_desk_member()
         and (not public.private_doc(key) or public.role_rank(public.my_role()) >= 3)
         and (not public.owner_doc(key) or public.my_role() = 'owner')
         and (not public.masked_doc(key) or public.role_rank(public.my_role()) >= public.mask_rank(key)));

-- Puts a list back together after a save by someone who saw only part of it (o: the old list, seen: what they were shown,
-- n: what they sent). Every old row stays: seen whole, their version counts; not seen, the old one; seen in part (a drawer
-- count), the old one plus any late cash sale they added. New rows go at the end.
create or replace function public.keep_rows(o jsonb, seen jsonb, n jsonb) returns jsonb language sql immutable as $$
  with a as (select e.value v, e.i, coalesce('i:' || (e.value ->> 'id'), 'j:' || e.value::text) k from jsonb_array_elements(case when jsonb_typeof(o) = 'array' then o else '[]'::jsonb end) with ordinality e(value, i)),
  b as (select distinct on (k) * from (select e.value v, e.i, coalesce('i:' || (e.value ->> 'id'), 'j:' || e.value::text) k from jsonb_array_elements(case when jsonb_typeof(n) = 'array' then n else '[]'::jsonb end) with ordinality e(value, i)) z order by k, i),
  c as (select distinct on (k) * from (select e.value v, e.i, coalesce('i:' || (e.value ->> 'id'), 'j:' || e.value::text) k from jsonb_array_elements(seen) with ordinality e(value, i)) z order by k, i),
  x as (
    select a.i ord, case when b.v is null or c.v is null then a.v when c.v = a.v then b.v
        when jsonb_typeof(b.v -> 'late') = 'array' then a.v || jsonb_build_object('late', coalesce(a.v -> 'late', '[]'::jsonb)
          || (select coalesce(jsonb_agg(l.value order by l.i), '[]'::jsonb) from jsonb_array_elements(b.v -> 'late') with ordinality l(value, i) where not coalesce(a.v -> 'late', '[]'::jsonb) @> jsonb_build_array(l.value)))
        else a.v end v
      from a left join b using (k) left join c using (k)
    union all
    select 1000000 + b.i, b.v from b where not exists (select 1 from a where a.k = b.k))
  select coalesce(jsonb_agg(v order by ord), '[]'::jsonb) from x $$;

-- a save of a masked area keeps what the person couldn't see (runs before app_docs_guard: triggers go by name)
create or replace function public.app_docs_unmask() returns trigger language plpgsql security definer set search_path = public as $$
declare s record; keep jsonb; seen jsonb; here jsonb; ids text[]; names text[]; r int := public.role_rank(public.my_role()); me text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if r < 1 or r >= coalesce(public.mask_rank(new.key), 0) or old.data is null then return new; end if;
  if public.mask_keys(new.key, r) <> '{}' then new.data := public.restore_keys(old.data, new.data, public.mask_keys(new.key, r)); return new; end if;
  -- the owner's draws a manager wasn't shown stay as they were; a row sent with the id of one of them doesn't replace it
  if new.key = 'exp' then
    if jsonb_typeof(old.data) = 'array' then
      -- Money this week reads an expense with no name on it as the owner's own: one that comes from a manager gets their name,
      -- and a name already there isn't taken off.
      select coalesce(jsonb_object_agg(y.value ->> 'id', coalesce(y.value ->> 'by', '')), '{}'::jsonb) into seen from jsonb_array_elements(old.data) y where jsonb_typeof(y.value) = 'object' and y.value ->> 'id' is not null;
      new.data := (select coalesce(jsonb_agg(case when jsonb_typeof(x.value) = 'object' and coalesce(x.value ->> 'by', '') = '' and coalesce(seen ->> (x.value ->> 'id'), '-') <> ''
              then x.value || jsonb_build_object('by', coalesce(seen ->> (x.value ->> 'id'), nullif(public.my_name(), ''), me)) else x.value end order by x.i), '[]'::jsonb)
          from jsonb_array_elements(public.list_of(new.data)) with ordinality x(value, i)
          where not exists (select 1 from jsonb_array_elements(old.data) y where public.draw_row(y.value) and y.value ->> 'id' = x.value ->> 'id')
            and not exists (select 1 from jsonb_array_elements(old.data) y where public.draw_row(y.value) and y.value = x.value))
        || (select coalesce(jsonb_agg(y.value order by y.i), '[]'::jsonb) from jsonb_array_elements(old.data) with ordinality y(value, i) where public.draw_row(y.value));
    end if;
    return new;
  end if;
  -- the owner-only parts (Jan 2 2027): as they were
  if new.key = 'hr' then new.data := public.hr_keep(old.data, new.data, public.hr_self_ids(), public.owner_team_ids()); return new; end if;
  if new.key = 'staffnotes' then
    new.data := public.hidden_keep(old.data, public.mask_doc('staffnotes', old.data), new.data); return new;
  end if;
  if new.key = 'handmoney' then new.data := public.plan_keep(old.data, new.data); return new; end if;
  if new.key = 'handbook' then new.data := public.rules_keep(old.data, new.data); return new; end if;
  if jsonb_typeof(old.data) <> 'object' then return new; end if;
  if jsonb_typeof(new.data) is distinct from 'object' then new.data := '{}'::jsonb; end if;
  -- the asks they couldn't see (before the size check in app_docs_guard, which would take them for a wipe)
  if new.key = 'shifts' and old.data ? 'pendOK' then new.data := new.data || jsonb_build_object('pendOK', old.data -> 'pendOK'); end if;
  if new.key in ('voice','staysafe','till') then seen := public.mask_doc(new.key, old.data); end if;
  if new.key = 'voice' then
    foreach me in array array['staff','checkins'] loop
      if old.data ? me then new.data := new.data || jsonb_build_object(me, public.keep_rows(old.data -> me, seen -> me, new.data -> me)); end if;
    end loop;
  elsif new.key = 'staysafe' then
    for s in select * from jsonb_each(old.data) where jsonb_typeof(value) = 'object' and jsonb_typeof(value -> 'reports') = 'array' loop
      -- A report carries a mark of the login that sent it (lg, scrambled, so it doesn't name anyone). That login may add to it even
      -- when it can't read it back (the store tablet), and what it said before stays with it (was).
      keep := public.keep_rows(s.value -> 'reports', (seen -> s.key -> 'reports') || (select coalesce(jsonb_agg(x.value), '[]'::jsonb) from jsonb_array_elements(s.value -> 'reports') x where x.value ->> 'lg' = md5(me || ':' || (x.value ->> 'id'))), new.data -> s.key -> 'reports');
      select coalesce(jsonb_agg(case when jsonb_typeof(x.value) <> 'object' then x.value when p.v is null then (x.value - array['lg','was']) || case when x.value ->> 'id' is null then '{}'::jsonb else jsonb_build_object('lg', md5(me || ':' || (x.value ->> 'id'))) end
          else (x.value - array['lg','was']) || (select coalesce(jsonb_object_agg(f.key, f.value), '{}'::jsonb) from jsonb_each(p.v) f where f.key in ('lg','was'))
            || case when x.value ->> 'what' is distinct from p.v ->> 'what' then jsonb_build_object('was', (case when jsonb_typeof(p.v -> 'was') = 'array' then p.v -> 'was' else '[]'::jsonb end) || jsonb_build_array(jsonb_build_object('what', p.v -> 'what', 'until', public.clock_text(now())))) else '{}'::jsonb end end order by x.i), '[]'::jsonb)
        into keep from jsonb_array_elements(keep) with ordinality x(value, i)
        left join (select distinct on (value ->> 'id') value ->> 'id' id, value v from jsonb_array_elements(s.value -> 'reports')) p on p.id = x.value ->> 'id';
      new.data := new.data || jsonb_build_object(s.key, (case when jsonb_typeof(new.data -> s.key) = 'object' then new.data -> s.key else s.value end) || jsonb_build_object('reports', keep));
    end loop;
  elsif new.key = 'till' then
    if jsonb_typeof(new.data -> 'sites') is distinct from 'object' then new.data := new.data || '{"sites":{}}'::jsonb; end if;
    for s in select * from jsonb_each(case when jsonb_typeof(old.data -> 'sites') = 'object' then old.data -> 'sites' else '{}'::jsonb end) where jsonb_typeof(value) = 'object' and jsonb_typeof(value -> 'sessions') = 'array' loop
      keep := public.keep_rows(s.value -> 'sessions', seen -> 'sites' -> s.key -> 'sessions', new.data -> 'sites' -> s.key -> 'sessions');
      new.data := jsonb_set(new.data, array['sites', s.key], (case when jsonb_typeof(new.data -> 'sites' -> s.key) = 'object' then new.data -> 'sites' -> s.key else s.value end) || jsonb_build_object('sessions', keep));
    end loop;
    -- a count finished in this save carries the login it was finished on (lg), so the store tablet can still show its result
    for s in select * from jsonb_each(new.data -> 'sites') where jsonb_typeof(value -> 'sessions') = 'array' loop
      select coalesce(jsonb_agg(case when jsonb_typeof(x.value) <> 'object' then x.value
          else (x.value - 'lg') || case when p.v ->> 'closeAt' is not null then coalesce((select jsonb_build_object('lg', p.v -> 'lg') where p.v ? 'lg'), '{}'::jsonb)
                                        when x.value ->> 'closeAt' is not null then jsonb_build_object('lg', me) else '{}'::jsonb end end order by x.i), '[]'::jsonb)
        into keep from jsonb_array_elements(s.value -> 'sessions') with ordinality x(value, i)
        left join (select distinct on (value ->> 'id') value ->> 'id' id, value v from jsonb_array_elements(case when jsonb_typeof(old.data -> 'sites' -> s.key -> 'sessions') = 'array' then old.data -> 'sites' -> s.key -> 'sessions' else '[]'::jsonb end)) p on p.id = x.value ->> 'id';
      new.data := jsonb_set(new.data, array['sites', s.key, 'sessions'], keep);
    end loop;
  elsif new.key = 'shifts' and jsonb_typeof(old.data -> 'punches') = 'object' then
    keep := case when jsonb_typeof(new.data -> 'punches') = 'object' then new.data -> 'punches' else '{}'::jsonb end;
    seen := public.mask_doc('shifts', old.data) -> 'punches';
    for s in select * from jsonb_each(old.data -> 'punches') where jsonb_typeof(value) = 'array' loop
      -- other people's finished punches, and any other that isn't in the save at all
      here := case when jsonb_typeof(keep -> s.key) = 'array' then keep -> s.key else '[]'::jsonb end;
      keep := jsonb_set(keep, array[s.key], here
        || coalesce((select jsonb_agg(p order by i) from jsonb_array_elements(s.value) with ordinality z(p, i)
                     where p not in (select value from jsonb_array_elements(here))
                       and not (coalesce(p ->> 'id', '') in (select coalesce(value ->> 'id', '#') from jsonb_array_elements(here))
                                and p in (select value from jsonb_array_elements(coalesce(seen -> s.key, '[]'::jsonb))))
                       -- an open one with no id (old records), clocked out in this save
                       and not (coalesce(p ->> 'id', '') = '' and p ->> 'out' is null and exists (select 1 from jsonb_array_elements(here) h
                                where coalesce(h.value ->> 'id', '') = '' and h.value - array['out','outVia','outBy','breaks'] = p - array['out','outVia','outBy','breaks']))), '[]'::jsonb));
    end loop;
    new.data := jsonb_set(new.data, '{punches}', keep);
  end if;
  return new;
end $$;
drop trigger if exists app_docs_a_unmask on public.app_docs;
create trigger app_docs_a_unmask before update on public.app_docs for each row execute function public.app_docs_unmask();


select require_mfa as two_step_required, exists (select 1 from pg_trigger where tgname = 'app_docs_guard') as save_guard_on
  from public.security_settings;

-- my_pay() (Dec 28; moved here from private-areas.sql so it goes live with the one paste): the signed-in person's own
-- rate today and their rate history up to today. A raise that starts later is left out until its day.
create or replace function public.my_pay() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', p.key,
      'rate', coalesce((select e -> 'rate' from jsonb_array_elements(case when jsonb_typeof(p.value -> 'hist') = 'array' then p.value -> 'hist' else '[]'::jsonb end) e
                         where coalesce(e ->> 'from', '') <= to_char(current_date, 'YYYY-MM-DD') order by coalesce(e ->> 'from', '') desc limit 1), p.value -> 'rate'),
      'hist', (select jsonb_agg(e order by coalesce(e ->> 'from', '')) from jsonb_array_elements(case when jsonb_typeof(p.value -> 'hist') = 'array' then p.value -> 'hist' else '[]'::jsonb end) e
                where coalesce(e ->> 'from', '') <= to_char(current_date, 'YYYY-MM-DD')))
  from public.app_docs d, jsonb_each(coalesce(d.data -> 'people', '{}'::jsonb)) p
  where d.key = 'pay' and public.is_desk_member()
    and lower(p.value ->> 'email') = lower(coalesce(auth.jwt() ->> 'email', ''))
  limit 1 $$;
revoke all on function public.my_pay() from public, anon;
grant execute on function public.my_pay() to authenticated;

-- ######################################################################
-- customers.sql
-- ######################################################################
-- Customer memory (app/custmem.js), Dec 4 2026. Run after secure.sql: Supabase > SQL Editor > New query > paste > Run.
-- Running it again is safe.
--
-- 1. Customer memory is private. The app keeps each customer's notes, likes, notify-me list, "not paid yet" list and
--    groups in the shared area 'custmem'. Only a store manager or the owner can read or save it, so staff and shift lead
--    phones never receive it. (secure.sql has the same list; this file makes sure 'custmem' is on it.) The app shares
--    customer memory only after this has run; until then it stays on the device where it was typed.
-- 2. Shopify customers come into the app. With the read_customers permission (and Shopify's protected customer data
--    approval), each sync copies Shopify's customer list here: name, email, phone, tags, number of orders and total
--    spent. Shopify stays the home for contacts and purchase history; the app adds the counter memory on top.
--    Shopify's own customer note is NOT copied, and the app's private notes are never sent to Shopify.
-- 3. Each sale keeps its Shopify customer id, so "What they bought" finds the right person even with a common name.
-- 4. A customer's phone on a refund or store credit ask goes to customer memory too (cust_phone_add below, Jan 2 2027).


create or replace function public.private_doc(k text) returns boolean language sql immutable as $$
  select k in ('pay','trips','writeoffs','costs','safe','staffnotes','hr','decisions','payroll','opps','handmoney','exp','cashflow','custmem','compare','checkup','stays','household','bizplan','building','loanready') $$;
grant execute on function public.private_doc(text) to authenticated;

create table if not exists public.shopify_customers (
  id          bigint primary key,          -- Shopify's customer id
  name        text,                        -- display name
  first_name  text,
  last_name   text,
  email       text,
  phone       text,
  tags        text[] not null default '{}',
  orders      int not null default 0,
  spent       numeric not null default 0,
  created_at  timestamptz,
  updated_at  timestamptz
);
create index if not exists shopify_customers_email on public.shopify_customers (lower(email));
alter table public.shopify_customers enable row level security;
revoke all on public.shopify_customers from anon;
revoke insert, update, delete on public.shopify_customers from authenticated;
grant select on public.shopify_customers to authenticated;
drop policy if exists "managers read customers" on public.shopify_customers;
create policy "managers read customers" on public.shopify_customers for select to authenticated using (public.role_rank(public.my_role()) >= 3);

alter table public.shopify_conn add column if not exists customers_at timestamptz;
alter table public.shopify_orders add column if not exists customer_id bigint;
create index if not exists shopify_orders_customer on public.shopify_orders (customer_id);

-- 4. A customer's phone typed at the counter for a refund or store credit ask (Jan 2 2027, app/away.js). It used to go on
--    the ask's line in 'handbook' and in the ask's words in 'knowhow', which every staff phone receives. Now it goes in
--    customer memory under the ask's id (custmem.<location>.gcc.<ask id>.ph), like the customer's name. A manager's or
--    the owner's device writes it there itself; a Front desk or shift lead login can't read 'custmem', so this adds it for
--    them: only under an ask's id (w + letters and digits, never a gift card's), only when no phone is there yet, and it
--    never sends anything back.
create or replace function public.cust_phone_add(p_site text, p_id text, p_ph text) returns boolean
language plpgsql security definer set search_path = public as $$
declare ph text := trim(coalesce(p_ph, '')); d jsonb; v bigint; loc jsonb; g jsonb; who text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if not public.is_desk_member() then raise exception 'not-member'; end if;
  if coalesce(p_site, '') !~ '^[A-Za-z0-9_-]{1,40}$' or coalesce(p_id, '') !~ '^w[a-z0-9]{3,12}$' then return false; end if;
  if length(ph) > 30 or ph !~ '^[0-9+() .-]+$' or length(regexp_replace(ph, '\D', '', 'g')) not between 7 and 15 then return false; end if;
  select data, version into d, v from public.app_docs where key = 'custmem' for update;
  if jsonb_typeof(d) is distinct from 'object' then d := '{}'::jsonb; end if;
  loc := case when jsonb_typeof(d -> p_site) = 'object' then d -> p_site else '{}'::jsonb end;
  g := case when jsonb_typeof(loc -> 'gcc') = 'object' then loc -> 'gcc' else '{}'::jsonb end;
  -- the same phone sent again (the first answer got lost on the way) is kept already; another one never replaces it
  if coalesce(g #>> array[p_id, 'ph'], '') <> '' then return g #>> array[p_id, 'ph'] = ph; end if;
  if (select count(*) from jsonb_object_keys(g)) >= 5000 then return false; end if;
  g := g || jsonb_build_object(p_id, case when jsonb_typeof(g -> p_id) = 'object' then g -> p_id else '{}'::jsonb end || jsonb_build_object('ph', ph));
  d := d || jsonb_build_object(p_site, loc || jsonb_build_object('gcc', g));
  if v is null then insert into public.app_docs (key, data, version, updated_by) values ('custmem', d, 1, who);
  else update public.app_docs set data = d, version = v + 1, updated_at = now(), updated_by = who where key = 'custmem'; end if;
  return true;
end $$;
revoke all on function public.cust_phone_add(text, text, text) from public, anon;
grant execute on function public.cust_phone_add(text, text, text) to authenticated;


-- ######################################################################
-- papers.sql
-- ######################################################################
-- Business papers kit (OWNER ONLY). Run after go-live.sql (needs is_owner() from extension.sql). Running it again is safe.
--   business_papers        : one row per paper the owner keeps for vendor applications (EIN letter, seller's permit,
--                            signed S-211 per vendor, signature, storefront photos, lease page, articles, W-9, COI...).
--                            status 'file' = uploaded here, 'paper' = kept on paper in the store, 'skip' = not needed.
--   storage bucket business-papers : PRIVATE. Only the owner can list, add, open or remove files. The app opens a file
--                            with a 5-minute signed link, never a public address.
-- Never kept here: passwords, bank or card numbers (no voided checks or statements), Social Security numbers, photo IDs.

create table if not exists public.business_papers (
  id         uuid primary key default gen_random_uuid(),
  paper      text not null check (paper ~ '^[a-z0-9_]{1,30}$'),     -- papers-data.js id: ein, permit, s211, signature...
  vendor     text check (length(vendor) <= 80),                     -- for papers kept one per vendor (the S-211)
  status     text not null default 'file' check (status in ('file','paper','skip')),
  path       text check (path is null or (path ~ '^papers/[a-z0-9_]{1,30}/[A-Za-z0-9._-]{1,120}$')), -- object name in the bucket
  file_name  text check (length(file_name) <= 160),
  mime       text check (length(mime) <= 80),
  size       int check (size between 0 and 10485760),
  expires    date,                                                  -- permits, certificates, insurance
  note       text check (length(note) <= 300),
  added_at   timestamptz not null default now(),
  added_by   text not null default lower(coalesce(auth.jwt() ->> 'email',''))
);
comment on table public.business_papers is 'Papers for vendor applications. Owner only. Never bank/card numbers, SSNs or photo IDs.';
create index if not exists business_papers_paper on public.business_papers (paper);
alter table public.business_papers enable row level security;
revoke all on public.business_papers from anon;
grant select, insert, update, delete on public.business_papers to authenticated;
drop policy if exists "owner papers" on public.business_papers;
create policy "owner papers" on public.business_papers for all to authenticated using (public.is_owner()) with check (public.is_owner());

-- Private bucket: PDFs and pictures up to 10 MB.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('business-papers', 'business-papers', false, 10485760, array['application/pdf','image/jpeg','image/png','image/webp','image/heic'])
on conflict (id) do update set public = false;

drop policy if exists "business papers: owner reads" on storage.objects;
create policy "business papers: owner reads" on storage.objects for select to authenticated
  using (bucket_id = 'business-papers' and public.is_owner());
drop policy if exists "business papers: owner adds" on storage.objects;
create policy "business papers: owner adds" on storage.objects for insert to authenticated
  with check (bucket_id = 'business-papers' and public.is_owner());
drop policy if exists "business papers: owner replaces" on storage.objects;
create policy "business papers: owner replaces" on storage.objects for update to authenticated
  using (bucket_id = 'business-papers' and public.is_owner()) with check (bucket_id = 'business-papers' and public.is_owner());
drop policy if exists "business papers: owner removes" on storage.objects;
create policy "business papers: owner removes" on storage.objects for delete to authenticated
  using (bucket_id = 'business-papers' and public.is_owner());


-- ######################################################################
-- facts.sql
-- ######################################################################
-- Store facts: what the owner tells the app once (rooms and sizes, hours, county, margin target, routines...), in
-- fixed, typed tables that every feature reads through app/facts.js (A.facts.get, A.facts.spaces, A.facts.routines).
-- Christian, Dec 5 2026: "backend add it to a structure that is automated into its cross use that the ai doesn't
-- have to manage". AI may help turn a voice note into fields on the screen; the database only takes typed values.
-- Paste into Supabase > SQL Editor and Run (it is also part of supabase/go-live-everything.sql). Running it again is safe.
--
--   store_fact_keys  the allowed facts: type, who can read them (written from app/facts-data.js by tools/build-facts-sql.js)
--   store_facts      one value per store location and fact, checked against its type
--   store_spaces     the building: floors, rooms, sections and spots, with sizes and uses (store layout, tax split,
--                    licenses, How you compare, training "where")
--   store_routines   jobs that repeat: opening, closing, weekly... with steps, why, where and who
-- Reading: any signed-in team member gets the facts at or below their level (facts_read). Writing: a store manager or
-- the owner; owner-only facts only the owner. Nothing here is a password, bank, card or Social Security number.

create or replace function public.role_rank(r text) returns int language sql immutable as $$
  select case r when 'owner' then 4 when 'manager' then 3 when 'lead' then 2 when 'staff' then 1 else 0 end $$;
create or replace function public.facts_rank() returns int language sql stable security definer set search_path = public as $$
  select case when public.is_desk_member() then public.role_rank(public.my_role()) else 0 end $$;
revoke all on function public.facts_rank() from public, anon;
grant execute on function public.facts_rank() to authenticated;

-- 1. The list of facts and their types
create table if not exists public.store_fact_keys (
  key   text primary key check (key ~ '^[a-z_]+(\.[a-z_0-9]+)+$'),
  kind  text not null check (kind in ('text','number','sqft','money','percent','boolean','choice','hours')),
  see   text not null default 'manager' check (see in ('staff','lead','manager','owner')),
  label text not null check (length(label) <= 120),
  opts  text[],
  min_v numeric,
  max_v numeric
);
alter table public.store_fact_keys enable row level security;
revoke all on public.store_fact_keys from anon, authenticated;

-- BEGIN FACT KEYS (written by tools/build-facts-sql.js from app/facts-data.js; edit there, then rebuild)
insert into public.store_fact_keys (key, kind, see, label, opts, min_v, max_v) values
  ('business.store_type', 'text', 'staff', 'Kind of store, in your words', null, null, null),
  ('business.year_started', 'number', 'staff', 'Year you started', null, 1800, 2100),
  ('business.phone', 'text', 'staff', 'Store phone', null, null, null),
  ('business.website', 'text', 'staff', 'Website', null, null, null),
  ('business.street', 'text', 'staff', 'Street address', null, null, null),
  ('business.city', 'text', 'staff', 'City', null, null, null),
  ('business.state', 'text', 'staff', 'State', null, null, null),
  ('business.zip', 'text', 'staff', 'ZIP', null, null, null),
  ('business.county', 'text', 'staff', 'County', null, null, null),
  ('business.downtown', 'choice', 'staff', 'Inside the downtown district?', array['yes','no','unsure'], null, null),
  ('delivery.area', 'text', 'staff', 'Local delivery: where you deliver', null, null, null),
  ('delivery.fee', 'money', 'staff', 'Local delivery: fee', null, 0, 1000),
  ('delivery.who', 'text', 'staff', 'Local delivery: who drives, and when', null, null, null),
  ('building.ownership', 'choice', 'owner', 'Do you own or rent the building?', array['own','rent','unsure'], null, null),
  ('building.historic', 'choice', 'staff', 'Historic building or district?', array['yes','no','unsure'], null, null),
  ('building.total_sqft', 'sqft', 'staff', 'Whole building', null, null, null),
  ('building.sales_floor_sqft', 'sqft', 'staff', 'Selling floor', null, null, null),
  ('building.shelf_ft', 'number', 'staff', 'Feet of shelf', null, null, null),
  ('hours.week', 'hours', 'staff', 'Open hours', null, null, null),
  ('money.margin_target', 'percent', 'lead', 'Margin you aim for on orders', null, 0, 0.95),
  ('money.card_by_hand', 'choice', 'staff', 'Card reader down: may staff type a card in by hand on the register?', array['yes','no','unsure'], null, null),
  ('money.change_where', 'text', 'staff', 'Where spare coin rolls and small bills are kept, and who can get them', null, null, null),
  ('owner.hours_per_week', 'number', 'owner', 'Hours you work in the business in a usual week', null, 0, 120),
  ('ai.help', 'choice', 'staff', 'How the app uses AI', array['built','off','own'], null, null)
on conflict (key) do update set kind = excluded.kind, see = excluded.see, label = excluded.label, opts = excluded.opts, min_v = excluded.min_v, max_v = excluded.max_v;
-- END FACT KEYS

-- 2. The facts
create table if not exists public.store_facts (
  site       text not null check (site ~ '^[A-Za-z0-9_-]{1,40}$'),
  key        text not null references public.store_fact_keys(key) on delete cascade,
  val        jsonb not null check (pg_column_size(val) < 4000),
  source     text not null default 'typed' check (source in ('typed','voice','photo','import','migrated','records')),
  updated_at timestamptz not null default now(),
  updated_by text default lower(auth.jwt() ->> 'email'),
  primary key (site, key)
);
alter table public.store_facts enable row level security;
revoke all on public.store_facts from anon, authenticated;

-- Is this value the right type for its fact? Returns null when it is, or a plain reason.
create or replace function public.fact_problem(p_key text, p_val jsonb) returns text
language plpgsql stable security definer set search_path = public as $$
declare k public.store_fact_keys; t text := jsonb_typeof(p_val); n numeric; d text;
begin
  select * into k from public.store_fact_keys where key = p_key;
  if not found then return 'fact-unknown: ' || coalesce(p_key, ''); end if;
  if k.kind = 'text' then
    if t <> 'string' or length(p_val #>> '{}') > 400 then return 'fact-type: ' || k.label || ' takes words (400 letters at most)'; end if;
  elsif k.kind in ('number','sqft','money','percent') then
    if t <> 'number' then return 'fact-type: ' || k.label || ' takes a number'; end if;
    n := (p_val #>> '{}')::numeric;
    if k.kind = 'sqft' and (n < 0 or n > 10000000) then return 'fact-range: ' || k.label || ' must be between 0 and 10,000,000 square feet'; end if;
    if k.kind = 'percent' and (n < coalesce(k.min_v, 0) or n > coalesce(k.max_v, 1)) then return 'fact-range: ' || k.label || ' must be between ' || round(coalesce(k.min_v,0) * 100) || '% and ' || round(coalesce(k.max_v,1) * 100) || '%'; end if;
    if k.min_v is not null and n < k.min_v or k.max_v is not null and n > k.max_v then return 'fact-range: ' || k.label || ' must be between ' || k.min_v || ' and ' || k.max_v; end if;
  elsif k.kind = 'boolean' then
    if t <> 'boolean' then return 'fact-type: ' || k.label || ' takes yes or no'; end if;
  elsif k.kind = 'choice' then
    if t <> 'string' or not ((p_val #>> '{}') = any(k.opts)) then return 'fact-type: ' || k.label || ' takes one of: ' || array_to_string(k.opts, ', '); end if;
  elsif k.kind = 'hours' then
    if t <> 'object' then return 'fact-type: ' || k.label || ' takes a week of open and close times'; end if;
    for d in select jsonb_object_keys(p_val) loop
      if d not in ('mon','tue','wed','thu','fri','sat','sun') then return 'fact-type: unknown day ' || d; end if;
      if jsonb_typeof(p_val->d) = 'null' then continue; end if;
      if jsonb_typeof(p_val->d) <> 'array' or jsonb_array_length(p_val->d) <> 2
         or coalesce(p_val->d->>0, '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or coalesce(p_val->d->>1, '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
        return 'fact-type: ' || k.label || ': each open day needs an opening and closing time like 10:00'; end if;
    end loop;
  end if;
  return null;
end $$;
revoke all on function public.fact_problem(text, jsonb) from public, anon;

create or replace function public.store_facts_check() returns trigger language plpgsql security definer set search_path = public as $$
declare why text := public.fact_problem(new.key, new.val);
begin
  if why is not null then raise exception '%', why; end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists store_facts_check on public.store_facts;
create trigger store_facts_check before insert or update on public.store_facts for each row execute function public.store_facts_check();

-- 3. The building: floors, rooms, sections, spots
create table if not exists public.store_spaces (
  id              uuid primary key default gen_random_uuid(),
  site            text not null check (site ~ '^[A-Za-z0-9_-]{1,40}$'),
  parent_id       uuid references public.store_spaces(id) on delete set null,
  kind            text not null default 'room' check (kind in ('building','floor','room','section','spot')),
  name            text not null check (length(name) between 1 and 80),
  use             text not null default 'other' check (use in ('sales','register','stock','office','event','kitchen','entry','restroom','storage','rental','living','other')),
  sq_ft           numeric(10,1) check (sq_ft between 0 and 10000000),
  shelf_ft        numeric(8,1) check (shelf_ft between 0 and 100000),
  len_ft          numeric(7,2) check (len_ft between 0 and 10000),
  wid_ft          numeric(7,2) check (wid_ft between 0 and 10000),
  level           int check (level between -3 and 30),     -- 0 basement-less ground floor = 1; basement = 0 or -1
  customer_facing boolean not null default false,
  tax_use         text check (tax_use in ('business','rental','personal','shared')),
  ic              text check (length(ic) <= 8),
  notes           text check (length(notes) <= 1000),
  photos          jsonb not null default '[]'::jsonb check (jsonb_typeof(photos) = 'array' and pg_column_size(photos) < 20000),
  meta            jsonb not null default '{}'::jsonb check (jsonb_typeof(meta) = 'object' and pg_column_size(meta) < 20000),
  sort            int not null default 0,
  updated_at      timestamptz not null default now(),
  updated_by      text default lower(auth.jwt() ->> 'email')
);
create index if not exists store_spaces_site on public.store_spaces (site, sort);
alter table public.store_spaces enable row level security;
revoke all on public.store_spaces from anon, authenticated;

-- 4. Routines: jobs that repeat
create table if not exists public.store_routines (
  id          uuid primary key default gen_random_uuid(),
  site        text not null check (site ~ '^[A-Za-z0-9_-]{1,40}$'),
  title       text not null check (length(title) between 1 and 160),
  when_kind   text not null default 'daily' check (when_kind in ('open','close','daily','weekly','monthly','as_needed','season')),
  day         text check (day in ('mon','tue','wed','thu','fri','sat','sun','daily')),
  role        text not null default 'staff' check (role in ('staff','lead','manager','owner')),
  space_id    uuid references public.store_spaces(id) on delete set null,
  where_text  text check (length(where_text) <= 200),
  area        text check (length(area) <= 60),
  minutes     int check (minutes between 0 and 600),
  why         text check (length(why) <= 1000),
  steps       jsonb not null default '[]'::jsonb check (jsonb_typeof(steps) = 'array' and pg_column_size(steps) < 20000),
  done_check  text check (length(done_check) <= 600),   -- how you know it's done right
  whatif      text check (length(whatif) <= 600),       -- what to do when it goes wrong
  photo       text check (length(photo) <= 200000),     -- one small picture (JPEG data URL)
  active      boolean not null default true,
  source      text not null default 'typed' check (source in ('typed','voice','photo','import','migrated','records')),
  sort        int not null default 0,
  updated_at  timestamptz not null default now(),
  updated_by  text default lower(auth.jwt() ->> 'email')
);
create index if not exists store_routines_site on public.store_routines (site, when_kind, sort);
alter table public.store_routines enable row level security;
revoke all on public.store_routines from anon, authenticated;

-- 5. Reading: everything this person may see, in one call
create or replace function public.facts_read() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r int := public.facts_rank(); mgr boolean := r >= 3;
begin
  if r < 1 then raise exception 'members-only'; end if;
  return jsonb_build_object(
    'rank', r,
    'facts', coalesce((select jsonb_agg(jsonb_build_object('site', f.site, 'key', f.key, 'val', f.val, 'source', f.source, 'at', f.updated_at,
               'by', case when mgr then f.updated_by end) order by f.site, f.key)
             from public.store_facts f join public.store_fact_keys k using (key) where public.role_rank(k.see) <= r), '[]'::jsonb),
    'spaces', coalesce((select jsonb_agg(to_jsonb(s) - 'updated_by' - case when mgr then '' else 'notes' end order by s.site, s.sort, s.name)
             from public.store_spaces s), '[]'::jsonb),
    'routines', coalesce((select jsonb_agg(to_jsonb(x) - 'updated_by' order by x.site, x.when_kind, x.sort, x.title)
             from public.store_routines x where x.active or mgr), '[]'::jsonb));
end $$;
revoke all on function public.facts_read() from public, anon;
grant execute on function public.facts_read() to authenticated;

-- 6. Writing a fact (null clears it)
create or replace function public.fact_set(p_site text, p_key text, p_val jsonb, p_source text default 'typed') returns timestamptz
language plpgsql security definer set search_path = public as $$
declare k public.store_fact_keys; why text; t_at timestamptz;
begin
  select * into k from public.store_fact_keys where key = p_key;
  if not found then raise exception 'fact-unknown: %', p_key; end if;
  if public.facts_rank() < greatest(3, public.role_rank(k.see)) then
    raise exception '%', case when k.see = 'owner' then 'owner-only' else 'manager-only' end; end if;
  if p_val is null or jsonb_typeof(p_val) = 'null' then delete from public.store_facts where site = p_site and key = p_key; return now(); end if;
  why := public.fact_problem(p_key, p_val); if why is not null then raise exception '%', why; end if;
  insert into public.store_facts (site, key, val, source) values (p_site, p_key, p_val, coalesce(nullif(p_source,''), 'typed'))
  on conflict (site, key) do update set val = excluded.val, source = excluded.source, updated_by = lower(auth.jwt() ->> 'email')
  returning updated_at into t_at;
  return t_at;
end $$;
revoke all on function public.fact_set(text, text, jsonb, text) from public, anon;
grant execute on function public.fact_set(text, text, jsonb, text) to authenticated;

-- 7. Writing a room/section (id given = change it; no id = add it). Returns the id.
create or replace function public.space_save(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare i uuid := nullif(p->>'id','')::uuid; num text := '^-?[0-9]+(\.[0-9]+)?$';
begin
  if public.facts_rank() < 3 then raise exception 'manager-only'; end if;
  if i is null or not exists (select 1 from public.store_spaces where id = i) then
    insert into public.store_spaces (id, site, name) values (coalesce(i, gen_random_uuid()), p->>'site', coalesce(nullif(trim(p->>'name'),''), 'Room')) returning id into i;
  end if;
  update public.store_spaces set
    site = coalesce(p->>'site', site),
    parent_id = case when p ? 'parent' then nullif(p->>'parent','')::uuid else parent_id end,
    kind = coalesce(nullif(p->>'kind',''), kind),
    name = coalesce(nullif(left(trim(p->>'name'),80),''), name),
    use = coalesce(nullif(p->>'use',''), use),
    sq_ft = case when p ? 'sqft' then case when p->>'sqft' ~ num then (p->>'sqft')::numeric end else sq_ft end,
    shelf_ft = case when p ? 'shelfFt' then case when p->>'shelfFt' ~ num then (p->>'shelfFt')::numeric end else shelf_ft end,
    len_ft = case when p ? 'len' then case when p->>'len' ~ num then (p->>'len')::numeric end else len_ft end,
    wid_ft = case when p ? 'wid' then case when p->>'wid' ~ num then (p->>'wid')::numeric end else wid_ft end,
    level = case when p ? 'level' then case when p->>'level' ~ '^-?[0-9]{1,2}$' then (p->>'level')::int end else level end,
    customer_facing = case when p ? 'customer' then coalesce((p->>'customer')::boolean, false) else customer_facing end,
    tax_use = case when p ? 'taxUse' then nullif(p->>'taxUse','') else tax_use end,
    ic = case when p ? 'ic' then nullif(left(p->>'ic',8),'') else ic end,
    notes = case when p ? 'notes' then nullif(left(p->>'notes',1000),'') else notes end,
    photos = case when p ? 'photos' and jsonb_typeof(p->'photos') = 'array' then p->'photos' else photos end,
    meta = case when p ? 'meta' and jsonb_typeof(p->'meta') = 'object' then p->'meta' else meta end,
    sort = case when p->>'sort' ~ '^-?[0-9]{1,6}$' then (p->>'sort')::int else sort end,
    updated_at = now(), updated_by = lower(auth.jwt() ->> 'email')
  where id = i;
  return i;
end $$;
revoke all on function public.space_save(jsonb) from public, anon;
grant execute on function public.space_save(jsonb) to authenticated;

create or replace function public.space_remove(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.facts_rank() < 3 then raise exception 'manager-only'; end if;
  -- what was inside moves up one level instead of disappearing
  update public.store_spaces set parent_id = (select parent_id from public.store_spaces where id = p_id) where parent_id = p_id;
  delete from public.store_spaces where id = p_id;
end $$;
revoke all on function public.space_remove(uuid) from public, anon;
grant execute on function public.space_remove(uuid) to authenticated;

-- 8. Writing a routine. Returns the id.
create or replace function public.routine_save(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare i uuid := nullif(p->>'id','')::uuid;
begin
  if public.facts_rank() < 3 then raise exception 'manager-only'; end if;
  if i is null or not exists (select 1 from public.store_routines where id = i) then
    insert into public.store_routines (id, site, title) values (coalesce(i, gen_random_uuid()), p->>'site', coalesce(nullif(left(trim(p->>'title'),160),''), 'A job')) returning id into i;
  end if;
  update public.store_routines set
    site = coalesce(p->>'site', site),
    title = coalesce(nullif(left(trim(p->>'title'),160),''), title),
    when_kind = coalesce(nullif(p->>'when',''), when_kind),
    day = case when p ? 'day' then nullif(p->>'day','') else day end,
    role = coalesce(nullif(p->>'role',''), role),
    space_id = case when p ? 'zone' then nullif(p->>'zone','')::uuid else space_id end,
    where_text = case when p ? 'whereText' then nullif(left(p->>'whereText',200),'') else where_text end,
    area = case when p ? 'area' then nullif(left(p->>'area',60),'') else area end,
    minutes = case when p ? 'minutes' then case when p->>'minutes' ~ '^[0-9]{1,3}$' then (p->>'minutes')::int end else minutes end,
    why = case when p ? 'why' then nullif(left(p->>'why',1000),'') else why end,
    steps = case when p ? 'steps' and jsonb_typeof(p->'steps') = 'array' then p->'steps' else steps end,
    done_check = case when p ? 'check' then nullif(left(p->>'check',600),'') else done_check end,
    whatif = case when p ? 'whatif' then nullif(left(p->>'whatif',600),'') else whatif end,
    photo = case when p ? 'photo' then nullif(p->>'photo','') else photo end,
    active = case when p ? 'active' then coalesce((p->>'active')::boolean, true) else active end,
    source = coalesce(nullif(p->>'source',''), source),
    sort = case when p->>'sort' ~ '^-?[0-9]{1,6}$' then (p->>'sort')::int else sort end,
    updated_at = now(), updated_by = lower(auth.jwt() ->> 'email')
  where id = i;
  return i;
end $$;
revoke all on function public.routine_save(jsonb) from public, anon;
grant execute on function public.routine_save(jsonb) to authenticated;

create or replace function public.routine_remove(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.facts_rank() < 3 then raise exception 'manager-only'; end if;
  delete from public.store_routines where id = p_id;
end $$;
revoke all on function public.routine_remove(uuid) from public, anon;
grant execute on function public.routine_remove(uuid) to authenticated;

-- 9. Business details (supabase/extension.sql) share these facts instead of keeping a second copy:
-- address, website, kind of store, year started and selling floor live in store_facts (location 'main'), and
-- business_profile_get / _save read and write them there. The old columns are copied over once and then not read.
create or replace function public.facts_sales_sqft(p_site text) returns numeric language sql stable security definer set search_path = public as $$
  select coalesce(
    (select sum(sq_ft) from public.store_spaces where site = p_site and use = 'sales' and kind in ('room','floor') and sq_ft is not null having count(*) > 0),
    (select (val #>> '{}')::numeric from public.store_facts where site = p_site and key = 'building.sales_floor_sqft')) $$;
revoke all on function public.facts_sales_sqft(text) from public, anon;
grant execute on function public.facts_sales_sqft(text) to authenticated;

do $$ begin
  if to_regclass('public.business_profile') is not null then
    insert into public.store_facts (site, key, val, source)
    select 'main', x.k, x.v, 'migrated' from public.business_profile b,
      lateral (values ('business.street', to_jsonb(b.street)), ('business.city', to_jsonb(b.city)), ('business.state', to_jsonb(b.state)),
        ('business.zip', to_jsonb(b.zip)), ('business.website', to_jsonb(b.website)), ('business.store_type', to_jsonb(b.store_type)),
        ('business.year_started', to_jsonb(b.year_started)), ('building.sales_floor_sqft', to_jsonb(b.square_feet))) x(k, v)
    where b.id = 1 and x.v is not null and jsonb_typeof(x.v) <> 'null' and coalesce(x.v #>> '{}', '') <> ''
    on conflict (site, key) do nothing;
  end if;
end $$;

do $$ begin
  if to_regclass('public.business_profile') is null then return; end if;
  execute $f$
  create or replace function public.business_profile_get(p_site text default 'app', p_purpose text default 'view') returns jsonb
  language plpgsql security definer set search_path = public as $g$
  declare r jsonb;
  begin
    if not public.is_owner() then raise exception 'owner-only'; end if;
    insert into public.business_profile_uses (site, purpose)
    values (left(coalesce(nullif(trim(p_site),''),'app'),200), left(coalesce(nullif(trim(p_purpose),''),'view'),40));
    delete from public.business_profile_uses where at < now() - interval '2 years';
    select to_jsonb(b) - 'id' into r from public.business_profile b where id = 1;
    r := coalesce(r, '{}'::jsonb) || jsonb_strip_nulls(jsonb_build_object(
      'street', (select val #>> '{}' from public.store_facts where site = 'main' and key = 'business.street'),
      'city', (select val #>> '{}' from public.store_facts where site = 'main' and key = 'business.city'),
      'state', (select val #>> '{}' from public.store_facts where site = 'main' and key = 'business.state'),
      'zip', (select val #>> '{}' from public.store_facts where site = 'main' and key = 'business.zip'),
      'website', (select val #>> '{}' from public.store_facts where site = 'main' and key = 'business.website'),
      'store_type', (select val #>> '{}' from public.store_facts where site = 'main' and key = 'business.store_type'),
      'year_started', (select (val #>> '{}')::int from public.store_facts where site = 'main' and key = 'business.year_started'),
      'square_feet', (select round(public.facts_sales_sqft('main'))::int)));
    return r;
  end $g$;
  $f$;
  execute $f$
  create or replace function public.business_profile_save(p jsonb) returns void
  language plpgsql security definer set search_path = public as $g$
  declare f text; v text; m jsonb := '{"street":"business.street","city":"business.city","state":"business.state","zip":"business.zip","website":"business.website","store_type":"business.store_type"}';
  begin
    if not public.is_owner() then raise exception 'owner-only'; end if;
    insert into public.business_profile (id) values (1) on conflict (id) do nothing;
    foreach f in array array['legal_name','dba','entity_type','contact_name','contact_first','contact_last','contact_title','email','phone',
        'street2','country','ship_street','ship_city','ship_state','ship_zip','ein','seller_permit','resale_state','san','duns','notes'] loop
      if p ? f then
        v := nullif(trim(p->>f), '');
        execute format('update public.business_profile set %I = $1 where id = 1', f) using v;
      end if;
    end loop;
    -- shared with the rest of the app: saved once, as store facts
    for f in select jsonb_object_keys(m) loop
      if p ? f then perform public.fact_set('main', m->>f, to_jsonb(nullif(left(trim(p->>f), 400), '')), 'typed'); end if;
    end loop;
    if p ? 'year_started' then perform public.fact_set('main', 'business.year_started', case when p->>'year_started' ~ '^\d{4}$' then to_jsonb((p->>'year_started')::int) end, 'typed'); end if;
    if p ? 'square_feet' then perform public.fact_set('main', 'building.sales_floor_sqft', case when p->>'square_feet' ~ '^\d{1,7}$' then to_jsonb((p->>'square_feet')::int) end, 'typed'); end if;
    if p ? 'ship_same' then update public.business_profile set ship_same = coalesce((p->>'ship_same')::boolean, true) where id = 1; end if;
    update public.business_profile set updated_at = now(), updated_by = lower(auth.jwt() ->> 'email') where id = 1;
  end $g$;
  $f$;
end $$;

-- AI help (Dec 18 2026): the store's one switch for the app's own AI. The Edge Functions that call an AI model
-- (ask, doc-import, note-polish, records-import, page-assist, phone-line, mailbox) ask this first and refuse when
-- it isn't 'built'. Returns only the mode word, so any signed-in member (and the server key) may read it.
create or replace function public.ai_help_mode(p_site text default 'main') returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select f.val #>> '{}' from public.store_facts f where f.site = coalesce(p_site, 'main') and f.key = 'ai.help'),
                  (select f.val #>> '{}' from public.store_facts f where f.site = 'main' and f.key = 'ai.help'),
                  'built');
$$;
revoke all on function public.ai_help_mode(text) from public, anon;
grant execute on function public.ai_help_mode(text) to authenticated, service_role;


-- ######################################################################
-- setup-status.sql
-- ######################################################################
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
insert into public.setup_applied (id, db_version, applied_at) values (1, '2026-12-27', now())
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

-- ######################################################################
-- push.sql
-- ######################################################################
-- Phone alerts that arrive with the app closed (Web Push), Dec 6 2026. Running it again is safe.
--   push_subs : one row per device a person turned alerts on for. Each person sees and changes only their own rows.
--               kinds = which alerts that device wants: pickup (a special order is on the hold shelf),
--               reports (a checklist step reported not done), team (a new team post), ownerq (someone needs the
--               owner), orders (each morning: customer orders in trouble), desk (Send to desk in Shopify POS).
--   orders_morning_tick : the morning timer. It asks the push-send function to look at every customer order, so a
--               paid order nobody placed reaches a phone even on a day nobody opens the app (Dec 24).
--   push_keys : the store's Web Push key pair. Made by the push-send function the first time it runs, so nobody
--               has to paste a key. No one signed in can read it; only the server (service role) can.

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


-- ######################################################################
-- ai-connect.sql
-- ######################################################################
-- Connect your own AI (Claude, ChatGPT) to the store, for Downtown Stube (Supabase project "shop-steady").
-- Run after facts.sql (it is the last part of go-live-everything.sql). Running it again is safe.
--
-- How it fits together (setup: supabase/AI-CONNECT-SETUP.md):
--   - The store-mcp Edge Function is a remote MCP server. Claude or ChatGPT signs in through Supabase Auth's
--     OAuth 2.1 server, as the person who connects it, and every read uses that person's own sign-in: it sees only
--     what their level sees in the app, through the same database rules (RLS) the app uses.
--   - The owner turns it on, and can cap the level an AI connection acts at (for example "never more than Shift
--     lead", so costs, pay and expenses never go to an AI), and can switch "suggest changes" off.
--   - Christian's data rule (Dec 5 2026): an AI never writes into the store's records. It can only SUGGEST three
--     fixed kinds of change (a customer note, a line for the order list, an expense), each into typed columns here.
--     A person taps Accept in the app (Connect your AI > Waiting for you) before anything lands in the real lists.
--   - Every tool call is logged (who, which AI, which tool, ok or not); the owner sees the last 200.
--
--   ai_connect_settings : one row. on, cap (highest level an AI may act at), suggest (may it suggest changes).
--   ai_drafts           : suggested changes, one typed row each, waiting for a person.
--   ai_tool_log         : what each AI connection did, without the questions or answers.
--
-- Functions (called by the store-mcp function with the person's own token, or by the app):
--   ai_check()                 start of every call: on? the person's level after the owner's cap, their name
--   ai_draft_add(kind, p)      suggest one change (fields checked here, 60 a day per person)
--   ai_drafts_list(site)       what's waiting (shift lead and up; expenses only for manager and up)
--   ai_draft_decide(id, ok)    accept or dismiss; returns the row so the app can apply it
--   ai_log(tool, ok, client)   one line in the log; ai_log_list() for the owner
--   ai_connect_get(), ai_connect_set(p) : the settings (anyone signed in reads; the owner changes)
--   ai_facts()                 store facts, rooms and routines at the AI's level

create table if not exists public.ai_connect_settings (
  id         int primary key default 1 check (id = 1),
  on_        boolean not null default false,
  cap        text not null default 'owner' check (cap in ('staff','lead','manager','owner')),
  suggest    boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by text
);
insert into public.ai_connect_settings (id) values (1) on conflict (id) do nothing;
alter table public.ai_connect_settings enable row level security;
revoke all on public.ai_connect_settings from anon, authenticated;

create table if not exists public.ai_drafts (
  id          bigint generated always as identity primary key,
  site        text not null check (site ~ '^[a-z0-9_-]{1,30}$'),
  kind        text not null check (kind in ('note','order_line','expense')),
  -- note: a customer wants something (lands in the Quick notes list, like the counter's "A customer wants")
  note_text   text check (length(note_text) <= 400),
  cust_name   text check (length(cust_name) <= 80),
  cust_contact text check (length(cust_contact) <= 120),
  -- order_line: one item for the next order to a vendor (lands in Orders to vendors as a draft line)
  item        text check (length(item) <= 200),
  isbn        text check (isbn ~ '^[0-9]{9}[0-9X]$|^[0-9]{13}$'),
  qty         int check (qty between 1 and 500),
  vendor_name text check (length(vendor_name) <= 120),
  -- expense: one receipt (lands in Expenses)
  exp_date    date,
  exp_amount  numeric(10,2) check (exp_amount > 0 and exp_amount < 100000),
  exp_cat     text,
  exp_payee   text check (length(exp_payee) <= 120),
  -- any kind
  why         text check (length(why) <= 300),
  by_email    text not null default lower(coalesce(auth.jwt() ->> 'email', '')),
  by_name     text,
  client_id   text,
  made_at     timestamptz not null default now(),
  status      text not null default 'waiting' check (status in ('waiting','accepted','dismissed')),
  decided_by  text,
  decided_at  timestamptz
);
create index if not exists ai_drafts_waiting on public.ai_drafts (site, status, made_at desc);
alter table public.ai_drafts enable row level security;
revoke all on public.ai_drafts from anon, authenticated;

create table if not exists public.ai_tool_log (
  id        bigint generated always as identity primary key,
  at        timestamptz not null default now(),
  email     text,
  client_id text,
  tool      text not null check (length(tool) <= 60),
  ok        boolean not null
);
create index if not exists ai_tool_log_at on public.ai_tool_log (at desc);
alter table public.ai_tool_log enable row level security;
revoke all on public.ai_tool_log from anon, authenticated;

-- the expense categories the app offers (app/data.js EXP_CATS); an AI can't invent new ones
create or replace function public.ai_exp_cats() returns text[] language sql immutable as $$
  select array['Inventory purchases','Supplies','Shipping and postage','Rent or mortgage','Utilities','Phone and internet',
    'Payroll','Payroll taxes','Insurance','Licenses and permits','Card processing fees','Software and subscriptions',
    'Marketing and events','Meals (business)','Travel','Vehicle (actual costs)','Professional fees','Education and training',
    'Repairs','Other'] $$;

-- the level an AI connection acts at: the person's level, never above the owner's cap
create or replace function public.ai_rank() returns int language sql stable security definer set search_path = public as $$
  select least(public.role_rank(public.my_role()),
               public.role_rank(coalesce((select cap from public.ai_connect_settings where id = 1), 'owner')))
  where public.is_desk_member() $$;

create or replace function public.ai_check() returns jsonb
language sql stable security definer set search_path = public as $$
  select case
    when not public.is_desk_member() then jsonb_build_object('ok', false, 'why', 'not-member')
    when not coalesce(s.on_, false) then jsonb_build_object('ok', false, 'why', 'off', 'listed_role', public.my_role())
    else jsonb_build_object('ok', true, 'rank', public.ai_rank(),
      'role', (array['staff','lead','manager','owner'])[public.ai_rank()],
      'listed_role', public.my_role(), 'name', public.my_name(), 'suggest', s.suggest, 'cap', s.cap) end
  from (select 1) one left join public.ai_connect_settings s on s.id = 1 $$;

create or replace function public.ai_connect_get() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('on', s.on_, 'cap', s.cap, 'suggest', s.suggest, 'updated_at', s.updated_at,
    'my_rank', public.ai_rank(), 'waiting', (select count(*) from public.ai_drafts d where d.status = 'waiting'))
  from public.ai_connect_settings s where s.id = 1 and public.is_desk_member() $$;

create or replace function public.ai_connect_set(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if public.my_role() is distinct from 'owner' or public.ai_app() then raise exception 'owner-only'; end if; -- a person, never an AI app
  if p ? 'cap' and coalesce(p ->> 'cap', '') not in ('staff','lead','manager','owner') then raise exception 'bad-cap'; end if;
  update public.ai_connect_settings set
    on_ = coalesce((p ->> 'on')::boolean, on_),
    cap = coalesce(p ->> 'cap', cap),
    suggest = coalesce((p ->> 'suggest')::boolean, suggest),
    updated_at = now(), updated_by = lower(coalesce(auth.jwt() ->> 'email', ''))
  where id = 1;
  return public.ai_connect_get();
end $$;

-- one plain-text field: no control characters, trimmed, capped
create or replace function public.ai_clean(t text, n int) returns text language sql immutable as $$
  select nullif(left(trim(regexp_replace(coalesce(t, ''), '[[:cntrl:]]+', ' ', 'g')), n), '') $$;

create or replace function public.ai_draft_add(p_kind text, p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c jsonb := public.ai_check(); r int; d public.ai_drafts; isbn text; n int;
        st text := lower(coalesce(p ->> 'site', 'main'));
begin
  if not coalesce((c ->> 'ok')::boolean, false) then raise exception '%', c ->> 'why'; end if;
  if not coalesce((c ->> 'suggest')::boolean, false) then raise exception 'suggest-off'; end if;
  r := (c ->> 'rank')::int;
  if p_kind = 'order_line' and r < 2 then raise exception 'lead-only'; end if;
  if p_kind = 'expense' and r < 3 then raise exception 'manager-only'; end if;
  select count(*) into n from public.ai_drafts where by_email = lower(coalesce(auth.jwt() ->> 'email', '')) and made_at > now() - interval '1 day';
  if n >= 60 then raise exception 'daily-limit'; end if;
  isbn := nullif(upper(regexp_replace(coalesce(p ->> 'isbn', ''), '[^0-9Xx]', '', 'g')), '');
  if isbn is not null and isbn !~ '^[0-9]{9}[0-9X]$|^[0-9]{13}$' then raise exception 'bad-isbn'; end if;
  if st !~ '^[a-z0-9_-]{1,30}$' then raise exception 'bad-site'; end if;

  if p_kind = 'note' then
    if public.ai_clean(p ->> 'text', 400) is null then raise exception 'note-empty'; end if;
    insert into public.ai_drafts (site, kind, note_text, cust_name, cust_contact, why, by_name, client_id)
    values (st, 'note', public.ai_clean(p ->> 'text', 400), public.ai_clean(p ->> 'customer', 80), public.ai_clean(p ->> 'contact', 120),
            public.ai_clean(p ->> 'why', 300), c ->> 'name', auth.jwt() ->> 'client_id') returning * into d;
  elsif p_kind = 'order_line' then
    if public.ai_clean(p ->> 'item', 200) is null and isbn is null then raise exception 'item-empty'; end if;
    insert into public.ai_drafts (site, kind, item, isbn, qty, vendor_name, cust_name, why, by_name, client_id)
    values (st, 'order_line', public.ai_clean(p ->> 'item', 200), isbn, greatest(1, least(500, coalesce((p ->> 'qty')::int, 1))),
            public.ai_clean(p ->> 'vendor', 120), public.ai_clean(p ->> 'customer', 80), public.ai_clean(p ->> 'why', 300),
            c ->> 'name', auth.jwt() ->> 'client_id') returning * into d;
  elsif p_kind = 'expense' then
    if coalesce((p ->> 'amount')::numeric, 0) <= 0 then raise exception 'amount-missing'; end if;
    if not (coalesce(p ->> 'category', 'Other') = any (public.ai_exp_cats())) then raise exception 'bad-category'; end if;
    if (p ->> 'date')::date > current_date + 1 or (p ->> 'date')::date < current_date - 400 then raise exception 'bad-date'; end if;
    insert into public.ai_drafts (site, kind, exp_date, exp_amount, exp_cat, exp_payee, why, by_name, client_id)
    values (st, 'expense', coalesce((p ->> 'date')::date, current_date), round((p ->> 'amount')::numeric, 2), coalesce(p ->> 'category', 'Other'),
            public.ai_clean(p ->> 'payee', 120), public.ai_clean(p ->> 'note', 300), c ->> 'name', auth.jwt() ->> 'client_id') returning * into d;
  else
    raise exception 'bad-kind';
  end if;
  return jsonb_build_object('id', d.id, 'kind', d.kind, 'status', d.status);
end $$;

-- what's waiting: shift lead and up see notes and order lines; manager and up see expenses too.
-- The person's own level, not the AI cap: this is the app, where a person decides.
create or replace function public.ai_drafts_list(p_site text default null, p_all boolean default false) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(d) order by d.made_at desc), '[]'::jsonb) from (
    select * from public.ai_drafts d
    where public.is_desk_member() and public.role_rank(public.my_role()) >= 2
      and (d.kind <> 'expense' or public.role_rank(public.my_role()) >= 3)
      and (p_site is null or d.site = p_site)
      and (p_all or d.status = 'waiting')
    order by d.made_at desc limit 100) d $$;

create or replace function public.ai_draft_decide(p_id bigint, p_accept boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d public.ai_drafts; r int := public.role_rank(public.my_role());
begin
  if public.ai_app() then raise exception 'people-only'; end if; -- an AI app may suggest, never accept
  if not public.is_desk_member() or r < 2 then raise exception 'lead-only'; end if;
  select * into d from public.ai_drafts where id = p_id for update;
  if d.id is null then raise exception 'not-found'; end if;
  if d.kind in ('expense') and r < 3 then raise exception 'manager-only'; end if;
  if d.status <> 'waiting' then raise exception 'already-%', d.status; end if;
  update public.ai_drafts set status = case when p_accept then 'accepted' else 'dismissed' end,
    decided_by = lower(coalesce(auth.jwt() ->> 'email', '')), decided_at = now() where id = p_id returning * into d;
  return to_jsonb(d);
end $$;

create or replace function public.ai_log(p_tool text, p_ok boolean) returns void
language sql security definer set search_path = public as $$
  insert into public.ai_tool_log (email, client_id, tool, ok)
  select lower(coalesce(auth.jwt() ->> 'email', '')), auth.jwt() ->> 'client_id', left(coalesce(p_tool, '?'), 60), coalesce(p_ok, false)
  where public.is_desk_member();
  delete from public.ai_tool_log where at < now() - interval '180 days' $$;

create or replace function public.ai_log_list() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(l) - 'id' order by l.id desc), '[]'::jsonb)
  from (select id, at, email, client_id, tool, ok from public.ai_tool_log order by id desc limit 200) l
  where public.my_role() = 'owner' $$;

-- store facts at the AI's level (facts_read uses the person's own level; this one also respects the owner's cap)
create or replace function public.ai_facts() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r int := coalesce(public.ai_rank(), 0); mgr boolean := r >= 3;
begin
  if r < 1 then raise exception 'members-only'; end if;
  return jsonb_build_object(
    'facts', coalesce((select jsonb_agg(jsonb_build_object('site', f.site, 'fact', k.label, 'key', f.key, 'value', f.val) order by f.site, f.key)
             from public.store_facts f join public.store_fact_keys k using (key) where public.role_rank(k.see) <= r), '[]'::jsonb),
    'rooms', coalesce((select jsonb_agg(to_jsonb(s) - 'updated_by' - 'id' - case when mgr then '' else 'notes' end order by s.site, s.sort, s.name)
             from public.store_spaces s), '[]'::jsonb),
    'routines', coalesce((select jsonb_agg(to_jsonb(x) - 'updated_by' - 'id' order by x.site, x.when_kind, x.sort, x.title)
             from public.store_routines x where x.active), '[]'::jsonb));
end $$;

revoke all on function public.ai_facts() from public, anon;
grant execute on function public.ai_facts() to authenticated;
revoke all on function public.ai_exp_cats() from public, anon;
revoke all on function public.ai_rank() from public, anon;
revoke all on function public.ai_check() from public, anon;
revoke all on function public.ai_connect_get() from public, anon;
revoke all on function public.ai_connect_set(jsonb) from public, anon;
revoke all on function public.ai_clean(text, int) from public, anon;
revoke all on function public.ai_draft_add(text, jsonb) from public, anon;
revoke all on function public.ai_drafts_list(text, boolean) from public, anon;
revoke all on function public.ai_draft_decide(bigint, boolean) from public, anon;
revoke all on function public.ai_log(text, boolean) from public, anon;
revoke all on function public.ai_log_list() from public, anon;
grant execute on function public.ai_exp_cats() to authenticated;
grant execute on function public.ai_rank() to authenticated;
grant execute on function public.ai_check() to authenticated;
grant execute on function public.ai_connect_get() to authenticated;
grant execute on function public.ai_connect_set(jsonb) to authenticated;
grant execute on function public.ai_clean(text, int) to authenticated;
grant execute on function public.ai_draft_add(text, jsonb) to authenticated;
grant execute on function public.ai_drafts_list(text, boolean) to authenticated;
grant execute on function public.ai_draft_decide(bigint, boolean) to authenticated;
grant execute on function public.ai_log(text, boolean) to authenticated;
grant execute on function public.ai_log_list() to authenticated;

-- ######################################################################
-- safekeep.sql
-- ######################################################################
-- Safekeeping for the store's core records (Dec 6 2026). Part of go-live-everything.sql (tools/build-one-paste.sh).
-- Running it again is safe. Nothing here changes what anyone can see or save in the app.
--
-- What it adds on top of lockdown.sql (undo copies) and secure.sql (no wipe-outs by staff):
--   1. A change log (audit_log) of who changed what and when: every shared-area save, every login or level change,
--      every change to store facts, books, papers, vendors, receipts and connections. It records WHICH record and
--      WHICH fields changed, never the contents (no pay amounts, notes or tokens are copied into it). For a shared area
--      it keeps the size and, since Dec 25 2026, how many records it held and their dollar total, before and after.
--      Nobody can edit or remove log rows from the app; only the owner can read it (audit_recent()).
--   2. Delete and empty-table guards: shared areas, their undo copies and the change log can't be deleted, and the
--      core tables can't be emptied (TRUNCATE), not even with the server key or from the SQL Editor by accident.
--      On purpose, in the SQL Editor:  select set_config('stube.allow_delete', 'on', false);  then do it.
--   3. Longer undo: the newest 15 copies of each area as before, plus the last copy of each day for 14 days, plus any
--      copy that a big removal replaced (kept 60 days), so a wipe found days later can still be undone. Also for 60 days
--      the first copy replaced each day and each person's last copy, so many junk saves can't push out the last good one.
--   4. backup_runs: the nightly backup job records each run here, so the app can say when the last good backup was.
--   5. safekeep_status(): what of the above is on, and the last backup (owner only, shown on Sign-in safety).

-- 0. Who did it: the signed-in email, or 'server' for Edge Functions and timers, or the database user (SQL Editor).
create or replace function public.actor() returns text language sql stable set search_path = public as $$
  select coalesce(nullif(lower(auth.jwt() ->> 'email'), ''),
                  case when auth.role() = 'service_role' then 'server' end,
                  'db:' || current_user) $$;
revoke all on function public.actor() from public, anon;

-- 1. Change log ------------------------------------------------------------------------------------------------------
create table if not exists public.audit_log (
  id      bigint generated always as identity primary key,
  at      timestamptz not null default now(),
  actor   text not null,
  role    text,
  tbl     text not null,
  op      text not null check (op in ('insert','update','delete','restore')),
  ref     text,               -- which record: area name, id, email or site:key
  fields  text[],             -- which fields changed (update only); never their values
  size_before int,            -- shared areas: size before and after, so a big removal stands out
  size_after  int,
  note    text
);
-- Wave 10 (zv335): "a lot was taken out" did not say what. Records and dollars before and after (counts, never contents).
alter table public.audit_log add column if not exists n_before int;
alter table public.audit_log add column if not exists n_after int;
alter table public.audit_log add column if not exists amt_before numeric;
alter table public.audit_log add column if not exists amt_after numeric;
create index if not exists audit_log_at on public.audit_log (at desc);
create index if not exists audit_log_tbl on public.audit_log (tbl, at desc);
alter table public.audit_log enable row level security;
revoke all on public.audit_log from anon, authenticated;
-- no policies, no grants: written only by the triggers below, read only through audit_recent()

create or replace function public.audit_write(p_tbl text, p_op text, p_ref text, p_fields text[], p_before int, p_after int, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare was text := coalesce(current_setting('stube.allow_delete', true), '');
begin
  insert into public.audit_log (actor, role, tbl, op, ref, fields, size_before, size_after, note)
  values (public.actor(), public.my_role(), p_tbl, p_op, left(p_ref, 200), p_fields, p_before, p_after, left(p_note, 200));
  -- keep about 13 months; tidy up now and then rather than on every write
  if random() < 0.002 then
    perform set_config('stube.allow_delete', 'on', true);
    delete from public.audit_log where at < now() - interval '400 days';
    perform set_config('stube.allow_delete', was, true);
  end if;
end $$;
revoke all on function public.audit_write(text,text,text,text[],int,int,text) from public, anon, authenticated;

-- How many records a shared area holds, and their dollar total: {"n":61,"amt":19950.5}. A record is an object in a
-- list; lists inside a record are part of it (a customer's orders). Folders ({"main":[...]}) are looked into, 5 deep.
-- The app counts the same way (safety.js tally()).
create or replace function public.doc_tally(d jsonb, depth int default 0) returns jsonb
language plpgsql immutable set search_path = public as $$
declare n bigint := 0; amt numeric := 0; x jsonb; sub jsonb;
begin
  if d is null or depth > 5 then return jsonb_build_object('n', 0, 'amt', 0); end if;
  if jsonb_typeof(d) = 'array' then
    select count(*) filter (where jsonb_typeof(e) = 'object'),
           coalesce(sum(case when jsonb_typeof(e -> 'amt') = 'number' then (e ->> 'amt')::numeric
                             when jsonb_typeof(e -> 'amount') = 'number' then (e ->> 'amount')::numeric end), 0)
      into n, amt from jsonb_array_elements(d) e;
    for x in select e from jsonb_array_elements(d) e where jsonb_typeof(e) = 'array' loop
      sub := public.doc_tally(x, depth + 1); n := n + (sub ->> 'n')::bigint; amt := amt + (sub ->> 'amt')::numeric;
    end loop;
  elsif jsonb_typeof(d) = 'object' then
    for x in select v from jsonb_each(d) t(k, v) where jsonb_typeof(v) in ('array', 'object') loop
      sub := public.doc_tally(x, depth + 1); n := n + (sub ->> 'n')::bigint; amt := amt + (sub ->> 'amt')::numeric;
    end loop;
  end if;
  return jsonb_build_object('n', n, 'amt', amt);
end $$;
revoke all on function public.doc_tally(jsonb, int) from public, anon;

-- shared areas (app_docs): one line per save, with the size, records and dollars before and after
create or replace function public.audit_app_docs() returns trigger
language plpgsql security definer set search_path = public as $$
declare b int; a int; why text; tb jsonb; ta jsonb;
begin
  if tg_op = 'UPDATE' and old.data is not distinct from new.data then return null; end if;
  b := case when tg_op = 'INSERT' then null else length(old.data::text) end;
  a := length(new.data::text);
  tb := case when tg_op = 'INSERT' then null else public.doc_tally(old.data) end;
  ta := public.doc_tally(new.data);
  if b > 4000 and a < b / 2 then why := 'big removal'; end if;
  if current_setting('stube.restoring', true) = 'on' then why := 'put back an earlier copy'; end if;
  insert into public.audit_log (actor, role, tbl, op, ref, size_before, size_after, note, n_before, n_after, amt_before, amt_after)
  values (public.actor(), public.my_role(), 'app_docs', case when current_setting('stube.restoring', true) = 'on' then 'restore' else lower(tg_op) end,
          left(new.key, 200), b, a, why, (tb ->> 'n')::int, (ta ->> 'n')::int, (tb ->> 'amt')::numeric, (ta ->> 'amt')::numeric);
  return null;
end $$;
drop trigger if exists zz_audit on public.app_docs;
create trigger zz_audit after insert or update on public.app_docs for each row execute function public.audit_app_docs();

-- any other table: which record, which fields. Secrets tables log only that something changed.
create or replace function public.audit_row() returns trigger
language plpgsql security definer set search_path = public as $$
declare o jsonb; n jsonb; j jsonb; ref text; f text[];
begin
  o := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  n := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  j := coalesce(n, o);
  ref := coalesce(j ->> 'id', nullif(concat_ws(':', j ->> 'site', j ->> 'key'), ''), j ->> 'email', j ->> 'paper', j ->> 'shop', j ->> 'name');
  if tg_table_name in ('desk_members') then ref := j ->> 'email'; end if;
  if tg_op = 'UPDATE' then
    select array_agg(k order by k) into f from jsonb_object_keys(n) k
     where k not in ('updated_at','updated_by','version','last_sync','synced_at') and (o -> k) is distinct from (n -> k);
    if f is null then return null; end if;   -- only timestamps moved
  end if;
  perform public.audit_write(tg_table_name, lower(tg_op), ref, f, null, null,
    case when tg_table_name = 'desk_members' and tg_op <> 'DELETE' and (o ->> 'role') is distinct from (n ->> 'role')
         then coalesce(o ->> 'role', 'new') || ' -> ' || (n ->> 'role') end);
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array[
    'desk_members','desk_pins','security_settings',                                     -- who can get in
    'store_facts','store_spaces','store_routines','business_profile','business_papers',  -- the store's own facts
    'books_years','books_assets','books_inventory','books_loans','books_loan_payments',  -- the books
    'receipts','owner_records','shopify_capital_txns',
    'vendors','vendor_discounts','vendor_aliases','vendor_docs','purchase_orders',       -- buying
    'online_rules','product_fix_rules','rewards_program','jot_links',                    -- settings that act on their own
    'shopify_conn','social_accounts','phone_settings']                                   -- connections (values never logged)
  loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists zz_audit on public.%I', t);
      execute format('create trigger zz_audit after insert or update or delete on public.%I for each row execute function public.audit_row()', t);
    end if;
  end loop;
end $$;

-- The owner reads the log (newest first), optionally for one table or area.
drop function if exists public.audit_recent(int,text,text);
create or replace function public.audit_recent(p_limit int default 100, p_tbl text default null, p_ref text default null)
returns table (at timestamptz, actor text, role text, tbl text, op text, ref text, fields text[], size_before int, size_after int, note text,
               n_before int, n_after int, amt_before numeric, amt_after numeric)
language sql stable security definer set search_path = public as $$
  select l.at, l.actor, l.role, l.tbl, l.op, l.ref, l.fields, l.size_before, l.size_after, l.note, l.n_before, l.n_after, l.amt_before, l.amt_after
    from public.audit_log l
   where public.my_role() = 'owner'
     and (p_tbl is null or l.tbl = p_tbl) and (p_ref is null or l.ref = p_ref)
   order by l.id desc
   limit least(greatest(coalesce(p_limit, 100), 1), 500) $$;
revoke all on function public.audit_recent(int,text,text) from public, anon;
grant execute on function public.audit_recent(int,text,text) to authenticated;

-- 2. Delete and empty-table guards -----------------------------------------------------------------------------------
create or replace function public.no_delete() returns trigger language plpgsql set search_path = public as $$
begin
  if current_setting('stube.allow_delete', true) = 'on' then return coalesce(old, new); end if;
  raise exception 'protected: % rows are not deleted. To do it on purpose in the SQL Editor, first run: select set_config(''stube.allow_delete'', ''on'', false);', tg_table_name;
end $$;

do $$
declare t text;
begin
  -- rows that are never removed one by one
  foreach t in array array['app_docs','app_docs_history','audit_log','backup_runs'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists a_no_delete on public.%I', t);
      execute format('create trigger a_no_delete before delete on public.%I for each row execute function public.no_delete()', t);
    end if;
  end loop;
  -- tables that are never emptied in one go
  foreach t in array array['app_docs','app_docs_history','audit_log','desk_members','desk_pins','security_settings',
    'store_facts','store_spaces','store_routines','business_profile','business_papers',
    'books_years','books_assets','books_inventory','books_loans','books_loan_payments','receipts','owner_records',
    'vendors','vendor_discounts','purchase_orders','purchase_order_lines','catalog_titles',
    'rewards_members','rewards_ledger','shopify_customers','shopify_orders','shopify_order_lines','shopify_costs'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists a_no_truncate on public.%I', t);
      execute format('create trigger a_no_truncate before truncate on public.%I for each statement execute function public.no_delete()', t);
    end if;
  end loop;
end $$;

-- 3. Longer undo -----------------------------------------------------------------------------------------------------
alter table public.app_docs_history add column if not exists pinned boolean not null default false;
-- why a copy is kept longer: 'big removal' (it was replaced by a much smaller save) or 'restore' (it was there before
-- the owner put back an earlier copy). Wave 10 (zv335).
alter table public.app_docs_history add column if not exists why text;

create or replace function public.app_docs_keep()
returns trigger language plpgsql security definer set search_path = public as $$
declare big boolean; was text := coalesce(current_setting('stube.allow_delete', true), '');
begin
  if old.data is distinct from new.data then
    big := length(old.data::text) > 4000 and length(new.data::text) < length(old.data::text) / 2;
    insert into public.app_docs_history (key, version, data, saved_at, saved_by, replaced_by, pinned, why)
    values (old.key, old.version, old.data, old.updated_at, old.updated_by, public.actor(), big,
            case when current_setting('stube.restoring', true) = 'on' then 'restore' when big then 'big removal' end);
    perform set_config('stube.allow_delete', 'on', true);
    -- keep: the newest 15; for 14 days the first and the last copy replaced each day; big-removal copies for 60 days.
    -- And so nobody can push the good copies out by saving junk over and over (Dec 24 2026): for 60 days the first copy
    -- replaced each day and the last copy each person made. Those older than 14 days go, oldest first, once an area's
    -- copies take more than 25 MB; the last copy made by someone other than whoever is saving now always stays.
    with h as (select id, saved_by, replaced_at, pinned, pg_column_size(data)::bigint sz,
                      row_number() over (order by id desc) nth,
                      row_number() over (partition by replaced_at::date order by id) first_day,
                      row_number() over (partition by replaced_at::date order by id desc) last_day,
                      row_number() over (partition by coalesce(saved_by, '') order by id desc) by_person
                 from public.app_docs_history where key = old.key),
         k as (select h.*, nth <= 15 or (pinned and replaced_at > now() - interval '60 days')
                      or (replaced_at > now() - interval '14 days' and (first_day = 1 or last_day = 1 or by_person = 1))
                      or id = (select max(x.id) from h x where x.saved_by is distinct from new.updated_by and x.replaced_at > now() - interval '60 days') must,
                      replaced_at > now() - interval '60 days' and (first_day = 1 or by_person = 1) nice from h),
         z as (select id, must, nice, sum(sz) over (order by must desc, id desc) total from k where must or nice)
    delete from public.app_docs_history d
     where d.key = old.key and not exists (select 1 from z where z.id = d.id and (z.must or z.total <= 25000000));
    perform set_config('stube.allow_delete', was, true);
  end if;
  return new;
end $$;

-- the owner's list of copies, also saying which ones a big removal replaced (doc_history() stays as it was), how many
-- records each holds and their dollar total, so an empty copy never looks like the good one (zv335)
drop function if exists public.doc_copies(text);
create or replace function public.doc_copies(p_key text)
returns table (id bigint, version bigint, saved_at timestamptz, saved_by text, replaced_at timestamptz, replaced_by text, size int, pinned boolean,
               why text, records int, amt numeric)
language sql stable security definer set search_path = public as $$
  select h.id, h.version, h.saved_at, h.saved_by, h.replaced_at, h.replaced_by, pg_column_size(h.data), h.pinned,
         h.why, (t ->> 'n')::int, (t ->> 'amt')::numeric
    from public.app_docs_history h, lateral public.doc_tally(h.data) t
   where h.key = p_key and public.my_role() = 'owner'
   order by h.id desc $$;
revoke all on function public.doc_copies(text) from public, anon;
grant execute on function public.doc_copies(text) to authenticated;

-- one copy's contents (p_id), or the area as it is now (p_id null), for the owner's "See it" before putting one back
create or replace function public.doc_peek(p_key text, p_id bigint default null) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.my_role() is distinct from 'owner' then null
              when p_id is null then (select d.data from public.app_docs d where d.key = p_key)
              else (select h.data from public.app_docs_history h where h.id = p_id and h.key = p_key) end $$;
revoke all on function public.doc_peek(text, bigint) from public, anon;
grant execute on function public.doc_peek(text, bigint) to authenticated;

-- which areas have copies (for the owner's Undo picker)
create or replace function public.doc_history_keys()
returns table (key text, copies int, newest timestamptz)
language sql stable security definer set search_path = public as $$
  select h.key, count(*)::int, max(h.replaced_at) from public.app_docs_history h
   where public.my_role() = 'owner' group by h.key order by h.key $$;
revoke all on function public.doc_history_keys() from public, anon;
grant execute on function public.doc_history_keys() to authenticated;

-- restore marks itself in the change log; the copy it replaces is kept (for 60 days, marked 'restore'), so a restore
-- can be undone too
create or replace function public.restore_doc(p_id bigint) returns bigint
language plpgsql security definer set search_path = public as $$
declare h public.app_docs_history; v bigint;
begin
  if public.my_role() is distinct from 'owner' then raise exception 'owner-only'; end if;
  select * into h from public.app_docs_history where id = p_id;
  if not found then raise exception 'not-found'; end if;
  perform set_config('stube.restoring', 'on', true);
  update public.app_docs set data = h.data, version = version + 1, updated_at = now(), updated_by = public.actor()
   where key = h.key returning version into v;
  update public.app_docs_history set pinned = true
   where id = (select max(x.id) from public.app_docs_history x where x.key = h.key and x.why = 'restore');
  perform set_config('stube.restoring', '', true);
  return v;
end $$;
revoke all on function public.restore_doc(bigint) from public, anon;
grant execute on function public.restore_doc(bigint) to authenticated;

-- 4. Backup runs -----------------------------------------------------------------------------------------------------
create table if not exists public.backup_runs (
  id      bigint generated always as identity primary key,
  at      timestamptz not null default now(),
  tables  int,
  rows_n  bigint,
  files   int,
  ok      boolean not null default true,
  note    text check (note is null or length(note) <= 500)
);
alter table public.backup_runs enable row level security;
revoke all on public.backup_runs from anon, authenticated;
grant insert, select on public.backup_runs to service_role;
do $$ begin
  if to_regclass('public.backup_runs') is not null then
    execute 'drop trigger if exists a_no_delete on public.backup_runs';
    execute 'create trigger a_no_delete before delete on public.backup_runs for each row execute function public.no_delete()';
  end if;
end $$;

-- 5. Status for the owner's Sign-in safety screen ------------------------------------------------------------------
create or replace function public.safekeep_status() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.my_role() is distinct from 'owner' then null else jsonb_build_object(
    'audit',        exists (select 1 from pg_trigger where tgname = 'zz_audit' and tgrelid = 'public.app_docs'::regclass),
    'audit_rows',   (select count(*) from public.audit_log),
    'no_delete',    exists (select 1 from pg_trigger where tgname = 'a_no_delete' and tgrelid = 'public.app_docs'::regclass),
    'no_truncate',  exists (select 1 from pg_trigger where tgname = 'a_no_truncate' and tgrelid = 'public.app_docs'::regclass),
    'undo_days',    14,
    'last_backup',  (select to_jsonb(b) - 'id' from public.backup_runs b where b.ok order by b.id desc limit 1),
    'last_failed',  (select to_jsonb(b) - 'id' from public.backup_runs b where not b.ok and b.id > coalesce((select max(id) from public.backup_runs where ok), 0) order by b.id desc limit 1),
    'role_changes_30d', (select count(*) from public.audit_log where tbl = 'desk_members' and at > now() - interval '30 days'),
    'big_removals_30d', (select count(*) from public.audit_log where tbl = 'app_docs' and note = 'big removal' and at > now() - interval '30 days')
  ) end $$;
revoke all on function public.safekeep_status() from public, anon;
grant execute on function public.safekeep_status() to authenticated;

-- 6. Vendors: only the owner removes one, and changes can be put back (Dec 31) -----------------------------------------
-- A vendor takes its discounts and price list with it, so removing a vendor or its papers through the web is the owner's.
-- The app has no such button; a manager still removes a single discount line and changes everything else.
create or replace function public.vendor_owner_removes() returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('anon', 'authenticated') and public.my_role() is distinct from 'owner' then
    raise exception 'owner-only' using hint = 'Set the vendor to Not using instead, or ask the owner to remove it.'; end if;
  return old;
end $$;
-- What a vendor, discount, alias, price list or supplier email said before a person changed or removed it, for 90 days
create table if not exists public.vendor_before (
  id  bigint generated always as identity primary key,
  at  timestamptz not null default now(),
  who text not null,
  tbl text not null,
  op  text not null,
  ref text not null,
  was jsonb not null
);
create index if not exists vendor_before_at on public.vendor_before (at);
alter table public.vendor_before enable row level security;
revoke all on public.vendor_before from public, anon, authenticated;
create or replace function public.vendor_keep() returns trigger language plpgsql security definer set search_path = public as $$
declare o jsonb := to_jsonb(old);
begin
  if coalesce(auth.jwt() ->> 'email', '') = '' or (tg_op = 'UPDATE' and o - array['updated_at','updated_by'] = to_jsonb(new) - array['updated_at','updated_by']) then return null; end if;
  insert into public.vendor_before (who, tbl, op, ref, was) values (public.actor(), tg_table_name, lower(tg_op), coalesce(o ->> 'id', o ->> 'shopify_vendor'), o);
  delete from public.vendor_before where at < now() - interval '90 days';
  return null;
end $$;
revoke all on function public.vendor_keep() from public, anon, authenticated;
-- A vendor's price list and emails go with it. They can be long, so they are kept a few thousand lines to a row, only then.
create or replace function public.vendor_keep_list() returns trigger language plpgsql security definer set search_path = public as $$
declare t text;
begin
  if coalesce(auth.jwt() ->> 'email', '') = '' then return old; end if;
  foreach t in array array['vendor_offers','vendor_mail'] loop
    execute format('insert into public.vendor_before (who, tbl, op, ref, was) select public.actor(), %1$L, ''delete'', $1 || '':'' || z.k, jsonb_agg(z.j) from (select to_jsonb(r) j, (row_number() over () - 1) / 5000 k from public.%1$I r where r.vendor_id = $1) z group by z.k', t) using old.id;
  end loop;
  return old;
end $$;
revoke all on function public.vendor_keep_list() from public, anon, authenticated;
drop trigger if exists b_keep_list on public.vendors;
create trigger b_keep_list before delete on public.vendors for each row execute function public.vendor_keep_list();
do $$
declare t text;
begin
  foreach t in array array['vendors','vendor_docs'] loop
    execute format('drop trigger if exists a_owner_removes on public.%I', t);
    execute format('create trigger a_owner_removes before delete on public.%I for each row execute function public.vendor_owner_removes()', t);
  end loop;
  foreach t in array array['vendors','vendor_discounts','vendor_aliases','vendor_docs'] loop
    execute format('drop trigger if exists zz_keep on public.%I', t);
    execute format('create trigger zz_keep after update or delete on public.%I for each row execute function public.vendor_keep()', t);
  end loop;
end $$;

-- 7. Rows put back from a backup exactly as they were saved (Dec 31) -----------------------------------------------------
-- For the restore tool (server key only). Keeps the numbers the database gave, skips columns it works out itself, replaces a
-- row with the same key, then moves the table's counters past the highest number. The table's own triggers rest meanwhile, so
-- no row is re-stamped, no message goes out and no price is worked out again; the change log gets one line per call.
-- Shared areas (app_docs) keep theirs: what was there stays as an undo copy, and the version only goes up, so phones notice.
create or replace function public.restore_rows(p_table text, p_rows jsonb) returns integer
language plpgsql security definer set search_path = public as $$
declare tbl oid; pk text[]; cols text[]; sets text; ks text[]; part jsonb; n int := 0; m int; c record; was text; trg text[] := '{}'; t text; hi bigint; cur bigint; more text;
begin
  select k.oid into tbl from pg_class k where k.relnamespace = 'public'::regnamespace and k.relname = p_table and k.relkind in ('r','p');
  if tbl is null or not has_table_privilege('service_role', tbl, 'INSERT') then raise exception 'unknown-table'; end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or exists (select 1 from jsonb_array_elements(p_rows) x where jsonb_typeof(x.value) <> 'object') then raise exception 'rows-not-a-list'; end if;
  select array_agg(a.attname::text) into pk from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey) where i.indrelid = tbl and i.indisprimary;
  if pk is null then raise exception 'no-key'; end if;
  if p_table = 'app_docs' then was := coalesce(current_setting('stube.restoring', true), ''); perform set_config('stube.restoring', 'on', true);
  else
    select coalesce(array_agg(g.tgname::text), '{}') into trg from pg_trigger g where g.tgrelid = tbl and not g.tgisinternal and g.tgenabled <> 'D';
    foreach t in array trg loop execute format('alter table public.%I disable trigger %I', p_table, t); end loop;
  end if;
  -- rows with the same columns go together; a column a row doesn't have gets its usual value
  for ks, part in select z.k, jsonb_agg(z.v) from (select x.value v, (select array_agg(j order by j) from jsonb_object_keys(x.value) j) k from jsonb_array_elements(p_rows) x) z group by z.k loop
    select array_agg(a.attname::text order by a.attnum) into cols from pg_attribute a where a.attrelid = tbl and a.attnum > 0 and not a.attisdropped and a.attgenerated = '' and a.attname = any(ks);
    if cols is null or not pk <@ cols then raise exception 'key-missing'; end if;
    select string_agg(case when p_table = 'app_docs' and x = 'version' then 'version = greatest(excluded.version, r.version + case when r.data is distinct from excluded.data then 1 else 0 end)' else format('%1$I = excluded.%1$I', x) end, ', ') into sets from unnest(cols) x where not x = any(pk);
    execute format('insert into public.%I as r (%s) overriding system value select %s from jsonb_populate_recordset(null::public.%I, $1) on conflict (%s) do %s', p_table,
      (select string_agg(quote_ident(x), ', ') from unnest(cols) x), (select string_agg(quote_ident(x), ', ') from unnest(cols) x), p_table, (select string_agg(quote_ident(x), ', ') from unnest(pk) x),
      case when sets is null then 'nothing' else 'update set ' || sets end) using part;
    get diagnostics m = row_count; n := n + case when sets is null then jsonb_array_length(part) else m end;
  end loop;
  if p_table = 'app_docs' then
    update public.app_docs_history h set pinned = true where h.why = 'restore' and not h.pinned and h.key in (select x.value ->> 'key' from jsonb_array_elements(p_rows) x)
      and h.id = (select max(y.id) from public.app_docs_history y where y.key = h.key);
    perform set_config('stube.restoring', was, true);
  else
    foreach t in array trg loop execute format('alter table public.%I enable trigger %I', p_table, t); end loop;
  end if;
  -- the counters, never backward
  for c in select a.attname::text col, pg_get_serial_sequence(format('public.%I', p_table), a.attname) sq from pg_attribute a where a.attrelid = tbl and a.attnum > 0 and not a.attisdropped
           union all select 'po_number', 'public.po_number_seq' where p_table = 'purchase_orders' and to_regclass('public.po_number_seq') is not null loop
    if c.sq is null then continue; end if;
    more := case when c.col = 'po_number' then $q$max(substring(po_number from '^PO-(\d{1,15})$')::bigint)$q$ else format('max(%I)', c.col) end;
    execute format('select %s from public.%I', more, p_table) into hi;
    execute format('select case when is_called then last_value else last_value - 1 end from %s', c.sq) into cur;
    if hi > cur then perform setval(c.sq, hi); end if;
  end loop;
  -- last, so a change log put back doesn't share a number with this line
  if p_table <> 'app_docs' then perform public.audit_write(p_table, 'restore', null, null, null, null, n || ' rows put back'); end if;
  return n;
end $$;
revoke all on function public.restore_rows(text, jsonb) from public, anon, authenticated;
grant execute on function public.restore_rows(text, jsonb) to service_role;

-- The owner's list of vendor changes, and putting them back as they were at a time (all, or one vendor, discount or paper).
-- A vendor that was removed comes back with its discounts, price list and supplier emails. What was added since stays. Putting back can itself be put back.
-- changed: each field that differs from what came next (the next change, else what is there now), as {f, was, now}. A long
-- paper, a list and the like are named without their values. A delete has none.
drop function if exists public.vendor_changes(int);
create or replace function public.vendor_changes(p_limit int default 200)
returns table (at timestamptz, who text, tbl text, op text, ref text, name text, changed jsonb) language sql stable security definer set search_path = public as $$
  select b.at, b.who, b.tbl, b.op, b.ref, coalesce(b.was ->> 'name', b.was ->> 'shopify_vendor', b.was ->> 'product_class'),
         case when b.op <> 'delete' and n.v is not null then (
           select jsonb_agg(jsonb_build_object('f', k) || case when k = 'body' or jsonb_typeof(b.was -> k) in ('array', 'object') or jsonb_typeof(n.v -> k) in ('array', 'object') then '{}'::jsonb
                                                              else jsonb_build_object('was', left(b.was ->> k, 200), 'now', left(n.v ->> k, 200)) end order by k)
             from jsonb_object_keys(b.was || n.v) k where b.was -> k is distinct from n.v -> k and k not in ('updated_at', 'updated_by')) end
    from public.vendor_before b
    cross join lateral (select coalesce((select x.was from public.vendor_before x where x.tbl = b.tbl and x.ref = b.ref and x.id > b.id order by x.id limit 1),
      case b.tbl when 'vendors' then (select to_jsonb(r) from public.vendors r where r.id::text = b.ref) when 'vendor_discounts' then (select to_jsonb(r) from public.vendor_discounts r where r.id::text = b.ref)
                 when 'vendor_aliases' then (select to_jsonb(r) from public.vendor_aliases r where r.shopify_vendor = b.ref) when 'vendor_docs' then (select to_jsonb(r) from public.vendor_docs r where r.id::text = b.ref) end) v) n
   where public.my_role() = 'owner' and b.tbl not in ('vendor_offers','vendor_mail') order by b.id desc limit least(greatest(coalesce(p_limit, 200), 1), 1000) $$;
create or replace function public.vendor_put_back(p_since timestamptz, p_ref text default null) returns integer
language plpgsql security definer set search_path = public as $$
declare b record; n int := 0; now_is jsonb;
begin
  if public.my_role() is distinct from 'owner' then raise exception 'owner-only'; end if;
  if p_since is null then raise exception 'say-when'; end if;
  for b in select * from (select distinct on (x.tbl, x.ref) x.* from public.vendor_before x where x.at >= p_since and (p_ref is null or x.ref = p_ref or x.was ->> 'vendor_id' = p_ref or split_part(x.ref, ':', 1) = p_ref) order by x.tbl, x.ref, x.id) y
           order by y.tbl <> 'vendors', y.id loop
    begin
      if b.tbl in ('vendor_offers','vendor_mail') then -- only the lines that are gone; a newer price stays
        execute format('select coalesce(jsonb_agg(x.value), ''[]''::jsonb) from jsonb_array_elements($1) x where not exists (select 1 from public.%I r where %s)', b.tbl,
          case when b.tbl = 'vendor_mail' then 'r.id::text = x.value ->> ''id'' or r.source_id = x.value ->> ''source_id''' else 'r.vendor_id::text = x.value ->> ''vendor_id'' and r.item_key = x.value ->> ''item_key'') and exists (select 1 from public.catalog_titles c where c.item_key = x.value ->> ''item_key''' end) into now_is using b.was;
        if now_is <> '[]'::jsonb then perform public.restore_rows(b.tbl, now_is); end if;
        continue;
      end if;
      execute format('select to_jsonb(r) from public.%I r where r.%I::text = $1', b.tbl, case when b.tbl = 'vendor_aliases' then 'shopify_vendor' else 'id' end) into now_is using b.ref;
      if now_is is not distinct from b.was then continue; end if;
      perform public.restore_rows(b.tbl, jsonb_build_array(b.was));
      if now_is is not null then insert into public.vendor_before (who, tbl, op, ref, was) values (public.actor(), b.tbl, 'put back', b.ref, now_is); end if;
      n := n + 1;
    exception when unique_violation or foreign_key_violation then null; end; -- the name was used again, or its vendor is really gone
  end loop;
  return n;
end $$;
revoke all on function public.vendor_changes(int), public.vendor_put_back(timestamptz, text) from public, anon;
grant execute on function public.vendor_changes(int), public.vendor_put_back(timestamptz, text) to authenticated;

select public.safekeep_status() is null as owner_only_ok;

-- ######################################################################
-- photos.sql
-- ######################################################################
-- Photos taken in the app (receipts on Tax records, damaged-shipment photos, checklist proof, imported paper scans)
-- also kept in the shared database, so they are not only on the phone that took them (Dec 8 2026).
-- Before this file they lived only in that device's browser storage: a lost phone, a cleared browser or a new tablet
-- meant the photo was gone. The app keeps its own copy too and sends any photo still waiting when it is back online.
-- Who can do what:
--   anyone on the team adds the photos they take (staff photograph damage and checklist proof);
--   a store manager or the owner sees every photo; others see the ones they took;
--   only the owner removes one, and safekeep.sql's change log notes it.
-- Running it again is safe.
create table if not exists public.app_photos (
  id         text primary key check (length(id) between 1 and 80),
  data       text not null check (data like 'data:image/%' and length(data) < 3000000),
  taken_by   text not null default lower(coalesce(auth.jwt() ->> 'email', '')),
  created_at timestamptz not null default now()
);
alter table public.app_photos enable row level security;
revoke all on public.app_photos from anon;
grant select, insert, delete on public.app_photos to authenticated;

drop policy if exists "team adds photos" on public.app_photos;
create policy "team adds photos" on public.app_photos for insert to authenticated
  with check (public.is_desk_member() and taken_by = lower(coalesce(auth.jwt() ->> 'email', '')));
drop policy if exists "managers see all photos, others their own" on public.app_photos;
create policy "managers see all photos, others their own" on public.app_photos for select to authenticated
  using (public.is_desk_member() and (public.role_rank(public.my_role()) >= 3 or taken_by = lower(coalesce(auth.jwt() ->> 'email', ''))));
drop policy if exists "owner removes photos" on public.app_photos;
create policy "owner removes photos" on public.app_photos for delete to authenticated
  using (public.is_desk_member() and public.my_role() = 'owner');

-- Two owner screens whose answers used to stay on one device now go to the shared copy, readable by a store
-- manager and the owner only: 'compare' (your own numbers on How you compare) and 'checkup' (What am I missing?).
-- This is the full list of manager-and-owner areas (the one in customers.sql plus these two); a later file that
-- redefines private_doc must keep them.
create or replace function public.private_doc(k text) returns boolean language sql immutable as $$
  select k in ('pay','trips','writeoffs','costs','safe','staffnotes','hr','decisions','payroll','opps','handmoney','exp','cashflow','custmem','compare','checkup','stays','household','bizplan','building','loanready') $$;
grant execute on function public.private_doc(text) to authenticated;

-- Area names may have capitals now (guideDone, guideReports); the old check (lowercase only) turned them away.
alter table public.app_docs drop constraint if exists app_docs_key_check;
alter table public.app_docs add constraint app_docs_key_check check (key ~ '^[A-Za-z]{2,24}$');

select count(*) as photos_saved from public.app_photos;

-- ######################################################################
-- rentals.sql
-- ######################################################################
-- Rental money (app/staymoney.js), Dec 6 2026. Run once: Supabase > SQL Editor > New query > paste > Run. Safe to run again.
-- (Also part of go-live-everything.sql.)
--
-- Airbnb and Vrbo income per unit (guest names, payouts, what each unit earned) is kept in the shared area 'stays'.
-- Only a store manager or the owner can read or save it, like expenses and the cash forecast, so staff phones never get
-- it. The app shares rental money only after this has run; until then it stays on the device where it was brought in.
-- Every other file that lists the private areas (secure.sql, customers.sql...) lists 'stays' too, so running an older
-- file again never makes it readable by staff.
create or replace function public.private_doc(k text) returns boolean language sql immutable as $$
  select k in ('pay','trips','writeoffs','costs','safe','staffnotes','hr','decisions','payroll','opps','handmoney','exp','cashflow','custmem','compare','checkup','stays','household','bizplan','building','loanready') $$;
grant execute on function public.private_doc(text) to authenticated;

-- ######################################################################
-- bookmix.sql
-- ######################################################################
-- Your book mix (Dec 6 2026): what is on the shelf right now, with what the app needs to sort it by category, book age
-- and viewpoint, and new editions for the reorder and reinvest list. Read by the "Your book mix" screen (app/bookmix.js) for its "On the shelf" column.
-- Managers and the owner only (staff see no stock lists here). Read-only: changes nothing. Running it again is safe.
-- The store's aim (percent by category, age, viewpoint) and its book tags are typed fields in the synced 'bookmix' area
-- (app_docs, supabase/sync.sql), worked out by code; no table is needed for them.

create or replace function public.book_mix_stock() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if public.role_rank(public.my_role()) < 3 then raise exception 'manager-only'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('k', s.k, 'title', s.title, 'ptype', s.ptype, 'qty', s.qty,
             'pub', c.pub_date, 'subjects', c.subjects, 'series', c.series, 'cls', c.product_class))
    from (
      select public.shopify_item_key(sv.barcode, sv.sku) as k, max(sv.product_title) as title, max(sv.product_type) as ptype,
             sum(greatest(coalesce(sv.on_hand, 0), 0))::int as qty
      from public.shopify_variants sv
      where coalesce(sv.status, 'ACTIVE') = 'ACTIVE'
      group by 1
    ) s
    left join public.catalog_titles c on c.item_key = s.k
    where s.k is not null and s.qty > 0), '[]'::jsonb);
end $$;
revoke all on function public.book_mix_stock() from public, anon;
grant execute on function public.book_mix_stock() to authenticated;

-- Reorder and reinvest (Dec 6 2026): new and coming editions from the vendors' title lists (catalog_titles, filled by
-- publisher feeds and catalog imports) in a date window, with the best cost an active vendor offers and what is on hand.
-- The app keeps only those in series the store already carries. Managers and the owner only. Read-only.
create or replace function public.series_releases(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if public.role_rank(public.my_role()) < 3 then raise exception 'manager-only'; end if;
  if p_from is null or p_to is null or p_from > p_to or p_to - p_from > 400 then raise exception 'pick up to 400 days'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('k', c.item_key, 'title', c.title, 'series', c.series, 'publisher', coalesce(c.imprint, c.publisher),
             'pub', c.pub_date, 'list', c.list_price, 'cls', c.product_class, 'cost', best.cost, 'vendor', best.vendor,
             'have', coalesce(st.qty, 0)) order by c.pub_date, c.title)
    from public.catalog_titles c
    left join lateral (
      select oc.cost, v.name as vendor from public.vendor_offers o join public.vendors v on v.id = o.vendor_id
      cross join lateral (select public.offer_cost(o, c, v, 1) as cost) oc
      where o.item_key = c.item_key and v.status = 'Active' and oc.cost is not null
      order by oc.cost limit 1) best on true
    left join lateral (
      select sum(greatest(coalesce(sv.on_hand, 0), 0))::int as qty from public.shopify_variants sv
      where public.shopify_item_key(sv.barcode, sv.sku) = c.item_key) st on true
    where c.pub_date between p_from and p_to and c.item_key ~ '^97[89]'
    limit 5000), '[]'::jsonb);
end $$;
revoke all on function public.series_releases(date, date) from public, anon;
grant execute on function public.series_releases(date, date) to authenticated;


-- ######################################################################
-- book-intake.sql
-- ######################################################################
-- Old and rare books (Book Intake, app/intake.js). Run after go-live.sql (needs is_desk_member(), is_owner(), my_role()).
-- Running it again is safe.
--   storage bucket book-intake : PRIVATE.
--     photos/<book id>/<slot>-<time>.jpg  the photos staff take of a book (cover, spine, title page, copyright page,
--                                         signature...). Anyone on the team can add and look at them; only the person who
--                                         added one, a manager or the owner can remove it. The app opens a photo with a
--                                         10-minute signed link, never a public address. Shopify gets its copy the same
--                                         way, through shopify-sync (action intake-draft), when the owner sends the book.
--     reference/book-reference.json       the store's knowledge database packed for the optional AI (tools/build-book-intake.py).
--                                         Owner only: it is the store's own research and stays out of the public repo.
--                                         The book-ai function reads it with the service key.
-- The book records themselves live in the app's shared data (app_docs area 'intake'), like the other screens.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('book-intake', 'book-intake', false, 8388608, array['image/jpeg','image/png','image/webp','application/json'])
on conflict (id) do update set public = false, file_size_limit = 8388608, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "book intake: team reads photos" on storage.objects;
create policy "book intake: team reads photos" on storage.objects for select to authenticated
  using (bucket_id = 'book-intake' and name like 'photos/%' and public.is_desk_member());
drop policy if exists "book intake: team adds photos" on storage.objects;
create policy "book intake: team adds photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'book-intake' and name ~ '^photos/[A-Za-z0-9_-]{1,40}/[A-Za-z0-9._-]{1,80}$' and public.is_desk_member());
drop policy if exists "book intake: remove own photos, managers any" on storage.objects;
create policy "book intake: remove own photos, managers any" on storage.objects for delete to authenticated
  using (bucket_id = 'book-intake' and name like 'photos/%' and (owner = auth.uid() or public.my_role() in ('manager','owner')));

drop policy if exists "book intake: owner reads reference" on storage.objects;
create policy "book intake: owner reads reference" on storage.objects for select to authenticated
  using (bucket_id = 'book-intake' and name like 'reference/%' and public.is_owner());
drop policy if exists "book intake: owner adds reference" on storage.objects;
create policy "book intake: owner adds reference" on storage.objects for insert to authenticated
  with check (bucket_id = 'book-intake' and name = 'reference/book-reference.json' and public.is_owner());
drop policy if exists "book intake: owner replaces reference" on storage.objects;
create policy "book intake: owner replaces reference" on storage.objects for update to authenticated
  using (bucket_id = 'book-intake' and name = 'reference/book-reference.json' and public.is_owner())
  with check (bucket_id = 'book-intake' and name = 'reference/book-reference.json' and public.is_owner());


-- ######################################################################
-- duties.sql
-- ######################################################################
-- Owner duties (app/duties.js, #/duties): the owner's standing checklist, its ticks and dates, and the owner's own
-- to-dos live in the shared area 'duties'. OWNER ONLY: store managers and staff can't read or save it.
-- The app keeps it on the owner's device until this has run (it asks owner_doc('duties') first).
-- Running it again is safe. payroll.sql defines the same list; keep both in step.
create or replace function public.owner_doc(k text) returns boolean language sql immutable as $$
  select k in ('payroll','duties','household','bizplan','building','loanready') $$;
grant execute on function public.owner_doc(text) to authenticated;

select public.owner_doc('duties') as duties_owner_only;

-- ######################################################################
-- till-cash.sql
-- ######################################################################
-- Cash drawer: the cash Shopify POS took in during one person's shift, so the count-out box fills itself (Dec 9 2026).
-- Christian asked "How does the app do this? Is it synced with Shopify?" about "The app does the math".
-- Staff can't read shopify_orders (manager and owner only), so this hands back only one total for a time window:
-- cash taken minus change given and cash refunds on POS orders in that window. No orders, names or items.
create or replace function public.till_cash(p_from timestamptz, p_to timestamptz default now())
returns json language sql stable security definer set search_path = public as $$
  select case when public.my_role() is null then null else json_build_object(
    'cash', coalesce(sum((p->>'amount')::numeric), 0),
    'orders', count(distinct o.order_id),
    'synced_to', (select max(at) from public.shopify_orders))
  end
  from public.shopify_orders o, jsonb_array_elements(o.payments) p
  where o.at >= p_from and o.at <= coalesce(p_to, now()) and not o.cancelled
    and coalesce(o.source, '') = 'pos' and p->>'method' = 'Cash'
    and p_to - p_from <= interval '2 days';
$$;
revoke all on function public.till_cash(timestamptz, timestamptz) from public, anon;
grant execute on function public.till_cash(timestamptz, timestamptz) to authenticated;

-- ######################################################################
-- custom-sales.sql
-- ######################################################################
-- "Was this an order?" (Dec 24 2026, app/sale-ask.js): register sales typed in by hand in the last days, so the app can
-- ask about the ones that match no customer order. Whoever rang it up is the one who remembers, so every signed-in
-- member may see these few lines, without the customer's name or the order's total; all other sales stay manager and
-- owner only.
-- No new timer and no call from the register: the lines come from the Shopify sync that already runs.
create or replace function public.custom_sales(p_days int default 14)
returns table (order_id text, receipt text, at timestamptz, day date, title text, net numeric, qty int, customer text,
  total numeric, only_custom boolean)
language sql stable security definer set search_path = public as $$
  select l.order_id::text, l.order_name, l.at, l.day, l.title, l.net, l.qty,
    -- who bought it and the whole order's total are for managers, like every other sale
    case when public.is_manager() then o.customer end, case when public.is_manager() then o.total end,
    not exists (select 1 from public.shopify_order_lines x where x.order_id = l.order_id and x.variant_id is not null and x.qty > 0)
  from public.shopify_order_lines l left join public.shopify_orders o on o.order_id = l.order_id
  where public.my_role() is not null
    and l.variant_id is null and not l.cancelled and l.qty > 0 and l.net > 0 and coalesce(l.source, '') = 'pos'
    and l.day >= current_date - least(greatest(coalesce(p_days, 14), 1), 31)
  order by l.at desc limit 500;
$$;
revoke all on function public.custom_sales(int) from public, anon;
grant execute on function public.custom_sales(int) to authenticated;

-- ######################################################################
-- buybudget.sql
-- ######################################################################
-- Buying budget (Dec 10 2026): what sold at the register in the last N days, per item, with its cost and what is left,
-- so the app can hand back a reorder list from what got scanned out and work out the month's buying money.
-- Christian: "give me back a reorder list based on what gets scanned out or a budget for rebuying".
-- Manager and owner only (sales and costs are private); everyone else gets no rows. Running it again is safe.
create or replace function public.buying_sold(p_days int default 30)
returns table (variant_id bigint, title text, barcode text, sku text, vendor text, product_type text,
               qty bigint, net numeric, available int, cost numeric, price numeric, last_sold date)
language sql stable security definer set search_path = public as $$
  select l.variant_id, max(coalesce(nullif(v.product_title, ''), l.title)) as title, max(v.barcode), max(v.sku), max(v.vendor),
         max(v.product_type), sum(l.qty)::bigint, round(sum(l.net), 2), max(v.available), max(c.cost), max(v.price), max(l.day)
  from public.shopify_order_lines l
  left join public.shopify_variants v on v.variant_id = l.variant_id
  left join public.shopify_costs c on c.inventory_item_id = v.inventory_item_id
  where public.role_rank(public.my_role()) >= 3
    and l.day >= current_date - least(greatest(coalesce(p_days, 30), 1), 120)
    and not l.cancelled and l.variant_id is not null and l.qty > 0
  group by l.variant_id
$$;
revoke all on function public.buying_sold(int) from public, anon;
grant execute on function public.buying_sold(int) to authenticated;

-- ######################################################################
-- booklookup.sql
-- ######################################################################
-- Fast book lookup + customer pay links (Dec 11 2026). Christian: "This needs to be something we can offer easy and cheap"
-- and "can the app do it faster and specialized?"
--   book_lookup_cache: what the book-lookup function got back from Google Books / Open Library / ISBNdb for one search,
--     kept 3 days, so the same ask (or the same ISBN) answers instantly and the free daily limits last. Book facts only,
--     no customer data. Only the function (service role) reads or writes it.
--   pay_links: every Shopify checkout link made for a customer's special order (who made it, book, price, Shopify draft
--     number), so the owner can see them. Desk members read their store's list; only the function writes.
-- Running it again is safe.
create table if not exists public.book_lookup_cache (
  key text primary key,
  data jsonb not null,
  at timestamptz not null default now()
);
alter table public.book_lookup_cache enable row level security;
revoke all on public.book_lookup_cache from anon, authenticated;

create table if not exists public.pay_links (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  by_email text not null,
  title text not null,
  isbn text,
  price numeric(10,2) not null check (price > 0 and price < 1000),
  draft_name text,
  draft_id text,
  url text,
  note text,
  paid_at timestamptz,
  order_name text
);
alter table public.pay_links add column if not exists paid_at timestamptz;
alter table public.pay_links add column if not exists order_name text;
alter table public.pay_links enable row level security;
drop policy if exists pay_links_read on public.pay_links;
create policy pay_links_read on public.pay_links for select to authenticated using (public.is_desk_member());
revoke all on public.pay_links from anon, authenticated;
grant select on public.pay_links to authenticated;

-- ######################################################################
-- okay.sql
-- ######################################################################
-- "Waiting for your OK": Claude does the legwork overnight, a person taps OK. For Downtown Stube (Supabase project
-- "shop-steady"). Run after ai-connect.sql (it is the last part of go-live-everything.sql). Running it again is safe.
--
-- Why (AI council, Dec 20 2026, all 8 AIs; Christian said "ok" to building it): the app's AI should do the day-to-day
-- legwork as DRAFTS that land in one list, and a person taps OK before anything reaches the store's orders, expenses
-- or Shopify. It never touches refunds, payments, tax settings or hiring. Every action is logged, can be undone, and
-- the AI's spending has a monthly cap the owner sets. Setup and the plain-words version: supabase/OK-LIST-SETUP.md.
--
-- What fills the list
--   arrivals  (free, every night) a vendor order that was sent, has a shipping notice, and shipped 3+ days ago:
--             "this box has likely arrived, check it in", with who is waiting on a special order in it.
--   reorder   (free, every night) one draft per vendor: titles that sold in the last 30 days, are down to 1 or less,
--             and aren't on order. OK puts the lines on that vendor's draft order (the same as Add to order by hand).
--   receipts  (Claude Haiku, every night, inside the cap) receipt and order-confirmation emails the mailbox kept turn
--             into expense drafts. OK puts the expense in Expenses (the app does that, like Connect your AI's Accept).
--   replies   (plain rules first, Claude only when no rule fits, inside the cap) a supplier's email that asks for
--             something becomes a ready answer. OK opens it in the person's own email. Nothing here sends it.
--   ads       (free, once a week) one title worth telling people about, with the words and how many extra copies an
--             ad would have to sell to pay for itself. OK makes it a social post draft. Nothing here spends money.
--   Shopify data flags come from the product fixer that already runs every hour (product-fix.sql). The OK list shows
--   its surest fixes and sends OK/No through approve_fixes / dismiss_fixes, so there is one list of fixes, not two.
--   Suggestions from someone's own AI (ai-connect.sql) are counted and linked, not copied.
--
--   ok_settings : one row. the monthly AI cap in dollars, and which nightly jobs run.
--   ok_items    : one row per thing waiting (or decided), typed by job, with what OK would do in payload.
--   ok_log      : every step: made, ok, fix (OK with changes), no, undo, run, cap (a job skipped for the cap).
--   ai_spend    : every AI call the nightly job made: model, tokens, dollars. The cap reads this.
--
-- Functions
--   ok_list(all)             what's waiting at my level (+ counts from the product fixer and Connect your AI)
--   ok_decide(id, ok, fix, result)  OK / No. A reorder OK adds the lines here; other kinds return the row for the app.
--   ok_undo(id)              take back an OK within 7 days (a reorder only while its order is still a draft)
--   ok_log_list()            the last 200 steps (managers and the owner)
--   ok_settings_get(), ok_settings_set(p)   anyone at manager+ reads; the owner sets the cap and the jobs
--   ok_run_now()             the owner runs tonight's free checks right away
--   ok_item_add(p), ok_spend_add(...), ok_budget(), ok_run_jobs()   the nightly job (server key only)

create table if not exists public.ok_settings (
  id         int primary key default 1 check (id = 1),
  cap_usd    numeric(8,2) not null default 15 check (cap_usd between 0 and 500),
  jobs       jsonb not null default '{"arrivals":true,"reorder":true,"receipts":true,"replies":true,"ads":true}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by text
);
insert into public.ok_settings (id) values (1) on conflict (id) do nothing;
-- The AI this store's plan pays for each month (Dec 20 2026: we supply Claude, priced into the subscription, so stores
-- never need their own key). Set by us with the server key or SQL, never from the app; the owner's cap_usd can only be
-- the same or lower. Every AI call in every Edge Function checks it (supabase/functions/_shared/aimeter.mjs).
alter table public.ok_settings add column if not exists plan_usd numeric(8,2) not null default 15 check (plan_usd between 0 and 500);
alter table public.ok_settings enable row level security;
revoke all on public.ok_settings from anon, authenticated;

create table if not exists public.ok_items (
  id          bigint generated always as identity primary key,
  site        text not null default 'main' check (site ~ '^[a-z0-9_-]{1,30}$'),
  job         text not null check (job in ('arrivals','reorder','receipts','replies','ads')),
  ref         text not null unique check (length(ref) <= 120),     -- one item per thing found, so a rerun never repeats it
  title       text not null check (length(title) <= 200),
  detail      text check (length(detail) <= 1500),
  why         text check (length(why) <= 400),
  sources     jsonb not null default '[]'::jsonb,                  -- [{t, href}] where it came from
  confidence  text not null default 'medium' check (confidence in ('high','medium','low')),
  payload     jsonb not null default '{}'::jsonb,                  -- what OK would do, typed per job
  min_rank    int not null default 3 check (min_rank between 2 and 4),
  status      text not null default 'waiting' check (status in ('waiting','ok','no')),
  made_at     timestamptz not null default now(),
  decided_by  text,
  decided_at  timestamptz,
  result      jsonb                                                -- what OK did, for undo
);
-- a list made before email replies and ads (Dec 24 2026) only allowed the first three kinds
alter table public.ok_items drop constraint if exists ok_items_job_check;
alter table public.ok_items add constraint ok_items_job_check check (job in ('arrivals','reorder','receipts','replies','ads'));
create index if not exists ok_items_waiting on public.ok_items (status, made_at desc);
alter table public.ok_items enable row level security;
revoke all on public.ok_items from anon, authenticated;

create table if not exists public.ok_log (
  id      bigint generated always as identity primary key,
  at      timestamptz not null default now(),
  who     text,
  item_id bigint,
  action  text not null check (action in ('made','ok','fix','no','undo','run','cap')),
  note    text check (length(note) <= 300)
);
create index if not exists ok_log_at on public.ok_log (at desc);
alter table public.ok_log enable row level security;
revoke all on public.ok_log from anon, authenticated;

create table if not exists public.ai_spend (
  id      bigint generated always as identity primary key,
  at      timestamptz not null default now(),
  job     text not null check (length(job) <= 40),
  model   text check (length(model) <= 60),
  in_tok  int not null default 0 check (in_tok >= 0),
  out_tok int not null default 0 check (out_tok >= 0),
  usd     numeric(10,4) not null default 0 check (usd >= 0)
);
create index if not exists ai_spend_at on public.ai_spend (at desc);
alter table public.ai_spend enable row level security;
revoke all on public.ai_spend from anon, authenticated;

-- emails the nightly function read and found nothing to draft (not a receipt), so it never pays to read them twice
create table if not exists public.ok_seen (
  ref text primary key check (length(ref) <= 120),
  at  timestamptz not null default now()
);
alter table public.ok_seen enable row level security;
revoke all on public.ok_seen from anon, authenticated;

create or replace function public.ok_me() returns text language sql stable as $$
  select coalesce(nullif(lower(auth.jwt() ->> 'email'), ''), 'nightly') $$;

-- this month (store time) so far, against the owner's cap
create or replace function public.ok_budget() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('cap', least(s.cap_usd, s.plan_usd), 'plan', s.plan_usd, 'spent', round(coalesce(m.usd, 0), 2),
    'left', greatest(0, round(least(s.cap_usd, s.plan_usd) - coalesce(m.usd, 0), 2)),
    'calls', coalesce(m.n, 0), 'month', to_char(now() at time zone 'America/Chicago', 'YYYY-MM'))
  from public.ok_settings s
  left join (select sum(usd) as usd, count(*) as n from public.ai_spend
             where date_trunc('month', at at time zone 'America/Chicago') = date_trunc('month', now() at time zone 'America/Chicago')) m on true
  where s.id = 1 and (coalesce(auth.jwt() ->> 'role', '') = 'service_role' or public.role_rank(public.my_role()) >= 3) $$;

create or replace function public.ok_settings_get() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('cap', least(s.cap_usd, s.plan_usd), 'plan', s.plan_usd, 'jobs', s.jobs, 'updated_at', s.updated_at, 'updated_by', s.updated_by, 'budget', public.ok_budget())
  from public.ok_settings s where s.id = 1 and public.role_rank(public.my_role()) >= 3 $$;

create or replace function public.ok_settings_set(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare j jsonb;
begin
  if public.my_role() is distinct from 'owner' then raise exception 'owner-only'; end if;
  if p ? 'cap' and (p ->> 'cap')::numeric not between 0 and 500 then raise exception 'bad-cap'; end if;
  if p ? 'cap' and (p ->> 'cap')::numeric > (select plan_usd from public.ok_settings where id = 1) then raise exception 'over-plan'; end if;
  select jobs into j from public.ok_settings where id = 1;
  if jsonb_typeof(p -> 'jobs') = 'object' then
    select j || coalesce(jsonb_object_agg(k, to_jsonb((p -> 'jobs' ->> k)::boolean)), '{}'::jsonb) into j
    from jsonb_object_keys(p -> 'jobs') k where k in ('arrivals','reorder','receipts','replies','ads');
  end if;
  update public.ok_settings set cap_usd = coalesce((p ->> 'cap')::numeric, cap_usd), jobs = j,
    updated_at = now(), updated_by = public.ok_me() where id = 1;
  return public.ok_settings_get();
end $$;

-- one AI call's cost (server key only)
create or replace function public.ok_spend_add(p_job text, p_model text, p_in int, p_out int, p_usd numeric) returns jsonb
language sql security definer set search_path = public as $$
  insert into public.ai_spend (job, model, in_tok, out_tok, usd)
  values (left(p_job, 40), left(p_model, 60), greatest(0, coalesce(p_in, 0)), greatest(0, coalesce(p_out, 0)), greatest(0, coalesce(p_usd, 0)));
  select public.ok_budget() $$;

-- one line in the log from the nightly function (server key only): a run's summary, or a job skipped for the cap
create or replace function public.ok_note(p_action text, p_note text) returns void
language sql security definer set search_path = public as $$
  insert into public.ok_log (who, action, note) select 'nightly', p_action, left(p_note, 300) where p_action in ('run','cap') $$;

-- one thing for the list (server key only). Texts are cleaned and capped; a ref already used is skipped.
create or replace function public.ok_item_add(p jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare i bigint; r text := public.ai_clean(p ->> 'ref', 120);
begin
  if r is null or coalesce(p ->> 'job', '') not in ('arrivals','reorder','receipts','replies','ads') then raise exception 'bad-item'; end if;
  insert into public.ok_items (site, job, ref, title, detail, why, sources, confidence, payload, min_rank)
  values (coalesce(nullif(lower(p ->> 'site'), ''), 'main'), p ->> 'job', r,
          coalesce(public.ai_clean(p ->> 'title', 200), '(no title)'), left(nullif(trim(p ->> 'detail'), ''), 1500), public.ai_clean(p ->> 'why', 400),
          case when jsonb_typeof(p -> 'sources') = 'array' then p -> 'sources' else '[]'::jsonb end,
          case when p ->> 'confidence' in ('high','medium','low') then p ->> 'confidence' else 'medium' end,
          coalesce(p -> 'payload', '{}'::jsonb), greatest(2, least(4, coalesce((p ->> 'min_rank')::int, 3))))
  on conflict (ref) do nothing returning id into i;
  if i is not null then insert into public.ok_log (who, item_id, action, note) values ('nightly', i, 'made', left(p ->> 'title', 300)); end if;
  return i;
end $$;

-- Nightly check 1: boxes that have likely arrived. Plain SQL, no AI.
create or replace function public.ok_job_arrivals() returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0; who text;
begin
  for r in
    select po.id, po.po_number, v.name as vendor, max(sn.ship_date) as shipped, max(sn.carrier) as carrier,
           (array_agg(sn.tracking[1] order by sn.ship_date desc))[1] as tracking
    from public.purchase_orders po
    join public.vendors v on v.id = po.vendor_id
    join public.shipment_notices sn on po.id = any(sn.po_ids)
    where po.status in ('sent','confirmed') and sn.ship_date is not null
    group by po.id, po.po_number, v.name
    having max(sn.ship_date) <= current_date - 3 and max(sn.ship_date) >= current_date - 45
  loop
    select string_agg(distinct l.customer, ', ') into who from public.purchase_order_lines l where l.po_id = r.id and l.customer is not null;
    if public.ok_item_add(jsonb_build_object('job', 'arrivals', 'ref', 'arr:' || r.id, 'min_rank', 2, 'confidence', 'medium',
      'title', 'Box from ' || r.vendor || ' (' || r.po_number || ') has likely arrived',
      'detail', 'Shipped ' || to_char(r.shipped, 'Mon DD') || coalesce(' by ' || r.carrier, '') || coalesce(', tracking ' || r.tracking, '') ||
                '. Check it in when it''s here.' || coalesce(' Special order for: ' || who || '. Tell them once it''s checked in.', ''),
      'why', 'It shipped 3 or more days ago and the order isn''t checked in yet.',
      'sources', jsonb_build_array(jsonb_build_object('t', 'Shipping notice from ' || r.vendor, 'href', '#/allin')),
      'payload', jsonb_build_object('po_id', r.id, 'po_number', r.po_number, 'vendor', r.vendor, 'customers', who, 'href', '#/receiving')))
      is not null then n := n + 1; end if;
  end loop;
  return n;
end $$;

-- Nightly check 2: one reorder draft per vendor. Plain SQL, no AI. Same rule as "Restock what sold"
-- (reorder_suggestions): sold in 30 days, down to 1 or less, nothing on order. A vendor that already has a draft
-- waiting gets it refreshed instead of a second one.
create or replace function public.ok_job_reorder() returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0; wk text := to_char(now() at time zone 'America/Chicago', 'IYYY-IW'); lines jsonb; copies int; d text;
begin
  for r in
    select vid, vname, jsonb_agg(jsonb_build_object('item_key', k, 'title', title, 'available', avail, 'sold30', sold,
             'qty', greatest(1, least(sold, 6) - greatest(avail, 0))) order by sold desc) as items
    from (
      select s.*,
        (select coalesce(sum(l.qty), 0) from public.shopify_order_lines l where l.variant_id = any(s.variants) and l.day >= current_date - 30 and not l.cancelled) as sold,
        (select coalesce(sum(pl.qty), 0) from public.purchase_order_lines pl join public.purchase_orders po on po.id = pl.po_id
          where pl.item_key = s.k and po.status in ('draft','sent','confirmed')) as on_order
      from (
        select public.shopify_item_key(sv.barcode, sv.sku) as k, max(sv.product_title) as title, sum(sv.available) as avail,
               a.vendor_id as vid, max(v.name) as vname, array_agg(sv.variant_id) as variants
        from public.shopify_variants sv
        join public.vendor_aliases a on lower(a.shopify_vendor) = lower(trim(sv.vendor))
        join public.vendors v on v.id = a.vendor_id
        where coalesce(sv.tracked, true) and coalesce(sv.status, 'ACTIVE') = 'ACTIVE'
        group by 1, a.vendor_id) s
      where s.k is not null and s.avail <= 1 and exists (select 1 from public.catalog_titles c where c.item_key = s.k)) t
    where sold > 0 and on_order = 0
    group by vid, vname
  loop
    lines := (select jsonb_agg(x) from (select x from jsonb_array_elements(r.items) x limit 40) q);
    copies := (select sum((x ->> 'qty')::int) from jsonb_array_elements(lines) x);
    d := (select string_agg((x ->> 'qty') || ' × ' || (x ->> 'title') || ' (' || (x ->> 'sold30') || ' sold, ' || (x ->> 'available') || ' left)', E'\n')
          from (select x from jsonb_array_elements(lines) x limit 8) q);
    if jsonb_array_length(lines) > 8 then d := d || E'\n…and ' || (jsonb_array_length(lines) - 8) || ' more'; end if;
    update public.ok_items set payload = jsonb_build_object('vendor_id', r.vid, 'vendor', r.vname, 'lines', lines),
        title = 'Reorder draft for ' || r.vname || ': ' || jsonb_array_length(lines) || ' titles, ' || copies || ' copies', detail = d, made_at = now()
      where job = 'reorder' and status = 'waiting' and payload ->> 'vendor_id' = r.vid::text;
    if found then continue; end if;
    if public.ok_item_add(jsonb_build_object('job', 'reorder', 'ref', 'reo:' || r.vid || ':' || wk, 'min_rank', 3, 'confidence', 'high',
      'title', 'Reorder draft for ' || r.vname || ': ' || jsonb_array_length(lines) || ' titles, ' || copies || ' copies',
      'detail', d,
      'why', 'Each sold in the last 30 days, is down to 1 or less in Shopify, and isn''t on any order yet. Copies = what sold (up to 6) minus what''s left.',
      'sources', jsonb_build_array(jsonb_build_object('t', 'Live Shopify stock and sales', 'href', '#/orders')),
      'payload', jsonb_build_object('vendor_id', r.vid, 'vendor', r.vname, 'lines', lines))) is not null then n := n + 1; end if;
  end loop;
  return n;
end $$;

-- Weekly: one title worth an ad. Plain SQL, no AI. On the shelf now (4+), sold 2 or more in 90 days so people do want
-- it, leaves at least 40% after its cost, enough copies that a $20 ad could pay for itself, not suggested in 8 weeks.
create or replace function public.ok_job_ads() returns int
language plpgsql security definer set search_path = public as $$
declare r record; need int;
begin
  if exists (select 1 from public.ok_items where job = 'ads' and (status = 'waiting' or made_at > now() - interval '6 days')) then return 0; end if;
  select * into r from (
    select v.product_id, max(v.product_title) as title, min(v.price) as price, max(c.cost) as cost, sum(v.available)::int as avail,
           (select coalesce(sum(l.qty), 0)::int from public.shopify_order_lines l
             where l.variant_id = any(array_agg(v.variant_id)) and l.day >= current_date - 90 and not l.cancelled) as sold
    from public.shopify_variants v join public.shopify_costs c on c.inventory_item_id = v.inventory_item_id
    where coalesce(v.status, 'ACTIVE') = 'ACTIVE' and coalesce(v.tracked, true) and v.product_id is not null and nullif(trim(v.product_title), '') is not null
      and v.price > 0 and c.cost > 0 and v.price - c.cost >= v.price * 0.4
    group by v.product_id) t
  where avail >= 4 and sold >= 2 and ceil(20 / (price - cost)) <= avail
    and not exists (select 1 from public.ok_items i where i.job = 'ads' and i.payload ->> 'product_id' = t.product_id::text and i.made_at > now() - interval '56 days')
  order by least(avail, sold) * (price - cost) desc, title limit 1;
  if r.product_id is null then return 0; end if;
  need := ceil(20 / (r.price - r.cost));
  return case when public.ok_item_add(jsonb_build_object('job', 'ads', 'ref', 'ad:' || r.product_id || ':' || to_char(now() at time zone 'America/Chicago', 'IYYY-IW'),
    'min_rank', 3, 'confidence', 'medium', 'title', 'Tell people about ' || left(r.title, 150),
    'why', r.sold || ' sold in 90 days and ' || r.avail || ' are on the shelf. A $20 ad pays for itself after ' || need || ' extra ' || case when need = 1 then 'sale.' else 'sales.' end,
    'sources', jsonb_build_array(jsonb_build_object('t', 'Live Shopify stock, price and cost')),
    'payload', jsonb_build_object('product_id', r.product_id, 'title', r.title, 'price', r.price, 'cost', r.cost, 'available', r.avail, 'sold90', r.sold, 'usd', 20, 'days', 4)))
    is null then 0 else 1 end;
end $$;

-- the free nightly checks, as the owner set them (server key or the owner's "Run now")
create or replace function public.ok_run_jobs() returns jsonb
language plpgsql security definer set search_path = public as $$
declare j jsonb; a int := 0; r int := 0; d int := 0;
begin
  select jobs into j from public.ok_settings where id = 1;
  if coalesce((j ->> 'arrivals')::boolean, true) then a := public.ok_job_arrivals(); end if;
  if coalesce((j ->> 'reorder')::boolean, true) then r := public.ok_job_reorder(); end if;
  if coalesce((j ->> 'ads')::boolean, true) then d := public.ok_job_ads(); end if;
  insert into public.ok_log (who, action, note) values (public.ok_me(), 'run', 'Free checks: ' || a || ' arrivals, ' || r || ' reorder drafts, ' || d || ' ads');
  return jsonb_build_object('arrivals', a, 'reorder', r, 'ads', d);
end $$;

create or replace function public.ok_run_now() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if public.my_role() is distinct from 'owner' then raise exception 'owner-only'; end if;
  return public.ok_run_jobs();
end $$;

-- what's waiting at my level, newest first; p_all adds the last 7 days of decided ones (for Undo)
create or replace function public.ok_list(p_all boolean default false) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r int := public.role_rank(public.my_role()); fixes int := 0; drafts int := 0;
begin
  if not public.is_desk_member() or r < 2 then raise exception 'lead-only'; end if;
  if r >= 3 then begin
    select count(*) into fixes from public.product_fixes where status in ('open','failed') and kind <> 'check';
  exception when undefined_table then fixes := 0; end; end if;
  begin
    select count(*) into drafts from public.ai_drafts where status = 'waiting' and (kind <> 'expense' or r >= 3);
  exception when undefined_table then drafts := 0; end;
  return jsonb_build_object(
    'items', coalesce((select jsonb_agg(to_jsonb(i) order by i.status = 'waiting' desc, i.made_at desc) from (
      select * from public.ok_items i where i.min_rank <= r
        and (i.status = 'waiting' or (p_all and i.decided_at > now() - interval '7 days'))
      order by i.made_at desc limit 200) i), '[]'::jsonb),
    'fixes', fixes, 'drafts', drafts, 'rank', r);
end $$;

-- OK or No. p_fix: the person's changes (reorder: {"lines":[{item_key, qty}]}; receipts: the fields they edited).
-- p_result: what the app did for kinds it applies itself (receipts: {"exp_id": "..."}), kept for undo.
create or replace function public.ok_decide(p_id bigint, p_ok boolean, p_fix jsonb default null, p_result jsonb default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare i public.ok_items; r int := public.role_rank(public.my_role()); ln jsonb; q int; po uuid; done jsonb := '[]'::jsonb; skipped int := 0; v uuid;
begin
  if not public.is_desk_member() or r < 2 then raise exception 'lead-only'; end if;
  select * into i from public.ok_items where id = p_id for update;
  if i.id is null then raise exception 'not-found'; end if;
  if i.min_rank > r then raise exception 'manager-only'; end if;
  if i.status <> 'waiting' then raise exception 'already-%', i.status; end if;
  if p_result is not null and length(p_result::text) > 2000 then raise exception 'result-too-big'; end if;

  if not p_ok then
    update public.ok_items set status = 'no', decided_by = public.ok_me(), decided_at = now() where id = p_id returning * into i;
    insert into public.ok_log (who, item_id, action, note) values (public.ok_me(), p_id, 'no', left(i.title, 300));
    return to_jsonb(i);
  end if;

  if i.job = 'reorder' then
    v := (i.payload ->> 'vendor_id')::uuid;
    for ln in select x from jsonb_array_elements(coalesce(p_fix -> 'lines', i.payload -> 'lines')) x loop
      q := coalesce((ln ->> 'qty')::int, 0);
      if q < 1 then continue; end if;
      if q > 99 then raise exception 'qty-too-big'; end if;
      -- only titles that were in Claude's draft: a fix can change how many, never add something new
      if not exists (select 1 from jsonb_array_elements(i.payload -> 'lines') o where o ->> 'item_key' = ln ->> 'item_key') then raise exception 'not-in-draft'; end if;
      if not exists (select 1 from public.catalog_titles c where c.item_key = ln ->> 'item_key') then skipped := skipped + 1; continue; end if;
      po := public.add_to_order(v, ln ->> 'item_key', q, 'Reorder draft, OK by ' || coalesce(public.my_name(), public.ok_me()));
      done := done || jsonb_build_object('item_key', ln ->> 'item_key', 'qty', q);
    end loop;
    if jsonb_array_length(done) = 0 then raise exception 'nothing-to-add'; end if;
    p_result := jsonb_build_object('po_id', po, 'lines', done, 'skipped', skipped);
  end if;

  update public.ok_items set status = 'ok', decided_by = public.ok_me(), decided_at = now(), result = p_result where id = p_id returning * into i;
  insert into public.ok_log (who, item_id, action, note)
    values (public.ok_me(), p_id, case when p_fix is null then 'ok' else 'fix' end, left(i.title, 300));
  return to_jsonb(i);
end $$;

-- Take back an OK within 7 days. A reorder comes off its vendor's order while that order is still a draft; for the
-- kinds the app applied (an expense) the app removes its entry first, then calls this. The item waits again.
create or replace function public.ok_undo(p_id bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare i public.ok_items; r int := public.role_rank(public.my_role()); ln jsonb; st text;
begin
  if not public.is_desk_member() or r < 2 then raise exception 'lead-only'; end if;
  select * into i from public.ok_items where id = p_id for update;
  if i.id is null then raise exception 'not-found'; end if;
  if i.min_rank > r then raise exception 'manager-only'; end if;
  if i.status <> 'ok' then raise exception 'not-ok'; end if;
  if i.decided_at < now() - interval '7 days' then raise exception 'too-old'; end if;
  if i.job = 'reorder' and i.result ? 'po_id' then
    select status into st from public.purchase_orders where id = (i.result ->> 'po_id')::uuid for update;
    if st is distinct from 'draft' then raise exception 'already-sent'; end if;
    for ln in select x from jsonb_array_elements(i.result -> 'lines') x loop
      -- the line may also hold copies someone added by hand: take off only what this OK added
      delete from public.purchase_order_lines
        where po_id = (i.result ->> 'po_id')::uuid and item_key = ln ->> 'item_key' and qty <= (ln ->> 'qty')::int;
      update public.purchase_order_lines set qty = qty - (ln ->> 'qty')::int
        where po_id = (i.result ->> 'po_id')::uuid and item_key = ln ->> 'item_key';
    end loop;
  end if;
  update public.ok_items set status = 'waiting', decided_by = null, decided_at = null, result = null where id = p_id returning * into i;
  insert into public.ok_log (who, item_id, action, note) values (public.ok_me(), p_id, 'undo', left(i.title, 300));
  return to_jsonb(i);
end $$;

create or replace function public.ok_log_list() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('at', l.at, 'who', l.who, 'action', l.action, 'note', l.note, 'item_id', l.item_id) order by l.at desc, l.id desc), '[]'::jsonb)
  from (select * from public.ok_log order by at desc, id desc limit 200) l
  where public.role_rank(public.my_role()) >= 3 $$;

-- Timer: free checks at 1:10 AM Central, then the nightly function (receipts, inside the cap) at 1:15 AM.
-- The function reads the same key as the mailbox timer; with no Shopify connection yet, it does nothing.
create or replace function public.ok_nightly_tick() returns void
language plpgsql security definer set search_path = public as $$
declare k text;
begin
  select cron_key into k from public.shopify_conn where id = 1;
  if k is null or public.fn_url('') is null then return; end if;
  perform net.http_post(
    url := public.fn_url('claude-nightly'),
    headers := jsonb_build_object('Content-Type','application/json','x-sync-key', k),
    body := '{"action":"nightly"}'::jsonb, timeout_milliseconds := 120000);
end $$;
revoke all on function public.ok_nightly_tick() from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname in ('ok-free-checks', 'claude-nightly');
    perform cron.schedule('ok-free-checks', '10 7 * * *', 'select public.ok_run_jobs()');
    perform cron.schedule('claude-nightly', '15 7 * * *', 'select public.ok_nightly_tick()');
  end if;
end $$;

revoke all on function public.ok_me() from public, anon;
revoke all on function public.ok_budget() from public, anon;
revoke all on function public.ok_settings_get() from public, anon;
revoke all on function public.ok_settings_set(jsonb) from public, anon;
revoke all on function public.ok_spend_add(text, text, int, int, numeric) from public, anon, authenticated;
revoke all on function public.ok_item_add(jsonb) from public, anon, authenticated;
revoke all on function public.ok_note(text, text) from public, anon, authenticated;
revoke all on function public.ok_job_arrivals() from public, anon, authenticated;
revoke all on function public.ok_job_reorder() from public, anon, authenticated;
revoke all on function public.ok_job_ads() from public, anon, authenticated;
revoke all on function public.ok_run_jobs() from public, anon, authenticated;
revoke all on function public.ok_run_now() from public, anon;
revoke all on function public.ok_list(boolean) from public, anon;
revoke all on function public.ok_decide(bigint, boolean, jsonb, jsonb) from public, anon;
revoke all on function public.ok_undo(bigint) from public, anon;
revoke all on function public.ok_log_list() from public, anon;
grant execute on function public.ok_me() to authenticated;
grant execute on function public.ok_budget() to authenticated;
grant execute on function public.ok_settings_get() to authenticated;
grant execute on function public.ok_settings_set(jsonb) to authenticated;
grant execute on function public.ok_run_now() to authenticated;
grant execute on function public.ok_list(boolean) to authenticated;
grant execute on function public.ok_decide(bigint, boolean, jsonb, jsonb) to authenticated;
grant execute on function public.ok_undo(bigint) to authenticated;
grant execute on function public.ok_log_list() to authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.ok_budget() to service_role;
    grant execute on function public.ok_spend_add(text, text, int, int, numeric) to service_role;
    grant execute on function public.ok_item_add(jsonb) to service_role;
    grant execute on function public.ok_note(text, text) to service_role;
    grant execute on function public.ok_run_jobs() to service_role;
    grant select, update on public.ok_items to service_role;
    grant select on public.ok_settings to service_role;
    grant select, insert, update on public.ok_seen to service_role;
  end if;
end $$;

select public.ok_budget() is not null as ok_list_ready;

-- ######################################################################
-- ai-budget.sql
-- ######################################################################
-- AI budget: hold the cost before a call, settle it after (Dec 24 2026). Needs okay.sql first. Running it again is safe.
--
-- Before this, a call was only written down once it was over, so many calls sent at the same moment all saw the same
-- money left and could run past the month's cap. And one login could use up the whole store's month.
--   ai_reserve  : before a call. Writes the most it could cost into ai_spend, one call at a time, or says no.
--   ai_settle   : after it. Swaps in the real cost. With no cost (Claude never answered) the hold is taken away.
--   Both are for the server functions only (_shared/aimeter.mjs); nobody signed in can call them.
-- "cap" and "share" mean the money is spent (the app then shows its by-hand way). "busy" means it is only held by calls
-- still running, so trying again in a minute works.
-- A hold is a normal ai_spend row, so ok_budget() and the owner's screens count it without any change. A call that
-- died halfway keeps its hold: Claude may well have charged for it.
-- One person's share: a login below store manager can use a quarter of the month's budget (ai_person_share). Work that
-- runs by itself (the nightly job, the phone line, vendor mail) has no login and no share.

alter table public.ai_spend add column if not exists email text check (length(email) <= 254);
alter table public.ai_spend add column if not exists held boolean not null default false;
create index if not exists ai_spend_email_at on public.ai_spend (email, at desc) where email is not null;

create or replace function public.ai_person_share() returns numeric language sql immutable as $$ select 0.25 $$;

create or replace function public.ai_reserve(p_job text, p_model text, p_usd numeric, p_email text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare cap numeric; spent numeric; mine numeric; held_all numeric; held_mine numeric; share numeric; r text; want numeric := greatest(0.0001, coalesce(p_usd, 0));
        em text := nullif(lower(trim(coalesce(p_email, ''))), ''); new_id bigint; m0 timestamptz;
begin
  -- one at a time, so two calls can't both be promised the last of the money
  perform pg_advisory_xact_lock(hashtext('ai_spend'));
  select least(cap_usd, plan_usd) into cap from public.ok_settings where id = 1;
  if cap is null then return jsonb_build_object('ok', true, 'id', null); end if;
  m0 := date_trunc('month', now() at time zone 'America/Chicago') at time zone 'America/Chicago';
  -- a hold older than 15 minutes belongs to a call that died, so it counts as spent
  select coalesce(sum(usd), 0), coalesce(sum(usd) filter (where email = em), 0),
         coalesce(sum(usd) filter (where held and at > now() - interval '15 minutes'), 0),
         coalesce(sum(usd) filter (where email = em and held and at > now() - interval '15 minutes'), 0)
    into spent, mine, held_all, held_mine from public.ai_spend where at >= m0;
  if spent + want > cap then
    return jsonb_build_object('ok', false, 'why', case when spent - held_all + want > cap then 'cap' else 'busy' end, 'left', greatest(0, round(cap - spent, 2)));
  end if;
  if em is not null then
    select role into r from public.desk_members where lower(email) = em;
    share := cap * public.ai_person_share();
    if public.role_rank(r) < 3 and mine + want > share then
      return jsonb_build_object('ok', false, 'why', case when mine - held_mine + want > share then 'share' else 'busy' end, 'left', greatest(0, round(share - mine, 2)));
    end if;
  end if;
  insert into public.ai_spend (job, model, usd, email, held) values (left(p_job, 40), left(p_model, 60), want, em, true) returning id into new_id;
  return jsonb_build_object('ok', true, 'id', new_id, 'left', round(cap - spent - want, 2));
end $$;

create or replace function public.ai_settle(p_id bigint, p_model text, p_in int, p_out int, p_usd numeric) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_usd is null then delete from public.ai_spend where id = p_id and held; return; end if;
  update public.ai_spend set model = left(coalesce(p_model, model), 60), in_tok = greatest(0, coalesce(p_in, 0)),
    out_tok = greatest(0, coalesce(p_out, 0)), usd = greatest(0, p_usd), held = false
  where id = p_id and held;
end $$;

revoke all on public.ai_spend from anon, authenticated;
revoke all on function public.ai_person_share() from public, anon, authenticated;
revoke all on function public.ai_reserve(text, text, numeric, text) from public, anon, authenticated;
revoke all on function public.ai_settle(bigint, text, int, int, numeric) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.ai_reserve(text, text, numeric, text) to service_role;
    grant execute on function public.ai_settle(bigint, text, int, int, numeric) to service_role;
  end if;
end $$;


-- ######################################################################
-- household.sql
-- ######################################################################
-- Household money (#/household) for Downtown Stube (Supabase project "shop-steady").
-- Supabase > SQL Editor > New query > paste > Run. Running it again is safe. Already in go-live-everything.sql.
--
--   household : the owner's own money: bare-minimum costs, income, a partner's side, life events.
--               OWNER ONLY: store managers and staff can never read or save it.
--   bizplan, building, loanready : the Business plan, Your building and Get loan-ready answers (Dec 20, round 54:
--               owners lost them on a new device). OWNER ONLY, like household.
--   compare, checkup : back in the list (rentals.sql had dropped them, so they never left the device).
-- The app only shares these areas once this file has run (it asks the database first); until then it stays on the
-- owner's device. The read policy and save_doc already check these two lists, so nothing else changes.

create or replace function public.private_doc(k text) returns boolean language sql immutable as $$
  select k in ('pay','trips','writeoffs','costs','safe','staffnotes','hr','decisions','payroll','opps','handmoney','exp','cashflow','custmem','compare','checkup','stays','household','bizplan','building','loanready') $$;
grant execute on function public.private_doc(text) to authenticated;

create or replace function public.owner_doc(k text) returns boolean language sql immutable as $$
  select k in ('payroll','duties','household','bizplan','building','loanready') $$;
grant execute on function public.owner_doc(text) to authenticated;

select public.owner_doc('household') as household_owner_only;

-- ######################################################################
-- social-hub.sql
-- ######################################################################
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

-- ######################################################################
-- team-voice.sql
-- ######################################################################
-- Team voice (Dec 24 2026): what staff say to the store, kept where only the right people can read it.
-- Until now every post sat in the shared 'voice' area, which every signed-in phone downloads, so a gripe with a name on
-- it reached every coworker's device even though the screen hid it. New posts go in their own table instead.
-- Who can read what:
--   the person who wrote it   their own posts and the answers (by login, or by a private key kept on their device)
--   store manager             posts sent to "manager and owner"
--   owner                     all of them, including "owner only" (a manager is not told those exist)
--   everyone on the team      only "You said, we did": a line the manager or owner writes, with no names
-- A post without a name stores no login, no name and no time of day, only the date. The table is left out of the change
-- log on purpose, because the log would record who sent it. Nobody reads or writes the table directly: only through
-- the functions here. Running it again is safe.

create table if not exists public.team_voice (
  id        uuid primary key default gen_random_uuid(),
  site      text not null default 'main',
  day       date not null default (now() at time zone 'America/Chicago')::date,
  kind      text not null check (kind in ('idea','concern','want','gripe','question','praise','checkin')),
  topic     text not null default 'other',
  said      text not null check (length(said) between 1 and 4000),
  fix       text check (fix is null or length(fix) <= 600),
  often     text check (often is null or often in ('once','some','always')),
  score     int check (score is null or score between 1 and 5),
  serious   text check (serious is null or serious in ('threat','harass','unfair','danger','wages','theft','self')),
  to_who    text not null default 'both' check (to_who in ('both','owner')),
  guess     jsonb not null default '{}'::jsonb,   -- what the sorting suggested (cost, undo, helps, fit, rule)
  by_email  text,
  by_name   text,
  key_hash  text,                                 -- fingerprint of the key on the writer's device
  status    text not null default 'open' check (status in ('open','answered','settled')),
  passed_on date,                                 -- sent up to the owner
  pass_note text,
  seen_on   date,
  answer    jsonb,                                -- {outcome, why, by, day, again}
  thread    jsonb not null default '[]'::jsonb,   -- what was said before the latest answer
  board     text check (board is null or length(board) <= 300),
  board_on  date
);
create index if not exists team_voice_site_day on public.team_voice (site, day desc);
alter table public.team_voice enable row level security;
revoke all on public.team_voice from anon, authenticated;
-- no policies on purpose: with row level security on and no policy, the web can't reach the table at all

create or replace function public.voice_day() returns date language sql stable as $$
  select (now() at time zone 'America/Chicago')::date $$;

create or replace function public.voice_hash(p_key text) returns text language sql immutable as $$
  select case when length(coalesce(p_key, '')) >= 20 then encode(sha256(convert_to(p_key, 'UTF8')), 'hex') end $$;

-- may this login read this post as the store? owner: all; manager: not the owner-only ones
create or replace function public.voice_can(p_to text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() = 'owner' or (public.role_rank(public.my_role()) >= 3 and p_to = 'both'), false) $$; -- never null: "not null" lets people through
revoke all on function public.voice_can(text) from public, anon, authenticated;

create or replace function public.voice_send(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare anon boolean := coalesce((p ->> 'anon')::boolean, false); shared boolean := coalesce((p ->> 'shared')::boolean, false);
        st text := coalesce(nullif(left(p ->> 'site', 40), ''), 'main'); new_id uuid; n int;
begin
  if not public.is_desk_member() then raise exception 'not-member'; end if;
  if length(trim(coalesce(p ->> 'said', ''))) = 0 then raise exception 'Write something first'; end if;
  select count(*) into n from public.team_voice where site = st and day = public.voice_day();
  if n >= 300 then raise exception 'Too many posts today. Please tell someone in person.'; end if;
  insert into public.team_voice (site, kind, topic, said, fix, often, score, serious, to_who, guess, by_email, by_name, key_hash)
  values (st, coalesce(p ->> 'kind', 'idea'), left(coalesce(nullif(p ->> 'topic', ''), 'other'), 20), left(trim(p ->> 'said'), 4000),
          nullif(left(trim(coalesce(p ->> 'fix', '')), 600), ''), nullif(p ->> 'often', ''), (p ->> 'score')::int,
          nullif(p ->> 'serious', ''), case when p ->> 'to' = 'owner' then 'owner' else 'both' end,
          case when jsonb_typeof(p -> 'guess') = 'object' and length((p -> 'guess')::text) < 600 then p -> 'guess' else '{}'::jsonb end,
          -- a shared store tablet has one login for everybody, so there the name is who tapped in and no login is kept
          case when not anon and not shared then lower(auth.jwt() ->> 'email') end,
          case when not anon then left(case when shared then coalesce(p ->> 'name', 'Store tablet') else coalesce(public.my_name(), p ->> 'name') end, 80) end,
          public.voice_hash(p ->> 'key'))
  returning id into new_id;
  return new_id;
end $$;
revoke all on function public.voice_send(jsonb) from public, anon;
grant execute on function public.voice_send(jsonb) to authenticated;

-- one post as the app reads it. The writer never sees the sorting; the store never sees the login or the key.
create or replace function public.voice_json(v public.team_voice, p_store boolean) returns jsonb language sql stable as $$
  select jsonb_build_object('id', v.id, 'day', v.day, 'kind', v.kind, 'topic', v.topic, 'said', v.said, 'fix', v.fix,
      'often', v.often, 'score', v.score, 'serious', v.serious, 'to', v.to_who, 'by', v.by_name, 'status', v.status,
      'seen', v.seen_on, 'answer', v.answer, 'thread', v.thread)
    || case when p_store then jsonb_build_object('guess', v.guess, 'passed', v.passed_on, 'pass_note', v.pass_note, 'board', v.board) else '{}'::jsonb end $$;
revoke all on function public.voice_json(public.team_voice, boolean) from public, anon, authenticated;

create or replace function public.voice_is_mine(v public.team_voice, p_keys text[], p_shared boolean) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_desk_member() and (
    (not coalesce(p_shared, false) and v.by_email is not null and v.by_email = lower(auth.jwt() ->> 'email'))
    or (v.key_hash is not null and v.key_hash in (select public.voice_hash(k) from unnest(p_keys) k))) $$;
revoke all on function public.voice_is_mine(public.team_voice, text[], boolean) from public, anon, authenticated;

create or replace function public.voice_mine(p_site text, p_keys text[], p_shared boolean) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(public.voice_json(v, false) order by v.day desc, v.id), '[]'::jsonb)
    from public.team_voice v where v.site = p_site and v.day > public.voice_day() - 365 and public.voice_is_mine(v, p_keys, p_shared) $$;
revoke all on function public.voice_mine(text, text[], boolean) from public, anon;
grant execute on function public.voice_mine(text, text[], boolean) to authenticated;

create or replace function public.voice_list(p_site text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if public.role_rank(public.my_role()) < 3 then raise exception 'manager-only'; end if;
  return (select coalesce(jsonb_agg(public.voice_json(v, true) order by v.day desc, v.id), '[]'::jsonb)
    from public.team_voice v where v.site = p_site and v.day > public.voice_day() - 365 and public.voice_can(v.to_who));
end $$;
revoke all on function public.voice_list(text) from public, anon;
grant execute on function public.voice_list(text) to authenticated;

create or replace function public.voice_seen(p_ids uuid[]) returns void
language sql security definer set search_path = public as $$
  update public.team_voice set seen_on = public.voice_day() where id = any(p_ids) and seen_on is null and public.voice_can(to_who) $$;
revoke all on function public.voice_seen(uuid[]) from public, anon;
grant execute on function public.voice_seen(uuid[]) to authenticated;

-- every answer needs a reason, so a "no" always comes with its why
create or replace function public.voice_answer(p_id uuid, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare v public.team_voice;
begin
  select * into v from public.team_voice where id = p_id for update;
  if v.id is null or not public.voice_can(v.to_who) then raise exception 'not-found'; end if;
  -- the person it is about may be the manager, so only the owner closes these
  if v.serious in ('threat','harass','unfair','wages','theft') and public.my_role() is distinct from 'owner' then raise exception 'The owner answers this one'; end if;
  if coalesce(p ->> 'outcome', '') not in ('doing','trying','talk','notnow','no') then raise exception 'Pick an answer'; end if;
  if length(trim(coalesce(p ->> 'why', ''))) < 10 then raise exception 'Say why, in a sentence'; end if;
  update public.team_voice set
    thread = case when v.answer is null then v.thread else v.thread || jsonb_build_array(v.answer || '{"who":"store"}'::jsonb) end,
    answer = jsonb_build_object('outcome', p ->> 'outcome', 'why', left(trim(p ->> 'why'), 1000), 'by', public.my_name(),
                                'day', public.voice_day(), 'again', nullif(p ->> 'again', '')::date),
    status = 'answered', seen_on = coalesce(seen_on, public.voice_day()),
    board = coalesce(nullif(left(trim(coalesce(p ->> 'board', '')), 300), ''), board),
    board_on = case when nullif(trim(coalesce(p ->> 'board', '')), '') is not null then public.voice_day() else board_on end
  where id = p_id;
end $$;
revoke all on function public.voice_answer(uuid, jsonb) from public, anon;
grant execute on function public.voice_answer(uuid, jsonb) to authenticated;

create or replace function public.voice_pass(p_id uuid, p_note text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.team_voice set passed_on = public.voice_day(), pass_note = nullif(left(trim(coalesce(p_note, '')), 600), '')
   where id = p_id and public.voice_can(to_who);
  if not found then raise exception 'not-found'; end if;
end $$;
revoke all on function public.voice_pass(uuid, text) from public, anon;
grant execute on function public.voice_pass(uuid, text) to authenticated;

-- the writer: "that settles it", or "not yet", which opens it again and sends it up to the owner
create or replace function public.voice_reply(p_id uuid, p_keys text[], p_shared boolean, p_settled boolean, p_text text) returns void
language plpgsql security definer set search_path = public as $$
declare v public.team_voice; t text := nullif(left(trim(coalesce(p_text, '')), 1000), '');
begin
  select * into v from public.team_voice where id = p_id for update;
  if v.id is null or not public.voice_is_mine(v, p_keys, p_shared) then raise exception 'not-found'; end if;
  if v.answer is null then raise exception 'Not answered yet'; end if;
  if p_settled then update public.team_voice set status = 'settled' where id = p_id; return; end if;
  if t is null then raise exception 'Say what is still wrong'; end if;
  update public.team_voice set status = 'open', passed_on = public.voice_day(), answer = null,
    thread = v.thread || jsonb_build_array(v.answer || '{"who":"store"}'::jsonb, jsonb_build_object('who', 'team', 'text', t, 'day', public.voice_day()))
  where id = p_id;
end $$;
revoke all on function public.voice_reply(uuid, text[], boolean, boolean, text) from public, anon;
grant execute on function public.voice_reply(uuid, text[], boolean, boolean, text) to authenticated;

-- the writer can take a post back until someone at the store has opened it
create or replace function public.voice_takeback(p_id uuid, p_keys text[], p_shared boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.team_voice v where v.id = p_id and v.seen_on is null and v.answer is null and public.voice_is_mine(v, p_keys, p_shared);
  if not found then raise exception 'Someone has already read this one, so it can''t be taken back.'; end if;
end $$;
revoke all on function public.voice_takeback(uuid, text[], boolean) from public, anon;
grant execute on function public.voice_takeback(uuid, text[], boolean) to authenticated;

create or replace function public.voice_board(p_site text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('day', x.board_on, 't', x.board) order by x.board_on desc), '[]'::jsonb)
    from (select board_on, board from public.team_voice where site = p_site and board is not null and public.is_desk_member()
          order by board_on desc limit 12) x $$;
revoke all on function public.voice_board(text) from public, anon;
grant execute on function public.voice_board(text) to authenticated;


-- ######################################################################
-- takeout.sql
-- ######################################################################
-- "Download all your data" (Dec 24 2026, app/takeout.js). The app's own copy on a device left out photos, business papers,
-- supplier orders, team posts and the OK list, and several of those tables can't be read directly by any login. These
-- two functions hand the OWNER every record the store has made, a page at a time. Read only; nothing is changed.
-- Two-step sign-in still counts: my_role() is not 'owner' until it is done.
-- Never handed out: keys, tokens, PINs, door codes, who sent a team post with no name, and the app's own counters (see takeout_left_out).
-- A new table must be added to one of the two lists; tests/sql/takeout-test.sql fails until it is.
-- table -> columns that stay behind
create or replace function public.takeout_tables() returns jsonb language sql immutable as $$
  select '{
    "ai_connect_settings":[], "ai_drafts":[], "ai_tool_log":[], "app_docs":[], "app_photos":[], "audit_log":[], "auto_receipts":[],
    "books_assets":[], "books_inventory":[], "books_loan_payments":[], "books_loans":[], "books_years":[],
    "business_papers":[], "business_profile":[], "business_profile_uses":[], "catalog_imports":[], "catalog_titles":["search"],
    "desk_audit":[], "desk_items":[], "desk_members":[], "faire_order_lines":[], "jot_links":["key_hash"], "ok_items":[], "ok_log":[], "ok_settings":[],
    "online_changes":[], "online_rules":[], "order_mail":[], "owner_records":[], "pay_links":[], "phone_callers":[], "phone_calls":[],
    "phone_outbox":[], "phone_requests":[], "phone_settings":[], "product_fix_rules":[], "product_fixes":[],
    "purchase_order_lines":[], "purchase_orders":[], "receipts":[], "rewards_codes":["code"], "rewards_holds":[],
    "rewards_ledger":[], "rewards_members":[], "rewards_pending":[], "rewards_program":[], "shipment_notices":[],
    "shopify_capital_txns":[], "shopify_changes":[], "shopify_costs":[], "shopify_customers":[], "shopify_order_lines":[],
    "shopify_orders":[], "shopify_variants":[], "social_log":[], "social_team":[], "stock_adds":[], "stock_counts":[],
    "store_door_looks":[], "store_facts":[], "store_routines":[], "store_spaces":[], "team_voice":["by_email","key_hash"], "trial_codes":[], "trials":[],
    "vendor_aliases":[], "vendor_before":[], "vendor_discounts":[], "vendor_docs":[], "vendor_mail":[], "vendor_offers":[], "vendors":[]
  }'::jsonb $$;
create or replace function public.takeout_left_out() returns text[] language sql immutable as $$
  select array['shopify_conn','social_accounts','site_settings','push_keys','push_subs','ai_pass','desk_pins','desk_pin_fails','desk_pin_sets','desk_pin_oks','desk_gone','store_doors',
    'project_home','security_settings','setup_applied','backup_runs','app_docs_history','book_lookup_cache','product_lookups',
    'store_fact_keys','shopify_stock_seen','shopify_sync_log','ai_spend','ai_usage','ask_usage','page_assist_cap',
    'page_assist_uses','ok_seen','records_ai','rewards_join_log','jot_seen'] $$;
revoke all on function public.takeout_tables() from public, anon, authenticated;
revoke all on function public.takeout_left_out() from public, anon, authenticated;

-- every part this database has, with how many rows
create or replace function public.takeout_parts() returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare t text; n bigint; r jsonb := '[]';
begin
  if public.my_role() is distinct from 'owner' then raise exception 'owner-only'; end if;
  for t in select k from jsonb_object_keys(public.takeout_tables()) k where to_regclass('public.' || quote_ident(k)) is not null order by k loop
    execute format('select count(*) from public.%I', t) into n;
    r := r || jsonb_build_object('t', t, 'n', n);
  end loop;
  return r;
end $$;

-- one page of one part, in the order of its key so no row is missed or sent twice
create or replace function public.takeout_rows(p_table text, p_from int default 0, p_n int default 500) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare hide text[]; keys text; r jsonb;
begin
  if public.my_role() is distinct from 'owner' then raise exception 'owner-only'; end if;
  if p_table is null or not public.takeout_tables() ? p_table or to_regclass('public.' || quote_ident(p_table)) is null then raise exception 'unknown-part'; end if;
  hide := array(select jsonb_array_elements_text(public.takeout_tables() -> p_table));
  select string_agg(quote_ident(a.attname), ',' order by array_position(i.indkey::int[], a.attnum::int)) into keys
    from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
    where i.indrelid = to_regclass('public.' || quote_ident(p_table)) and i.indisprimary;
  execute format('select coalesce(jsonb_agg(to_jsonb(x) - $1), ''[]''::jsonb) from (select * from public.%I order by %s offset $2 limit $3) x', p_table, coalesce(keys, '1'))
    into r using hide, greatest(coalesce(p_from, 0), 0), least(greatest(coalesce(p_n, 500), 1), 1000);
  return r;
end $$;
revoke all on function public.takeout_parts() from public, anon;
revoke all on function public.takeout_rows(text, int, int) from public, anon;
grant execute on function public.takeout_parts() to authenticated;
grant execute on function public.takeout_rows(text, int, int) to authenticated;

-- the social pictures are public by link, but nobody could list them, so a download could not find them
drop policy if exists "social photos: owner lists" on storage.objects;
create policy "social photos: owner lists" on storage.objects for select to authenticated
  using (bucket_id = 'social-photos' and public.is_owner());

-- ######################################################################
-- pins.sql
-- ######################################################################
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
--   remove_member()   : also ends that person's PIN and door codes (Dec 31).
--   check_pin_level() : what level the server says a person on the team list has, for the shared tablet.
--   check_pin()       : with a name tapped first (the tablet's normal way in), wrong PINs lock that name only, not everyone.
--                       The tablet as a whole still stops after 15 of them. PINs typed with no name are counted apart: 5 misses
--                       stop only those, never a tapped name.
--   pins_who()        : who has a PIN, for any team member (ids only), so the tablet can show the names.
--   Dec 26: set_pin() turns down an easy PIN (1111, 1234, 1212...): 'weak'. A right PIN that is easy marks that person,
--   and pins_weak() lists them for a manager or the owner, so they can change it. A name locks for 15 minutes first.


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

-- Logins the owner took away (Dec 31). Their person's PIN goes too, and with it the door codes and the store tablet, until a
-- manager gives them a new PIN (they still work here) or the login comes back. Kept by a trigger, so every way a login goes counts.
create table if not exists public.desk_gone (email text primary key, at timestamptz not null default now());
alter table public.desk_gone enable row level security;
revoke all on public.desk_gone from public, anon, authenticated;
create or replace function public.member_gone() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then delete from public.desk_gone where email = lower(new.email); return null; end if;
  insert into public.desk_gone (email) values (lower(old.email)) on conflict (email) do update set at = now();
  delete from public.desk_pins d using public.app_docs p, jsonb_each(case when jsonb_typeof(p.data -> 'people') = 'object' then p.data -> 'people' else '{}'::jsonb end) x
   where p.key = 'pay' and d.person_id = x.key and lower(trim(coalesce(nullif(trim(x.value ->> 'email'), ''), x.value ->> 'wasEmail'))) = lower(old.email);
  return null;
end $$;
revoke all on function public.member_gone() from public, anon, authenticated;
drop trigger if exists member_gone on public.desk_members;
create trigger member_gone after insert or delete on public.desk_members for each row execute function public.member_gone();

-- how often a login was unlocked, and how many PINs a login set, today
alter table public.desk_pin_fails add column if not exists clears int not null default 0;
alter table public.desk_pin_fails add column if not exists clears_since timestamptz;
create table if not exists public.desk_pin_sets (
  who   text primary key,
  n     int not null default 0,
  since timestamptz not null default now()
);
-- Misses are counted per login (who = the email, as before), and since Dec 24 also per tapped name on that login and for all
-- names on it together. Those two kinds of row say which login they belong to here; on the older rows it is null.
alter table public.desk_pin_fails add column if not exists login text;
alter table public.desk_pin_sets enable row level security;
revoke all on public.desk_pin_sets from anon, authenticated;

-- The server's own idea of a person's level: the access list when their login is linked on Team, else the team list (which
-- only managers and the owner can set levels on, see secure.sql). Null: not on the list, no longer working here, or their login
-- was taken away and they have no new PIN since. Someone who never had a login works on the tablet as before.
create or replace function public.person_level(p_site text, p_person text) returns text
language plpgsql stable security definer set search_path = public as $$
declare p jsonb; em text; was text; lv text;
begin
  select t.p into p from public.team_rows() t where t.id = p_person and t.site = p_site limit 1;
  if p is null or coalesce(p ->> 'left', '') <> '' or (p ->> 'leaving' ~ '^\d{4}-\d\d-\d\d$' and p ->> 'leaving' < to_char(now() at time zone 'America/Chicago', 'YYYY-MM-DD')) then return null; end if;
  select lower(trim(d.data -> 'people' -> p_person ->> 'email')), lower(trim(d.data -> 'people' -> p_person ->> 'wasEmail')) into em, was from public.app_docs d where d.key = 'pay';
  if coalesce(em, '') <> '' then select m.role into lv from public.desk_members m where m.email = em; end if;
  if lv is null and exists (select 1 from public.desk_gone g where g.email = case when coalesce(em, '') <> '' then em when coalesce(p ->> 'loginOff', '') <> '' then was end
      and not exists (select 1 from public.desk_pins d where d.site = p_site and d.person_id = p_person and d.updated_at >= g.at)) then return null; end if;
  if coalesce(em, '') <> '' then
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

-- An easy PIN: one digit again and again, a straight run up or down, or a repeated pair or three (shifts.js weakPin).
alter table public.desk_pins add column if not exists weak boolean not null default false;
create or replace function public.pin_weak(p text) returns boolean language sql immutable set search_path = public as $$
  select p ~ '^(\d)\1+$' or p ~ '^(\d\d)\1+$' or p ~ '^(\d\d\d)\1$' or position(p in '01234567890') > 0 or position(p in '09876543210') > 0 $$;
-- who has an easy PIN (ids), for a manager or the owner only: a guesser must not learn whose PIN to try first.
-- A manager sees only the PINs they can change (shifts.js canPin): not the owner's, not another manager's, but their own.
create or replace function public.pins_weak(p_site text) returns text[]
language sql stable security definer set search_path = public as $$
  select case when public.role_rank(public.my_role()) >= 3 then
    (select coalesce(array_agg(d.person_id), '{}') from public.desk_pins d where d.site = p_site and d.weak
       and (public.my_role() = 'owner' or not exists (select 1 from public.team_rows() t where t.site = d.site and t.id = d.person_id
         and (t.p ->> 'tier' = 'owner' or public.person_level(t.site, t.id) = 'owner'
              or ((t.p ->> 'tier' = 'manager' or public.person_level(t.site, t.id) = 'manager')
                  and lower(trim(coalesce((select x.data -> 'people' -> t.id ->> 'email' from public.app_docs x where x.key = 'pay'), '')))
                      is distinct from lower(coalesce(auth.jwt() ->> 'email', ''))))))) end $$;
revoke all on function public.pins_weak(text) from public, anon;
grant execute on function public.pins_weak(text) to authenticated;

-- set or change a person's PIN (store manager and owner). Returns ok, bad (not 4 to 6 digits), weak (easy to guess) or taken.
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
  if public.pin_weak(p_pin) then return 'weak'; end if;
  if exists (select 1 from public.desk_pins d where d.site = p_site and d.person_id <> p_person
             and public.pin_matches(d.pin_hash, d.legacy, d.site, p_pin)) then return 'taken'; end if;
  insert into public.desk_pins (site, person_id, pin_hash, legacy, updated_at, weak)
  values (p_site, p_person, crypt(p_pin, gen_salt('bf', 8)), false, now(), false)
  on conflict (site, person_id) do update set pin_hash = excluded.pin_hash, legacy = false, updated_at = now(), weak = false;
  return 'ok';
end $$;
revoke all on function public.set_pin(text, text, text) from public, anon;
grant execute on function public.set_pin(text, text, text) to authenticated;

-- One more miss on a counter. every: how many misses between locks. Each lock is twice as long as the one before (5, 10, 20...
-- minutes, up to a day; one name on the tablet starts at 15), and the count starts over a day after its first miss. Returns the seconds it is locked for, or 0.
create or replace function public.pin_miss(p_who text, p_login text, p_every int) returns int
language plpgsql security definer set search_path = public as $$
declare f public.desk_pin_fails;
begin
  insert into public.desk_pin_fails as x (who, login, fails, since) values (p_who, p_login, 1, now())
  on conflict (who) do update set
    fails = case when x.since < now() - interval '24 hours' then 1 else x.fails + 1 end,
    since = case when x.since < now() - interval '24 hours' then now() else x.since end
  returning * into f;
  if f.fails % p_every <> 0 then return 0; end if;
  update public.desk_pin_fails set locked_until = now() + least(interval '24 hours', interval '1 minute' * case when p_login is not null and p_every = 5 then 15 else 5 end * power(2, least(f.fails / p_every - 1, 12)))
   where who = p_who returning * into f;
  return ceil(extract(epoch from f.locked_until - now()));
end $$;
revoke all on function public.pin_miss(text, text, int) from public, anon, authenticated;

-- Seconds left on a lock, or 0.
create or replace function public.pin_wait(p_who text[]) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(ceil(extract(epoch from max(locked_until) - now())), 0)::int from public.desk_pin_fails where who = any(p_who) and locked_until > now() $$;
revoke all on function public.pin_wait(text[]) from public, anon, authenticated;

-- A manager's or the owner's PIN just matched on this login: remember when, so the save guard can tell a real OK (secure.sql pin_okd).
create or replace function public.pin_noted(p_site text, p_person text) returns void
language plpgsql security definer set search_path = public as $$
declare me text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if coalesce(public.person_level(p_site, p_person), '') not in ('manager','owner') then return; end if;
  delete from public.desk_pin_oks where login = me and at < now() - interval '40 days';
  insert into public.desk_pin_oks (login, site, person_id) values (me, p_site, p_person);
end $$;
revoke all on function public.pin_noted(text, text) from public, anon, authenticated;

-- A PIN with no name tapped: which person has it? {id} on a match, {id:null} on a miss, {locked:seconds} when locked.
-- Nobody can say whose misses these are, so 5 of them make every PIN with no name on this login wait. Names tapped first
-- don't wait on them (Dec 28 2026: a passer-by's 5 wrong PINs under "Someone else" locked the closer's own name out).
create or replace function public.check_pin(p_site text, p_pin text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare me text := lower(coalesce(auth.jwt() ->> 'email', '')); hit public.desk_pins; w int; n int;
begin
  if not public.is_desk_member() then raise exception 'not-member'; end if;
  perform pg_advisory_xact_lock(hashtext('desk-pin:' || me)); -- one guess at a time: many sent at once can't slip in before the lock
  w := public.pin_wait(array[me, me || ' names']);
  if w > 0 then return jsonb_build_object('locked', w); end if;
  if coalesce(p_pin, '') ~ '^\d{4,6}$' then
    select * into hit from public.desk_pins d where d.site = p_site and public.pin_matches(d.pin_hash, d.legacy, d.site, p_pin) limit 1;
  end if;
  if hit.person_id is not null then
    -- a right PIN does not wipe earlier misses: otherwise someone could mix in their own PIN and keep guessing
    if hit.legacy then
      update public.desk_pins set pin_hash = crypt(p_pin, gen_salt('bf', 8)), legacy = false, updated_at = now()
      where site = hit.site and person_id = hit.person_id;
    end if;
    if not hit.weak and public.pin_weak(p_pin) then update public.desk_pins set weak = true where site = hit.site and person_id = hit.person_id; end if;
    perform public.pin_noted(p_site, hit.person_id);
    return jsonb_build_object('id', hit.person_id);
  end if;
  w := public.pin_miss(me, null, 5);
  if w > 0 then return jsonb_build_object('id', null, 'locked', w); end if;
  select fails into n from public.desk_pin_fails where who = me;
  return jsonb_build_object('id', null, 'left', 5 - n % 5);
end $$;
revoke all on function public.check_pin(text, text) from public, anon;
grant execute on function public.check_pin(text, text) to authenticated;

-- A PIN after a name was tapped: is it this person's? Same answers, and someone else's PIN is just a miss. 5 misses lock this
-- name on this login; everyone else taps in as usual. 15 misses over all names make the whole login wait. So a guesser gets
-- about 40 tries a day at one name and about 105 at all of them, out of 10,000 PINs.
create or replace function public.check_pin(p_site text, p_pin text, p_person text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare me text := lower(coalesce(auth.jwt() ->> 'email', '')); whole text := me || ' names'; mine text := me || ' ' || p_site || ' ' || p_person;
        d public.desk_pins; w int; w2 int; n int;
begin
  if not public.is_desk_member() then raise exception 'not-member'; end if;
  perform pg_advisory_xact_lock(hashtext('desk-pin:' || me));
  select * into d from public.desk_pins x where x.site = p_site and x.person_id = p_person;
  if d.person_id is null then return public.check_pin(p_site, p_pin); end if; -- a name with no PIN: nothing to count on
  w := public.pin_wait(array[whole, mine]); -- not me: that row counts PINs typed with no name
  if w > 0 then return jsonb_build_object('locked', w); end if;
  if coalesce(p_pin, '') ~ '^\d{4,6}$' and public.pin_matches(d.pin_hash, d.legacy, d.site, p_pin) then
    if d.legacy then update public.desk_pins set pin_hash = crypt(p_pin, gen_salt('bf', 8)), legacy = false, updated_at = now() where site = d.site and person_id = d.person_id; end if;
    if not d.weak and public.pin_weak(p_pin) then update public.desk_pins set weak = true where site = d.site and person_id = d.person_id; end if;
    -- the right PIN for this name: the misses on it were their own typing, so they stop counting. A guesser who knows only
    -- their own PIN can wipe only the misses on their own name, which were no guesses at anyone.
    delete from public.desk_pin_fails where who = mine and since > now() - interval '24 hours' returning fails into n;
    update public.desk_pin_fails set fails = greatest(0, fails - coalesce(n, 0)) where who = whole;
    perform public.pin_noted(p_site, d.person_id);
    return jsonb_build_object('id', d.person_id);
  end if;
  w := public.pin_miss(mine, me, 5); w2 := public.pin_miss(whole, me, 15);
  if greatest(w, w2) > 0 then return jsonb_build_object('id', null, 'locked', greatest(w, w2)); end if;
  select fails into n from public.desk_pin_fails where who = mine;
  return jsonb_build_object('id', null, 'left', 5 - n % 5);
end $$;
revoke all on function public.check_pin(text, text, text) from public, anon;
grant execute on function public.check_pin(text, text, text) to authenticated;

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
         fails = case when coalesce(f.login, f.who) = me then f.fails else 0 end
    from ok where ok.who = f.who and (f.locked_until > now() or (f.fails > 0 and coalesce(f.login, f.who) <> me))
      and (case when coalesce(f.login, f.who) = me then own and ok.used < 3 else own or ok.used < 3 end);
  get diagnostics n = row_count;
  if n = 0 and exists (select 1 from public.desk_pin_fails where coalesce(login, who) = me and locked_until > now()) then
    raise exception 'You can''t unlock your own login. Wait a few minutes, or ask % to do it.', case when own then 'a store manager' else 'the owner or another manager' end; end if;
  if n = 0 and exists (select 1 from public.desk_pin_fails where locked_until > now()) then
    raise exception 'It was already unlocked 3 times today. Wait a few minutes, or ask the owner.'; end if;
  return n;
end $$;
revoke all on function public.clear_pin_locks() from public, anon;
grant execute on function public.clear_pin_locks() to authenticated;


-- ######################################################################
-- doors.sql
-- ######################################################################
-- Door codes (Dec 26 2026, app/doors.js, #/doors). Codes are easy to forget; this is where to look one up.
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
