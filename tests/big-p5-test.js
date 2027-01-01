// Run: node tests/big-p5-test.js [screenshot folder]
// fixp5 (bot p14: an older clerk with the phone's largest text size). Demo app on a phone (390 wide), store time
// America/Chicago, clock pinned to Fri Jan 1 2027, 10:01 AM there. Big text = root font size 150%.
//   A. Pass on today's numbers: a hold is not a request that needs a call; "1 request … needs a call", "2 … need a call"
//   B. A turned-down clock-in: the red note sits at the top of the clock card (above Clock in) and comes into view;
//      its send button is full width
//   C. After "Start my drawer" the open drawer is on screen, not an empty page
//   D. Phone boxes look like the other boxes (44px or taller); the menu's pickers get the whole width
//   E. The hold message's two links are 44px tall each, with room between them
//   F. Big text: no button or box under 44px tall on staff Today, the drawer, the hold form or Gift card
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

  // ---------- A. Pass on today's numbers ----------
  await step('A', async () => {
    const t = await page.evaluate(() => {
      const S = SSApp.state(), at = new Date().toISOString();
      S.wants = S.wants || { list: [] };
      S.wants.list = S.wants.list.filter(x => !/^p5/.test(x.id));
      S.wants.list.push({ id: 'p5h', site: S.site, at, by: 'Alex', text: 'The Wager', name: 'Lee', contact: '608-555-0111', status: 'new', hold: true, holdUntil: '2027-01-02' });
      const a = SSApp.rushNums();
      S.wants.list.push({ id: 'p5r1', site: S.site, at, by: 'Alex', text: 'Dune', name: 'Kim', contact: '608-555-0122', status: 'new' });
      const b = SSApp.rushNums();
      S.wants.list.push({ id: 'p5r2', site: S.site, at, by: 'Alex', text: 'Emma', name: 'Pat', contact: '608-555-0133', status: 'special' });
      const c2 = SSApp.rushNums();
      S.wants.list = S.wants.list.filter(x => !/^p5/.test(x.id));
      return [a, b, c2];
    });
    ok(!/request/.test(t[0]), 'A. a hold alone: no "needs a call" line (' + t[0] + ')');
    ok(/ 1 request saved today needs a call\./.test(t[1]), 'A. one request: "1 request saved today needs a call." (' + t[1] + ')');
    ok(/ 2 requests saved today need a call\./.test(t[2]), 'A. two: "2 requests saved today need a call."');
  });

  // big text from here on
  await page.addStyleTag({ content: 'html{font-size:150%}' });

  // ---------- B. A turned-down clock-in ----------
  await step('B', async () => {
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
    const order = await page.evaluate(() => { const n = document.querySelector('main .myclock .inrefused'), bt = [...document.querySelectorAll('main .myclock button')].find(x => /^Clock in$/.test(x.textContent.trim())); return !!n && !!bt && !!(n.compareDocumentPosition(bt) & Node.DOCUMENT_POSITION_FOLLOWING); });
    ok(order, 'B. the NOT saved note is above Clock in on the clock card');
    const n = await box('main .myclock .inrefused');
    ok(n && n.top >= 0 && n.top < 844 - 120, 'B. the note is on screen (top ' + (n && Math.round(n.top)) + ')');
    const sb = await box('main .inrefsend'), nb = await box('main .inrefused .row');
    ok(sb && nb && sb.w >= nb.w - 2, 'B. the send button is full width (' + (sb && Math.round(sb.w)) + ' of ' + (nb && Math.round(nb.w)) + ')');
    await shot('big-p5-1-refused');
    await page.evaluate(() => { SSApp.clockLive = null; });
    await clearToasts();
  });

  // ---------- C. Start my drawer ----------
  await step('C', async () => {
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
    const start = () => page.locator('main button:visible', { hasText: /Start my drawer|and start/ }).first();
    await start().scrollIntoViewIfNeeded();
    await start().click();
    await page.waitForTimeout(500);
    const cw = page.locator('main button:visible', { hasText: 'Count without clocking in' });
    if (await cw.count()) {
      await cw.first().click();
      await page.waitForTimeout(600);
    }
    const o = await box('main .tillopen');
    ok(o && o.top >= 0 && o.top < 700, 'C. the open drawer card is on screen (top ' + (o && Math.round(o.top)) + ')');
    await shot('big-p5-2-drawer');
    await clearToasts();
  });

  // ---------- D. Boxes and the menu ----------
  await step('D', async () => {
    await go('#/jot/hold', 'staff');
    await page.locator('main textarea').first().fill('The Wager, paperback, hold till Saturday');
    await page.locator('main input[placeholder*="name" i]:visible').first().fill('Lee Park');
    // pass 7/8: with name and phone typed Save now saves a hold at once; with no phone yet the hold form (and its
    // phone box, D) opens, and the phone is typed there before "Save as a hold" (E)
    await page.locator('main button:visible', { hasText: /^Save$/ }).first().click();
    await page.waitForTimeout(700);
    const tel = await page.evaluate(() => { const e = [...document.querySelectorAll('main input[type=tel]')].find(x => x.offsetParent); if (!e) return null; const s = getComputedStyle(e); return { h: e.getBoundingClientRect().height, r: s.borderTopLeftRadius }; });
    ok(tel && tel.h >= 44 && tel.r === '12px', 'D. the hold\'s phone box is a full box (' + JSON.stringify(tel) + ')');
    const bare = await page.evaluate(() => { const e = document.createElement('input'); document.querySelector('main').append(e); const s = getComputedStyle(e), r = [e.getBoundingClientRect().height, s.borderTopLeftRadius]; e.remove(); return r; });
    ok(bare[0] >= 44 && bare[1] === '12px', 'D. a box with no type looks like the rest');
    await page.locator('#menuBtn').click();
    await page.waitForTimeout(300);
    const w = await page.evaluate(() => [...document.querySelectorAll('#topMore .switch select')].filter(s => s.offsetParent).map(s => Math.round(s.getBoundingClientRect().width)));
    ok(w.length >= 1 && w.every(x => x >= 330), 'D. the menu pickers use the whole width (' + w.join(', ') + ')');
    await shot('big-p5-3-menu');
    await page.locator('#menuBtn').click();
  });

  // ---------- E. The hold message's links ----------
  await step('E', async () => {
    await page.locator('main [data-keepopen="hold-page"] input[type=tel]').fill('608-555-0144');
    const sv = page.locator('main button:visible', { hasText: /^Save as a hold/ });
    await sv.first().scrollIntoViewIfNeeded();
    await sv.first().click();
    await page.waitForTimeout(700);
    const L = await page.evaluate(() => [...document.querySelectorAll('#toasttray .toast .linkbtn')].map(e => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, h: r.height, t: e.textContent }; }));
    ok(L.length === 2 && L.every(x => x.h >= 44), 'E. two links, each 44px or taller (' + L.map(x => Math.round(x.h)).join(', ') + ')');
    ok(L.length === 2 && L[1].top - L[0].bottom >= 4, 'E. room between them');
    await shot('big-p5-4-holdsaved');
    await clearToasts();
  });

  // ---------- F. Big text sweep ----------
  await step('F', async () => {
    for (const hs of ['#/home', '#/till', '#/jot/hold', '#/gift']) {
      await go(hs, 'staff');
      const small = await page.evaluate(() =>
        [...document.querySelectorAll('main a[href], main button, main input:not([type=hidden]):not([type=checkbox]):not([type=radio]), main select, main textarea, main summary')]
          .filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !e.closest('[hidden]') && getComputedStyle(e).visibility !== 'hidden'; })
          // a link inside a sentence is part of the text
          .filter(e => !(e.tagName === 'A' && getComputedStyle(e).display === 'inline' && e.parentNode && [...e.parentNode.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())))
          .filter(e => e.getBoundingClientRect().height < 44)
          .map(e => (e.textContent || e.placeholder || '').trim().slice(0, 40) + ' ' + Math.round(e.getBoundingClientRect().height) + 'px'));
      ok(small.length === 0, 'F. ' + hs + ': nothing under 44px tall' + (small.length ? ' (' + small.join('; ') + ')' : ''));
    }
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  done();
})();
