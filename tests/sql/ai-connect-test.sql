-- Checks ai-connect.sql on the throwaway test database (run by tests/sql-apply.sh): the owner's switch and level cap,
-- the three kinds of suggested change and their checks, who may accept them, and the owner-only log.
\set ON_ERROR_STOP 1
begin;
insert into public.desk_members (email, role) values ('owner@test.local','owner'), ('mgr@test.local','manager'),
  ('lead@test.local','lead'), ('desk@test.local','staff')
  on conflict (email) do update set role = excluded.role;
update public.ai_connect_settings set on_ = false, cap = 'owner', suggest = true where id = 1;
set local role authenticated;

-- an AI app's sign-in used directly, not through store-mcp: nobody, even the owner's and even with the switch on
reset role; update public.ai_connect_settings set on_ = true where id = 1;
insert into public.app_docs (key, data) values ('exp', '[]') on conflict (key) do nothing;
insert into storage.objects (bucket_id, name) values ('business-papers', 'papers/ai-test.pdf');
set local role authenticated;
select set_config('request.jwt.claims', '{"email":"owner@test.local","sub":"00000000-0000-0000-0000-000000000002","client_id":"claude-test"}', true);
do $$ declare hd text; begin
  foreach hd in array array['', '{}', 'junk', '{"x-store-pass":""}', '{"x-store-pass":null}', '{"x-store-pass":"guess"}'] loop
    perform set_config('request.headers', hd, true);
    if public.my_role() is not null or public.is_desk_member() or public.is_manager() or public.is_owner() then raise exception 'an AI app was let in with headers %', hd; end if;
    if exists (select 1 from public.read_docs(array['exp','shifts','pay'])) or exists (select 1 from public.read_new_docs('{"exp":null,"shifts":null}')) or exists (select 1 from public.app_docs) then raise exception 'an AI app read records directly'; end if;
    if exists (select 1 from storage.objects) then raise exception 'an AI app saw files directly'; end if;
    if (public.ai_check() ->> 'ok')::boolean then raise exception 'an AI app passed the check directly'; end if;
    begin perform public.save_doc('exp', '[]', 1); raise exception 'saved'; exception when others then if sqlerrm = 'saved' then raise exception 'an AI app saved records directly'; end if; end;
    begin perform public.set_member('x@test.local', 'owner'); raise exception 'added'; exception when others then if sqlerrm = 'added' then raise exception 'an AI app added an owner'; end if; end;
  end loop;
  begin perform 1 from public.ai_pass; raise exception 'read the pass'; exception when insufficient_privilege then null; end;
end $$;
-- the same person in the app, whatever headers a browser sends: everything as usual
select set_config('request.jwt.claims', '{"email":"owner@test.local","sub":"00000000-0000-0000-0000-000000000002"}', true);
do $$ begin if public.my_role() is distinct from 'owner' or not public.is_desk_member() then raise exception 'the owner was locked out of the app'; end if; end $$;
-- from here on the calls come through store-mcp, which adds the pass
reset role; update public.ai_connect_settings set on_ = false where id = 1;
select set_config('request.headers', jsonb_build_object('x-store-pass', pass)::text, true) is not null from public.ai_pass;
set local role authenticated;

-- off by default: an AI connection is refused, and the tables can't be touched directly
select set_config('request.jwt.claims', '{"email":"owner@test.local","sub":"00000000-0000-0000-0000-000000000002","client_id":"claude-test"}', true);
do $$ begin
  if (public.ai_check() ->> 'why') <> 'off' then raise exception 'should be off until the owner turns it on: %', public.ai_check(); end if;
  begin perform public.ai_draft_add('note', '{"text":"x"}'); raise exception 'suggested while off'; exception when others then if sqlerrm !~ 'off' then raise; end if; end;
  begin insert into public.ai_drafts (site, kind, note_text) values ('main','note','x'); raise exception 'wrote the table directly'; exception when insufficient_privilege then null; end;
  begin perform 1 from public.ai_tool_log; raise exception 'read the log table directly'; exception when insufficient_privilege then null; end;
end $$;

-- only the owner turns it on
select set_config('request.jwt.claims', '{"email":"mgr@test.local","sub":"00000000-0000-0000-0000-000000000003"}', true);
do $$ begin
  begin perform public.ai_connect_set('{"on":true}'); raise exception 'a manager turned it on'; exception when others then if sqlerrm !~ 'owner-only' then raise; end if; end;
end $$;
select set_config('request.jwt.claims', '{"email":"owner@test.local","sub":"00000000-0000-0000-0000-000000000002"}', true);
select public.ai_connect_set('{"on":true}');
do $$ begin
  begin perform public.ai_connect_set('{"cap":"boss"}'); raise exception 'took a made-up level'; exception when others then if sqlerrm !~ 'bad-cap' then raise; end if; end;
end $$;
select set_config('request.jwt.claims', '{"email":"owner@test.local","sub":"00000000-0000-0000-0000-000000000002","client_id":"claude-test"}', true);
do $$ declare c jsonb := public.ai_check(); begin
  if not (c ->> 'ok')::boolean or c ->> 'role' <> 'owner' then raise exception 'owner should act as owner: %', c; end if;
  begin perform public.ai_connect_set('{"cap":"owner"}'); raise exception 'an AI changed its own switch'; exception when others then if sqlerrm !~ 'owner-only' then raise; end if; end;
end $$;

-- the three kinds of suggestion, with their checks
do $$ declare r jsonb; begin
  r := public.ai_draft_add('note', '{"site":"main","text":"Abby wants the new Wings of Fire\u0007","customer":"Abby","contact":"715-555-0100"}');
  if r ->> 'status' <> 'waiting' then raise exception 'note not waiting: %', r; end if;
  if (select x from jsonb_array_elements(public.ai_drafts_list(null, true)) x where (x ->> 'id')::bigint = (r ->> 'id')::bigint) ->> 'note_text' ~ '[[:cntrl:]]' then raise exception 'control characters kept'; end if;
  if (select x from jsonb_array_elements(public.ai_drafts_list(null, true)) x where (x ->> 'id')::bigint = (r ->> 'id')::bigint) ->> 'client_id' <> 'claude-test' then raise exception 'which AI was not kept'; end if;
  perform public.ai_draft_add('order_line', '{"site":"main","item":"Wings of Fire 16","isbn":"978-1-338-21452-4","qty":2,"vendor":"Scholastic"}');
  perform public.ai_draft_add('expense', ('{"site":"main","amount":42.5,"category":"Supplies","payee":"Menards","date":"' || current_date || '"}')::jsonb);
  begin perform public.ai_draft_add('note', '{"text":"   "}'); raise exception 'took an empty note'; exception when others then if sqlerrm !~ 'note-empty' then raise; end if; end;
  begin perform public.ai_draft_add('order_line', '{"item":"x","isbn":"12345"}'); raise exception 'took a bad ISBN'; exception when others then if sqlerrm !~ 'bad-isbn' then raise; end if; end;
  begin perform public.ai_draft_add('expense', '{"amount":10,"category":"Yacht"}'); raise exception 'took a made-up category'; exception when others then if sqlerrm !~ 'bad-category' then raise; end if; end;
  begin perform public.ai_draft_add('expense', '{"amount":0,"category":"Other"}'); raise exception 'took a zero expense'; exception when others then if sqlerrm !~ 'amount-missing' then raise; end if; end;
  begin perform public.ai_draft_add('expense', '{"amount":5,"category":"Other","date":"2099-01-01"}'); raise exception 'took a future date'; exception when others then if sqlerrm !~ 'bad-date' then raise; end if; end;
  begin perform public.ai_draft_add('price_change', '{}'); raise exception 'took a made-up kind'; exception when others then if sqlerrm !~ 'bad-kind' then raise; end if; end;
  if jsonb_array_length(public.ai_drafts_list(null)) <> 3 then raise exception 'three should be waiting'; end if;
  perform set_config('test.exp', (select x ->> 'id' from jsonb_array_elements(public.ai_drafts_list(null)) x where x ->> 'kind' = 'expense'), true);
end $$;

-- Front desk: notes only
select set_config('request.jwt.claims', '{"email":"desk@test.local","sub":"00000000-0000-0000-0000-000000000005","client_id":"chatgpt-test"}', true);
do $$ begin
  perform public.ai_draft_add('note', '{"text":"Someone asked for a puzzle of Antigo"}');
  begin perform public.ai_draft_add('order_line', '{"item":"x"}'); raise exception 'front desk suggested an order'; exception when others then if sqlerrm !~ 'lead-only' then raise; end if; end;
  begin perform public.ai_draft_add('expense', '{"amount":3,"category":"Other"}'); raise exception 'front desk suggested an expense'; exception when others then if sqlerrm !~ 'manager-only' then raise; end if; end;
  if jsonb_array_length(public.ai_drafts_list('main')) <> 0 then raise exception 'front desk should not see the waiting list'; end if;
  begin perform public.ai_draft_decide(1, true); raise exception 'front desk accepted'; exception when others then if sqlerrm !~ 'people-only' then raise; end if; end;
end $$;

-- a shift lead sees notes and order lines, not expenses, and can't accept an expense
select set_config('request.jwt.claims', '{"email":"lead@test.local","sub":"00000000-0000-0000-0000-000000000004"}', true);
do $$ declare l jsonb := public.ai_drafts_list('main'); begin
  if jsonb_array_length(l) <> 3 or exists (select 1 from jsonb_array_elements(l) x where x ->> 'kind' = 'expense') then raise exception 'lead list wrong: %', l; end if;
  begin perform public.ai_draft_decide(current_setting('test.exp')::bigint, true); raise exception 'lead accepted an expense'; exception when others then if sqlerrm !~ 'manager-only' then raise; end if; end;
  perform public.ai_draft_decide((select (x ->> 'id')::bigint from jsonb_array_elements(public.ai_drafts_list(null, true)) x where x ->> 'cust_name' = 'Abby'), true);
  begin perform public.ai_draft_decide((select (x ->> 'id')::bigint from jsonb_array_elements(public.ai_drafts_list(null, true)) x where x ->> 'cust_name' = 'Abby'), true); raise exception 'accepted twice'; exception when others then if sqlerrm !~ 'already-accepted' then raise; end if; end;
end $$;

-- the owner caps AI at Shift lead: the owner's own AI can no longer suggest expenses; the app (person) still can decide
select set_config('request.jwt.claims', '{"email":"owner@test.local","sub":"00000000-0000-0000-0000-000000000002"}', true);
select public.ai_connect_set('{"cap":"lead"}');
select set_config('request.jwt.claims', '{"email":"owner@test.local","sub":"00000000-0000-0000-0000-000000000002","client_id":"claude-test"}', true);
do $$ declare c jsonb := public.ai_check(); begin
  if c ->> 'role' <> 'lead' or c ->> 'listed_role' <> 'owner' then raise exception 'cap not applied: %', c; end if;
  begin perform public.ai_draft_add('expense', '{"amount":3,"category":"Other"}'); raise exception 'capped AI suggested an expense'; exception when others then if sqlerrm !~ 'manager-only' then raise; end if; end;
end $$;
select set_config('request.jwt.claims', '{"email":"owner@test.local","sub":"00000000-0000-0000-0000-000000000002"}', true);
do $$ begin
  if (public.ai_draft_decide((select (x ->> 'id')::bigint from jsonb_array_elements(public.ai_drafts_list(null, true)) x where x ->> 'kind' = 'expense'), false) ->> 'status') <> 'dismissed' then raise exception 'owner could not dismiss'; end if;
end $$;
select public.fact_set('main', 'money.margin_target', '0.5');
select public.fact_set('main', 'business.city', '"Antigo"');
select set_config('request.jwt.claims', '{"email":"owner@test.local","sub":"00000000-0000-0000-0000-000000000002","client_id":"claude-test"}', true);
do $$ declare f jsonb := public.ai_facts(); begin
  if not exists (select 1 from jsonb_array_elements(f -> 'facts') x where x ->> 'key' = 'money.margin_target') then raise exception 'lead-capped AI should see the margin target'; end if;
end $$;
select set_config('request.jwt.claims', '{"email":"owner@test.local","sub":"00000000-0000-0000-0000-000000000002"}', true);
select public.ai_connect_set('{"cap":"staff"}');
select set_config('request.jwt.claims', '{"email":"owner@test.local","sub":"00000000-0000-0000-0000-000000000002","client_id":"claude-test"}', true);
do $$ declare f jsonb := public.ai_facts(); begin
  if exists (select 1 from jsonb_array_elements(f -> 'facts') x where x ->> 'key' = 'money.margin_target') then raise exception 'staff-capped AI read the margin target'; end if;
  if not exists (select 1 from jsonb_array_elements(f -> 'facts') x where x ->> 'key' = 'business.city') then raise exception 'AI should read the city'; end if;
end $$;
-- suggestions switched off
select set_config('request.jwt.claims', '{"email":"owner@test.local","sub":"00000000-0000-0000-0000-000000000002"}', true);
select public.ai_connect_set('{"suggest":false}');
select set_config('request.jwt.claims', '{"email":"owner@test.local","sub":"00000000-0000-0000-0000-000000000002","client_id":"claude-test"}', true);
do $$ begin
  begin perform public.ai_draft_add('note', '{"text":"x"}'); raise exception 'suggested with suggestions off'; exception when others then if sqlerrm !~ 'suggest-off' then raise; end if; end;
end $$;

-- the log: anyone on the team can add their own line; only the owner reads it
select public.ai_log('get_today', true);
select set_config('request.jwt.claims', '{"email":"mgr@test.local","sub":"00000000-0000-0000-0000-000000000003"}', true);
select public.ai_log('find_customer', false);
do $$ begin
  if jsonb_array_length(public.ai_log_list()) <> 0 then raise exception 'a manager read the AI log'; end if;
end $$;
select set_config('request.jwt.claims', '{"email":"owner@test.local","sub":"00000000-0000-0000-0000-000000000002"}', true);
do $$ declare l jsonb := public.ai_log_list(); begin
  if jsonb_array_length(l) <> 2 or l -> 1 ->> 'client_id' <> 'claude-test' then raise exception 'owner log wrong: %', l; end if;
end $$;

-- someone not on the team: nothing
select set_config('request.jwt.claims', '{"email":"stranger@test.local","sub":"00000000-0000-0000-0000-000000000099"}', true);
do $$ begin
  if (public.ai_check() ->> 'why') <> 'not-member' then raise exception 'a stranger got in'; end if;
  if public.ai_connect_get() is not null then raise exception 'a stranger read the settings'; end if;
  perform public.ai_log('x', true);
end $$;
rollback;
\echo AI connect check passed: off until the owner turns it on, level cap, three typed suggestions, who accepts, owner-only log.
