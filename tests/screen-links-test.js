// Run: node tests/screen-links-test.js. Every '#/screen' link written in the app opens a screen that exists. A link to
// a screen that was renamed or removed doesn't fail: it quietly lands on Home, so nobody notices. Also: pictures and
// pages the website links to are really there.
const { chromium } = require('playwright');
const fs = require('fs'),
  path = require('path');
const ROOT = path.join(__dirname, '..');
const APP = path.join(ROOT, 'app');
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml' };
const errs = [];
const ok = (yes, m) => {
  console.log((yes ? 'PASS ' : 'FAIL ') + m);
  if (!yes) errs.push(m);
};
// The customers' rewards app (rewards.html) has its own screens.
const SKIP = /^rewards-app\.js$/;

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block' });
  await ctx.route('https://shop.test/**', r => {
    let u = new URL(r.request().url()).pathname.replace(/^\/shop-steady/, '');
    if (u.endsWith('/')) u += 'index.html';
    const f = path.join(ROOT, u);
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    r.fulfill({
      status: 200,
      body: fs.readFileSync(f),
      headers: { 'content-type': types[path.extname(f)] || 'application/octet-stream' },
    });
  });
  await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const p = await ctx.newPage();
  await p.goto('https://shop.test/shop-steady/app/?demo');
  await p.waitForFunction(() => window.SSApp && SSApp.VIEWS && SSApp.VIEWS.taxlog && SSApp.VIEWS.wantbook);
  await p.waitForTimeout(800);
  const views = new Set(await p.evaluate(() => Object.keys(SSApp.VIEWS)));
  await b.close();

  const bad = [];
  for (const f of fs.readdirSync(APP).filter(f => f.endsWith('.js') && !SKIP.test(f))) {
    fs.readFileSync(path.join(APP, f), 'utf8')
      .split('\n')
      .forEach((line, i) => {
        for (const m of line.matchAll(/['"`]#\/([a-z]+)/g)) if (!views.has(m[1])) bad.push(`${f}:${i + 1} #/${m[1]}`);
      });
  }
  ok(views.size > 150, `the app lists its screens (${views.size})`);
  ok(!bad.length, 'every link in the app opens a real screen' + (bad.length ? ': ' + bad.join(', ') : ''));

  const missing = [];
  for (const f of fs.readdirSync(ROOT).filter(f => f.endsWith('.html') && f !== '404.html')) {
    const html = fs.readFileSync(path.join(ROOT, f), 'utf8');
    for (const m of html.matchAll(/(?:href|src)="([^"#?]+)[^"]*"/g)) {
      if (/^(https?:|mailto:|tel:|data:)/.test(m[1])) continue;
      if (!fs.existsSync(path.join(ROOT, m[1]))) missing.push(`${f} ${m[1]}`);
    }
  }
  ok(!missing.length, 'every website picture and page is there' + (missing.length ? ': ' + missing.join(', ') : ''));
  process.exit(errs.length ? 1 : 0);
})();
