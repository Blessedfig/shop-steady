// Round 49 (Dec 19, zv230; council r104): an over-limit drawer asks for a note, the scorecard counts the real note, the rule link opens the rule.
// Run: node tests/offnote49-test.js [screenshot folder]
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
  await page.evaluate(() => { SSApp.state().tier = 'manager'; location.hash = '#/till'; SSApp.route(); }); await page.waitForTimeout(600);
  const setup = extra => page.evaluate(extra => { const S = SSApp.state(); const st = S.till.sites[S.site]; const now = new Date().toISOString();
    st.sessions = [{ id: 'o1', site: S.site, who: SSApp.me(), closedBy: SSApp.me(), inAt: now, closeAt: now, inTotal: 150, left: 144, toSafe: 0, diff: -6, sales: 0, refunds: 0, events: [], ...extra }];
    st.float = 150; st.allow = 5; SSApp.save(true); SSApp.route(); }, extra);
  await setup({}); await page.waitForTimeout(500);
  let t = await page.locator('main .tillresult').innerText();
  ok(/Please explain: off by more than \$5\.00/.test(t) && /The owner sees this shift with or without a note/.test(t) && !/Nothing more to do/.test(t), 'off by $6 with no note asks for one and drops "Nothing more to do": ' + t.replace(/\n/g, ' | ').slice(0, 300));
  await page.locator('main input[aria-label="What might have happened"]').fill('Gave change for a $20 as a $10 maybe');
  await page.locator('main button', { hasText: 'Save note' }).click(); await page.waitForTimeout(500);
  t = await page.locator('main .tillresult').innerText();
  ok(!/Please explain/.test(t) && /✓ Your note: Gave change/.test(t), 'after the note it shows the note and stops asking');
  ok(/The owner's rule: .*off by more than \$5/.test(await page.locator('main .tillresult .drawrule').innerText()), 'the drawer rule itself is shown, not a link to the general list');
  const ds = await page.evaluate(() => { const S = SSApp.state(); const st = S.till.sites[S.site]; const now = new Date().toISOString(); st.sessions = [{ id: 'o2', who: 'Tess', closeAt: now, diff: -6, staffNote: 'Gave change for a $20 as a $10 maybe' }];
    const p = { who: 'Tess', start: now.slice(0, 10), track: 'week' }; return SSApp.runWeek && SSApp.runWeek.drawerStats ? JSON.stringify(SSApp.runWeek.drawerStats(p)) : 'none'; });
  ok(/"told":1/.test(ds), 'a note written after Finish (staffNote) counts as explained: ' + ds);
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
