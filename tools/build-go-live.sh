#!/usr/bin/env bash
# Builds supabase/go-live.sql from its part files, the way tools/build-one-paste.sh builds go-live-everything.sql.
# go-live.sql used to be pasted together by hand; now it is generated, so it can never drift from its parts.
#   bash tools/build-go-live.sh           rebuild it
#   bash tools/build-go-live.sh --check   fail if it is out of date (the code-style workflow runs this)
# Each part keeps its own header comment; a part's first line naming its own file is folded into the separator.
set -euo pipefail
SB="$(cd "$(dirname "$0")/.." && pwd)/supabase"
PARTS=(shopify lockdown catalog product-fix online-store records hr payroll opportunities jot rewards phone extension
  social handover checkout receipts server-access arrivals vendor-feeds order-watch shelf)
OUT="$SB/go-live.sql"
build() {
cat <<'HEAD'
-- GO-LIVE RUN (built by tools/build-go-live.sh; do not edit by hand, edit the part files and rebuild).
-- Everything the merged app needs that was not in the live database on Dec 1 2026, in one paste. It is also the
-- first part of go-live-everything.sql, which is the one to run today.
-- Supabase > SQL Editor > New query > paste this whole file > Run. All or nothing: if any part fails, nothing changes.
-- Running it again is safe. Already live before this (do not need to run again): setup, sync, private-areas,
-- staff-safety, ask, morning-run (hr), books.
--
-- Contents, in order (each part is the file of the same name in supabase/):
--   1. shopify.sql       again: more change kinds for the product fixer; app users may only write the columns they should
--   2. lockdown.sql      security lockdown from the Nov 27 check
--   3. catalog.sql       vendors, title search, orders, purchase history, restock what sold (section 16), auto check-in
--   4. product-fix.sql   hourly Shopify product cleanup (nothing changes in Shopify until the owner approves a fix)
--   5. online-store.sql  online store rules (off until the owner turns them on)
--   6. records.sql       Import records (owner only)
--   7. hr.sql            again, with the newer private areas listed
--   8. payroll.sql       payroll area, owner only
--   9. opportunities.sql grants, loans and credits area, manager and owner
--  10. jot.sql           quick notes: the private add-only note link
--  11. rewards.sql       store rewards for customers (Fig Rewards)
--  12. phone.sql         phone order line: the order robot's callers, requests, deposits and auto-order (off until set up)
--  13. extension.sql     browser helper: owner-only business details for vendor forms, page lookups, AI page reads (capped daily)
--  14. social.sql        social posts: the owner's Facebook/Instagram/Pinterest connections (tokens never leave the database)
--  15. handover.sql      hand-over: the money picture (handmoney) is store manager and owner only
--  16. checkout.sql      Checkout screen: every Shopify sale as a receipt
--  17. receipts.sql      receipt photos for Expenses (store manager and owner)
--  18. server-access.sql the server functions (Shopify connect/sync, invites, Ask) can read and write the app's tables
--  19. arrivals.sql      each vendor's claim window for short or damaged boxes ("Are my orders all in?")
--  20. vendor-feeds.sql  feed inbox: vendor files that arrive on their own (PRH ONIX and stock files)
--  21. order-watch.sql   order and bill emails read automatically; received stock reaches Shopify after a person confirms
--  22. shelf.sql         shelf count from photos, set in Shopify only after a manager or the owner confirms
-- Timers it sets (pg_cron): shopify-sync every 5 min, catalog-from-shopify hourly, auto-receive every 15 min,
-- mailbox every 30 min, product-fix hourly, phone-line every 5 min (only when texts are waiting). They do nothing until Shopify is connected.
begin;
HEAD
for p in "${PARTS[@]}"; do
  printf '\n-- ======================================================================\n-- %s.sql\n-- ======================================================================\n' "$p"
  grep -v -x -i -E '(begin|commit);[[:space:]]*' "$SB/$p.sql" | sed "1{/^-- $p\.sql[[:space:]]*\$/d}"
done
printf '\ncommit;\n'
}
if [ "${1:-}" = "--check" ]; then
  cmp -s <(build) "$OUT" || { echo "supabase/go-live.sql is out of date: run  bash tools/build-go-live.sh"; exit 1; }
  echo "supabase/go-live.sql matches its ${#PARTS[@]} parts"
else
  build > "$OUT"; echo "wrote $OUT ($(wc -l < "$OUT") lines)"
fi
