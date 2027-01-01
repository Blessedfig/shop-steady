// Round w28 (Dec 27, a01-a04, a06, a12): saved means saved, and forms hold still.
//   1. Supplier bill: Net 30 says the amount, and the box keeps "862.40" with "Saved $862.40 ✓" beside it.
//   2. Lender package "Cash in the bank": saves while typing ("Saved $24,000 ✓", the box stays), Enter applies it.
//   3. Tax year months: the Sales tax box is always there, so a save never moves the next box; a total row; months
//      before the opening day read "Before you opened".
//   4. Quick start helper and Team › Add someone: "Added Jenna Hall, $15.00/h"; a redraw keeps name, pay and PIN;
//      an error keeps every box and says why.
//   5. Expenses: picking Rent never moves Amount, Paid to or Note; a redraw keeps category, amount, note, covers.
//   6. No "Downtown Stube" in the header or tab before the store is named; the store picker hides with one place
//      and from the front desk.
//   7. Quick start: the state's part ("Texas: state 6.25% + your county or city") stays after a rate is typed.
// Run: node tests/saves-w28-test.js [screenshot folder]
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
  await page.clock.install({ time: new Date('2026-12-31T11:00:00') }); // the Tax year list holds this year and the two before: pinned so 2024 stays on it
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => { errs.push('browser dialog: ' + d.message()); d.dismiss(); });
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  const go = async (hash, ms) => { await page.evaluate(x => { location.hash = x; SSApp.route(); }, hash); await page.waitForTimeout(ms || 600); };
  const toasts = () => page.evaluate(() => [...document.querySelectorAll('.toast')].map(t => t.innerText).join(' / '));
  const step = async (n, f) => { try { await f(); } catch (e) { ok(false, n + ' threw: ' + e.message.split('\n')[0]); } };
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor(); await page.waitForTimeout(800);

  // ---------- 1. Supplier bill ----------
  await step('1', async () => {
    await page.evaluate(() => { window.STUBE = window.STUBE || {}; window.STUBE.other = true; });
    await go('#/bills');
    await page.locator('main button', { hasText: /Supplier bill/ }).first().click();
    await page.locator('main form:not([hidden]) input[name=name]').fill('Prairie Fiber Wholesale');
    await page.locator('main form:not([hidden]) button', { hasText: 'Add it' }).click(); await page.waitForTimeout(700);
    const amt = page.locator('main input[aria-label="Amount you owe them ($)"]').last();
    await amt.fill('862.40'); await page.waitForTimeout(300);
    await page.locator('main button', { hasText: 'Net 30' }).last().click(); await page.waitForTimeout(500);
    ok(/Saved: \$862\.40 to Prairie Fiber Wholesale, due .+\(net 30\)\./.test(await toasts()), '1. Net 30 says the amount: ' + (await toasts()));
    const box = page.locator('main input[aria-label="Amount you owe them ($)"]').last();
    ok((await box.inputValue()) === '862.40', '1. the box keeps 862.40 after the redraw (' + (await box.inputValue()) + ')');
    ok(/Saved \$862\.40 ✓/.test(await page.locator('main .owedsaid').last().innerText()), '1. "Saved $862.40 ✓" stays beside it');
    await page.evaluate(() => { window.STUBE.other = false; });
  });

  // ---------- 2. Lender package cash ----------
  await step('2', async () => {
    await page.evaluate(() => { const s = SSApp.state(); (s.cashflow = s.cashflow || {})[s.site] = Object.assign({}, s.cashflow[s.site], { bank: null });
      const m = (s.loanready = s.loanready || {})[s.site] = s.loanready[s.site] || {}; m.over = m.over || {}; m.over.cash = null; m.bsAt = 'today'; SSApp.save(); });
    await go('#/loanpack', 1500);
    const box = page.locator('main input[aria-label="Cash in the bank today ($)"]');
    await box.fill('$24,000'); await page.waitForTimeout(900);
    const got = await page.evaluate(() => SSApp.state().loanready[SSApp.state().site].over.cash);
    ok(got === 24000 && (await box.count()) === 1, '2. saved while typing, the box stays (' + got + ')');
    ok(/Saved \$24,000 ✓/.test(await page.locator('main .lr-keepsaid').first().innerText()), '2. says "Saved $24,000 ✓"');
    await box.press('Enter'); await page.waitForTimeout(800);
    ok((await box.count()) === 0 && /Cash in bank\s+\$24,000/.test(await page.locator('main .lr-pack').innerText()), '2. Enter applies it: the balance sheet shows $24,000');
  });

  // ---------- 3. Tax year months ----------
  await step('3', async () => {
    const last = new Date().getFullYear() - 1, before = last - 1; // the list goes back two years, so typed years ran out on Jan 1
    await go('#/books', 900);
    await page.locator('main select.bkyear').selectOption(String(last)); await page.waitForTimeout(1200);
    const snap = () => page.evaluate(() => { const t = document.getElementById('salesbymonth'), r = [...t.querySelectorAll('tbody tr')].find(x => /^Mar/.test(x.cells[0].innerText));
      return { labels: [...t.querySelectorAll('input')].map(i => i.getAttribute('aria-label')).join('|'), h: Math.round(r.getBoundingClientRect().height) }; });
    const a = await snap();
    ok(/Sales tax for Mar/.test(a.labels), '3. the Sales tax box is there before sales are typed');
    const box = page.locator('#salesbymonth input[aria-label="Sales typed for Mar"]');
    await box.fill('28000'); await box.press('Tab'); await page.waitForTimeout(700);
    await page.evaluate(() => document.activeElement.blur()); await page.waitForTimeout(1500);
    const b2 = await snap();
    ok(a.labels === b2.labels && a.h === b2.h, '3. after the save no box moved and the row kept its height (' + a.h + ' → ' + b2.h + ')');
    const tot = await page.evaluate(() => { const r = [...document.querySelectorAll('#salesbymonth tbody tr')].pop(); return r.innerText.replace(/\s+/g, ' '); });
    ok(new RegExp('^Total ' + last + ' .*\\$28,000\\.00', 'i').test(tot), '3. a total row adds up each column (' + tot.slice(0, 60) + ')');
    await page.evaluate(y => { SSApp.books.DB.sales = async () => []; const s = SSApp.state(); s.tax = s.tax || {}; s.tax.opened = y + '-04-12'; SSApp.save(); }, before);
    await page.locator('main select.bkyear').selectOption(String(before)); await page.waitForTimeout(1200);
    const pre = await page.evaluate(() => [...document.querySelectorAll('#salesbymonth tbody tr.bkpre')].map(r => r.innerText.replace(/\s+/g, ' ')));
    ok(pre.length === 3 && /^Jan Before you opened$/.test(pre[0]), '3. months before the opening day read "Before you opened" (' + pre.join(', ') + ')');
    ok((await page.locator('#salesbymonth input[aria-label="Sales typed for Feb"]').count()) === 0, '3. and have no boxes');
  });

  // ---------- 4. Quick start helper, Team add ----------
  await step('4', async () => {
    await page.evaluate(() => { const s = SSApp.state(); const st = s.setup[s.site] = s.setup[s.site] || {}; st.quick = { step: 2 }; SSApp.save(); });
    await go('#/start');
    const nm = 'main input[aria-label="Their name"]', pin = 'main input[aria-label^="Their PIN"]', pay = 'main input[aria-label^="Their hourly pay"]';
    await page.fill(nm, 'Jenna Hall'); await page.fill(pin, '1357'); await page.fill(pay, '$15');
    await page.evaluate(() => SSApp.route()); await page.waitForTimeout(400);
    ok((await page.inputValue(nm)) === 'Jenna Hall' && (await page.inputValue(pay)) === '$15' && (await page.inputValue(pin)).length === 4, '4. a redraw keeps name, pay and PIN');
    // an error (a blocked server call) keeps every box and says why
    await page.evaluate(() => { window.__ta = SSApp.teamAdd; SSApp.teamAdd = async () => { throw new Error('Network blocked'); }; });
    await page.locator('main button', { hasText: /^Add$/ }).click(); await page.waitForTimeout(500);
    const bad = await page.evaluate(() => (document.querySelector('main .qsbad') || {}).textContent || '');
    ok(/Not added: Network blocked/.test(bad) && (await page.inputValue(nm)) === 'Jenna Hall' && (await page.inputValue(pay)) === '$15' && (await page.inputValue(pin)).length === 4,
      '4. an error keeps the boxes and says why (' + bad + ')');
    await page.evaluate(() => { SSApp.teamAdd = window.__ta; });
    await page.locator('main button', { hasText: /^Add$/ }).click(); await page.waitForTimeout(700);
    ok(/Added Jenna Hall, \$15\.00\/h\./.test(await toasts()), '4. "Added Jenna Hall, $15.00/h": ' + (await toasts()));
    const rate = await page.evaluate(() => { const s = SSApp.state(), p = s.shifts.team[s.site].find(x => x.n === 'Jenna Hall'); return p && s.pay.people[p.id].rate; });
    ok(rate === 15, '4. the pay is saved with the person (' + rate + ')');
    await go('#/team', 800);
    const f = 'main form.addperson ';
    await page.fill(f + 'input[name=n]', 'Maria Ortiz'); await page.fill(f + 'input[name=rate]', '16.50'); await page.fill(f + 'input[name=pin]', '2468');
    await page.evaluate(() => SSApp.route()); await page.waitForTimeout(500);
    ok((await page.inputValue(f + 'input[name=rate]')) === '16.50' && (await page.inputValue(f + 'input[name=pin]')).length === 4, '4. Team: a redraw keeps pay and PIN');
    await page.locator(f + 'button[type=submit]').click(); await page.waitForTimeout(700);
    ok(/Added Maria Ortiz, \$16\.50\/h\./.test(await toasts()), '4. Team: "Added Maria Ortiz, $16.50/h"');
    await page.fill(f + 'input[name=n]', 'Kim Lee'); await page.fill(f + 'input[name=rate]', 'abc'); await page.fill(f + 'input[name=pin]', '8642');
    await page.locator(f + 'button[type=submit]').click(); await page.waitForTimeout(500);
    ok(/Type the pay as a number/.test(await page.locator('main .adderr').innerText()) && (await page.inputValue(f + 'input[name=n]')) === 'Kim Lee',
      '4. Team: pay that can\'t be read stops, boxes kept (it used to save as no pay)');
    const pinAfterLock = await page.evaluate(() => { document.dispatchEvent(new Event('ss-lock')); SSApp.route(); return new Promise(r => setTimeout(() => r(document.querySelector('main form.addperson input[name=pin]').value), 400)); });
    ok(pinAfterLock === '', '4. Team: the held PIN clears on the tablet lock');
  });

  // ---------- 5. Expenses ----------
  await step('5', async () => {
    await go('#/expenses', 800);
    const y = s => page.evaluate(s => document.querySelector(s).getBoundingClientRect().top + scrollY, s);
    await page.fill('main form input[name=amt]', '1800');
    const before = [await y('main form input[name=amt]'), await y('main form input[name=payee]'), await y('main form input[name=note]')];
    await page.selectOption('main form select[name=cat]', 'Rent or mortgage'); await page.waitForTimeout(200);
    const after = [await y('main form input[name=amt]'), await y('main form input[name=payee]'), await y('main form input[name=note]')];
    ok(JSON.stringify(before) === JSON.stringify(after) && await page.locator('main form label.covers').isVisible(), '5. picking Rent shows This covers and moves no box above it');
    await page.fill('main form input[name=note]', 'January rent'); await page.selectOption('main form select[name=covers]', { index: 1 });
    await page.evaluate(() => SSApp.route()); await page.waitForTimeout(500);
    const v = await page.evaluate(() => { const f = document.querySelector('main form'); return [f.cat.value, f.amt.value, f.note.value, f.covers.selectedIndex].join('|'); });
    ok(v === 'Rent or mortgage|1800|January rent|1', '5. a redraw keeps category, amount, note and covers (' + v + ')');
    await shot('saves-w28-expense');
    await page.evaluate(() => { sessionStorage.clear(); });
  });

  // ---------- 6. Header, tab, store picker ----------
  await step('6', async () => {
    const r = await page.evaluate(() => { const s = SSApp.state(); s.setup.main = Object.assign(s.setup.main || {}, { name: '' }); SSApp.fillSwitchers();
      return { brand: document.querySelector('header .brand').textContent.trim(), title: document.title }; });
    ok(r.brand === 'Your store' && r.title === 'Your store', '6. not named: header and tab say "Your store" (' + r.brand + ', ' + r.title + ')');
    const p = await page.evaluate(() => { const s = SSApp.state(); s.setup.main.name = 'Pine Hardware'; s.setup.stays = Object.assign(s.setup.stays || {}, { name: '' }); SSApp.fillSwitchers();
      const lab = document.getElementById('siteSel').closest('label'), add = document.getElementById('addSite');
      return { title: document.title, hidden: lab.hidden, opts: document.getElementById('siteSel').options.length, add: add && !add.hidden }; });
    ok(p.title === 'Pine Hardware' && p.hidden && p.opts === 1 && !p.add, '6. one place: no store picker, no "Second location", no "Add a second location" in the top bar (it is on Setup since w31) (' + JSON.stringify(p) + ')');
    const q = await page.evaluate(() => { const s = SSApp.state(); s.setup.stays.name = 'Upstairs'; SSApp.fillSwitchers(); const shown = !document.getElementById('siteSel').closest('label').hidden;
      s.tier = 'staff'; SSApp.fillSwitchers(); const fd = !document.getElementById('siteSel').closest('label').hidden; s.tier = 'owner'; SSApp.fillSwitchers(); return { shown, fd }; });
    ok(q.shown && !q.fd, '6. two places: the picker shows, but never to the front desk (' + JSON.stringify(q) + ')');
    const html = fs.readFileSync(path.join(ROOT, 'app/index.html'), 'utf8');
    ok(!/class="brand"[^>]*>(<[^>]+>)*[^<]*Downtown Stube/.test(html), '6. the header before the app starts has no sample name');
  });

  // ---------- 7. Texas rate hint ----------
  await step('7', async () => {
    await page.evaluate(() => { const s = SSApp.state(); s.setup[s.site].quick = { step: 0 }; SSApp.save(); });
    await go('#/start', 800);
    await page.selectOption('main select[aria-label="State the store is in"]', 'TX'); await page.waitForTimeout(200);
    await page.fill('main input[aria-label="Sales tax rate (%), optional"]', '8.25'); await page.waitForTimeout(200);
    const hint = await page.locator('main input[aria-label="Sales tax rate (%), optional"]').evaluate(i => i.parentNode.querySelector('span').textContent);
    ok(/Texas: state 6\.25% \+ your county or city\./.test(hint), '7. the state part stays under the box after typing (' + hint + ')');
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
