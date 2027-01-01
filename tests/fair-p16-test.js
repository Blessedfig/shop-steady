// Run: node tests/fair-p16-test.js [screenshot folder]
// Pass 16 (bot p35, a manager running an off-site school book fair). app/daysales.js, events.js, june.js, count.js,
// till.js, shifts.js (Today only). Demo app, clock pinned to Sat Jan 2 2027, 6 PM (CI is UTC). Made-up numbers.
//   A. Today's sales: a second total for a saved day asks "Add as another line" or "Replace"; lines add up on the day,
//      Money's reader (typed) counts both; Replace says "was $X" with Undo; a line changes or comes out on its own
//   B. The Day box: a day after today never shows in "Saving for"
//   C. Departments: a manager sees a read-only list (nothing typed to lose); the owner keeps the boxes and Save
//   D. Off-site sale or book fair: partner, share and who goes on the plan; "Type the fair's sales" adds its own line;
//      "Sales $X − partner 20% = you keep $Y"; the share as a bill; a shift for who goes says where, on Today
//   E. Books out and back: sold = out − back, kept on the event
//   F. Stock count: a partial count warns before "set to 0" (the tick and the download)
//   G. Safe log: "Money put in", and the first count asked first
//   H. Ask the app: a book fair / taking books to an event gets the off-site steps
const fs = require('fs'),
  path = require('path');
const ROOT = path.join(__dirname, '..'),
  OUT = process.argv[2] || '';
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};

(async () => {
  let chromium;
  try {
    ({ chromium } = require('playwright'));
  } catch (e) {
    console.log('SKIP browser part (no Playwright)');
    return done();
  }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.route('https://shop.test/**', rt => {
    const u = new URL(rt.request().url());
    let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q);
    if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' });
  });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage();
  const errs = [];
  page.on('pageerror', x => errs.push(x.message));
  page.on('console', m => {
    if (m.type() === 'error' && !/404|Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text());
  });
  let dlgYes = true,
    dlgLast = '';
  page.on('dialog', d => {
    dlgLast = d.message();
    return dlgYes ? d.accept() : d.dismiss();
  });
  await page.clock.install({ time: new Date('2027-01-02T18:00:00') });
  const shot = n => (OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null);
  const step = async (n, fn) => {
    try {
      await fn();
    } catch (e) {
      ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]);
    }
  };
  const go = async (hash, tier) => {
    await page.evaluate(
      ([hs, t]) => {
        if (t) SSApp.state().tier = t;
        SSApp.save(true);
        location.hash = '#/x';
        location.hash = hs;
        SSApp.route();
      },
      [hash, tier],
    );
    await page.waitForTimeout(700);
  };
  const flat = t => String(t || '').replace(/\s+/g, ' ').trim();
  const txt = async () => flat(await page.locator('main').innerText());
  const boot = async () => {
    await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'), null, { timeout: 60000 });
    await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.daySales && window.SSJune && SSApp.fairAsk, null, { timeout: 30000 });
  };
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await boot();
  const site = await page.evaluate(() => SSApp.state().site);
  const day = d => page.evaluate(([s, d]) => (((SSApp.state().cashflow || {})[s] || {}).days || {})[d], [site, d]);
  const save = () => page.locator('main form button[type=submit]').first().click();
  const typeDay = async (d, total, cash, card) => {
    await go('#/sales/' + d, 'manager');
    await page.locator('input[name=total]').fill(total);
    if (cash) await page.locator('input[name=cash]').fill(cash);
    if (card) await page.locator('input[name=card]').fill(card);
    await save();
    await page.waitForTimeout(500);
  };

  await step('A', async () => {
    await typeDay('2027-01-02', '900', '200', '700');
    let d = await day('2027-01-02');
    ok(d && d.total === 900 && !d.lines, 'A. the store day is saved ($900)');
    await typeDay('2027-01-02', '1480.50', '412', '1068.50');
    ok(await page.locator('.salesask .lineadd').isVisible(), 'A. a second total asks: Add as another line or Replace');
    { const at = flat(await page.locator('.salesask').innerText()); ok(/already has \$900\.00/.test(at), 'A. the ask names the $900 already saved (' + at.slice(0, 90) + ')'); }
    d = await day('2027-01-02');
    ok(d.total === 900, 'A. nothing is replaced before the answer');
    await page.locator('.salesask input[name=askplace]').fill('Book fair');
    await shot('fair-p16-a-ask');
    await page.locator('.salesask .lineadd').click();
    await page.waitForTimeout(600);
    d = await day('2027-01-02');
    ok(d.lines && d.lines.length === 2 && d.total === 2380.5 && d.cash === 612 && d.card === 1768.5, 'A. the day has two lines and adds them (' + JSON.stringify([d.total, d.cash, d.card]) + ')');
    ok(d.lines[0].p === 'Store' && d.lines[1].p === 'Book fair', 'A. each line says where (' + d.lines.map(l => l.p) + ')');
    const sums = await page.evaluate(s => {
      const D = SSApp.daySales,
        t = D.typed('2027-01-02', '2027-01-03', s)[0];
      return { net: t.net, parts: D.linesOf(t).map(l => D.net(l)) };
    }, site);
    ok(Math.abs(sums.net - sums.parts.reduce((a, n) => a + n, 0)) < 0.011 && sums.net > 2200, 'A. Money reads both lines for the day (' + JSON.stringify(sums) + ')');
    await go('#/sales/2027-01-02', 'manager');
    const t = await txt();
    ok(/Store \$900\.00/.test(t) && /Book fair \$1,480\.50/.test(t) && /\$2,380\.50 from 2 places/.test(t), 'A. the form lists both lines and the day total');
    await shot('fair-p16-a-lines');
    // change one line on its own
    await page.getByRole('button', { name: 'Change Book fair' }).click();
    await page.waitForTimeout(500);
    ok((await page.locator('input[name=total]').inputValue()) === '1480.5', 'A. Change puts that line in the boxes');
    await page.locator('input[name=total]').fill('1500');
    await save();
    await page.waitForTimeout(600);
    d = await day('2027-01-02');
    ok(d.lines[1].total === 1500 && d.lines[0].total === 900 && d.total === 2400, 'A. only that line changed (' + d.total + ')');
    // take one line out, then Undo
    await go('#/sales/2027-01-02', 'manager');
    await page.getByRole('button', { name: 'Take out Book fair' }).click();
    await page.waitForTimeout(500);
    d = await day('2027-01-02');
    ok(!d.lines && d.total === 900, 'A. Take out leaves the store line');
    await page.locator('.toast button', { hasText: /Undo/ }).first().click();
    await page.waitForTimeout(500);
    d = await day('2027-01-02');
    ok(d.lines && d.total === 2400, 'A. Undo puts it back');
    // Replace says what it was, with Undo
    await typeDay('2027-01-01', '500');
    await typeDay('2027-01-01', '600');
    await page.locator('.salesask .linerep').click();
    await page.waitForTimeout(500);
    d = await day('2027-01-01');
    ok(d.total === 600 && !d.lines, 'A. Replace keeps one line');
    const toastT = flat(await page.locator('.toast').last().innerText());
    ok(/was \$500\.00, now \$600\.00/.test(toastT), 'A. the toast says "was $500.00" (' + toastT.slice(0, 80) + ')');
    await page.locator('.toast button', { hasText: /Undo/ }).last().click();
    await page.waitForTimeout(400);
    d = await day('2027-01-01');
    ok(d.total === 500, 'A. Undo brings back $500');
    // clean the demo's other days of this test so D starts from the store line alone
    await page.evaluate(s => {
      const D = SSApp.state().cashflow[s].days;
      D['2027-01-02'] = D['2027-01-02'].lines[0];
      SSApp.save(true);
    }, site);
  });

  await step('B', async () => {
    await go('#/sales/2027-01-01', 'manager');
    await page.locator('input[name=d]').fill('2027-01-05');
    await page.waitForTimeout(500);
    const s = flat(await page.locator('.savingfor').innerText());
    ok(/Jan 1/.test(s) && !/Jan 5/.test(s), 'B. "Saving for" never names a day after today (' + s + ')');
  });

  await step('C', async () => {
    await go('#/sales/depts', 'manager');
    ok(!(await page.locator('.depteditor input').count()) && /The owner changes these/.test(await page.locator('.depteditor').innerText()), 'C. a manager sees departments read-only');
    await go('#/sales/depts', 'owner');
    ok((await page.locator('.depteditor input[type=text]').count()) > 0 && (await page.locator('button', { hasText: 'Save departments' }).count()) === 1, 'C. the owner has the boxes and Save');
  });

  let evId = '';
  await step('D', async () => {
    await go('#/events/plan', 'manager');
    const f = page.locator('main .evnew form');
    await f.locator('select[name=kind]').selectOption('offsite');
    ok(await f.locator('input[name=share]').isVisible(), 'D. an off-site sale asks for the partner share');
    ok(!(await f.locator('input[name=price]').isVisible()), 'D. no ticket price on an off-site sale');
    ok(/the place and address/.test(await f.innerText()), 'D. "Where" asks for the place');
    await f.locator('input[name=title]').fill('School book fair');
    await f.locator('input[name=date]').fill('2027-01-02');
    await f.locator('input[name=start]').fill('09:00');
    await f.locator('input[name=end]').fill('15:00');
    await f.locator('input[name=where]').fill('School gym, 12 Oak St');
    await f.locator('input[name=partner]').fill('School PTO');
    await f.locator('input[name=share]').fill('20');
    const who = await f.locator('input[name=crew]').first().getAttribute('value');
    await f.locator('input[name=crew]').first().check();
    await f.locator('button[type=submit]').first().click();
    await page.waitForTimeout(800);
    const ev = await page.evaluate(() => SSApp.state().events.filter(x => x.kind === 'offsite').pop());
    evId = ev && ev.id;
    ok(ev && ev.share === 20 && ev.partner === 'School PTO' && ev.crew.length === 1 && ev.crew[0] === who, 'D. the plan keeps partner, share and who goes (' + JSON.stringify(ev && [ev.share, ev.partner, ev.crew]) + ')');
    await go('#/events/' + evId, 'manager');
    ok((await page.locator('.evfaircard').count()) === 1 && !(await page.locator('main .evsign, main .signups').count()), 'D. the event shows "Selling off-site"');
    // the person who goes gets a shift that says where
    await page.locator('.evcrewadd').click();
    await page.waitForTimeout(500);
    const sh = await page.evaluate(n => (window.SSShifts.plan.sched() || []).find(s => s.date === '2027-01-02' && s.who === n), who);
    ok(sh && sh.at === 'School book fair', 'D. the shift says where (' + JSON.stringify(sh && sh.at) + ')');
    await go('#/home', 'manager');
    ok(/at School book fair/.test(await txt()), 'D. Today says the shift is at the fair');
    // the fair's sales: its own line, from the event
    await go('#/events/' + evId, 'manager');
    await page.locator('.evfairsales a').click();
    await page.waitForTimeout(800);
    ok(/Add a line for/.test(await txt()) && (await page.locator('input[name=place]').inputValue()) === 'School book fair', 'D. "Type the fair\'s sales" opens a new line named for the fair');
    await page.locator('input[name=total]').fill('1480.50');
    await page.locator('input[name=cash]').fill('412');
    await page.locator('input[name=card]').fill('1068.50');
    await save();
    await page.waitForTimeout(600);
    const d = await day('2027-01-02');
    ok(d.lines && d.lines.length === 2 && d.lines[1].ev === evId && d.total === 2380.5, 'D. the fair line is kept with the event (' + JSON.stringify(d.lines && d.lines.map(l => [l.p, l.total, l.ev ? 'ev' : ''])) + ')');
    await go('#/events/' + evId, 'manager');
    const k = flat(await page.locator('.evfaircard').innerText());
    ok(/Sales \$1,403\.32 − School PTO 20% \(\$280\.66\) = you keep \$1,122\.66/.test(k) && !/\bnull\b/.test(k), 'D. sales minus the school share (' + k.slice(0, 200) + ')');
    await shot('fair-p16-d-event');
    await page.locator('.evbilladd').click();
    await page.waitForTimeout(500);
    const e2 = await page.evaluate(id => SSApp.state().events.find(x => x.id === id), evId);
    ok(e2.billAt && e2.billAmt === 280.66 && /on Bills: \$280\.66/.test(await page.locator('.evfaircard').innerText()), 'D. the share is added as a bill');
  });

  await step('E', async () => {
    await go('#/events/' + evId, 'manager');
    const S = page.locator('.evstock');
    await S.locator('input[name=evbook]').fill('9780000000002');
    await S.locator('input[name=evqty]').fill('3');
    await S.locator('.evstockadd').click();
    await page.waitForTimeout(400);
    await S.locator('input[name=evbook]').fill("Charlotte's Web");
    await S.locator('input[name=evqty]').fill('2');
    await S.locator('.evstockadd').click();
    await page.waitForTimeout(400);
    await S.locator('input[value=back]').check();
    await S.locator('input[name=evbook]').fill('9780000000002');
    await S.locator('.evstockadd').click();
    await page.waitForTimeout(400);
    const st = await page.evaluate(id => SSApp.state().events.find(x => x.id === id).stock, evId);
    ok(st.length === 2 && st[0].out === 3 && st[0].back === 1 && st[1].out === 2 && st[1].t === "Charlotte's Web", 'E. out and back are kept on the event (' + JSON.stringify(st) + ')');
    const tot = flat(await page.locator('.evstocktot').innerText());
    ok(/All 5 1 4/.test(tot), 'E. sold = out − back (' + tot + ')');
    ok(/Settings › Locations › Add location/.test(await page.locator('.evshopify').textContent()), 'E. Shopify locations and transfers steps');
    await shot('fair-p16-e-stock');
  });

  await step('F', async () => {
    await go('#/count', 'manager');
    const rows = ['Handle,Title,SKU,Location,On hand (current),On hand (new)'];
    for (let i = 1; i <= 20; i++) rows.push('book-' + i + ',Book ' + i + ',SKU' + i + ',Main,4,');
    await page.locator('input[aria-label="Shopify inventory export"]').setInputFiles({ name: 'inv.csv', mimeType: 'text/csv', buffer: Buffer.from(rows.join('\n')) });
    await page.waitForTimeout(800);
    await page.evaluate(() => {
      SSCount.scan('SKU1');
      SSCount.scan('SKU2');
    });
    await go('#/count', 'manager');
    const box = page.locator('label.checkrow', { hasText: 'Set anything nobody scanned to 0' }).locator('input');
    dlgYes = false;
    await box.check().catch(() => {});
    await page.waitForTimeout(400);
    ok(/Only 2 of the 20 products in stock were scanned/.test(dlgLast), 'F. ticking "set to 0" on a partial count asks first (' + dlgLast.slice(0, 80) + ')');
    const z = await page.evaluate(() => SSApp.state().count.zeroMissing);
    ok(!z, 'F. a No keeps it off');
    dlgYes = true;
    await box.check();
    await page.waitForTimeout(500);
    ok(/Untick this unless the whole store was counted/.test(await txt()), 'F. a ticked partial count says so under the box');
    await page.evaluate(() => {
      SSApp.state().count.zeroMissing = false;
      SSApp.save(true);
    });
  });

  await step('G', async () => {
    await go('#/safe', 'manager');
    ok((await page.locator('.safefirst').count()) === 1 && (await page.locator('select[name=k]').inputValue()) === 'count', 'G. no count yet: the first count is asked first');
    await page.locator('input[name=amt]').fill('500');
    await page.locator('main form button[type=submit]').last().click();
    await page.waitForTimeout(500);
    await page.locator('select[name=k]').selectOption('in');
    await page.locator('input[name=amt]').fill('562');
    await page.locator('input[name=note]').fill('Fair cash box: float and cash');
    await page.locator('main form button[type=submit]').last().click();
    await page.waitForTimeout(500);
    const t = await txt();
    ok(/Should be in the safe: \$1,062\.00/.test(t) && /Put in · Fair cash box/.test(t), 'G. money put in adds to the safe (' + (t.match(/Should be in the safe: \S+/) || [''])[0] + ')');
  });

  await step('H', async () => {
    const ask = q => page.evaluate(q => SSJune.answer(q).then(r => ({ t: r.t, acts: (r.acts || []).map(a => (typeof a[1] === 'string' ? a[1] : a[1].href)) })), q);
    await page.evaluate(() => { SSApp.state().tier = 'manager'; SSApp.save(true); });
    let r = await ask('how do I take 300 books out to sell at an event and track what comes back');
    ok(/Off-site sale or book fair/.test(r.t) && r.acts.includes('#/events/plan'), 'H. taking books to an event gets the off-site steps (' + flat(r.t).slice(0, 80) + ')');
    r = await ask('we have a school book fair saturday');
    ok(/Off-site sale or book fair/.test(r.t), 'H. "book fair" gets them too');
  });

  ok(!errs.length, 'no page errors ' + errs.join(' | ').slice(0, 300));
  await b.close();
  done();
})();

function done() {
  console.log(fails ? fails + ' FAILED' : 'all passed');
  process.exit(fails ? 1 : 0);
}
