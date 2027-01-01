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

begin;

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

commit;
