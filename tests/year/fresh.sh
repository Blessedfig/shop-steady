#!/usr/bin/env bash
# A fresh store on New Year's Day 2027.
set -e; cd "$(dirname "$0")"; rm -rf "${YEAR_DIR:-/var/tmp/stube-year}/out"; bash world.sh ${1:-54340} >/dev/null; node seed.js
