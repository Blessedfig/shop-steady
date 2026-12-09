#!/usr/bin/env bash
# Bot playtest setup: fresh local Postgres (tests/data-safety/db.sh), one database per persona copied from it,
# seeded, then a driver per persona in the background. Never touches live data.
#   PG_MODULE=/path/node_modules/pg bash tests/playtest/run.sh [persona ...]   (default: all five)
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; REPO="$(cd "$HERE/../.." && pwd)"
PERSONAS=("${@:-newowner teen manager expert takeover}"); PERSONAS=(${PERSONAS[@]})
[ -n "${KEEP_DB:-}" ] || bash "$REPO/tests/data-safety/db.sh" "$REPO"   # KEEP_DB=1 adds personas to the running test database
P=(runuser -u postgres -- psql -h /var/tmp/stube-live -p 54330 -U postgres -q -X)
for id in "${PERSONAS[@]}"; do
  db=$(node -e "const p=require('$HERE/personas.js')['$id']; console.log(p.db || 'pt_$id')"); seed=$(node -e "console.log(require('$HERE/personas.js')['$id'].seed)")
  if [ "$seed" != none ]; then   # seed 'none' = shares a database another persona (listed before it) set up
    "${P[@]}" -d postgres -c "drop database if exists $db" -c "create database $db template postgres" >/dev/null
    "${P[@]}" -d $db -c "update desk_members set name='Kayla Berg' where email='staff@test.local'; update desk_members set name='Max Ruiz' where email='mgr@test.local'" >/dev/null
    PGDATABASE=$db node "$HERE/seed.js" "$seed"
  fi
  rm -rf "$HERE/out/$id"; mkdir -p "$HERE/out/$id"
  PGDATABASE=$db nohup node "$HERE/driver.js" "$id" > "$HERE/out/$id/driver.log" 2>&1 &
done
for id in "${PERSONAS[@]}"; do for i in $(seq 60); do [ -f "$HERE/out/$id/ready" ] && break; sleep 1; done; echo "$id: $(cat "$HERE/out/$id/ready" 2>/dev/null || echo NOT READY, see out/$id/driver.log)"; done
