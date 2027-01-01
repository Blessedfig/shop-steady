-- "Download all your data" (Dec 24 2026, app/takeout.js). The app's own copy on a device left out photos, business papers,
-- supplier orders, team posts and the OK list, and several of those tables can't be read directly by any login. These
-- two functions hand the OWNER every record the store has made, a page at a time. Read only; nothing is changed.
-- Two-step sign-in still counts: my_role() is not 'owner' until it is done.
-- Never handed out: keys, tokens, PINs, door codes, who sent a team post with no name, and the app's own counters (see takeout_left_out).
-- A new table must be added to one of the two lists; tests/sql/takeout-test.sql fails until it is.
begin;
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
commit;
