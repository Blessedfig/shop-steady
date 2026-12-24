#!/usr/bin/env bash
# Puts every function in supabase/functions live in one store's project:  bash tools/deploy-functions.sh <project id>
# Only one:  bash tools/deploy-functions.sh <project id> <function>. shopify-hub is not for stores, so it needs its name.
# Needs the Supabase CLI and SUPABASE_ACCESS_TOKEN. Used by the Go live workflow and tools/new-store.mjs.
# Functions called by a timer, Shopify, Stripe, Twilio or a customer (no app sign-in) deploy with "Verify JWT" off;
# each of them checks its own key or signature instead (see the top of each index.ts).
set -uo pipefail
cd "$(dirname "$0")/.."
REF="${1:?project id}"; ONLY="${2:-}"
NOVERIFY=" pos-api mailbox phone-line product-fix shopify-sync shopify-auth shopify-link shopify-hub rewards stripe-webhook store-mcp claude-nightly "
# --yes: the CLI now asks to confirm and can't ask in a workflow (Dec 22 2026 run #6 stopped there).
# --remote=REF replaces --project-ref (deprecated, gone in CLI v4); it needs the "=", or the ref is read as a function name. One bad function no longer stops the rest.
failed=""
for d in supabase/functions/*/; do
  f=$(basename "$d"); [ -f "$d/index.ts" ] || continue
  if [ -n "$ONLY" ]; then [ "$f" = "$ONLY" ] || continue; elif [ "$f" = shopify-hub ]; then continue; fi
  flag=""; case "$NOVERIFY" in *" $f "*) flag="--no-verify-jwt";; esac
  echo "Deploying $f $flag"
  supabase functions deploy "$f" --remote="$REF" --yes $flag || failed="$failed $f"
done
if [ -n "$failed" ]; then echo "::error::These functions didn't deploy:$failed"; exit 1; fi
