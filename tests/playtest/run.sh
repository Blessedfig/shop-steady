#!/usr/bin/env bash
# Bot playtest setup: fresh local Postgres (tests/data-safety/db.sh), one database per persona copied from it,
# seeded, then a driver per persona in the background. Never touches live data.
#   PG_MODULE=/path/node_modules/pg bash tests/playtest/run.sh [persona ...]   (default: all five)
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; REPO="$(cd "$HERE/../.." && pwd)"
PERSONAS=("${@:-newowner teen manager expert takeover}"); PERSONAS=(${PERSONAS[@]})
# KEEP_DB=1 adds personas to the running test server. Wave 11 (zv341, zv344): the personas were copied from a base built
# two days earlier, so the newer database files (safekeep.sql, takeout.sql) were missing. Now each run builds a fresh
# base (pt_base) from this repo's files on the running server, so a copy always has every current database file.
BASE=postgres
if [ -n "${KEEP_DB:-}" ]; then BASE=pt_base; INTO=$BASE bash "$REPO/tests/data-safety/db.sh" "$REPO"; else bash "$REPO/tests/data-safety/db.sh" "$REPO"; fi
P=(runuser -u postgres -- psql -h /var/tmp/stube-live -p 54330 -U postgres -q -X)
for id in "${PERSONAS[@]}"; do
  db=$(node -e "const p=require('$HERE/personas.js')['$id']; console.log(p.db || 'pt_$id')"); seed=$(node -e "console.log(require('$HERE/personas.js')['$id'].seed)")
  if [ "$seed" != none ]; then   # seed 'none' = shares a database another persona (listed before it) set up
    "${P[@]}" -d postgres -c "drop database if exists $db" -c "create database $db template $BASE" >/dev/null
    # the owner login is named as the persona when the persona is the owner (personas.js ownerName), else "Store Owner"
    own=$(node -e "console.log(require('$HERE/personas.js').ownerName('$id'))")
    "${P[@]}" -d $db -c "update desk_members set name='Kayla Berg' where email='staff@test.local'; update desk_members set name='Max Ruiz' where email='mgr@test.local'; update desk_members set name='$own' where email='owner@test.local'" >/dev/null
    PGDATABASE=$db OWNER_NAME="$own" node "$HERE/seed.js" "$seed"
    # personas live at a made-up time of day (P.clock), often hours ahead of this machine's clock: widen the punch
    # time window in this test database only, so clock-ins aren't refused as "not right now" (the app's own refusal
    # path is tested in tests/beginner-fixes-test.js)
    sed -n '/^create or replace function public.punch_guard/,/^end \$\$;/p' "$REPO/supabase/secure.sql" \
      | sed "s/interval '5 minutes'/interval '30 hours'/; s/interval '16 hours'/interval '40 hours'/" | "${P[@]}" -d $db >/dev/null
  fi
  rm -rf "$HERE/out/$id"; mkdir -p "$HERE/out/$id"
  PGDATABASE=$db nohup node "$HERE/driver.js" "$id" > "$HERE/out/$id/driver.log" 2>&1 &
done
for id in "${PERSONAS[@]}"; do for i in $(seq 60); do [ -f "$HERE/out/$id/ready" ] && break; sleep 1; done; echo "$id: $(cat "$HERE/out/$id/ready" 2>/dev/null || echo NOT READY, see out/$id/driver.log)"; done
