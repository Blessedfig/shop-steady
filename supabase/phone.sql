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
  if k is null then return; end if;
  perform net.http_post(
    url := 'https://rtgpxuiwcdfdpnepfnoy.supabase.co/functions/v1/phone-line?step=tick',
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
