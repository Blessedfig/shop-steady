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
