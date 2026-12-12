-- Checks setup-status.sql (run by tests/sql-apply.sh): the owner gets yes/no answers and no secrets; nobody else gets any.
\set ON_ERROR_STOP 1
begin;
insert into public.desk_members (email, role) values ('owner@test.local','owner'), ('desk@test.local','staff')
  on conflict (email) do update set role = excluded.role;
update public.shopify_conn set shop = 'x.myshopify.com', access_token = 'shpat_secret', scope = 'read_products,read_customers' where id = 1;
set local role authenticated;
select set_config('request.jwt.claims', '{"email":"owner@test.local","sub":"00000000-0000-0000-0000-000000000002"}', true);
do $$ declare s jsonb := public.setup_status(); begin
  if s->>'db_version' is null then raise exception 'no db_version'; end if;
  if (s->'shopify'->>'connected')::boolean is not true then raise exception 'shopify should read as connected'; end if;
  if not (s->'shopify'->'missing_scopes') ? 'write_discounts' then raise exception 'missing scopes not listed'; end if;
  if (s->'shopify'->'missing_scopes') ? 'read_customers' then raise exception 'granted scope listed as missing'; end if;
  if s::text ~ 'shpat_secret' then raise exception 'token leaked'; end if;
end $$;
select set_config('request.jwt.claims', '{"email":"desk@test.local","sub":"00000000-0000-0000-0000-000000000003"}', true);
do $$ begin
  begin perform public.setup_status(); raise exception 'staff read setup status'; exception when others then if sqlerrm !~ 'owner-only' then raise; end if; end;
  begin perform 1 from public.setup_applied; raise exception 'staff read setup_applied'; exception when insufficient_privilege then null; end;
end $$;
rollback;
\echo Setup status check passed: owner only, yes/no answers, no token.
