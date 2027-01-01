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
