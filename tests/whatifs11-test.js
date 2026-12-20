// Round 11 (Dec 13): What-ifs answer keys and the "Times the owner was needed" count.
// - the right answer is not always the longest; every choice has its own reason
// - after a wrong pick the choices stay, marked "Your pick" and "Best answer", with why the pick falls short
// - Ask (owner's list) and Need a decision? > Something else both count once on the week scorecard
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.dismiss());
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSRamp && window.SSApp.runWeek && window.SSApp.knowAsk && document.querySelector('main .view'));
  const go = async (hash, tier) => { await page.evaluate(([h, t]) => { if (t) SSApp.state().tier = t; location.hash = h; SSApp.route(); }, [hash, tier]); await page.waitForTimeout(250); };
  const text = () => page.locator('main').innerText();

  // 1. The answer keys: every choice has a reason, and the right one is not a giveaway by length
  const locks = await page.evaluate(() => SSApp.runWeek.ROOMS.whatifs.locks.map(L => ({ a: L.a, why: L.why })));
  ok(locks.length === 5, '5 what-ifs');
  ok(locks.every(L => Array.isArray(L.why) && L.why.length === L.a.length && L.why.every(w => typeof w === 'string' && w.length > 20)), 'every choice has its own explanation');
  const longest = locks.filter(L => L.a[0].length >= Math.max(...L.a.map(x => x.length))).length;
  ok(longest / locks.length <= 0.4, 'right answer is the longest in ' + longest + ' of ' + locks.length + ' (at most 40%)');
  ok(locks.every(L => { const n = L.a.map(x => x.length); return Math.max(...n) <= 1.5 * Math.min(...n); }), 'choices are about the same length');
  ok(locks.every(L => new Set(L.why).size === L.why.length), 'no two choices share the same reason');

  // 2. Wrong pick: choices stay, marked, with why the pick falls short
  await go('#/room/whatifs', 'staff');
  const L0 = locks[0];
  await page.click('.rw-choices button:has-text("' + L0.a[1].slice(0, 25) + '")'); await page.waitForTimeout(200);
  const items = await page.locator('.rw-lock .rw-marked li').allInnerTexts();
  ok(items.length === L0.a.length, 'all ' + L0.a.length + ' choices still on screen after a pick (' + items.length + ')');
  const mine = items.find(t => t.includes(L0.a[1])), best = items.find(t => t.includes(L0.a[0]));
  ok(!!mine && /Your pick/.test(mine) && !/Best answer/.test(mine), 'the wrong pick is marked "Your pick"');
  ok(!!best && /Best answer/.test(best) && !/Your pick/.test(best), 'the right one is marked "Best answer"');
  const t1 = await text();
  ok(t1.includes('Not quite') && t1.includes(L0.why[1]), '"Not quite" explains why the picked choice falls short');
  ok(t1.includes(L0.why[0]), 'and says why the best answer is best');
  // A right pick is marked as both
  await page.click('.rw-lock button:has-text("Next")'); await page.waitForTimeout(200);
  await page.click('.rw-choices button:has-text("' + locks[1].a[0].slice(0, 25) + '")'); await page.waitForTimeout(200);
  const it2 = await page.locator('.rw-lock .rw-marked li').allInnerTexts();
  ok(it2.some(t => /Your pick/.test(t) && /Best answer/.test(t)) && (await text()).includes('Right.'), 'a right pick shows "Your pick" and "Best answer" together');
  await page.screenshot({ path: '/tmp/whatifs11.png', fullPage: false });

  // 3. Owner-needed count: Ask (owner's list) and Something else each count once
  const id = await page.evaluate(() => {
    SSRamp.plans().forEach(p => { p.closed = true; });
    const p = SSRamp.add({ who: 'Tess', tier: 'staff', track: 'week', start: new Date().toISOString().slice(0, 10), mode: 'new' });
    SSApp.save(); return p.id;
  });
  const calls = () => page.evaluate(id => SSApp.runWeek.wk(SSRamp.plans().find(p => p.id === id)).asks.length, id);
  ok(await page.evaluate(id => SSApp.runWeek.myWeek() && SSApp.runWeek.myWeek().id === id, id), 'the week is mine');
  // Ask with no answer / GAP puts the question on the owner's list (ask.js calls A.knowAsk)
  await page.evaluate(() => SSApp.knowAsk('Can I hold a book for a customer over the weekend?'));
  ok(await calls() === 1, 'an Ask that went to the owner\'s list counts as owner needed');
  await page.evaluate(() => SSApp.knowAsk('Can I hold a book for a customer over the weekend?'));
  ok(await calls() === 1, 'the same question the same day counts once');
  // Need a decision? > Something else
  await go('#/away/other', 'staff');
  await page.fill('input[placeholder="What do you need to know?"]', 'A driver wants cash for a delivery');
  await page.locator('input[placeholder="What do you need to know?"] + button').click(); await page.waitForTimeout(250);
  ok(await calls() === 2, 'Something else counts as owner needed (' + await calls() + ')');
  const sendNow = page.locator('main button:has-text("Send to the owner now")');
  if (await sendNow.count()) { await sendNow.first().click(); await page.waitForTimeout(200); ok(await calls() === 2, 'sending the same question on to the owner does not count it twice'); }
  // I need the owner page
  await page.evaluate(() => SSApp.ownerAsk('Where is the spare receipt paper?'));
  ok(await calls() === 3, 'I need the owner counts (' + await calls() + ')');
  // The challenge-page button still counts, and once with the owner's list
  await go('#/runweek/' + id, 'staff');
  ok(/Questions you asked\s*3 in all/.test(await text()), 'scorecard shows 3 in all');
  const must = await page.evaluate(id => SSApp.runWeek.wk(SSRamp.plans().find(p => p.id === id)).asks.map(a => !!a.must).join(), id);
  ok(must === 'false,true,false', 'round 32: a money question is marked always-right-to-ask, the others are not (' + must + ')');
  ok(/judgment calls on days 6 and 7/.test(await text()) && /questions about money or safety never do/.test(await text()), 'the scorecard says money and safety questions never count');

  // round 35 (zv174, council r75): an honest $8-over count with a note counts as a pass
  const ds = await page.evaluate(id => { const st = SSApp.state(); st.till = st.till || { sites: {} }; st.till.sites = st.till.sites || {}; const t = st.till.sites[st.site] = st.till.sites[st.site] || {}; t.sessions = t.sessions || [];
    const now = new Date().toISOString(); t.sessions.push({ id: 'zz1', who: 'Tess', openAt: now, closeAt: now, diff: 8, outNote: 'Counted twice, $8 over, envelope in the safe' }); t.sessions.push({ id: 'zz2', who: 'Tess', openAt: now, closeAt: now, diff: -9 });
    return SSApp.runWeek.score(SSRamp.plans().find(p => p.id === id)).rows.find(r => r.k === 'drawer').v; }, id);
  ok(/^0 of 2 within \$5\.00 · 1 off but explained honestly \(counts as done\)/.test(ds), 'an honest over count with a real note counts, shown apart; one with no note does not (' + ds + ')');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed');
  process.exit(fails ? 1 : 0);
})();
