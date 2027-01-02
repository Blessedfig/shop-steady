#!/usr/bin/env bash
# One moment of the year for the bots: that day's store on its own server and clock, with each person's device signed in.
#   YEAR_DIR=/var/tmp/stube-year bash tests/year/moment.sh 3      then: node tests/playtest/pt.js m03yowner look
set -euo pipefail
cd "$(dirname "$0")/../.."; i=$1; k=${YEAR_KIND:+b}m$(printf %02d $i); DIR=/var/tmp/stube-$k; PORT=$((54400 + i + ${YEAR_KIND:+40} + 0))
read -r day hm who <<<"$(node -e "const m=(process.env.YEAR_KIND ? require('./tests/year/bad.js').MOMENTS : require('./tests/year/months.js'))[$i-1];console.log(m.day,m.hm,Object.keys(m.who).join(' '))")"
bash tests/year/second.sh y_${day//-/} $DIR $PORT 2>/dev/null
YEAR_DIR=$DIR node -e "const W=require('./tests/year/world.js');W.at('$day','$hm').then(()=>process.exit(0))"
for w in $who; do setsid nohup node tests/playtest/driver.js $k$w > $DIR/$w.log 2>&1 & done
sleep 12; for w in $who; do tail -1 $DIR/$w.log; done
