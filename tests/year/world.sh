#!/usr/bin/env bash
# The practice store that lives through a whole year. One local Postgres whose clock is made up (libfaketime reads the
# day from $DIR/clock), loaded with this repo's database files. Never touches live data.
#   sudo bash tests/year/world.sh [port]      then: node tests/year/run-year.js
set -euo pipefail
REPO="$(cd "$(dirname "$0")/../.." && pwd)"; SB="$REPO/supabase"; T="$REPO/tests/sql"
PORT=${1:-54340}; DIR=${YEAR_DIR:-/var/tmp/stube-year}; BIN=/usr/lib/postgresql/16/bin; EXT=/usr/share/postgresql/16/extension
LIB=$(find /usr/lib -name libfaketime.so.1 | head -1); [ -n "$LIB" ] || { echo "apt-get install faketime first"; exit 1; }
cp "$T"/pg_cron.control "$T"/pg_cron--1.0.sql "$T"/pg_net.control "$T"/pg_net--1.0.sql "$EXT"/
if [ -d "$DIR" ]; then runuser -u postgres -- $BIN/pg_ctl -D $DIR/data -m fast stop >/dev/null 2>&1 || true; rm -rf $DIR; fi
mkdir -p $DIR; echo "@${YEAR_START:-2027-01-01 14:00:00}" > $DIR/clock; chown -R postgres $DIR; chmod 666 $DIR/clock; echo $PORT > $DIR/port
runuser -u postgres -- $BIN/initdb -D $DIR/data -A trust -U postgres >/dev/null
# the day moves only when the year script moves it, so a slow step never turns into a late night
runuser -u postgres -- env TZ=UTC LD_PRELOAD=$LIB FAKETIME_TIMESTAMP_FILE=$DIR/clock FAKETIME_NO_CACHE=1 FAKETIME_DONT_FAKE_MONOTONIC=1 \
  $BIN/pg_ctl -D $DIR/data -o "-k $DIR -p $PORT -c listen_addresses=127.0.0.1 -c autovacuum=off -c fsync=off" -l $DIR/log -w start >/dev/null
P=(runuser -u postgres -- psql -h $DIR -p $PORT -U postgres -d postgres -v ON_ERROR_STOP=1 -q -X)
"${P[@]}" -c 'create extension if not exists pgcrypto with schema public' >/dev/null
"${P[@]}" < "$T/stub-supabase.sql" >/dev/null
for f in setup sync private-areas staff-safety ask morning-run go-live-everything; do "${P[@]}" < "$SB/$f.sql" > $DIR/$f.log 2>&1 || { echo "FAIL $f"; tail -5 $DIR/$f.log; exit 1; }; done
"${P[@]}" -c "select 'the store''s clock says ' || now()" -t
