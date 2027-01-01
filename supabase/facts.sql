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
begin;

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

commit;
