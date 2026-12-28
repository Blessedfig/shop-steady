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
