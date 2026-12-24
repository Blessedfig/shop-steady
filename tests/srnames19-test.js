// Round 18 (Dec 19, zv103 VoiceOver, council r23): help answers are read out, links and boxes have names.
// Run: node tests/srnames19-test.js [screenshot folder]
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
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 800 } });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage(); const errs = [];
  // "Do this next" depends on the time of day (opening, closing, or nothing for staff midday), so pin opening time.
  await page.clock.install({ time: new Date('2026-12-21T09:00:00') });
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => { errs.push('browser dialog: ' + d.message()); d.dismiss(); });
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor(); await page.waitForTimeout(800);
  await page.evaluate(() => { SSApp.state().tier = 'staff'; location.hash = '#/home'; SSApp.route(); }); await page.waitForTimeout(400);
  const go = await page.evaluate(() => [...document.querySelectorAll('main a.nextgo')].map(a => a.textContent));
  ok(go.length && go.every(n => /^Go: ./.test(n)), 'every "Go" link says where it goes: ' + go.join(' | '));
  // Today has its own ask line instead of the round ? button, so open the sheet from another screen
  await page.evaluate(() => { location.hash = '#/pickup'; SSApp.route(); }); await page.waitForTimeout(300);
  await page.locator('.junefab').click(); await page.waitForTimeout(300);
  await page.locator('.junesheet input').fill('a customer spilled coffee'); await page.locator('.junesheet input').press('Enter'); await page.waitForTimeout(900);
  const st = await page.evaluate(() => { const s = document.querySelector('.junesheet [role=status].sr'); return s ? s.textContent : ''; });
  ok(/spill/i.test(st) && st.length > 40 && !/\p{Extended_Pictographic}/u.test(st), 'the newest answer is in a status line for screen readers: ' + st.slice(0, 80));
  ok(await page.evaluate(() => document.querySelector('.junesheet .junelog').getAttribute('aria-live') === 'off'), 'the whole log is not re-read on every redraw');
  await page.keyboard.press('Escape');
  await page.evaluate(() => { location.hash = '#/away'; SSApp.route(); }); await page.waitForTimeout(300);
  const lab = await page.evaluate(() => { const i = document.querySelector('main input[type=search]'); return i && i.labels[0] ? i.labels[0].innerText.trim() : ''; });
  ok(/^Find what's going on/.test(lab), 'Need a decision? search has a visible label');
  await page.evaluate(() => { location.hash = '#/away/broke'; SSApp.route(); }); await page.waitForTimeout(300);
  const unnamed = await page.evaluate(() => [...document.querySelectorAll('main input, main textarea')].filter(e => !(e.labels && e.labels.length) && !e.getAttribute('aria-label')).length);
  ok(unnamed === 0, 'every box on a situation has a name (' + unnamed + ' without)');
  ok(await page.evaluate(() => { const h2 = document.querySelector('main .card.away h2'); return h2 && h2.querySelector('[aria-hidden=true]') !== null; }), 'the situation emoji is hidden from screen readers');
  await shot('srnames19');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
