// Run: node tests/layout-w5-test.js [screenshot folder]
// Wave 5 (zv292, zv291, zv290, zv288; council r123 items 9 and B17), in the demo store:
//   A. The 🧠 Note and ? buttons sit in the top bar, so they never cover the page (phone 390x844 and desktop 1366x800,
//      on Today, Money and Checklists, at several scroll spots). The store tablet has no top bar: they stay in the corner.
//   B. Menu: Password, Sign-in safety and Sign out are real buttons with room between them; Sign out stands apart.
//      The suggested-rule Skip is a real button. "Note for the next shift" on Checklists fits inside the card.
//   C. Closing alone: the smoke and CO alarm test says what to see and hear, and what to do if it fails.
//   D. Money home: with no sales in, no orange "Short"; it says no sales are typed in yet and keeps spending.
//      "Last month" shows last month's numbers.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..'),
  OUT = process.argv[2] || '';
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
};
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url());
    let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f);
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({
      status: 200,
      body: fs.readFileSync(f),
      contentType: types[path.extname(f)] || 'application/octet-stream',
    });
  });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.accept());
  await page.clock.setSystemTime(new Date('2026-12-24T20:40:00'));
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(
    () => window.SSApp && window.SSShifts && document.querySelector('main .view'),
    null,
    { timeout: 60000 },
  );
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && window.SSUpkeep, null, { timeout: 20000 });
  await page.evaluate(() => SSShifts.ensure());
  const go = async (hash, tier) => {
    await page.evaluate(
      ([h, t]) => {
        SSApp.state().tier = t || 'owner';
        location.hash = h;
        SSApp.route();
      },
      [hash, tier],
    );
    await page.waitForTimeout(700);
  };
  const shot = async n => {
    if (OUT) {
      fs.mkdirSync(OUT, { recursive: true });
      await page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: false });
    }
  };

  // ---------- A. the 🧠 and ? never cover the page ----------
  const covered = () =>
    page.evaluate(() => {
      const fabs = [...document.querySelectorAll('.fab,.notefab')].filter(f => f.getClientRects().length && !f.hidden);
      // a button inside the top bar's own box covers only what the (sticky, on a computer) top bar covers anyway
      const top = document.querySelector('header.top').getBoundingClientRect();
      const boxes = fabs
        .map(f => f.getBoundingClientRect())
        .filter(f => !(f.top >= top.top && f.bottom <= top.bottom && f.left >= top.left && f.right <= top.right));
      const els = [...document.querySelectorAll('main a, main button, main summary, main b, main p')].filter(
        x => x.getClientRects().length,
      );
      const hit = els.filter(l => {
        const r = l.getBoundingClientRect();
        return boxes.some(f => r.right > f.left && r.left < f.right && r.bottom > f.top && r.top < f.bottom);
      });
      return {
        n: fabs.length,
        inTop: fabs.every(f => !!f.closest('header.top')),
        hit: hit.map(x => x.textContent.trim().slice(0, 30)),
      };
    });
  for (const [w, hgt] of [
    [390, 844],
    [1366, 800],
  ]) {
    await page.setViewportSize({ width: w, height: hgt });
    for (const hash of ['#/home', '#/money', '#/checklists']) {
      await go(hash);
      for (const y of [0, 300, 900]) {
        await page.evaluate(y => window.scrollTo(0, y), y);
        await page.waitForTimeout(1100);
        const r = await covered();
        ok(
          r.n >= 1 && r.inTop && !r.hit.length,
          w + 'px ' + hash + ' scrolled ' + y + ': the buttons (' + r.n + ') sit in the top bar and cover nothing' +
            (r.hit.length ? ' (covered: ' + r.hit.join(', ') + ')' : ''),
        );
      }
    }
    await go('#/money');
    await shot('w5-top-' + w);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const labels = await page.evaluate(() =>
    [...document.querySelectorAll('#topDock button')].map(x => x.getAttribute('aria-label')),
  );
  ok(
    labels.length === 2 && labels.every(Boolean),
    'both top-bar buttons have a spoken name (' + labels.join(', ') + ')',
  );
  // the store tablet has no top bar: the ? goes back to the corner
  await page.evaluate(() => {
    localStorage.setItem('shop-steady-kiosk', SSApp.state().site);
    document.body.classList.add('kiosk');
  });
  await go('#/checklists', 'staff');
  const kq = await page.evaluate(() => {
    const f = document.querySelector('.junefab');
    return f && { inBody: f.parentNode === document.body, vis: !!f.getClientRects().length };
  });
  ok(kq && kq.inBody && kq.vis, 'store tablet: the ? is in the corner, since the top bar is hidden (' + JSON.stringify(kq) + ')');
  await page.evaluate(() => {
    localStorage.removeItem('shop-steady-kiosk');
    document.body.classList.remove('kiosk');
  });
  await go('#/money');
  ok(
    await page.evaluate(() => !!document.querySelector('#topDock .junefab')),
    'leaving store-tablet mode puts the ? back in the top bar',
  );

  // ---------- B. menu buttons, Skip, Note for the next shift ----------
  await page.click('#menuBtn');
  await page.waitForTimeout(300);
  const mb = await page.evaluate(() =>
    ['pwChange', 'safetyLink', 'signOut'].map(id => {
      const e = document.getElementById(id),
        r = e.getBoundingClientRect();
      return { id, cls: e.className, h: r.height, w: r.width, l: r.left, r: r.right, t: r.top, b: r.bottom };
    }),
  );
  ok(
    mb.every(x => /topbtn/.test(x.cls) && x.h >= 44 && x.w >= 80),
    'Password, Sign-in safety and Sign out are real buttons, 44px tall or more (' +
      mb.map(x => x.id + ' ' + Math.round(x.w) + 'x' + Math.round(x.h)).join(', ') +
      ')',
  );
  ok(mb[1].l - mb[0].r >= 8, 'there is room between Password and Sign-in safety (' + Math.round(mb[1].l - mb[0].r) + 'px)');
  ok(
    mb[2].t >= Math.max(mb[0].b, mb[1].b) + 8,
    'on a phone, Sign out sits on its own line below the others (' + Math.round(mb[2].t - mb[1].b) + 'px gap)',
  );
  await shot('w5-menu-phone');
  await page.click('#menuBtn');
  await page.setViewportSize({ width: 1366, height: 800 });
  await go('#/money');
  const md = await page.evaluate(() =>
    ['safetyLink', 'signOut'].map(id => document.getElementById(id).getBoundingClientRect()),
  );
  ok(md[1].left - md[0].right >= 24, 'on a computer, Sign out stands apart (' + Math.round(md[1].left - md[0].right) + 'px)');
  await page.setViewportSize({ width: 390, height: 844 });

  await go('#/rules');
  await page.evaluate(() => { const d = document.querySelector('main details.rulesugtopic'); if (d) d.open = true; const i = document.querySelector('main details.rulesug'); if (i) i.open = true; }); // fixw33: suggestions fold by topic
  const skip = await page.evaluate(() => {
    const s = [...document.querySelectorAll('main button')].find(x => x.textContent.trim() === 'Skip');
    return s && { cls: s.className, h: s.getBoundingClientRect().height };
  });
  ok(skip && /\bbtn\b/.test(skip.cls) && skip.h >= 44, 'a suggested rule\'s Skip is a real button (' + JSON.stringify(skip) + ')');

  await go('#/checklists', 'staff');
  const closeBtn = page.locator('main .seg button[data-part="close"]');
  if (await closeBtn.count()) await closeBtn.click();
  await page.waitForTimeout(400);
  const nn = await page.evaluate(() => {
    const a = document.querySelector('main .cl-progress a[href="#/handoff"]'),
      card = a && a.closest('.card'),
      bar = document.querySelector('main .cl-progress .bar');
    if (!a) return null;
    const r = a.getBoundingClientRect(),
      c = card.getBoundingClientRect();
    return { right: r.right, cardRight: c.right, lines: Math.round(r.height), bar: bar.getBoundingClientRect().width };
  });
  ok(
    nn && nn.right <= nn.cardRight - 8 && nn.lines < 50 && nn.bar > 60,
    '"Note for the next shift" fits in the card on one line, and the progress bar has room (' + JSON.stringify(nn) + ')',
  );

  // ---------- C. the alarm test says what to see and hear ----------
  await page.evaluate(() => {
    const S = SSApp.state();
    (S.shifts.punches[S.site] || []).forEach(p => {
      if (!p.out) p.out = new Date().toISOString();
    });
    S.upkeep = S.upkeep || {};
    S.upkeep[S.site] = { done: { smoke: { d: '2026-10-01', by: 'Sample' } }, hist: {}, every: {}, off: {}, left: {} };
    SSApp.save(true);
  });
  await go('#/checklists', 'staff');
  if (await closeBtn.count()) await closeBtn.click();
  await page.waitForTimeout(400);
  // Dec 27 anchor 11 (a10): a safety check due tonight has its own row in the safety box (not a second list)
  const box = page.locator('main .up-safety');
  if (await box.count()) {
    const row = box.locator('p', { hasText: 'smoke and CO alarms' }).first();
    ok((await row.count()) === 1, 'closing alone: the alarm test is on the closing list');
    // Dec 27 anchor 14 (a10, a12): a front desk closer has no Done on a lead check; the row says who it is left for
    const rt = await row.innerText();
    ok(/Who: shift lead or above/.test(rt) && (await row.locator('button', { hasText: /^Done$/ }).count()) === 0, 'the alarm row is left for a shift lead, with no Done: ' + rt.replace(/\s+/g, ' '));
    await row.scrollIntoViewIfNeeded();
    await shot('w5-alarm');
  } else ok(false, 'closing alone shows the lead jobs list');

  // ---------- D. Money: no sales yet, and last month ----------
  await page.evaluate(() => {
    const S = SSApp.state();
    S.cashflow = S.cashflow || {};
    S.cashflow[S.site] = S.cashflow[S.site] || {};
    S.cashflow[S.site].days = { '2026-11-10': { total: 700, at: 'x' }, '2026-11-11': { total: 300, at: 'x' } };
    S.exp = (S.exp || []).filter(e => e.site !== S.site || !/^2026-1[12]/.test(String(e.date)));
    S.exp.push({ id: 'w5e1', site: S.site, date: '2026-12-05', cat: 'Supplies', amt: 400, status: 'ok' });
    S.exp.push({ id: 'w5e2', site: S.site, date: '2026-11-05', cat: 'Supplies', amt: 250, status: 'ok' });
    SSApp.save(true);
  });
  const shopNow = await page.evaluate(async () => (await SSApp.daySales.thisMonth()).src);
  await go('#/money');
  await page.waitForTimeout(800);
  let card = page.locator('main .thismonth');
  let ct = await card.innerText();
  if (!shopNow) {
    ok(!/Short/.test(ct), 'no sales in this month: no "Short" (' + ct.replace(/\n/g, ' ').slice(0, 120) + ')');
    ok(/No sales typed in yet this month/.test(ct), 'it says "No sales typed in yet this month"');
    ok(/Spent:\s*\$4\d\d\.\d\d/.test(ct), 'and spending stays on the card');
    ok((await card.locator('.warnc').count()) === 0, 'nothing in orange');
  } else ok(true, 'this demo has Shopify sales this month, so the no-sales line is checked in money-w4-test');
  await card.locator('button', { hasText: 'Last month' }).click();
  await page.waitForTimeout(800);
  card = page.locator('main .thismonth');
  ct = await card.innerText();
  const last = await page.evaluate(() => SSApp.daySales.thisMonth(true));
  ok(
    /November/.test(ct) && last.from === '2026-11-01' && last.sales >= 1000 && last.spent === 250,
    'Last month shows November: sales $1,000 typed, $250 spent (' + JSON.stringify({ s: last.sales, sp: last.spent }) + ')',
  );
  ok(
    /Sales in:\s*\$1,0\d\d/.test(ct) || last.src === 'both' || last.src === 'shopify',
    'the card shows last month\'s sales (' + ct.replace(/\n/g, ' ').slice(0, 140) + ')',
  );
  ok(
    (await card.locator('button[aria-pressed="true"]').innerText()) === 'Last month',
    'the "Last month" button shows it is picked',
  );
  await shot('w5-lastmonth');
  await card.locator('button', { hasText: 'This month' }).click();
  await page.waitForTimeout(800);
  ok(/December so far/.test(await page.locator('main .thismonth').innerText()), '"This month" switches back');

  ok(!errs.length, 'No page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  done();
})().catch(x => {
  console.error(x);
  fails++;
  done();
});
function done() {
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
}
