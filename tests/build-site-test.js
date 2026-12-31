// The published site (tools/build-site.sh) holds everything a visitor needs and nothing else.
// Run: node tests/build-site-test.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'site-'));
const site = path.join(tmp, 'site'),
  apk = path.join(tmp, 'x.apk');
fs.writeFileSync(apk, 'test');
execFileSync('bash', [path.join(ROOT, 'tools/build-site.sh'), site, apk]);

const files = fs
  .readdirSync(site, { recursive: true })
  .filter(f => fs.statSync(path.join(site, f)).isFile())
  .map(f => f.split(path.sep).join('/'));
const has = f => files.includes(f);

// 1. nothing that isn't for visitors
const top = [...new Set(files.filter(f => f.includes('/')).map(f => f.split('/')[0]))].sort();
ok(top.join() === '.well-known,app,assets,downloads,for-dan', '1. only these folders: ' + top.join(', '));
const inner = files.filter(f => /\.(md|sql|ts|toml|ya?ml|sh|mjs|py)$|prompts|(^|\/)(tests?|package(-lock)?\.json)($|\/)/.test(f));
ok(!inner.length, '1. no notes, database files, prompts or tools: ' + inner.join(', '));

// 2. every page the code has at the top level, and everything the offline app keeps
const pages = fs.readdirSync(ROOT).filter(f => f.endsWith('.html'));
ok(pages.length > 5 && pages.every(has), '2. all ' + pages.length + ' website pages');
const shell = /const SHELL = \[([\s\S]*?)\];/.exec(fs.readFileSync(path.join(ROOT, 'app/sw.js'), 'utf8'))[1];
const kept = [...shell.matchAll(/'([^']+)'/g)].map(m => m[1].split('?')[0]).filter(f => f !== './');
const gone = kept.filter(f => !fs.existsSync(path.join(site, 'app', f)));
ok(kept.length > 200 && !gone.length, '2. all ' + kept.length + ' files the app keeps for offline: missing ' + gone.join(', '));

// 3. every local link and picture on every page leads somewhere
const dead = [];
for (const f of files.filter(x => x.endsWith('.html'))) {
  const html = fs.readFileSync(path.join(site, f), 'utf8').replace(/<script[^>]*>[\s\S]*?<\/script>/g, m => m.slice(0, m.indexOf('>') + 1));
  for (const m of html.matchAll(/\s(?:href|src)="([^"]+)"/g)) {
    const u = m[1].split(/[?#]/)[0];
    if (!u || /^([a-z]+:|\/\/)/i.test(u)) continue;
    const at = u.startsWith('/') ? u.replace(/^\/shop-steady/, '.') : path.posix.join(path.posix.dirname(f), u);
    const to = path.join(site, at);
    if (!fs.existsSync(to) || (fs.statSync(to).isDirectory() && !fs.existsSync(path.join(to, 'index.html')))) dead.push(f + ' > ' + m[1]);
  }
}
ok(!dead.length, '3. no dead links or pictures: ' + dead.slice(0, 8).join(', '));
ok(/href="downloads\/shop-steady-test\.apk"/.test(fs.readFileSync(path.join(site, 'get-app.html'), 'utf8')), '3. the Android button points at the site\'s own copy');

// 4. nothing a visitor or a clerk sees needs the code to be public (get-app.html is changed as it is published, above)
const needs = files
  .filter(f => /\.(html|js|css)$/.test(f) && !f.startsWith('app/vendor/'))
  .filter(f => /raw\.githubusercontent\.com\/blessedfig|github\.com\/blessedfig\/shop-steady\/(blob|releases|raw)/i.test(fs.readFileSync(path.join(site, f), 'utf8')));
// app/shell.js: the by-hand database links, shown only to the owner of the store that runs from this code
ok(needs.join() === 'app/shell.js', '4. links into the code: ' + needs.join(', '));

fs.rmSync(tmp, { recursive: true, force: true });
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
