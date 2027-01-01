#!/usr/bin/env bash
# Runs every database file in the order the owner runs them in Supabase, on a throwaway local Postgres 16,
# then runs them all a second time (each file says "running it again is safe"; this checks that).
# Files go in on stdin, so the postgres user never needs to read the checkout.
# Needs Postgres (14+) server binaries and root (to add the pg_cron/pg_net stand-ins). Nothing touches the live database.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; REPO="$(dirname "$HERE")"; SB="$REPO/supabase"
VER="${PGVER:-$(ls /usr/lib/postgresql 2>/dev/null | sort -V | tail -1)}"
[ -n "$VER" ] || { echo "No Postgres server found under /usr/lib/postgresql"; exit 1; }
BIN="/usr/lib/postgresql/$VER/bin"; EXT="/usr/share/postgresql/$VER/extension"
cp "$HERE"/sql/pg_cron.control "$HERE"/sql/pg_cron--1.0.sql "$HERE"/sql/pg_net.control "$HERE"/sql/pg_net--1.0.sql "$EXT"/
DIR="$(mktemp -d /var/tmp/stube-pg.XXXX)"; chown postgres "$DIR"
as_pg(){ runuser -u postgres -- "$@"; }
as_pg "$BIN/initdb" -D "$DIR/data" -A trust -U postgres >/dev/null
as_pg "$BIN/pg_ctl" -D "$DIR/data" -o "-k $DIR -p 54329 -c listen_addresses=''" -l "$DIR/log" -w start >/dev/null
trap 'as_pg "$BIN/pg_ctl" -D "$DIR/data" -m fast stop >/dev/null; rm -rf "$DIR"' EXIT
PSQL=(as_pg psql -h "$DIR" -p 54329 -U postgres -d postgres -v ON_ERROR_STOP=1 -q -X)
"${PSQL[@]}" -c 'create extension if not exists pgcrypto with schema public' >/dev/null
"${PSQL[@]}" < "$HERE/sql/stub-supabase.sql" >/dev/null
# The order from supabase/README and go-live.sql: what was live before go-live, then go-live, then books, then secure last.
ORDER=(setup sync private-areas staff-safety ask morning-run go-live books handover secure customers papers facts setup-status push ai-connect safekeep photos rentals bookmix book-intake duties till-cash custom-sales buybudget booklookup okay ai-budget household social-hub team-voice takeout pins doors ${EXTRA_SQL:-})
for round in 1 2; do
  for f in "${ORDER[@]}"; do
    [ -f "$SB/$f.sql" ] || { echo "missing supabase/$f.sql"; exit 1; }
    if ! out=$("${PSQL[@]}" < "$SB/$f.sql" 2>&1 >/dev/null); then echo "FAIL round $round: $f.sql"; echo "$out" | grep -v NOTICE | head -8; exit 1; fi
    echo "ok round $round: $f.sql"
  done
done
"${PSQL[@]}" < "$HERE/sql/privacy-test.sql" | grep -v "^ *[{(-]\|set_config\|^$"
"${PSQL[@]}" < "$HERE/sql/papers-test.sql" | grep -v "^ *[{(-]\|set_config\|^$"
"${PSQL[@]}" < "$HERE/sql/facts-test.sql" | grep -v "^ *[{(-]\|set_config\|^$"
"${PSQL[@]}" < "$HERE/sql/setup-status-test.sql" | grep -v "^ *[{(-]\|set_config\|^$"
"${PSQL[@]}" < "$HERE/sql/ai-connect-test.sql" | grep -v "^ *[{(-]\|set_config\|^$"
"${PSQL[@]}" < "$HERE/sql/safekeep-test.sql" | grep -v "^ *[{(-]\|set_config\|^$"
"${PSQL[@]}" < "$HERE/sql/bookmix-test.sql" | grep -v "^ *[{(-]\|set_config\|^$"
"${PSQL[@]}" < "$HERE/sql/phone-dayoff-test.sql" | grep -v "^ *[{(-]\|set_config\|^$"
"${PSQL[@]}" < "$HERE/sql/okay-test.sql" | grep -v "^ *[{(-]\|set_config\|^$"
"${PSQL[@]}" < "$HERE/sql/custom-sales-test.sql" | grep -v "^ *[{(-]\|set_config\|^$"
"${PSQL[@]}" < "$HERE/sql/takeout-test.sql" | grep -v "^ *[{(-]\|set_config\|^$"
"${PSQL[@]}" < "$HERE/sql/team-voice-test.sql" | grep -v "^ *[{(-]\|set_config\|^$"
"${PSQL[@]}" < "$HERE/sql/locks-test.sql"
"${PSQL[@]}" < "$HERE/sql/doors-test.sql"
"${PSQL[@]}" < "$HERE/sql/keeps-test.sql"
"${PSQL[@]}" < "$HERE/sql/gift-test.sql"
"${PSQL[@]}" < "$HERE/sql/sec-s4-test.sql"
"${PSQL[@]}" < "$HERE/sql/know-test.sql"
"${PSQL[@]}" < "$HERE/sql/jot-test.sql"
"${PSQL[@]}" < "$HERE/sql/ai-budget-test.sql" | grep -v "^ *[{(-]\|set_config\|^$"
# The one-paste file: it must match its parts, then apply cleanly (twice) on a fresh database that has only the base files.
cp "$SB/go-live-everything.sql" "$DIR/one-paste.sql"; bash "$REPO/tools/build-one-paste.sh" >/dev/null
cmp -s "$SB/go-live-everything.sql" "$DIR/one-paste.sql" || { echo "FAIL: supabase/go-live-everything.sql is out of date; run: bash tools/build-one-paste.sh"; cp "$DIR/one-paste.sql" "$SB/go-live-everything.sql"; exit 1; }
"${PSQL[@]}" -c 'create database onepaste' >/dev/null
P2=(as_pg psql -h "$DIR" -p 54329 -U postgres -d onepaste -v ON_ERROR_STOP=1 -q -X)
"${P2[@]}" -c 'create extension if not exists pgcrypto with schema public' >/dev/null
"${P2[@]}" < "$HERE/sql/stub-supabase.sql" >/dev/null
for f in setup sync private-areas staff-safety ask morning-run; do "${P2[@]}" < "$SB/$f.sql" >/dev/null 2>&1 || { echo "FAIL one-paste base: $f.sql"; exit 1; }; done
for round in 1 2 3; do
  if ! out=$("${P2[@]}" < "$SB/go-live-everything.sql" 2>&1 >/dev/null); then echo "FAIL round $round: go-live-everything.sql"; echo "$out" | grep -v NOTICE | head -8; exit 1; fi
  echo "ok round $round: go-live-everything.sql (one paste)"
  # the next round, and every one after, runs over Shopify changes of every kind
  "${P2[@]}" -c "insert into public.shopify_changes (kind, variant_id, new_value) select k, 1, 'x' from unnest(array['cost','vendor','stock','barcode','price','type','tracked']) k"
done
"${P2[@]}" < "$HERE/sql/privacy-test.sql" | grep -v "^ *[{(-]\|set_config\|^$"
"${P2[@]}" < "$HERE/sql/papers-test.sql" | grep -v "^ *[{(-]\|set_config\|^$"
"${P2[@]}" < "$HERE/sql/facts-test.sql" | grep -v "^ *[{(-]\|set_config\|^$"
"${P2[@]}" < "$HERE/sql/ai-connect-test.sql" | grep -v "^ *[{(-]\|set_config\|^$"
"${P2[@]}" < "$HERE/sql/safekeep-test.sql" | grep -v "^ *[{(-]\|set_config\|^$"
"${P2[@]}" < "$HERE/sql/locks-test.sql"
"${P2[@]}" < "$HERE/sql/doors-test.sql"
"${P2[@]}" < "$HERE/sql/keeps-test.sql"
"${P2[@]}" < "$HERE/sql/gift-test.sql"
"${P2[@]}" < "$HERE/sql/sec-s4-test.sql"
"${P2[@]}" < "$HERE/sql/know-test.sql"
"${P2[@]}" < "$HERE/sql/jot-test.sql"
echo "All database files apply cleanly, twice."
