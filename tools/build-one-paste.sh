#!/usr/bin/env bash
# Builds supabase/go-live-everything.sql: every database change the app needs on top of the base files that are
# already live (setup, sync, private-areas, staff-safety, ask, morning-run), in one transaction, in the tested order.
# Run it again after changing any of the files below:  bash tools/build-one-paste.sh
# tests/sql-apply.sh checks that the built file matches its parts and applies cleanly, twice.
set -euo pipefail
SB="$(cd "$(dirname "$0")/.." && pwd)/supabase"
PARTS=(go-live books handover secure customers papers facts setup-status push ai-connect safekeep photos rentals bookmix book-intake duties till-cash custom-sales buybudget booklookup okay ai-budget household social-hub team-voice takeout pins doors)
OUT="$SB/go-live-everything.sql"
{
cat <<'HEAD'
-- ONE PASTE FOR EVERYTHING (built by tools/build-one-paste.sh; do not edit by hand, edit the part files and rebuild).
-- GitHub applies this by itself on every merge to main (.github/workflows/go-live.yml). By hand, if ever needed:
-- Supabase > SQL Editor > New query > paste this whole file > Run. All or nothing: if any part fails, nothing changes.
-- Running it again is safe. It assumes the base files are already live: setup, sync, private-areas, staff-safety,
-- ask, morning-run. (They have been since November. If this is a brand-new Supabase project, run those six first.)
--
-- Contents, in order:
--   go-live.sql   Shopify sync, lockdown, catalog + ordering, product fixer, online store, records, HR, payroll,
--                 opportunities, quick notes, rewards, phone line, browser helper, social, hand-over, checkout,
--                 receipts, server access, claim windows, vendor feeds, order + bill email watch, shelf count
--   books.sql     yearly books and write-offs
--   handover.sql  hand-over areas
--   secure.sql    two-step sign-in switch, protected clock times, no wipe-outs, AI limits, staff see no costs
--   customers.sql customer memory (manager and owner only)
--   papers.sql    business papers kit (owner only, private file storage)
--   facts.sql     store facts: rooms, hours, routines and settings every feature reads (Dec 5)
--   setup-status.sql what the owner's Finish setup screen reads (database version, Shopify connected, scopes)
--   push.sql      phone alerts with the app closed: each person's devices, the store's push key (Dec 6)
--   ai-connect.sql connect your own Claude or ChatGPT: owner switch, level cap, suggested changes, log (Dec 6)
--   safekeep.sql  change log, delete and empty-table guards, 14-day undo, backup record (Dec 6)
--   photos.sql    photos taken in the app kept in the shared copy, not only on one phone (Dec 8)
--   rentals.sql   rental money per unit is manager and owner only (Dec 6)
--   bookmix.sql   your book mix: what is on the shelf, for the category / age / viewpoint view (Dec 6)
--   book-intake.sql  old and rare books: private photo storage and the owner's knowledge file (Dec 9)
--   duties.sql    owner duties and the owner's own to-dos: owner only (Dec 9)
--   till-cash.sql the cash Shopify POS took during a drawer shift, one total, for the count-out (Dec 9)
--   takeout.sql     the owner's download of every record the store has made (Dec 24)
--   custom-sales.sql hand-typed register sales of the last days, to ask about the ones with no order (Dec 24)
--   buybudget.sql what sold in the last N days with cost and what's left, for the Buying budget (Dec 10)
--   booklookup.sql fast book lookup cache + customer pay links for special orders (Dec 11)
--   okay.sql      "Waiting for your OK": Claude's nightly drafts, action log, undo, monthly AI cap (Dec 20)
--   ai-budget.sql the month's AI money held before each call, and a share per login below manager (Dec 24)
--   household.sql the owner's own money area, owner only (Dec 20)
--   team-voice.sql  what staff say to the store and the answers, in a private table (Dec 24)
--   pins.sql      tablet PINs and logins, tightened: who sets the owner's PIN, unlocking, the level the server gives (Dec 24)
--   doors.sql     door, alarm and safe codes: one at a time, only to people allowed that door, every look written down (Dec 26)
begin;
-- Wait for a quiet moment first (Dec 31): all the store's tables at once, so this update and people saving never wait on each
-- other. Each try gives up within half a second and lets go of everything; saves made meanwhile go in right after. Most calls
-- read the access list first and then their table, some the other way around, so the tries take turns; every third doesn't wait.
do $wait$
declare every text[]; usual text := current_setting('lock_timeout');
begin
  for i in 0..79 loop
    begin
      select array_agg(format('public.%I', c.relname) order by case c.relname when 'desk_members' then 1 when 'app_docs' then 2 else case when i % 3 = 1 then 0 else 3 end end, c.relname) into every
        from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','p') and pg_has_role(c.relowner, 'USAGE');
      if every is null then return; end if;
      perform set_config('lock_timeout', '400ms', true);
      execute 'lock table ' || array_to_string(every, ', ') || ' in access exclusive mode' || case when i % 3 = 2 then ' nowait' else '' end;
      perform set_config('lock_timeout', usual, true);
      return;
    exception when lock_not_available or deadlock_detected then perform pg_sleep(0.05 + random() * 0.2); end;
  end loop;
  raise exception 'The store is busy saving right now. Nothing was changed. Run this again in a minute.';
end $wait$;
HEAD
for p in "${PARTS[@]}"; do
  printf '\n-- ######################################################################\n-- %s.sql\n-- ######################################################################\n' "$p"
  grep -v -x -i -E '(begin|commit);[[:space:]]*' "$SB/$p.sql"
done
printf '\ncommit;\n'
} > "$OUT"
echo "wrote $OUT ($(wc -l < "$OUT") lines)"
