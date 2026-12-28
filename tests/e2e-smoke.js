// End-to-end smoke test of the whole app in demo mode: every screen, as every level, on a phone and a computer.
// Fails on any page error, console error, or a screen that renders nothing.
// Run: node tests/e2e-smoke.js   (needs Playwright; serves the repo from disk, no server or network needed)
//   ONLY=week,cashflow node tests/e2e-smoke.js   checks just those screens.
const { chromium } = require('playwright');
const fs = require('fs'),
  path = require('path');
const ROOT = path.resolve(__dirname, '..');
const BASE = 'https://shop.test/shop-steady/';
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};
const TIERS = ['staff', 'lead', 'manager', 'owner'];
const SIZES = [
  { name: 'phone', width: 390, height: 844 },
  { name: 'computer', width: 1280, height: 900 },
];
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
// Messages that come from the test setup itself, not the app.
const IGNORE = [/Failed to load resource/i, /fonts\.(googleapis|gstatic)/i, /service ?worker/i, /net::ERR/i];

(async () => {
  const browser = await chromium.launch();
  let failed = 0,
    checked = 0;
  for (const size of SIZES) {
    const ctx = await browser.newContext({
      viewport: { width: size.width, height: size.height },
      serviceWorkers: 'block',
    });
    await ctx.route('**/*', route => {
      const u = new URL(route.request().url());
      if (u.hostname !== 'shop.test') return route.fulfill({ status: 204, body: '' }); // no outside calls in the test
      let p = decodeURIComponent(u.pathname.replace(/^\/shop-steady\//, ''));
      if (!p || p.endsWith('/')) p += 'index.html';
      const f = path.join(ROOT, p);
      if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory())
        return route.fulfill({ status: 404, body: 'not found' });
      route.fulfill({
        status: 200,
        body: fs.readFileSync(f),
        headers: { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' },
      });
    });
    const page = await ctx.newPage();
    let errs = [];
    page.on('pageerror', e => errs.push('page error: ' + e.message));
    page.on('console', m => {
      if (m.type() === 'error' && !IGNORE.some(r => r.test(m.text()))) errs.push('console: ' + m.text());
    });
    page.on('dialog', d => d.dismiss());
    await page.goto(BASE + 'app/?demo#/home');
    await page.waitForFunction(() => window.SSApp && window.SSApp.VIEWS);
    const views = await page.evaluate(() => Object.keys(window.SSApp.VIEWS));
    for (const tier of TIERS) {
      await page.evaluate(t => {
        const k = 'shop-steady-v1';
        const s = JSON.parse(localStorage.getItem(k) || '{}');
        s.tier = t;
        if (window.SSApp) window.SSApp.state().tier = t;
        localStorage.setItem(k, JSON.stringify(s));
      }, tier);
      await page.goto(BASE + 'app/?demo#/home');
      await page.waitForFunction(() => window.SSApp && window.SSApp.VIEWS);
      const list = ONLY.length ? views.filter(v => ONLY.includes(v)) : views;
      for (const v of list) {
        errs = [];
        await page.evaluate(v => {
          location.hash = '#/' + v;
        }, v);
        await page.waitForTimeout(120);
        const empty = await page.evaluate(() => {
          const m = document.querySelector('main') || document.body;
          return !m.innerText.trim();
        });
        if (empty) errs.push('screen is empty');
        checked++;
        if (errs.length) {
          failed++;
          console.log(`FAIL ${size.name} ${tier} #/${v}\n   ` + [...new Set(errs)].slice(0, 4).join('\n   '));
        }
      }
    }
    await ctx.close();
  }
  await browser.close();
  console.log(`${checked} screen checks, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
