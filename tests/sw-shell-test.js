// Every file the service worker caches for offline use must exist: one bad entry used to empty the whole offline copy.
// Also checks that every app script (index.html core + later.js) is in the offline list, and none loads twice.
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
// Scripts come from index.html (the core) and later.js (everything else, fetched right after).
const later = fs.readFileSync(path.join(APP, 'later.js'), 'utf8').match(/const LATER = \[([\s\S]*?)\];/);
if (!later) { console.log('LATER list not found in later.js'); bad++; }
const scripts = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map(x => x[1]).concat(later ? [...later[1].matchAll(/'([^']+)'/g)].map(x => x[1]) : []);
const once = new Set();
for (const s0 of scripts) { if (once.has(s0)) { console.log('script loaded twice:', s0); bad++; } once.add(s0); }
for (const s of scripts.map(x => [null, x])) {
  const u = s[1].startsWith('./') ? s[1] : './' + s[1];
  if (/^\.\/(https?:)?\/\//.test(u)) continue;
  if (!seen.has(u.split('?')[0])) { console.log('loaded by index.html but not cached offline:', u); bad++; }
}
// Every app module is loaded by something: index.html, later.js, or its own page (a merge once dropped timing.js).
// hear-worklet.js runs on the sound thread: hearing.js loads it when someone taps Listen.
// page-sw.js is the small offline copy jot-link.js and rewards-app.js register for their own pages.
const pages = fs.readdirSync(APP).filter(f => f.endsWith('.html')).map(f => fs.readFileSync(path.join(APP, f), 'utf8')).join('\n');
for (const f of fs.readdirSync(APP).filter(f => f.endsWith('.js') && !['sw.js', 'config.example.js', 'hear-worklet.js', 'page-sw.js'].includes(f))) {
  if (!once.has(f) && !once.has('./' + f) && !pages.includes('src="' + f)) { console.log('never loaded:', f); bad++; }
}
// The release is stamped (app/sw.js trusts a device's copy only when it matches): a forgotten stamp would leave phones on old files.
const stamp = require('child_process').spawnSync(process.execPath, [path.join(__dirname, '../tools/stamp-release.mjs'), '--check'], { encoding: 'utf8' });
if (stamp.status) { console.log(stamp.stderr.trim()); bad++; }
console.log(`${shell.length} offline files checked, ${bad} problems`);
process.exit(bad ? 1 : 0);
