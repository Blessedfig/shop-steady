-- Checks ai-budget.sql on a throwaway database: a hold counts against the month at once, settling puts in the real
-- cost, a call that never went out gives the money back, one front desk login stops at its share while a manager
-- carries on, "busy" and "spent" are told apart, and nobody signed in can call any of it.
\set ON_ERROR_STOP 1
begin;
insert into public.desk_members (email, role) values ('mgr@test.local','manager'), ('desk@test.local','staff')
  on conflict (email) do update set role = excluded.role;
delete from public.ai_spend;
update public.ok_settings set cap_usd = 10, plan_usd = greatest(plan_usd, 10) where id = 1;

do $$ declare r jsonb; one bigint; begin
  -- a hold counts right away, and settles to the real cost once
  r := public.ai_reserve('ask', 'm', 6, 'mgr@test.local'); one := (r ->> 'id')::bigint;
  if not (r ->> 'ok')::boolean then raise exception 'first hold refused: %', r; end if;
  r := public.ai_reserve('ask', 'm', 6, null);
  if (r ->> 'ok')::boolean or r ->> 'why' <> 'busy' then raise exception 'two holds past the cap: %', r; end if;
  perform public.ai_settle(one, 'm', 100, 10, 0.5);
  perform public.ai_settle(one, 'm', 100, 10, 9);
  if (select usd from public.ai_spend where id = one) <> 0.5 then raise exception 'settled wrong'; end if;
  -- a call that never went out: the hold goes
  r := public.ai_reserve('ask', 'm', 6, null); perform public.ai_settle((r ->> 'id')::bigint, null, 0, 0, null);
  if (select count(*) from public.ai_spend) <> 1 then raise exception 'the hold stayed'; end if;
  -- front desk: a quarter of the month (2.50 here), in any letter case; the manager and the jobs that run alone go on
  r := public.ai_reserve('doc', 'm', 2, 'Desk@Test.local'); perform public.ai_settle((r ->> 'id')::bigint, 'm', 1, 1, 2);
  r := public.ai_reserve('doc', 'm', 1, 'desk@test.local');
  if (r ->> 'ok')::boolean or r ->> 'why' <> 'share' then raise exception 'past the share: %', r; end if;
  if not (public.ai_reserve('doc', 'm', 0.3, 'desk@test.local') ->> 'ok')::boolean then raise exception 'inside the share, refused'; end if;
  if public.ai_reserve('doc', 'm', 0.4, 'desk@test.local') ->> 'why' <> 'busy' then raise exception 'share held, not spent'; end if;
  if not (public.ai_reserve('doc', 'm', 3, 'mgr@test.local') ->> 'ok')::boolean then raise exception 'manager stopped by a share'; end if;
  if not (public.ai_reserve('mailbox', 'm', 1, null) ->> 'ok')::boolean then raise exception 'background work stopped'; end if;
  -- a hold from a call that died counts as spent after 15 minutes; last month's doesn't count
  update public.ai_spend set at = now() - interval '20 minutes' where held;
  if extract(day from now() at time zone 'America/Chicago') > 1 and public.ai_reserve('ask', 'm', 9, null) ->> 'why' <> 'cap' then raise exception 'old hold should be spent money'; end if;
  update public.ai_spend set at = now() - interval '40 days';
  if not (public.ai_reserve('ask', 'm', 9, null) ->> 'ok')::boolean then raise exception 'last month counted'; end if;
end $$;

set local role authenticated;
select set_config('request.jwt.claims', '{"email":"mgr@test.local"}', true);
do $$ begin
  begin perform public.ai_reserve('x','x',1,null); raise exception 'held money as a person'; exception when insufficient_privilege then null; end;
  begin perform public.ai_settle(1,'x',1,1,0); raise exception 'settled as a person'; exception when insufficient_privilege then null; end;
  begin perform public.ai_person_share(); raise exception 'read the share as a person'; exception when insufficient_privilege then null; end;
  begin perform 1 from public.ai_spend; raise exception 'read ai_spend'; exception when insufficient_privilege then null; end;
end $$;
set local role anon;
do $$ begin
  begin perform public.ai_reserve('x','x',1,null); raise exception 'held money as a stranger'; exception when insufficient_privilege then null; end;
end $$;
rollback;
\echo ok ai-budget
