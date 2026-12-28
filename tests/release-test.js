// Opening the installed app (app/sw.js): with nothing new out, it opens from the device and asks the server about one
// file. A newer release shows on the very next load, and a copy that doesn't match its stamp is never trusted.
// Also: the Social media hub no longer freezes when it redraws while the website check is still on its way.
// Run: node tests/release-test.js   (needs Playwright; works on a throwaway copy of the app, no outside network)
const fs = require('fs'), http = require('http'), os = require('os'), path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const COPY = fs.mkdtempSync(path.join(os.tmpdir(), 'release-'));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const stamp = () => execFileSync(process.execPath, [path.join(COPY, 'tools/stamp-release.mjs')], { encoding: 'utf8' });
const change = (file, text) => fs.appendFileSync(path.join(COPY, 'app', file), '\n' + text + '\n');

(async () => {
  fs.cpSync(path.join(ROOT, 'app'), path.join(COPY, 'app'), { recursive: true });
  fs.cpSync(path.join(ROOT, 'tools/stamp-release.mjs'), path.join(COPY, 'tools/stamp-release.mjs'));
  stamp();
  let asked = [];
  const server = http.createServer((req, res) => {
    let f = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (f.endsWith('/')) f += 'index.html';
    asked.push(f);
    const file = path.join(COPY, f);
    if (!fs.existsSync(file)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); res.end(fs.readFileSync(file));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const URL_ = 'http://localhost:' + server.address().port + '/app/?demo#/home';
  const b = await chromium.launch(), ctx = await b.newContext(), page = await ctx.newPage();
  const open = async () => { asked = []; await page.goto('about:blank'); await page.goto(URL_); await page.waitForFunction(() => window.SSApp && SSApp.allLoaded()); };
  const release = () => fs.readFileSync(path.join(COPY, 'app/sw.js'), 'utf8').match(/CACHE = '([^']+)'/)[1];
  // the newest release is on the device: cached, and sealed or not
  const installed = async sealed => { for (let i = 0; i < 100; i++) {
    const s = await page.evaluate(async name => { if (!(await caches.has(name))) return null; const reg = await navigator.serviceWorker.getRegistration(); if (!reg || !reg.active || reg.installing || reg.waiting || reg.active.state !== 'activated') return null;
      return (await (await caches.open(name)).keys()).some(k => /\/sealed-/.test(k.url)); }, release()).catch(() => null);
    if (s === sealed) return true; await page.waitForTimeout(150); } return false; };

  await open();
  ok(await installed(true), 'the first visit keeps a copy whose files add up to the stamp');
  await open();
  const scripts = asked.filter(f => /\.(js|css|html)$/.test(f) && !/sw\.js$/.test(f));
  ok(scripts.length === 0 && asked.some(f => /sw\.js$/.test(f)), 'opening again asks only whether a new release is out (' + scripts.length + ' other app files asked for)');

  change('notes.js', 'window.NEW_RELEASE = 1;'); stamp();
  await open();
  ok(await page.evaluate(() => window.NEW_RELEASE === 1), 'a new release shows on the very next load');
  ok(await installed(true), 'and becomes the copy on the device');
  await open();
  ok(await page.evaluate(() => window.NEW_RELEASE === 1) && !asked.includes('/app/notes.js'), 'the load after that opens from the device again');

  // released with a raised number but without a fresh stamp: never trusted, every file asked for like before
  change('notes.js', 'window.UNSTAMPED = 1;');
  const sw = path.join(COPY, 'app/sw.js');
  fs.writeFileSync(sw, fs.readFileSync(sw, 'utf8').replace(/(CACHE = 'shop-steady-v)\d+/, '$199998').replace(/STAMP = '[^']+'/, "STAMP = 'wrong'"));
  await open(); ok(await installed(false), 'a copy that does not match its stamp is not sealed');
  change('notes.js', 'window.LATER = 1;');
  await open();
  ok(await page.evaluate(() => window.UNSTAMPED === 1 && window.LATER === 1), 'so the server\'s files are always used');

  await ctx.setOffline(true); await open();
  ok(await page.evaluate(() => window.LATER === 1), 'with no internet it still opens');
  await ctx.setOffline(false);

  // Social media hub: two draws while one website check is on its way
  const alive = await Promise.race([
    page.evaluate(async () => {
      let looks = 0; SSApp.website.web().url = 'https://shop.example.com';
      SSApp.demo = false; SSApp.sb = { functions: { invoke: () => (looks++, new Promise(r => setTimeout(() => r({ data: { status: 'up' } }), 300))) }, rpc: async () => ({ data: null }) };
      const both = Promise.all([SSApp.website.check(), SSApp.website.check()]);
      await Promise.resolve(); const early = SSApp.website.status(); await both;
      return early === null && SSApp.website.status().up === true && looks === 1; }),
    new Promise(r => setTimeout(() => r(false), 6000))]);
  ok(alive, 'asking twice about the website waits for the one look on its way');

  await b.close(); server.close(); fs.rmSync(COPY, { recursive: true, force: true });
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
