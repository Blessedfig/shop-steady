#!/usr/bin/env bash
# Fresh local Postgres loaded like the live Supabase (base files, then the one-paste go-live file) from repo $1.
set -euo pipefail
REPO="${1:-$(cd "$(dirname "$0")/../.." && pwd)}"; SB="$REPO/supabase"; T="$REPO/tests/sql"
BIN=/usr/lib/postgresql/16/bin; EXT=/usr/share/postgresql/16/extension
cp "$T"/pg_cron.control "$T"/pg_cron--1.0.sql "$T"/pg_net.control "$T"/pg_net--1.0.sql "$EXT"/
DIR=/var/tmp/stube-live
if [ -d "$DIR" ]; then runuser -u postgres -- $BIN/pg_ctl -D $DIR/data -m fast stop >/dev/null 2>&1 || true; rm -rf $DIR; fi
mkdir -p $DIR; chown postgres $DIR
runuser -u postgres -- $BIN/initdb -D $DIR/data -A trust -U postgres >/dev/null
runuser -u postgres -- $BIN/pg_ctl -D $DIR/data -o "-k $DIR -p 54330 -c listen_addresses=127.0.0.1" -l $DIR/log -w start >/dev/null
P=(runuser -u postgres -- psql -h $DIR -p 54330 -U postgres -d postgres -v ON_ERROR_STOP=1 -q -X)
"${P[@]}" -c 'create extension if not exists pgcrypto with schema public' >/dev/null
"${P[@]}" < "$T/stub-supabase.sql" >/dev/null
for f in setup sync private-areas staff-safety ask morning-run; do "${P[@]}" < "$SB/$f.sql" >/dev/null 2>&1 || { echo "FAIL base $f"; exit 1; }; done
"${P[@]}" < "$SB/go-live-everything.sql" > $DIR/golive.log 2>&1 || { echo FAIL go-live; tail -5 $DIR/golive.log; exit 1; }
for x in ${EXTRA:-}; do "${P[@]}" < "$SB/$x.sql" >/dev/null 2>&1 || { echo "FAIL extra $x"; exit 1; }; done
# team: owner, manager, staff
"${P[@]}" <<'SQL'
insert into auth.users(id,email) values ('00000000-0000-0000-0000-00000000000a','owner@test.local'),('00000000-0000-0000-0000-00000000000b','mgr@test.local'),('00000000-0000-0000-0000-00000000000c','staff@test.local') on conflict do nothing;
insert into public.desk_members(email, role, name) values ('owner@test.local','owner','Olive Owner'),('mgr@test.local','manager','Max Manager'),('staff@test.local','staff','Sam Staff') on conflict (email) do update set role=excluded.role;
SQL
echo "db ready on 127.0.0.1:54330"
