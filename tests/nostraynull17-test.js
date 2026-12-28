// Dec 17 owner round (council r3): no screen shows the words null, undefined or NaN as visible text, with demo data
// and with an empty new store (optional parts missing is when it happens). Allow list for real names below.
// Run: node tests/nostraynull17-test.js [screenshot folder]
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, hasTouch: true });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => { errs.push('browser dialog: ' + d.message()); d.dismiss(); });
  // Words that may legitimately be visible (e.g. a customer called "Nan"): add them here with a reason.
  const ALLOW = [];
  const BAD = /(^|[\s(:·,])(null|undefined|NaN)(?=$|[\s).,:·])/m;
  const sweep = async label => {
    const routes = await page.evaluate(() => Object.keys(SSApp.VIEWS || {}).filter(x => !/[:/]/.test(x)));
    const hits = [];
    for (const r of routes) {
      await page.evaluate(r => { location.hash = '#/' + r; SSApp.route(); }, r);
      const t = await page.evaluate(() => (document.querySelector('main') || document.body).innerText);
      const m = t.match(BAD);
      if (m && !ALLOW.some(a => t.includes(a))) hits.push(r + ': "' + t.slice(Math.max(0, m.index - 40), m.index + 20).replace(/\n/g, ' | ') + '"');
    }
    for (const st of [0, 1, 2, 3, 4]) {
      await page.evaluate(i => { const S = SSApp.state(); S.setup[S.site] = S.setup[S.site] || {}; S.setup[S.site].quick = { step: i }; location.hash = '#/start'; SSApp.route(); }, st);
      const t = await page.evaluate(() => document.querySelector('main').innerText);
      const m = t.match(BAD); if (m) hits.push('quick start step ' + (st + 1) + ': "' + t.slice(Math.max(0, m.index - 40), m.index + 20).replace(/\n/g, ' | ') + '"');
    }
    ok(routes.length > 50 && !hits.length, label + ': ' + routes.length + ' screens + 5 quick start steps, no stray null/undefined/NaN' + (hits.length ? '\n  ' + hits.join('\n  ') : ''));
  };
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor(); await page.waitForTimeout(600);
  await sweep('demo store');
  // An empty new store, the way a signed-in owner starts (shell.js fresh(): {inv:{}, exp:[]}), with nothing filled in.
  await page.evaluate(() => { const S = SSApp.state(), keep = { tier: 'owner', site: S.site, mods: {}, setup: {} };
    Object.keys(S).forEach(k => delete S[k]); Object.assign(S, { inv: {}, exp: [] }, keep); location.hash = '#/home'; SSApp.route(); });
  await page.waitForTimeout(400);
  await sweep('empty new store');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 5).join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
