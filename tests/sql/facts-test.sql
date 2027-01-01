-- Checks facts.sql on the throwaway test database (run by tests/sql-apply.sh): typed facts, who reads and writes
-- them, rooms and routines, and Business details sharing its address and square feet with the facts.
\set ON_ERROR_STOP 1
begin;
insert into public.desk_members (email, role) values ('owner@test.local','owner'), ('mgr@test.local','manager'), ('desk@test.local','staff')
  on conflict (email) do update set role = excluded.role;
set local role authenticated;
-- the owner sets facts of each kind
select set_config('request.jwt.claims', '{"email":"owner@test.local","sub":"00000000-0000-0000-0000-000000000002"}', true);
select public.fact_set('main', 'business.county', '"Langlade"');
select public.fact_set('main', 'owner.hours_per_week', '55');
select public.fact_set('main', 'money.margin_target', '0.5');
select public.fact_set('main', 'hours.week', '{"mon":["10:00","18:00"],"sun":null}');
select public.fact_set('main', 'building.ownership', '"own"');
-- fixp1: the front desk facts (typing a card in, where the spare change is)
select public.fact_set('main', 'money.card_by_hand', '"no"');
select public.fact_set('main', 'money.change_where', '"Rolls in the office drawer"');
-- fixp14 (p31): local delivery the store does itself (area, fee, who drives), told in one sentence on Store facts
select public.fact_set('main', 'delivery.area', '"Within 5 miles of the store"');
select public.fact_set('main', 'delivery.fee', '5');
select public.fact_set('main', 'delivery.who', '"Sam drives on Saturdays"');
do $$ begin
  begin perform public.fact_set('main', 'money.margin_target', '"half"'); raise exception 'took words for a percent'; exception when others then if sqlerrm !~ 'fact-type' then raise; end if; end;
  begin perform public.fact_set('main', 'money.margin_target', '1.5'); raise exception 'took 150%% margin'; exception when others then if sqlerrm !~ 'fact-range' then raise; end if; end;
  begin perform public.fact_set('main', 'money.card_by_hand', '"sometimes"'); raise exception 'took an unknown card choice'; exception when others then if sqlerrm !~ 'fact-type' then raise; end if; end;
  begin perform public.fact_set('main', 'building.ownership', '"maybe"'); raise exception 'took an unknown choice'; exception when others then if sqlerrm !~ 'fact-type' then raise; end if; end;
  begin perform public.fact_set('main', 'hours.week', '{"mon":["10","6pm"]}'); raise exception 'took bad hours'; exception when others then if sqlerrm !~ 'fact-type' then raise; end if; end;
  begin perform public.fact_set('main', 'delivery.fee', '"five"'); raise exception 'took words for a delivery fee'; exception when others then if sqlerrm !~ 'fact-type' then raise; end if; end;
  begin perform public.fact_set('main', 'delivery.fee', '-5'); raise exception 'took a negative delivery fee'; exception when others then if sqlerrm !~ 'fact-range' then raise; end if; end;
  begin perform public.fact_set('main', 'made.up', '1'); raise exception 'took an unknown fact'; exception when others then if sqlerrm !~ 'fact-unknown' then raise; end if; end;
  begin insert into public.store_facts (site, key, val) values ('main','business.city','"x"'); raise exception 'wrote the table directly'; exception when insufficient_privilege then null; end;
end $$;
select public.space_save('{"site":"main","name":"Front room","kind":"room","use":"sales","sqft":900,"customer":true}');
select public.space_save('{"site":"main","name":"Middle room","kind":"room","use":"sales","sqft":500}');
select public.space_save('{"site":"main","name":"Apartment A","kind":"room","use":"rental","sqft":650,"level":2,"taxUse":"rental"}');
select public.routine_save('{"site":"main","title":"Count the drawer","when":"open","role":"staff","steps":[{"text":"Count bills"}],"why":"So the day starts even","check":"Matches the sheet"}');
do $$ begin
  if public.facts_sales_sqft('main') <> 1400 then raise exception 'selling floor should add up the sales rooms: %', public.facts_sales_sqft('main'); end if;
end $$;
-- Business details share the facts: saving there updates the fact, and reading there shows it
select public.business_profile_save('{"city":"Antigo","state":"WI","square_feet":"1500","ein":"12-3456789"}');
do $$ declare p jsonb := public.business_profile_get('app','view'); begin
  if (select x->'val' from jsonb_array_elements(public.facts_read()->'facts') x where x->>'key' = 'business.city') is distinct from '"Antigo"'::jsonb then raise exception 'city not saved as a fact: %', public.facts_read()->'facts'; end if;
  if p->>'city' <> 'Antigo' or p->>'ein' <> '12-3456789' then raise exception 'business details lost a field: %', p; end if;
  if (p->>'square_feet')::int <> 1400 then raise exception 'business details should show the selling floor from the rooms: %', p->>'square_feet'; end if;
end $$;
-- a manager: reads manager facts, not owner ones; can't write owner facts; can add rooms
select set_config('request.jwt.claims', '{"email":"mgr@test.local","sub":"00000000-0000-0000-0000-000000000003"}', true);
do $$ declare r jsonb := public.facts_read(); begin
  if not exists (select 1 from jsonb_array_elements(r->'facts') x where x->>'key' = 'money.margin_target') then raise exception 'manager should read the margin target'; end if;
  if exists (select 1 from jsonb_array_elements(r->'facts') x where x->>'key' in ('owner.hours_per_week','building.ownership')) then raise exception 'manager read an owner-only fact'; end if;
  begin perform public.fact_set('main', 'owner.hours_per_week', '40'); raise exception 'manager wrote an owner fact'; exception when others then if sqlerrm !~ 'owner-only' then raise; end if; end;
  perform public.fact_set('main', 'business.downtown', '"yes"');
  perform public.space_save('{"site":"main","name":"Manga wall","kind":"section","use":"sales","shelfFt":24,"meta":{"types":["Manga"]}}');
end $$;
-- front desk: reads the team-level facts, rooms and routines; writes nothing
select set_config('request.jwt.claims', '{"email":"desk@test.local","sub":"00000000-0000-0000-0000-000000000001"}', true);
do $$ declare r jsonb := public.facts_read(); begin
  if not exists (select 1 from jsonb_array_elements(r->'facts') x where x->>'key' = 'hours.week') then raise exception 'staff should read open hours'; end if;
  if exists (select 1 from jsonb_array_elements(r->'facts') x where x->>'key' in ('money.margin_target','owner.hours_per_week')) then raise exception 'staff read a private fact'; end if;
  if (select count(*) from jsonb_array_elements(r->'facts') x where x->>'key' in ('money.card_by_hand','money.change_where')) <> 2 then raise exception 'staff should read the card and spare-change facts'; end if;
  if (select count(*) from jsonb_array_elements(r->'facts') x where x->>'key' like 'delivery.%') <> 3 then raise exception 'staff should read the local delivery facts'; end if;
  begin perform public.fact_set('main', 'delivery.fee', '0'); raise exception 'staff changed the delivery fee'; exception when others then if sqlerrm !~ 'manager-only' then raise; end if; end;
  if jsonb_array_length(r->'spaces') <> 4 or jsonb_array_length(r->'routines') <> 1 then raise exception 'staff should see rooms and routines: %', r; end if;
  begin perform public.fact_set('main', 'business.city', '"Elsewhere"'); raise exception 'staff wrote a fact'; exception when others then if sqlerrm !~ 'manager-only' then raise; end if; end;
  begin perform public.space_save('{"site":"main","name":"Mine"}'); raise exception 'staff added a room'; exception when others then if sqlerrm !~ 'manager-only' then raise; end if; end;
  begin perform public.routine_save('{"site":"main","title":"Mine"}'); raise exception 'staff added a routine'; exception when others then if sqlerrm !~ 'manager-only' then raise; end if; end;
end $$;
-- someone not on the team: nothing
select set_config('request.jwt.claims', '{"email":"stranger@test.local","sub":"00000000-0000-0000-0000-000000000099"}', true);
do $$ begin
  begin perform public.facts_read(); raise exception 'a stranger read the facts'; exception when others then if sqlerrm !~ 'members-only' then raise; end if; end;
end $$;
rollback;
\echo Facts check passed: typed facts, levels for reading and writing, rooms, routines, Business details shared.
