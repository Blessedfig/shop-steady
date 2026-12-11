-- online-safe.sql: sell online without the inventory mess (Dec 11 2026).
-- Run after online-store.sql and shelf.sql: Supabase > SQL Editor > New query > paste > Run. Running it again is safe.
--
-- Adds to the online store rules:
--   count_days  : a product only shows online if a shelf count set its number in the last N days (0 = off).
--                 Counts come from Shelf count (stock_counts). Suggested: 60 for the website, 30 for eBay.
--   single_tag  : Shopify tag for one-of-a-kind books kept on the "Online shelf". A tagged product may show with
--                 1 available (the shelf is the buffer), but still needs a photo and, if count_days is on, a count.
-- And the pull loop for online orders:
--   online_pulls : each web order line someone went to pull, Found or Can't find it. A miss also tags the product
--                  "not-online" and hides it (shopify-sync action "online-miss"), so it can't be sold twice.
--   online_pull_list() : web order lines from the last 14 days nobody has pulled yet, plus 5 "Is it there?" spot
--                  checks a day on books that are online now.
--   online_review() gains misses and orders for the last 30 days, so the owner sees the miss rate.

alter table public.online_rules add column if not exists count_days int not null default 0 check (count_days between 0 and 365);
alter table public.online_rules add column if not exists single_tag text not null default 'online-shelf' check (length(single_tag) between 1 and 40);

create or replace function public.online_plan_rows()
returns table (product_id bigint, title text, vendor text, available int, online boolean, want boolean, reason text)
language sql stable security definer set search_path = public as $$
  with r as (select * from public.online_rules where id = 1),
  p as (
    select v.product_id, max(v.product_title) as title, max(v.vendor) as vendor, max(v.product_type) as ptype,
           max(v.category) as category, max(v.tags) as tags, max(v.status) as status,
           bool_and(coalesce(v.tracked, false)) as tracked, sum(greatest(coalesce(v.available, 0), 0))::int as available,
           min(v.price) as price, bool_or(coalesce(v.has_photo, false)) as has_photo,
           bool_or(coalesce(nullif(trim(v.barcode), ''), '') <> '') as has_code, bool_or(v.online) as online,
           (select max(c.at) from public.stock_counts c where c.ok and c.variant_id in (select v2.variant_id from public.shopify_variants v2 where v2.product_id = v.product_id)) as counted_at
    from public.shopify_variants v where v.product_id is not null group by v.product_id),
  j as (
    select p.*, case
      when public.has_tag(p.tags, 'not-online') then 'Tagged not-online'
      when upper(p.status) <> 'ACTIVE' then 'Not active'
      when public.has_tag(p.tags, 'online') then case when p.available >= 1 then null else 'None available' end
      when public.has_tag(p.tags, r.single_tag) then case
        when p.available < 1 then 'None available'
        when r.need_photo and not p.has_photo then 'No photo'
        when r.count_days > 0 and (p.counted_at is null or p.counted_at < now() - make_interval(days => r.count_days)) then 'Not counted in ' || r.count_days || ' days'
        else null end
      when p.ptype = any(r.skip_types) or p.vendor = any(r.skip_vendors)
        or exists (select 1 from unnest(r.skip_categories) c where p.category ilike c || '%')
        or exists (select 1 from unnest(r.skip_tags) t where public.has_tag(p.tags, t)) then 'Does not ship (food, plants, classes, 18+)'
      when not p.tracked then 'Stock not tracked'
      when p.available < r.min_available and not public.has_tag(p.tags, r.single_tag) then 'Fewer than ' || r.min_available || ' available'
      when coalesce(p.price, 0) <= 0 then 'No price'
      when r.count_days > 0 and (p.counted_at is null or p.counted_at < now() - make_interval(days => r.count_days)) then 'Not counted in ' || r.count_days || ' days'
      when r.need_photo and not p.has_photo then 'No photo'
      when r.need_isbn and not p.has_code and (p.ptype ilike 'book%' or p.category ilike 'Media%') then 'Book with no ISBN'
      else null end as why
    from p cross join r)
  select j.product_id, j.title, j.vendor, j.available, j.online, j.why is null, coalesce(j.why, 'Passes every rule') from j $$;
revoke all on function public.online_plan_rows() from public, anon, authenticated;
grant execute on function public.online_plan_rows() to service_role;
create table if not exists public.online_pulls (
  id          bigint generated always as identity primary key,
  line_id     bigint,                 -- shopify_order_lines.line_id; null for a spot check
  order_name  text check (length(order_name) <= 40),
  product_id  bigint,
  variant_id  bigint,
  title       text check (length(title) <= 300),
  kind        text not null default 'order' check (kind in ('order','spot')),
  found       boolean not null,
  note        text check (length(note) <= 300),
  by_email    text default lower(auth.jwt() ->> 'email'),
  at          timestamptz not null default now()
);
create unique index if not exists online_pulls_line on public.online_pulls (line_id) where line_id is not null;
create index if not exists online_pulls_at on public.online_pulls (at desc);
alter table public.online_pulls enable row level security;
revoke all on public.online_pulls from anon, authenticated;
grant select on public.online_pulls to authenticated;
drop policy if exists "desk reads online pulls" on public.online_pulls;
create policy "desk reads online pulls" on public.online_pulls for select to authenticated using (public.role_rank(public.my_role()) >= 1);

-- What the front desk should pull now: unpulled web order lines (14 days) + today's 5 spot checks.
create or replace function public.online_pull_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare out jsonb;
begin
  if public.role_rank(public.my_role()) < 1 then return null; end if;
  select jsonb_build_object(
    'orders', (select coalesce(jsonb_agg(o order by o.at), '[]') from (
        select l.line_id, l.order_name, l.at, l.variant_id, v.product_id, coalesce(v.product_title, l.title) as title, l.qty, v.available, v.sku, v.barcode
        from public.shopify_order_lines l left join public.shopify_variants v on v.variant_id = l.variant_id
        where l.source = 'web' and not l.cancelled and l.at > now() - interval '14 days'
          and not exists (select 1 from public.online_pulls p where p.line_id = l.line_id)
        limit 100) o),
    'spots', (select coalesce(jsonb_agg(s), '[]') from (
        select v.product_id, max(v.product_title) as title, sum(greatest(v.available, 0))::int as available, max(v.sku) as sku, max(v.barcode) as barcode
        from public.shopify_variants v
        where v.online is true and not exists (select 1 from public.online_pulls p where p.kind = 'spot' and p.product_id = v.product_id and p.at > now() - interval '30 days')
        group by v.product_id
        order by md5(v.product_id::text || current_date::text) limit 5) s),
    'done_today', (select count(*) from public.online_pulls where at::date = current_date)
  ) into out;
  return out;
end $$;
revoke all on function public.online_pull_list() from public, anon;
grant execute on function public.online_pull_list() to authenticated;

-- Record a pull or spot check. Found or not; a miss is also sent to shopify-sync "online-miss" by the app.
create or replace function public.online_pull_mark(p jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare nid bigint;
begin
  if public.role_rank(public.my_role()) < 1 then raise exception 'desk-only'; end if;
  insert into public.online_pulls (line_id, order_name, product_id, variant_id, title, kind, found, note)
  values (nullif(p->>'line_id','')::bigint, left(p->>'order_name', 40), nullif(p->>'product_id','')::bigint, nullif(p->>'variant_id','')::bigint,
          left(p->>'title', 300), coalesce(p->>'kind', 'order'), coalesce((p->>'found')::boolean, true), left(p->>'note', 300))
  on conflict (line_id) where line_id is not null do update set found = excluded.found, note = excluded.note, at = now()
  returning id into nid;
  return nid;
end $$;
revoke all on function public.online_pull_mark(jsonb) from public, anon;
grant execute on function public.online_pull_mark(jsonb) to authenticated;

-- Miss rate for the owner (last 30 days).
create or replace function public.online_miss_rate() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.role_rank(public.my_role()) < 3 then null else jsonb_build_object(
    'web_lines', (select count(*) from public.shopify_order_lines where source = 'web' and not cancelled and at > now() - interval '30 days'),
    'pulled', (select count(*) from public.online_pulls where kind = 'order' and at > now() - interval '30 days'),
    'misses', (select count(*) from public.online_pulls where kind = 'order' and not found and at > now() - interval '30 days'),
    'spots', (select count(*) from public.online_pulls where kind = 'spot' and at > now() - interval '30 days'),
    'spot_misses', (select count(*) from public.online_pulls where kind = 'spot' and not found and at > now() - interval '30 days')) end $$;
revoke all on function public.online_miss_rate() from public, anon;
grant execute on function public.online_miss_rate() to authenticated;

-- Owner saves the two new rules.
create or replace function public.online_save_safety(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.my_role() <> 'owner' then raise exception 'owner-only'; end if;
  update public.online_rules set
    count_days = least(365, greatest(0, coalesce((p->>'count_days')::int, count_days))),
    single_tag = coalesce(nullif(left(trim(p->>'single_tag'), 40), ''), single_tag),
    updated_by = lower(coalesce(auth.jwt() ->> 'email', '')), updated_at = now()
  where id = 1;
end $$;
revoke all on function public.online_save_safety(jsonb) from public, anon;
grant execute on function public.online_save_safety(jsonb) to authenticated;
