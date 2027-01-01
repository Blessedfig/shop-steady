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
