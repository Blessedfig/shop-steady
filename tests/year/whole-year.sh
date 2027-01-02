#!/usr/bin/env bash
# The whole year, one stretch per run, keeping a copy of the store at each month's end and on every moment of months.js
# (databases y_20270114 ...).   bash tests/year/whole-year.sh [the day to start from]
set -e; cd "$(dirname "$0")"; from=${1:-2027-01-02}
main(){ for to in 2027-01-14 2027-01-31 2027-02-16 2027-02-28 2027-03-15 2027-03-31 2027-04-12 2027-04-30 2027-05-13 2027-05-31 2027-06-14 2027-06-30 2027-07-06 2027-07-31 2027-08-26 2027-08-31 2027-09-15 2027-09-30 2027-10-20 2027-10-31 2027-11-27 2027-11-30 2027-12-22 2027-12-31 2028-01-18 2028-01-31; do
  [[ $to < $from ]] && continue; node run-year.js $from $to; from=$(date -d "$to +1 day" +%F); done; echo WHOLE YEAR DONE; }
main
