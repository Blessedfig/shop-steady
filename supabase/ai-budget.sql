-- AI budget: hold the cost before a call, settle it after (Dec 24 2026). Needs okay.sql first. Running it again is safe.
--
-- Before this, a call was only written down once it was over, so many calls sent at the same moment all saw the same
-- money left and could run past the month's cap. And one login could use up the whole store's month.
--   ai_reserve  : before a call. Writes the most it could cost into ai_spend, one call at a time, or says no.
--   ai_settle   : after it. Swaps in the real cost. With no cost (Claude never answered) the hold is taken away.
--   Both are for the server functions only (_shared/aimeter.mjs); nobody signed in can call them.
-- "cap" and "share" mean the money is spent (the app then shows its by-hand way). "busy" means it is only held by calls
-- still running, so trying again in a minute works.
-- A hold is a normal ai_spend row, so ok_budget() and the owner's screens count it without any change. A call that
-- died halfway keeps its hold: Claude may well have charged for it.
-- One person's share: a login below store manager can use a quarter of the month's budget (ai_person_share). Work that
-- runs by itself (the nightly job, the phone line, vendor mail) has no login and no share.
begin;

alter table public.ai_spend add column if not exists email text check (length(email) <= 254);
alter table public.ai_spend add column if not exists held boolean not null default false;
create index if not exists ai_spend_email_at on public.ai_spend (email, at desc) where email is not null;

create or replace function public.ai_person_share() returns numeric language sql immutable as $$ select 0.25 $$;

create or replace function public.ai_reserve(p_job text, p_model text, p_usd numeric, p_email text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare cap numeric; spent numeric; mine numeric; held_all numeric; held_mine numeric; share numeric; r text; want numeric := greatest(0.0001, coalesce(p_usd, 0));
        em text := nullif(lower(trim(coalesce(p_email, ''))), ''); new_id bigint; m0 timestamptz;
begin
  -- one at a time, so two calls can't both be promised the last of the money
  perform pg_advisory_xact_lock(hashtext('ai_spend'));
  select least(cap_usd, plan_usd) into cap from public.ok_settings where id = 1;
  if cap is null then return jsonb_build_object('ok', true, 'id', null); end if;
  m0 := date_trunc('month', now() at time zone 'America/Chicago') at time zone 'America/Chicago';
  -- a hold older than 15 minutes belongs to a call that died, so it counts as spent
  select coalesce(sum(usd), 0), coalesce(sum(usd) filter (where email = em), 0),
         coalesce(sum(usd) filter (where held and at > now() - interval '15 minutes'), 0),
         coalesce(sum(usd) filter (where email = em and held and at > now() - interval '15 minutes'), 0)
    into spent, mine, held_all, held_mine from public.ai_spend where at >= m0;
  if spent + want > cap then
    return jsonb_build_object('ok', false, 'why', case when spent - held_all + want > cap then 'cap' else 'busy' end, 'left', greatest(0, round(cap - spent, 2)));
  end if;
  if em is not null then
    select role into r from public.desk_members where lower(email) = em;
    share := cap * public.ai_person_share();
    if public.role_rank(r) < 3 and mine + want > share then
      return jsonb_build_object('ok', false, 'why', case when mine - held_mine + want > share then 'share' else 'busy' end, 'left', greatest(0, round(share - mine, 2)));
    end if;
  end if;
  insert into public.ai_spend (job, model, usd, email, held) values (left(p_job, 40), left(p_model, 60), want, em, true) returning id into new_id;
  return jsonb_build_object('ok', true, 'id', new_id, 'left', round(cap - spent - want, 2));
end $$;

create or replace function public.ai_settle(p_id bigint, p_model text, p_in int, p_out int, p_usd numeric) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_usd is null then delete from public.ai_spend where id = p_id and held; return; end if;
  update public.ai_spend set model = left(coalesce(p_model, model), 60), in_tok = greatest(0, coalesce(p_in, 0)),
    out_tok = greatest(0, coalesce(p_out, 0)), usd = greatest(0, p_usd), held = false
  where id = p_id and held;
end $$;

revoke all on public.ai_spend from anon, authenticated;
revoke all on function public.ai_person_share() from public, anon, authenticated;
revoke all on function public.ai_reserve(text, text, numeric, text) from public, anon, authenticated;
revoke all on function public.ai_settle(bigint, text, int, int, numeric) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.ai_reserve(text, text, numeric, text) to service_role;
    grant execute on function public.ai_settle(bigint, text, int, int, numeric) to service_role;
  end if;
end $$;

commit;
