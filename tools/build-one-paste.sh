#!/usr/bin/env bash
# Builds supabase/go-live-everything.sql: every database change the app needs on top of the base files that are
# already live (setup, sync, private-areas, staff-safety, ask, morning-run), in one transaction, in the tested order.
# Run it again after changing any of the files below:  bash tools/build-one-paste.sh
# tests/sql-apply.sh checks that the built file matches its parts and applies cleanly, twice.
set -euo pipefail
SB="$(cd "$(dirname "$0")/.." && pwd)/supabase"
PARTS=(go-live books handover secure customers shopify-link papers facts household)
OUT="$SB/go-live-everything.sql"
{
cat <<'HEAD'
-- ONE PASTE FOR EVERYTHING (built by tools/build-one-paste.sh; do not edit by hand, edit the part files and rebuild).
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
--   shopify-link.sql  public Shopify app: access renewal and privacy requests
--   papers.sql    business papers kit (owner only, private file storage)
--   facts.sql     store facts: rooms, hours, routines and settings every feature reads (Dec 5)
--   household.sql the owner's own money area, owner only (Dec 20)
begin;
HEAD
for p in "${PARTS[@]}"; do
  printf '\n-- ######################################################################\n-- %s.sql\n-- ######################################################################\n' "$p"
  grep -v -x -i -E '(begin|commit);[[:space:]]*' "$SB/$p.sql"
done
printf '\ncommit;\n'
} > "$OUT"
echo "wrote $OUT ($(wc -l < "$OUT") lines)"
