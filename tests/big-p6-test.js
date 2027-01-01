// Run: node tests/big-p6-test.js [screenshot folder]
// fixp6 (bot p14 again: an older clerk with the phone's largest text size, now 160%). Demo app on a phone (390 wide),
// store time America/Chicago, clock pinned to Fri Jan 1 2027, 10:01 AM there.
//   A. Gift card Use: Done is the one big button; Undo is a small link below that asks "Put $18.99 back on the card?";
//      Yes puts it back, says "Undone: … put back on GC-…" in the page (no message on top) and the history shows it
//   B. Sell a card: its Undo asks too; the look-up and card number boxes don't show a real-looking number
//   C. Checklist at 160%: nothing wider than the phone (quiz button, steps, "Note for the next shift")
//   D. Count-out past the limit: the "count again" message and the result card are amber, not green
//   E. Hold page: the Hold until box is there before Save, filled from the words; a date changed by hand is kept
//   F. "Got it" on a first-time tip and the small ⏱ link are 44px tap targets
//   G. A turned-down clock-in: the clock card's heading sits below the message at the top
const fs = require('fs'),
  path = require('path');
const ROOT = path.join(__dirname, '..'),
  OUT = process.argv[2] || '';
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};
const done = () => {
  console.log(fails ? fails + ' FAILED' : 'All passed');
  process.exit(fails ? 1 : 0);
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
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', timezoneId: 'America/Chicago', hasTouch: true, isMobile: true });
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
  page.on('dialog', d => d.dismiss());
  await page.clock.install({ time: new Date('2027-01-01T16:01:00Z') }); // 10:01 AM in Chicago
  const shot = n => (OUT ? page.screenshot({ path: path.join(OUT, n + '.png') }) : null);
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
    await page.waitForTimeout(600);
  };
  const clearToasts = () => page.evaluate(() => document.querySelectorAll('#toasttray .toast').forEach(t => t.remove()));
  // where an element is on screen: {top, bottom, h, w}
  const box = sel => page.evaluate(s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, h: r.height, w: r.width }; }, sel);
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  await page.evaluate(() => {
    const S = SSApp.state();
    S.shifts.punches[S.site] = [];
    SSApp.save(true);
  });


  const txt = () => page.evaluate(() => document.querySelector('main').innerText.replace(/\s+/g, ' '));
  const toastTxt = () => page.evaluate(() => [...document.querySelectorAll('#toasttray .toast')].map(t => t.textContent).join(' | '));
  await page.addStyleTag({ content: 'html{font-size:160%}' });

  // ---------- A. Gift card Use and its Undo ----------
  await step('A', async () => {
    await page.evaluate(() => { const S = SSApp.state(); S.gift = S.gift || {}; const m = (S.gift[S.site] = S.gift[S.site] || {}); m.cards = (m.cards || []).filter(c => c.id !== 'gcp6'); m.cards.push({ id: 'gcp6', no: 'GC-3184-7659', kind: 'gift', amt: 25, day: '2027-01-01', from: 'sold', by: 'Test', at: new Date().toISOString(), hist: [] }); SSApp.save(true); });
    await go('#/gift/gcp6', 'staff');
    await page.locator('main .gcuse input').first().fill('18.99');
    await page.locator('main .gcuse button', { hasText: /^Use/ }).click();
    await page.waitForTimeout(700);
    const dn = await box('main .gcdone .gcok'), un = await box('main .gcdone .gcundo');
    ok(dn && un && dn.h >= 44 && un.top >= dn.bottom + 4, 'A. Done is the big button; Undo sits below it (' + JSON.stringify([dn, un]) + ')');
    ok(await page.evaluate(() => !document.querySelector('main .gcdone .gcok').classList.contains('sm')), 'A. Done is full size');
    await shot('big-p6-1-used');
    await page.locator('main .gcdone .gcundo').click();
    await page.waitForTimeout(300);
    const hist0 = await page.evaluate(() => SSApp.state().gift[SSApp.state().site].cards.find(c => c.id === 'gcp6').hist.length);
    ok(/Put \$18\.99 back on the card\?/.test(await txt()) && hist0 === 1, 'A. Undo asks "Put $18.99 back on the card?" first; nothing changed yet');
    await shot('big-p6-2-ask');
    await page.locator('main .gcdone .gcundono').click();
    await page.waitForTimeout(200);
    ok((await page.locator('main .gcdone .gcundo').count()) === 1 && !/back on the card\?/.test(await txt()), 'A. "No, keep it" goes back to the Undo link');
    await clearToasts();
    await page.locator('main .gcdone .gcundo').click();
    await page.locator('main .gcdone .gcundoyes').click();
    await page.waitForTimeout(600);
    const c = await page.evaluate(() => SSApp.state().gift[SSApp.state().site].cards.find(c => c.id === 'gcp6'));
    ok(c.hist.length === 2 && c.hist[1].amt === 18.99 && c.hist[1].undo === c.hist[0].id, 'A. Yes puts $18.99 back (a line in the history)');
    ok(/Undone: \$18\.99 put back on GC-3184-7659\./.test(await txt()), 'A. "Undone: $18.99 put back on GC-3184-7659." in the page');
    ok(!/Put back/.test(await toastTxt()), 'A. no message on top of the page');
    const rows = await page.locator('main .gchistlist li').count();
    ok(rows === 3, 'A. the history shows the use and the Undo at once (' + rows + ' rows)');
    await shot('big-p6-3-undone');
  });

  // ---------- B. Sell: Undo asks; placeholders ----------
  await step('B', async () => {
    await go('#/gift', 'staff');
    const ph = await page.evaluate(() => [...document.querySelectorAll('main input[placeholder]')].map(e => e.placeholder));
    ok(!ph.some(p => /\d{4}/.test(p)), 'B. no box shows a real-looking card number (' + ph.join(' / ') + ')');
    await page.evaluate(() => { const d = document.querySelector('main details.gcsell'); if (d) d.open = true; });
    const fit = await page.evaluate(() => [...document.querySelectorAll('main input[placeholder]')].filter(e => e.offsetParent).map(e => { const s = getComputedStyle(e), c = document.createElement('canvas').getContext('2d'); c.font = s.font; return c.measureText(e.placeholder).width <= e.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) + 1; }));
    ok(fit.length >= 3 && fit.every(Boolean), 'B. every box hint fits its box at 160%');
    const sell = page.locator('main details.gcsell');
    await sell.getByLabel('Amount ($)').fill('20');
    await sell.locator('button', { hasText: 'Save the card' }).click();
    await page.waitForTimeout(500);
    await page.locator('main .gcsold .gcundo').click();
    await page.waitForTimeout(200);
    ok(/Take back GC-\d{4}-\d{4}\? It stays in the history at \$0\./.test(await txt()), 'B. the sold card\'s Undo asks first');
    await page.locator('main .gcsold .gcundoyes').click();
    await page.waitForTimeout(400);
    ok(/Undone: GC-\d{4}-\d{4} not given\./.test(await txt()), 'B. "Undone: … not given." in the page');
    await clearToasts();
  });

  // ---------- C. Checklist at 160% ----------
  await step('C', async () => {
    const wide = () => page.evaluate(() => [...document.querySelectorAll('main *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.right > 391 && !e.classList.contains('sr'); }).map(e => (e.textContent || '').trim().slice(0, 30)).slice(0, 5));
    const was = await page.evaluate(() => { const S = SSApp.state(), w = JSON.stringify(S.till.trained || {}); S.till.trained = {}; SSApp.save(true); return w; });
    for (const part of ['close', 'open']) {
      await go('#/checklists', 'staff');
      await page.evaluate(p => { const b = document.querySelector('main .seg button[data-part=' + p + ']'); if (b) b.click(); }, part);
      await page.waitForTimeout(400);
      const w = await wide();
      ok(w.length === 0, 'C. ' + part + ' checklist: nothing wider than the phone' + (w.length ? ' (' + w.join('; ') + ')' : ''));
    }
    await shot('big-p6-4-checklist');
    await page.evaluate(w => { SSApp.state().till.trained = JSON.parse(w); SSApp.save(true); }, was);
  });

  // ---------- D. Count-out past the limit ----------
  await step('D', async () => {
    await go('#/till', 'staff');
    await page.evaluate(() => {
      const S = SSApp.state(), st = S.till.sites[S.site];
      st.sessions = [];
      st.float = 150;
      S.till.trained = S.till.trained || {};
      [SSApp.me(), SSShifts.meName && SSShifts.meName()].filter(Boolean).forEach(n => (S.till.trained[n] = new Date().toISOString()));
      SSApp.save(true);
      SSApp.route();
    });
    await page.waitForTimeout(400);
    await page.locator('input[name="b20"]:visible').fill('7');
    await page.locator('input[name="b10"]:visible').fill('1');
    await page.locator('main button:visible', { hasText: /Start my drawer|and start/ }).first().click();
    await page.waitForTimeout(500);
    const cw = page.locator('main button:visible', { hasText: 'Count without clocking in' });
    if (await cw.count()) {
      await cw.first().click();
      await page.waitForTimeout(600);
    }
    await go('#/till/out', 'staff');
    await page.evaluate(() => document.querySelectorAll('details.tillout-fold').forEach(d => (d.open = true)));
    await page.locator('input[name="b20"]:visible').last().fill('7');
    await page.locator('input[name="b5"]:visible').last().fill('1');
    await page.evaluate(() => { const l = [...document.querySelectorAll('main label')].find(x => /cash sales/i.test(x.textContent)); const i = l && l.querySelector('input'); if (i) { i.value = '25'; i.dispatchEvent(new Event('input', { bubbles: true })); } });
    const fin = () => page.locator('main button:visible', { hasText: /Finish my drawer/ }).first();
    await fin().click();
    await page.waitForTimeout(600);
    const bg = await page.evaluate(() => { const m = document.querySelector('main .outsay'); return m ? [getComputedStyle(m).backgroundColor, m.textContent] : null; });
    ok(bg && /short/.test(bg[1]) && bg[0] === 'rgb(251, 241, 226)', 'D. the "count again" message is amber (' + JSON.stringify(bg) + ')');
    await shot('big-p6-5-outsay');
    await page.locator('main textarea:visible, main input[placeholder^="Only if"]:visible').first().fill('Test: short, do not know why');
    await fin().click();
    await page.waitForTimeout(600);
    if (await page.locator('main .outsay').count()) {
      await fin().click();
      await page.waitForTimeout(600);
    }
    const cls = await page.evaluate(() => (document.querySelector('main .tillresult') || {}).className || '');
    ok(/\bwarn\b/.test(cls) && !/\bcalm\b/.test(cls), 'D. the result card past the limit is amber (' + cls + ')');
    await clearToasts();
  });

  // ---------- E. Hold page date box ----------
  await step('E', async () => {
    await go('#/jot/hold', 'staff');
    const d0 = page.locator('main .holdfirst input[type=date]');
    ok((await d0.count()) === 1 && (await d0.isVisible()), 'E. the Hold until box is there before Save');
    await page.locator('main textarea').first().fill('The Wager, paperback, hold till Saturday');
    await page.locator('main textarea').first().dispatchEvent('input');
    ok((await d0.inputValue()) === '2027-01-02', 'E. filled from "Saturday": ' + (await d0.inputValue()));
    await d0.fill('2027-01-05');
    await d0.dispatchEvent('change');
    await page.locator('main input[placeholder*="name" i]:visible').first().fill('Lee Park');
    await page.locator('main input[placeholder*="phone" i]:visible').first().fill('608-555-0144');
    await page.locator('main button:visible', { hasText: /^Save$/ }).first().click();
    await page.waitForTimeout(500);
    const u = await page.evaluate(() => [...document.querySelectorAll('main input[type=date][aria-label="Hold until"]')].filter(e => e.offsetParent).map(e => e.value));
    ok(u.length === 1 && u[0] === '2027-01-05', 'E. the hold form keeps the date changed by hand, one date box on screen (' + u.join(', ') + ')');
    await shot('big-p6-6-hold');
  });

  // ---------- F. tap targets ----------
  await step('F', async () => {
    await go('#/checklists', 'staff');
    const hs = await page.evaluate(() => {
      const m = document.querySelector('main .view') || document.querySelector('main');
      const a = SSApp.h('p', { class: 'small muted timingnote timingmini' }, SSApp.h('a', { href: '#/timingwhy' }, '⏱'));
      const c = SSApp.h('aside', { class: 'coach' }, SSApp.h('span', { class: 'coachface' }, '💡'), SSApp.h('div', null, 'Tip'), SSApp.h('button', { class: 'linkbtn small', type: 'button' }, 'Got it'));
      m.append(a, c);
      const r = [a.firstChild.getBoundingClientRect(), c.lastChild.getBoundingClientRect()].map(x => [Math.round(x.height), Math.round(x.width)]);
      a.remove();
      c.remove();
      return r;
    });
    ok(hs.every(([hh, ww]) => hh >= 44 && ww >= 44), 'F. ⏱ link and Got it are 44px or more (' + JSON.stringify(hs) + ')');
  });

  // ---------- G. turned-down clock-in ----------
  await step('G', async () => {
    await page.evaluate(() => { const S = SSApp.state(); S.shifts.punches[S.site] = []; SSApp.save(true); });
    await go('#/home', 'staff');
    await page.evaluate(() => {
      SSApp.clockLive = true;
      const S = SSApp.state();
      SSApp.sync.flush = async () => {
        await new Promise(r => setTimeout(r, 300));
        const L = S.shifts.punches[S.site], i = L.findIndex(p => !p.out);
        if (i >= 0) L.splice(i, 1);
        return 0;
      };
      SSApp.sync.onServer = () => true;
    });
    await page.locator('main .myclock button', { hasText: /^Clock in$/ }).first().click();
    await page.waitForTimeout(300);
    const ea = page.locator('main .earlyin');
    if (await ea.count()) await ea.click();
    await page.waitForTimeout(1500);
    const r = await page.evaluate(() => { const t = document.getElementById('toasttray'), c = document.querySelector('main .myclock'); return t && c && t.children.length ? [Math.round(t.getBoundingClientRect().bottom), Math.round(c.getBoundingClientRect().top)] : null; });
    ok(r && r[1] >= r[0], 'G. the clock card starts below the message (' + JSON.stringify(r) + ')');
    await shot('big-p6-7-refused');
    await page.evaluate(() => { SSApp.clockLive = null; });
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  done();
})();
