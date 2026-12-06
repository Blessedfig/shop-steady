// Every file the service worker caches for offline use must exist: one bad entry used to empty the whole offline copy.
// Also checks that every app script index.html loads is in the offline list.
const fs = require('fs'), path = require('path');
const APP = path.resolve(__dirname, '..', 'app');
const src = fs.readFileSync(path.join(APP, 'sw.js'), 'utf8');
const m = src.match(/const SHELL = \[([\s\S]*?)\];/);
if (!m) { console.error('SHELL list not found in sw.js'); process.exit(1); }
const shell = [...m[1].matchAll(/'([^']+)'/g)].map(x => x[1]);
let bad = 0;
const seen = new Set();
for (const u of shell) {
  if (seen.has(u)) { console.log('listed twice:', u); bad++; }
  seen.add(u);
  if (u === './') continue;
  if (!u.startsWith('./')) { console.log('not a file path:', u); bad++; continue; }
  if (!fs.existsSync(path.join(APP, u))) { console.log('missing file:', u); bad++; }
}
const html = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');
for (const s of html.matchAll(/<script[^>]+src="([^"]+)"/g)) {
  const u = s[1].startsWith('./') ? s[1] : './' + s[1];
  if (/^\.\/(https?:)?\/\//.test(u)) continue;
  if (!seen.has(u.split('?')[0])) { console.log('loaded by index.html but not cached offline:', u); bad++; }
}
console.log(`${shell.length} offline files checked, ${bad} problems`);
process.exit(bad ? 1 : 0);
