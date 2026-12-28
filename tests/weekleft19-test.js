// Round 15 (Dec 19, council r13): the week page opens with "Before you run the store alone" (one line per day left,
// linked); the pass rule is said once; each "I did Day N alone" names its day. Run: node tests/weekleft19-test.js [shots]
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
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor(); await page.waitForTimeout(800);
  await page.evaluate(() => { SSApp.state().tier = 'staff'; const p = SSRamp.add({ who: SSApp.me(), tier: 'staff', track: 'week', start: new Date().toISOString().slice(0, 10), mode: 'new' }); SSApp.save(); location.hash = '#/runweek/' + p.id; SSApp.route(); });
  await page.waitForTimeout(500);
  const before = await page.evaluate(() => { const a = document.querySelector('main .rw-left'), b = document.querySelector('main .rw-test'); return !!(a && b && (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)); });
  ok(before, 'Before you run the store alone comes first, above the test and the day card');
  const items = page.locator('main .rw-left li');
  ok(await items.count() === 7 && /^Day 1: /.test(await items.first().innerText()), 'one numbered line per day left (7 on a new week)');
  await items.nth(1).locator('a').click(); await page.waitForTimeout(300);
  ok(await page.evaluate(() => document.activeElement && document.activeElement.id) === 'rw-day-2', 'tapping a line jumps to that day');
  const t = await page.locator('main').innerText();
  ok((t.match(/marks it passed, or, working alone/g) || []).length === 0 && (t.match(/How a day passes/g) || []).length === 1, 'the pass rule is said once, not on every day');
  const btns = await page.locator('main button', { hasText: /^I did Day \d alone$/ }).allInnerTexts();
  ok(btns.length >= 4 && new Set(btns).size === btns.length, 'each "I did Day N alone" button names its day: ' + btns.join(', '));
  const labels = await page.locator('main input[aria-label^="What you did alone on Day"]').evaluateAll(xs => xs.map(x => x.getAttribute('aria-label')));
  ok(labels.length === btns.length && new Set(labels).size === labels.length, 'each box has its own day in its name');
  // Round 16 (council r14): Day 5's numbers job goes where staff can see numbers (Cash drawer), with a no-manager fallback.
  const wnum = await page.evaluate(() => { const t = SSApp.runWeek.DAYS[4].tasks.find(x => x.id === 'wnum'); return t && { href: t.href, why: t.why }; });
  ok(wnum && wnum.href === '#/till' && /count out first/.test(wnum.why) && /No manager around\? Leave that box empty/.test(wnum.why) && /Pass on today's numbers/.test(wnum.why), 'Day 5 numbers job opens Cash drawer, with a no-manager fallback');
  // Round 16 (council r17): one state on both pages. Pass Day 6's check (What-ifs) with its jobs not all done.
  await page.evaluate(() => { const p = SSApp.runWeek.myWeek(); SSApp.runWeek.wk(p).rooms.whatifs = { best: 5, at: new Date().toISOString(), tries: 1 }; SSApp.save(); location.hash = '#/runweek/' + p.id; SSApp.route(); });
  await page.waitForTimeout(400);
  const l6 = await page.locator('main .rw-left li', { hasText: 'Day 6' }).innerText().catch(() => '');
  ok(/Day check passed ✓ · Jobs left: /.test(l6), 'week page: Day 6 says day check passed and which jobs are left: ' + l6);
  ok(/Day check passed ✓ · Jobs left/.test(await page.locator('#rw-day-6').innerText()), 'Daily checks: Day 6 lists the jobs left too');
  await page.evaluate(() => { location.hash = '#/ramp'; SSApp.route(); }); await page.waitForTimeout(400);
  const r6 = await page.locator('main details.rampday', { hasText: 'Day 6' }).locator('summary').innerText();
  ok(/Day check passed ✓ · Jobs: \d of \d done/.test(r6), 'First days: Day 6 shows the same day check, then jobs: ' + r6.replace(/\n/g, ' '));
  await shot('weekleft19');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
