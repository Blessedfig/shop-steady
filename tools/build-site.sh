#!/usr/bin/env bash
# Copies only what a visitor's browser needs into one folder: the website, the app and their pictures.
# Tests, database files, notes, drawing prompts and tools stay out. .github/workflows/publish.yml publishes the folder.
#   bash tools/build-site.sh <empty folder> [path to the Android test app]
# A new page at the top level (*.html) goes along by itself. A new top-level folder must be added to KEEP.
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=${1:?where to put the site}
APK=${2:-}
KEEP=(':(glob)*.html' site.css ripple-demo.js humans.txt .well-known app assets for-dan)
LEAVE=(':(exclude,glob)**/*.md' ':(exclude,glob)**/prompts.json' ':(exclude,glob)**/prompts/**' ':(exclude)app/art/emotes/emotes.json')

mkdir -p "$OUT"
[ -z "$(ls -A "$OUT")" ] || { echo "$OUT is not empty" >&2; exit 1; }
git ls-files -z -- "${KEEP[@]}" "${LEAVE[@]}" | tar --null -T - -cf - | tar -xf - -C "$OUT"
touch "$OUT/.nojekyll" # served as they are, .well-known included

# The Android test app sits on the code's release page, which only opens for visitors while the code is public.
# Given the file, the site carries its own copy and the button points there.
if [ -n "$APK" ]; then
  mkdir -p "$OUT/downloads"
  cp "$APK" "$OUT/downloads/shop-steady-test.apk"
  sed -i -E 's#https://github\.com/[^"]*/shop-steady-test\.apk#downloads/shop-steady-test.apk#' "$OUT/get-app.html"
  grep -q 'href="downloads/shop-steady-test.apk"' "$OUT/get-app.html"
fi
echo "$(find "$OUT" -type f | wc -l) files, $(du -sh "$OUT" | cut -f1)"
