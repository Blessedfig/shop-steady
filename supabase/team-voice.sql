-- Team voice (Dec 24 2026): what staff say to the store, kept where only the right people can read it.
-- Until now every post sat in the shared 'voice' area, which every signed-in phone downloads, so a gripe with a name on
-- it reached every coworker's device even though the screen hid it. New posts go in their own table instead.
-- Who can read what:
--   the person who wrote it   their own posts and the answers (by login, or by a private key kept on their device)
--   store manager             posts sent to "manager and owner"
--   owner                     all of them, including "owner only" (a manager is not told those exist)
--   everyone on the team      only "You said, we did": a line the manager or owner writes, with no names
-- A post without a name stores no login, no name and no time of day, only the date. The table is left out of the change
-- log on purpose, because the log would record who sent it. Nobody reads or writes the table directly: only through
-- the functions here. Running it again is safe.
begin;

create table if not exists public.team_voice (
  id        uuid primary key default gen_random_uuid(),
  site      text not null default 'main',
  day       date not null default (now() at time zone 'America/Chicago')::date,
  kind      text not null check (kind in ('idea','concern','want','gripe','question','praise','checkin')),
  topic     text not null default 'other',
  said      text not null check (length(said) between 1 and 4000),
  fix       text check (fix is null or length(fix) <= 600),
  often     text check (often is null or often in ('once','some','always')),
  score     int check (score is null or score between 1 and 5),
  serious   text check (serious is null or serious in ('threat','harass','unfair','danger','wages','theft','self')),
  to_who    text not null default 'both' check (to_who in ('both','owner')),
  guess     jsonb not null default '{}'::jsonb,   -- what the sorting suggested (cost, undo, helps, fit, rule)
  by_email  text,
  by_name   text,
  key_hash  text,                                 -- fingerprint of the key on the writer's device
  status    text not null default 'open' check (status in ('open','answered','settled')),
  passed_on date,                                 -- sent up to the owner
  pass_note text,
  seen_on   date,
  answer    jsonb,                                -- {outcome, why, by, day, again}
  thread    jsonb not null default '[]'::jsonb,   -- what was said before the latest answer
  board     text check (board is null or length(board) <= 300),
  board_on  date
);
create index if not exists team_voice_site_day on public.team_voice (site, day desc);
alter table public.team_voice enable row level security;
revoke all on public.team_voice from anon, authenticated;
-- no policies on purpose: with row level security on and no policy, the web can't reach the table at all

create or replace function public.voice_day() returns date language sql stable as $$
  select (now() at time zone 'America/Chicago')::date $$;

create or replace function public.voice_hash(p_key text) returns text language sql immutable as $$
  select case when length(coalesce(p_key, '')) >= 20 then encode(sha256(convert_to(p_key, 'UTF8')), 'hex') end $$;

-- may this login read this post as the store? owner: all; manager: not the owner-only ones
create or replace function public.voice_can(p_to text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() = 'owner' or (public.role_rank(public.my_role()) >= 3 and p_to = 'both'), false) $$; -- never null: "not null" lets people through
revoke all on function public.voice_can(text) from public, anon, authenticated;

create or replace function public.voice_send(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare anon boolean := coalesce((p ->> 'anon')::boolean, false); shared boolean := coalesce((p ->> 'shared')::boolean, false);
        st text := coalesce(nullif(left(p ->> 'site', 40), ''), 'main'); new_id uuid; n int;
begin
  if not public.is_desk_member() then raise exception 'not-member'; end if;
  if length(trim(coalesce(p ->> 'said', ''))) = 0 then raise exception 'Write something first'; end if;
  select count(*) into n from public.team_voice where site = st and day = public.voice_day();
  if n >= 300 then raise exception 'Too many posts today. Please tell someone in person.'; end if;
  insert into public.team_voice (site, kind, topic, said, fix, often, score, serious, to_who, guess, by_email, by_name, key_hash)
  values (st, coalesce(p ->> 'kind', 'idea'), left(coalesce(nullif(p ->> 'topic', ''), 'other'), 20), left(trim(p ->> 'said'), 4000),
          nullif(left(trim(coalesce(p ->> 'fix', '')), 600), ''), nullif(p ->> 'often', ''), (p ->> 'score')::int,
          nullif(p ->> 'serious', ''), case when p ->> 'to' = 'owner' then 'owner' else 'both' end,
          case when jsonb_typeof(p -> 'guess') = 'object' and length((p -> 'guess')::text) < 600 then p -> 'guess' else '{}'::jsonb end,
          -- a shared store tablet has one login for everybody, so there the name is who tapped in and no login is kept
          case when not anon and not shared then lower(auth.jwt() ->> 'email') end,
          case when not anon then left(case when shared then coalesce(p ->> 'name', 'Store tablet') else coalesce(public.my_name(), p ->> 'name') end, 80) end,
          public.voice_hash(p ->> 'key'))
  returning id into new_id;
  return new_id;
end $$;
revoke all on function public.voice_send(jsonb) from public, anon;
grant execute on function public.voice_send(jsonb) to authenticated;

-- one post as the app reads it. The writer never sees the sorting; the store never sees the login or the key.
create or replace function public.voice_json(v public.team_voice, p_store boolean) returns jsonb language sql stable as $$
  select jsonb_build_object('id', v.id, 'day', v.day, 'kind', v.kind, 'topic', v.topic, 'said', v.said, 'fix', v.fix,
      'often', v.often, 'score', v.score, 'serious', v.serious, 'to', v.to_who, 'by', v.by_name, 'status', v.status,
      'seen', v.seen_on, 'answer', v.answer, 'thread', v.thread)
    || case when p_store then jsonb_build_object('guess', v.guess, 'passed', v.passed_on, 'pass_note', v.pass_note, 'board', v.board) else '{}'::jsonb end $$;
revoke all on function public.voice_json(public.team_voice, boolean) from public, anon, authenticated;

create or replace function public.voice_is_mine(v public.team_voice, p_keys text[], p_shared boolean) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_desk_member() and (
    (not coalesce(p_shared, false) and v.by_email is not null and v.by_email = lower(auth.jwt() ->> 'email'))
    or (v.key_hash is not null and v.key_hash in (select public.voice_hash(k) from unnest(p_keys) k))) $$;
revoke all on function public.voice_is_mine(public.team_voice, text[], boolean) from public, anon, authenticated;

create or replace function public.voice_mine(p_site text, p_keys text[], p_shared boolean) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(public.voice_json(v, false) order by v.day desc, v.id), '[]'::jsonb)
    from public.team_voice v where v.site = p_site and v.day > public.voice_day() - 365 and public.voice_is_mine(v, p_keys, p_shared) $$;
revoke all on function public.voice_mine(text, text[], boolean) from public, anon;
grant execute on function public.voice_mine(text, text[], boolean) to authenticated;

create or replace function public.voice_list(p_site text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if public.role_rank(public.my_role()) < 3 then raise exception 'manager-only'; end if;
  return (select coalesce(jsonb_agg(public.voice_json(v, true) order by v.day desc, v.id), '[]'::jsonb)
    from public.team_voice v where v.site = p_site and v.day > public.voice_day() - 365 and public.voice_can(v.to_who));
end $$;
revoke all on function public.voice_list(text) from public, anon;
grant execute on function public.voice_list(text) to authenticated;

create or replace function public.voice_seen(p_ids uuid[]) returns void
language sql security definer set search_path = public as $$
  update public.team_voice set seen_on = public.voice_day() where id = any(p_ids) and seen_on is null and public.voice_can(to_who) $$;
revoke all on function public.voice_seen(uuid[]) from public, anon;
grant execute on function public.voice_seen(uuid[]) to authenticated;

-- every answer needs a reason, so a "no" always comes with its why
create or replace function public.voice_answer(p_id uuid, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare v public.team_voice;
begin
  select * into v from public.team_voice where id = p_id for update;
  if v.id is null or not public.voice_can(v.to_who) then raise exception 'not-found'; end if;
  -- the person it is about may be the manager, so only the owner closes these
  if v.serious in ('threat','harass','unfair','wages','theft') and public.my_role() is distinct from 'owner' then raise exception 'The owner answers this one'; end if;
  if coalesce(p ->> 'outcome', '') not in ('doing','trying','talk','notnow','no') then raise exception 'Pick an answer'; end if;
  if length(trim(coalesce(p ->> 'why', ''))) < 10 then raise exception 'Say why, in a sentence'; end if;
  update public.team_voice set
    thread = case when v.answer is null then v.thread else v.thread || jsonb_build_array(v.answer || '{"who":"store"}'::jsonb) end,
    answer = jsonb_build_object('outcome', p ->> 'outcome', 'why', left(trim(p ->> 'why'), 1000), 'by', public.my_name(),
                                'day', public.voice_day(), 'again', nullif(p ->> 'again', '')::date),
    status = 'answered', seen_on = coalesce(seen_on, public.voice_day()),
    board = coalesce(nullif(left(trim(coalesce(p ->> 'board', '')), 300), ''), board),
    board_on = case when nullif(trim(coalesce(p ->> 'board', '')), '') is not null then public.voice_day() else board_on end
  where id = p_id;
end $$;
revoke all on function public.voice_answer(uuid, jsonb) from public, anon;
grant execute on function public.voice_answer(uuid, jsonb) to authenticated;

create or replace function public.voice_pass(p_id uuid, p_note text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.team_voice set passed_on = public.voice_day(), pass_note = nullif(left(trim(coalesce(p_note, '')), 600), '')
   where id = p_id and public.voice_can(to_who);
  if not found then raise exception 'not-found'; end if;
end $$;
revoke all on function public.voice_pass(uuid, text) from public, anon;
grant execute on function public.voice_pass(uuid, text) to authenticated;

-- the writer: "that settles it", or "not yet", which opens it again and sends it up to the owner
create or replace function public.voice_reply(p_id uuid, p_keys text[], p_shared boolean, p_settled boolean, p_text text) returns void
language plpgsql security definer set search_path = public as $$
declare v public.team_voice; t text := nullif(left(trim(coalesce(p_text, '')), 1000), '');
begin
  select * into v from public.team_voice where id = p_id for update;
  if v.id is null or not public.voice_is_mine(v, p_keys, p_shared) then raise exception 'not-found'; end if;
  if v.answer is null then raise exception 'Not answered yet'; end if;
  if p_settled then update public.team_voice set status = 'settled' where id = p_id; return; end if;
  if t is null then raise exception 'Say what is still wrong'; end if;
  update public.team_voice set status = 'open', passed_on = public.voice_day(), answer = null,
    thread = v.thread || jsonb_build_array(v.answer || '{"who":"store"}'::jsonb, jsonb_build_object('who', 'team', 'text', t, 'day', public.voice_day()))
  where id = p_id;
end $$;
revoke all on function public.voice_reply(uuid, text[], boolean, boolean, text) from public, anon;
grant execute on function public.voice_reply(uuid, text[], boolean, boolean, text) to authenticated;

-- the writer can take a post back until someone at the store has opened it
create or replace function public.voice_takeback(p_id uuid, p_keys text[], p_shared boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.team_voice v where v.id = p_id and v.seen_on is null and v.answer is null and public.voice_is_mine(v, p_keys, p_shared);
  if not found then raise exception 'Someone has already read this one, so it can''t be taken back.'; end if;
end $$;
revoke all on function public.voice_takeback(uuid, text[], boolean) from public, anon;
grant execute on function public.voice_takeback(uuid, text[], boolean) to authenticated;

create or replace function public.voice_board(p_site text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('day', x.board_on, 't', x.board) order by x.board_on desc), '[]'::jsonb)
    from (select board_on, board from public.team_voice where site = p_site and board is not null and public.is_desk_member()
          order by board_on desc limit 12) x $$;
revoke all on function public.voice_board(text) from public, anon;
grant execute on function public.voice_board(text) to authenticated;

commit;
