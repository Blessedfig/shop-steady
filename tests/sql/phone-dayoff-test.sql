-- Checks phone.sql day-off mode on the throwaway test database (run by tests/sql-apply.sh): the day-off settings save,
-- the owner's cell and always-ring list are owner only (managers never even read the cell), and "While you were
-- away" is marked looked over in one tap.
\set ON_ERROR_STOP 1
begin;
insert into public.desk_members (email, role) values ('owner@test.local','owner'), ('mgr@test.local','manager'), ('desk@test.local','staff')
  on conflict (email) do update set role = excluded.role;
set local role authenticated;
select set_config('request.jwt.claims', '{"email":"owner@test.local","sub":"00000000-0000-0000-0000-000000000002"}', true);
select public.phone_settings_save('main', '{"dayoff_days":[1,0,1],"dayoff_on":true,"dayoff_until":"2026-12-08","hours_note":"Tue-Sat 10 to 6","on_shift_note":"Sam until 5","ring_number":"(715) 555-0199","ring_for":"emergency","filter_pitches":false}');
do $$ declare s jsonb := public.phone_settings_get('main'); begin
  if s->'dayoff_days' <> '[0, 1]'::jsonb then raise exception 'days off: %', s->'dayoff_days'; end if;
  if s->>'ring_number' <> '+17155550199' or s->>'ring_for' <> 'emergency' or (s->>'filter_pitches')::boolean then raise exception 'owner settings: %', s; end if;
  if s->>'dayoff_until' <> '2026-12-08' or s->>'hours_note' <> 'Tue-Sat 10 to 6' then raise exception 'day off: %', s; end if;
end $$;
-- blanking the end date and a note clears them
select public.phone_settings_save('main', '{"dayoff_until":"","on_shift_note":""}');
do $$ declare s jsonb := public.phone_settings_get('main'); begin
  if s->>'dayoff_until' is not null or s->>'on_shift_note' is not null then raise exception 'blank should clear: %', s; end if;
  begin perform public.phone_settings_save('main', '{"dayoff_days":[7]}'); raise exception 'took day 7'; exception when check_violation then null; end;
end $$;
-- the manager can switch day-off on, but never sees or sets the cell or the always-ring list
select set_config('request.jwt.claims', '{"email":"mgr@test.local","sub":"00000000-0000-0000-0000-000000000003"}', true);
select public.phone_settings_save('main', '{"dayoff_on":false}');
do $$ declare s jsonb := public.phone_settings_get('main'); begin
  if s ? 'ring_number' then raise exception 'manager read the owner''s cell'; end if;
  if (s->>'dayoff_on')::boolean then raise exception 'manager could not switch day-off'; end if;
  begin perform public.phone_settings_save('main', '{"ring_number":"7155550100"}'); raise exception 'manager set the cell'; exception when others then if sqlerrm !~ 'owner-only' then raise; end if; end;
  begin perform public.phone_caller_vip(gen_random_uuid(), true); raise exception 'manager set always-ring'; exception when others then if sqlerrm !~ 'owner-only' then raise; end if; end;
end $$;
-- the front desk can't read phone settings at all
select set_config('request.jwt.claims', '{"email":"desk@test.local","sub":"00000000-0000-0000-0000-000000000004"}', true);
do $$ begin
  begin perform public.phone_settings_get('main'); raise exception 'staff read phone settings'; exception when others then if sqlerrm !~ 'manager-only' then raise; end if; end;
  begin perform public.phone_away_seen('main'); raise exception 'staff cleared the away list'; exception when others then if sqlerrm !~ 'manager-only' then raise; end if; end;
end $$;
-- messages, sales calls and urgent ones from a day off (written by the phone line, server key)
reset role;
insert into public.phone_callers (site, phone, name) values ('main', '+17155550166', 'Mom');
select set_config('test.mom', (select id::text from public.phone_callers where phone = '+17155550166'), true);
select set_config('test.scout', '', true);
insert into public.phone_requests (site, kind, item, status, while_away, urgent) values
  ('main','message','Scout night','new',true,false), ('main','pitch','Ad boards','done',true,false), ('main','message','Window broken','new',true,true), ('main','order','Dune','quoted',false,false);
set local role authenticated;
select set_config('request.jwt.claims', '{"email":"owner@test.local","sub":"00000000-0000-0000-0000-000000000002"}', true);
do $$ declare n int; c uuid; begin
  c := current_setting('test.mom')::uuid;
  perform public.phone_caller_vip(c, true);
  if not exists (select 1 from jsonb_array_elements(public.phone_callers_list('main')) x where x->>'id' = c::text and (x->>'vip')::boolean) then raise exception 'always-ring not saved'; end if;
  if jsonb_array_length(public.phone_requests_list('main')) <> 4 then raise exception 'list should show all four'; end if;
  perform public.phone_request_act((select (x->>'id')::uuid from jsonb_array_elements(public.phone_requests_list('main')) x where x->>'item' = 'Scout night'), 'seen', '{}');
  n := public.phone_away_seen('main');
  if n <> 2 then raise exception 'away seen should mark the other 2, got %', n; end if;
  if exists (select 1 from jsonb_array_elements(public.phone_requests_list('main')) x where (x->>'while_away')::boolean and x->>'seen_at' is null) then raise exception 'something left unseen'; end if;
  begin insert into public.phone_requests (site, kind, item) values ('main','gossip','x'); raise exception 'took an unknown kind'; exception when insufficient_privilege then null; end;
end $$;
select 'Phone day-off check passed: settings, owner-only cell and always-ring list, While you were away.' as result;
rollback;
