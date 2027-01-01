#!/usr/bin/env bash
# Starts new-store testers: bash tests/newstore/run.sh ruth dev     (see README.md)
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; REPO="$(cd "$HERE/../.." && pwd)"; export NS_MODULES="${NS_MODULES:-/tmp/nsmod/node_modules}"
[ -d "$NS_MODULES/stripe" ] || npm install --silent --prefix "$(dirname "$NS_MODULES")" @supabase/supabase-js@2 @anthropic-ai/sdk stripe@23.4.0 web-push@3.6.7 pg
runuser -u postgres -- psql -h /var/tmp/stube-live -p 54330 -U postgres -c 'select 1' >/dev/null 2>&1 || bash "$REPO/tests/data-safety/db.sh" "$REPO"
for id in "$@"; do
  rm -rf "$HERE/out/$id"; mkdir -p "$HERE/out/$id"
  nohup node --experimental-strip-types --no-warnings "$HERE/driver.js" "$id" > "$HERE/out/$id/driver.log" 2>&1 &
done
for id in "$@"; do for _ in $(seq 90); do [ -f "$HERE/out/$id/ready" ] && break; sleep 1; done; echo "$id: $(cat "$HERE/out/$id/ready" 2>/dev/null || tail -3 "$HERE/out/$id/driver.log")"; done
