// Round 37 (Dec 19, zv182, zv176; council r78): a cash sale after the drawer is counted out has a home.
// Run: node tests/latesale37-test.js [screenshot folder]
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
  // Dec 27 anchor 8: the count-out folds until near the end of the shift (till.js); this test counts out at once, at any hour
  await page.addInitScript(() => new MutationObserver(() => document.querySelectorAll('details.tillout-fold:not([open])').forEach(d => { d.open = true; })).observe(document, { subtree: true, childList: true }));
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => { errs.push('browser dialog: ' + d.message()); d.dismiss(); });
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.clock.install({ time: new Date('2026-12-28T11:00:00') }); // the drawer's count-in leads before 2 PM: don't depend on the hour the suite runs
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor(); await page.waitForTimeout(800);
  await page.evaluate(() => { SSApp.state().tier = 'manager'; location.hash = '#/till'; SSApp.route(); }); await page.waitForTimeout(600);
  await page.evaluate(() => { const S = SSApp.state(), st = S.till.sites[S.site]; st.sessions = []; st.float = 150; SSApp.save(true); SSApp.route(); }); await page.waitForTimeout(400);
  ok(await page.locator('main .tilllate').count() === 0, 'no count-out today: no late-sale box');
  await page.fill('input[name="b20"]', '7'); await page.fill('input[name="b10"]', '1'); await page.click('button:text-matches("Start my drawer|and start")'); await page.waitForTimeout(500);
  await page.fill('input[name="b20"]', '7'); await page.fill('input[name="b10"]', '1');
  await page.locator('main label:has-text("Cash sales") input').first().fill('0');
  const fin = page.locator('main button', { hasText: /^Finish/ }).first(); await fin.scrollIntoViewIfNeeded(); await fin.click(); await page.waitForTimeout(600);
  ok(await page.locator('main .tilllate').count() === 1, 'after count-out: "Sold something for cash after counting out?"');
  await page.evaluate(() => { location.hash = '#/ringup'; SSApp.route(); }); await page.waitForTimeout(500);
  const rs = page.locator('main .latesale');
  ok(await rs.count() === 1 && /already counted out today/.test(await rs.innerText()) && /its own envelope/.test(await rs.innerText()), 'Ring up a sale says the drawer is counted out, with the steps');
  await rs.locator('a').click(); await page.waitForTimeout(600);
  ok(await page.evaluate(() => location.hash) === '#/till/late' && await page.locator('main details.tilllate[open]').count() === 1, 'its link opens the late-sale box');
  const add = page.locator('main button', { hasText: 'Add a late cash sale' });
  await add.click(); await page.waitForTimeout(300);
  ok(/Type the amount/.test(await page.locator('body').innerText()), 'the amount is required');
  await page.fill('main input[aria-label="Late cash sale amount"]', '$9'); await page.fill('main input[aria-label="What was sold (optional)"]', 'paperback');
  await add.click(); await page.waitForTimeout(500);
  const late = await page.evaluate(() => { const S = SSApp.state(), ss = S.till.sites[S.site].sessions; return ss[ss.length - 1].late; });
  ok(late && late.length === 1 && late[0].amt === 9 && late[0].note === 'paperback', 'it is saved on tonight\'s count');
  ok(/Late cash sales after count-out: \$9\.00/.test(await page.locator('main').innerText()), 'and shown under the result');
  ok(/The last count-out had a late cash sale of \$9\.00/.test(await page.locator('main').textContent()), 'the next count-in explains the extra $9');
  ok(/Late cash sale after count-out: \$9\.00/.test(await page.locator('main').innerText()), 'the drawer history shows it for the owner');
  await page.evaluate(() => { location.hash = '#/away/money'; SSApp.route(); }); await page.waitForTimeout(500);
  ok(/A cash sale after the drawer is counted out\?/.test(await page.locator('main').innerText()), 'Need a decision? money topic has it too');
  // council r78 D: ticking a closing step right after clocking out is calm; clocking in is the second choice
  const nag = await page.evaluate(async () => { SSApp.state().tier = 'staff'; location.hash = '#/clock'; SSApp.route(); await new Promise(r => setTimeout(r, 500));
    const btn = t => [...document.querySelectorAll('main button')].find(b => b.textContent.trim().startsWith(t));
    const ci = btn('Clock in'); if (!ci) return { skipped: 'no clock in' }; ci.click(); await new Promise(r => setTimeout(r, 2600));
    const co = btn('Clock out'); if (!co) return { skipped: [...document.querySelectorAll('main button')].map(b => b.textContent.trim()).join('|') }; co.click(); await new Promise(r => setTimeout(r, 600)); { const sa = [...document.querySelectorAll('main .stepsask button')].find(b => /^Clock out, /.test(b.textContent)); if (sa) { sa.click(); await new Promise(r => setTimeout(r, 600)); } } // w28: closing steps not done are asked first
    const got = []; const real = SSApp.undoToast; SSApp.undoToast = (t, fn, ms, label) => got.push(t + ' | ' + label);
    location.hash = '#/checklists'; SSApp.route(); await new Promise(r => setTimeout(r, 500));
    const c = [...document.querySelectorAll('main .cl-steps input[type=checkbox]')].filter(b => !b.checked && !/clock|drawer|sold out/i.test(b.closest('label, div').innerText));
    if (c[0]) { c[0].click(); await new Promise(r => setTimeout(r, 400)); }
    const cs = SSApp.clockState ? SSApp.clockState() : null; SSApp.undoToast = real; return { got, cs: cs && cs.in, n: c.length, btns: [...document.querySelectorAll('main button')].length };  });
  ok(!nag.skipped && nag.got.length === 1 && /You clocked out at .+That's fine: closing steps still save/.test(nag.got[0]) && /Still working\? Clock in/.test(nag.got[0]), 'just clocked out: a calm note, not "not being paid": ' + JSON.stringify(nag));
  await shot('latesale37');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
