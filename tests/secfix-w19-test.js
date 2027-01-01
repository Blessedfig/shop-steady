// Security read of v378: harassment label never guessed; Tell notes give no health reason; held receipt photo per person.
const fs = require('fs');
let bad = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
const heard = fs.readFileSync(__dirname + '/../app/heard.js', 'utf8');
ok(!/Customer was abusive/.test(heard), 'harassment posts keep the normal label (no "Customer was abusive" guess)');
const sh = fs.readFileSync(__dirname + '/../app/shifts.js', 'utf8');
ok(!/replace\(' out sick', ' is out sick'\)/.test(sh) && /covering for /.test(sh), 'Tell notes to a coworker say "covering for", not "out sick"');
const inv = fs.readFileSync(__dirname + '/../app/inventory.js', 'utf8');
ok(/held\.by === /.test(inv) && /ss-lock/.test(inv), 'held receipt photo is per person and dropped on lock');
ok(/dispatchEvent\(new Event\('ss-lock'\)\)/.test(fs.readFileSync(__dirname + '/../app/shell.js', 'utf8')), 'lockNow sends ss-lock');
ok(/today\(\) && \(isOwner\(\) \|\| /.test(fs.readFileSync(__dirname + '/../app/daysales.js', 'utf8')), '"Closed that day" with no schedule is owner only');
if (bad) { console.log(bad + ' failed'); process.exit(1); } console.log('ALL PASS');
