#!/usr/bin/env bash
# A second clock: copies one day of the store (a database such as y_20270430) to its own server, so it can be looked at
# while the year runs on.   bash tests/year/second.sh y_20270430 [dir] [port]
set -euo pipefail
NAME=$1; FROM=${YEAR_FROM:-$1}; DIR=${2:-/var/tmp/stube-look}; PORT=${3:-54350}; SRC=${YEAR_DIR:-/var/tmp/stube-year}; BIN=/usr/lib/postgresql/16/bin; LIB=$(find /usr/lib -name libfaketime.so.1 | head -1)
if [ ! -d "$DIR/data" ]; then mkdir -p $DIR; echo +0 > $DIR/clock; echo $PORT > $DIR/port; chown -R postgres $DIR; chmod 666 $DIR/clock
  runuser -u postgres -- $BIN/initdb -D $DIR/data -A trust -U postgres >/dev/null
  runuser -u postgres -- env TZ=UTC LD_PRELOAD=$LIB FAKETIME_TIMESTAMP_FILE=$DIR/clock FAKETIME_NO_CACHE=1 FAKETIME_DONT_FAKE_MONOTONIC=1 $BIN/pg_ctl -D $DIR/data -o "-k $DIR -p $PORT -c listen_addresses=127.0.0.1 -c autovacuum=off -c fsync=off" -l $DIR/log -w start >/dev/null
  runuser -u postgres -- $BIN/pg_dumpall -h $SRC -p $(cat $SRC/port) -U postgres --roles-only | runuser -u postgres -- psql -h $DIR -p $PORT -U postgres -q >/dev/null 2>&1 || true; fi
runuser -u postgres -- psql -h $DIR -p $PORT -U postgres -q -c "drop database if exists $NAME" -c "create database $NAME"
runuser -u postgres -- $BIN/pg_dump -h $SRC -p $(cat $SRC/port) -U postgres $FROM | runuser -u postgres -- psql -h $DIR -p $PORT -U postgres -d $NAME -q >$DIR/restore.log 2>&1; mkdir -p $DIR/out; cp $SRC/out/ledger*.json $DIR/out/; echo "$NAME on $PORT"
