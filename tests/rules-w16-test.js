// Run: node tests/rules-w16-test.js [screenshot folder]
// Dec 27 anchor 5 playtests (a01, a11, a09, a04): the owner's rules are what staff see.
//   1. An owner's own rule under the area "Returns" leads the staff refund card ("Your store's rule: ..."); a rule
//      that names things that can't be returned asks that first, and Yes is no refund. A limit the owner never saved
//      says "Starter limit; the owner can change it", not "The owner set this".
//   2. Store tablet: an owner's PIN unlock ends when the page loads again (a reload); a clerk's too (fixw33)
//   3. "I need the owner ›" in the Your first week card opens I need the owner
//   4. The store-mode "Hi, Sam" screen has the main Home buttons (sale, customer wants, return, I need the owner)
//   5. Schedule: no notice reminder for your own shift, "1 day's notice", and once per person
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const pickDay = async (f, d) => { while (await f.locator('input[name=rep]:checked').count()) await f.locator('input[name=rep]:checked').first().uncheck(); await f.locator('input[name=rep][value="' + d + '"]').check(); }; // anchor 10: the day boxes are the Day

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP browser part: no playwright'); process.exit(0); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block', hasTouch: true });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message));
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2026-12-23T10:00:00') }); // a Wednesday: tomorrow is in this week
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  const ready = async () => {
    await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
    await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.storeRule && SSApp.homeTiles, null, { timeout: 20000 });
    await page.evaluate(() => { SSShifts.ensure(); if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); });
  };
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await ready();
  const go = async (hash, wait) => { await page.evaluate(x => { location.hash = '#/x'; location.hash = x; SSApp.route(); }, hash); await page.waitForTimeout(wait || 900); };
  const main = () => page.locator('main').innerText();
  // fixp4: the store's rule folds on a phone; open it to read the card
  const card = async () => { await page.evaluate(() => document.querySelectorAll('main details.retrulefold').forEach(d => { d.open = true; })); return page.locator('main .card.away').innerText(); };
  const answer = async pairs => { for (const [g, v] of pairs) await page.locator('main [aria-label="' + g + '"] button', { hasText: v }).first().click(); await page.waitForTimeout(150); };
  const RULE = 'Yarn and fabric cut from the bolt or skein can\'t be returned. Uncut, unopened items: back within 30 days with a receipt.';

  // ---------- 1. the owner's own Returns rule on the staff refund card ----------
  await page.evaluate(rule => { const S = SSApp.state(); S.tier = 'staff'; S.handbook = S.handbook || {}; const hb = (S.handbook[S.site] = S.handbook[S.site] || {});
    hb.awayLog = []; hb.rules = (hb.rules || []).filter(x => x.sid !== 'returns');
    hb.rules.push({ id: 'rw16', area: 'Returns', rule, you: '', store: '', reason: '', broken: '', at: new Date().toISOString(), by: 'Owner' });
    hb.away = Object.assign({}, hb.away, { on: false, lim: Object.assign({}, (hb.away || {}).lim, { refund: 25 }) }); delete hb.away.limAt; SSApp.save(true); }, RULE);
  ok(await page.evaluate(() => SSApp.storeRule('returns') && SSApp.storeRule('returns').id === 'rw16'), 'a rule the owner wrote with the area "Returns" is the store\'s returns rule');
  ok(await page.evaluate(r => SSApp.returnFit(r).except, RULE), '"can\'t be returned" counts as a rule with no-return items');
  await go('#/away/refund');
  let t = await card();
  ok(t.includes('Your store\'s rule: ' + RULE), 'the refund card leads with "Your store\'s rule: ..." (the owner\'s words)');
  ok(!/Starter rule/.test(t) && !/looks read/.test(t.split('\n').slice(0, 3).join(' ')), 'and not the bookstore starter rule');
  ok(/They are a guide: your store's rule above comes first/.test(t), 'the questions are labelled as a guide');
  const groups = await page.locator('main .card.away .seg').evaluateAll(l => l.map(x => x.getAttribute('aria-label')));
  ok(groups[0] === 'Is it something your rule says can\'t be returned?', 'the first question asks about the rule\'s no-return items (' + groups[0] + ')');
  ok(/Starter limit; the owner can change it/.test(t) && !/The owner set this/.test(t), 'a limit the owner never saved: "Starter limit; the owner can change it"');
  await answer([['Is it something your rule says can\'t be returned?', 'Yes']]);
  t = await card();
  ok(/→ No refund \(the store's rule\)\./.test(t) && /No refund: your store's rule says this can't be returned/.test(t), 'Yes: no refund, by the store\'s rule');
  await shot('rules-w16-refund');
  await page.locator('main .card.away input[type=number]').fill('18');
  await page.locator('main button', { hasText: 'Check my limit' }).click(); await page.waitForTimeout(500);
  const res = await page.locator('main .awayres').innerText();
  ok(/No refund: the store's rule says this can't be returned/.test(res) && !/Yes, /.test(res), 'Check my limit says no refund, never "Yes" (' + res.slice(0, 80) + ')');
  await answer([['Is it something your rule says can\'t be returned?', 'No'], ['Did they buy it here?', 'Yes'], ['How is it?', 'Like new or unopened'], ['When did they buy it?', 'In the last 30 days'], ['Proof they bought it here?', 'Receipt, or I found it under their name'], ['How did they pay?', 'Card']]);
  ok(/→ You can do this\. Full refund to their card/.test(await card()), 'No: the questions go on to a full refund as before');
  // the owner saved the limits: then it is theirs
  await page.evaluate(() => { const S = SSApp.state(); S.handbook[S.site].away.limAt = new Date().toISOString(); S.handbook[S.site].awayLog = []; SSApp.save(true); });
  await go('#/away/refund');
  ok(/The owner set this so you don't have to wait/.test(await card()), 'after the owner saves the limits: "The owner set this"');
  // no own rule: the starter, as before
  await page.evaluate(() => { const S = SSApp.state(); S.handbook[S.site].rules = S.handbook[S.site].rules.filter(x => x.id !== 'rw16'); SSApp.save(true); });
  await go('#/away/refund');
  t = await card();
  ok(/Starter rule \(the owner can change it in Store rules\)/.test(t) && !/Is it something your rule says/.test(t), 'no rule of the owner\'s: the starter rule, no extra question');

  // ---------- 4. store mode: the main buttons on "Hi, Sam" ----------
  const pad = async pin => { for (const k of pin) await page.locator('main .pinkeys button[aria-label="' + k + '"]').tap(); await page.locator('main .pinkeys button[aria-label="Enter"]').tap(); await page.waitForTimeout(800); };
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'owner'; localStorage.setItem('shop-steady-kiosk', S.site); document.body.classList.add('kiosk'); S.kioskWho = null; SSApp.save(true); });
  await go('#/kiosk');
  await page.locator('main .whotile', { hasText: 'Sam' }).first().tap(); await pad('2222');
  await go('#/kiosk', 1200);
  const btns = page.locator('main .kioskbtns');
  const tiles = await btns.count() ? await btns.locator('a.tile').evaluateAll(l => l.map(a => a.getAttribute('href'))) : [];
  ok(/^Hi, Sam/.test(await page.locator('main .head h1').innerText()) && tiles.includes('#/away/refund') && tiles.includes('#/needowner') && tiles.includes('#/cwant') && tiles.some(x => /^#\/(ringup|sell)$/.test(x)),
    '"Hi, Sam" shows the main buttons: ' + tiles.join(' '));
  ok(await btns.locator('a[href="#/home"]', { hasText: 'All your buttons' }).count() === 1, 'with "All your buttons ›" to Home');
  await shot('rules-w16-kiosk');
  // ← Home keeps its own tiles, in place
  await go('#/home', 1200);
  const homeTiles = await page.locator('main .bigtiles').first().locator('a.tile').evaluateAll(l => l.map(a => a.getAttribute('href')));
  ok(homeTiles.length >= tiles.length && tiles.every(x => homeTiles.includes(x)), 'Home still has the same tiles: ' + homeTiles.join(' '));

  // ---------- 3. Your first week: I need the owner ----------
  await page.evaluate(() => { localStorage.removeItem('ss-firstweek-hide:' + SSApp.me()); }); await go('#/home', 1200);
  const fw = page.locator('main .firstweek a', { hasText: 'I need the owner' });
  if (await fw.count()) { await fw.tap(); await page.waitForTimeout(900);
    ok(await page.evaluate(() => location.hash) === '#/needowner' && /What do you need the owner for\?/.test(await main()), 'first week: "I need the owner ›" opens I need the owner'); }
  else ok(false, 'first week card with "I need the owner ›" shows for Sam');

  // ---------- 2. an owner's unlock ends on page load ----------
  await go('#/kiosk', 900);
  ok(await page.evaluate(() => !!SSApp.whoNow()), 'Sam is tapped in');
  await page.reload(); await ready(); await page.waitForTimeout(600);
  // fixw33 (anchor 21, a10): a clerk is asked for the PIN again after a reload too
  ok(await page.evaluate(() => !SSApp.whoNow() && !SSApp.state().kioskWho), 'a clerk is not tapped in after a reload (PIN again)');
  await page.locator('main .whotile', { hasText: 'Owner' }).first().tap(); await pad('9999');
  ok(await page.evaluate(() => SSApp.whoNow() && SSApp.whoNow().n === 'Owner'), 'the owner unlocks with their PIN');
  await page.reload(); await ready(); await page.waitForTimeout(600);
  ok(await page.evaluate(() => !SSApp.whoNow() && !SSApp.state().kioskWho), 'after a reload nobody is tapped in');
  await go('#/money', 1000);
  ok(!/Spent this month|Money in and out/i.test(await main()) && await page.locator('main .pinkeys, main .storelock, main .lockcard').count() + (/PIN/.test(await main()) ? 1 : 0) > 0, 'Money asks for a PIN again');
  await page.evaluate(() => { localStorage.removeItem('shop-steady-kiosk'); document.body.classList.remove('kiosk'); SSApp.state().kioskWho = null; SSApp.save(true); });

  // ---------- 5. Schedule notice reminder ----------
  await page.evaluate(() => { const s = SSApp.state(); s.tier = 'manager'; SSApp.myName = 'Jordan (sample)'; s.shifts.sched[s.site] = []; SSApp.save(true); });
  await go('#/schedule', 1200);
  const form = () => page.locator('form', { hasText: 'Add a shift' });
  const tmw = await page.evaluate(() => SSApp.addDays(SSApp.isoDay(new Date()), 1));
  const add = async who => { await page.evaluate(() => document.querySelectorAll('.toast').forEach(x => x.remove()));
    await pickDay(form(), tmw); await form().locator('input[name=start]').fill('10:00'); await form().locator('input[name=end]').fill('14:00');
    await form().locator('select[name=who]').selectOption(who); await form().locator('button[type=submit]').click(); await page.waitForTimeout(600);
    return page.evaluate(() => [...document.querySelectorAll('.toast')].map(x => x.textContent).join(' | ')); };
  let ts = await add('Jordan (sample)');
  ok(/^Saved: Jordan/.test(ts) && !/notice/.test(ts), 'your own shift: no notice reminder (' + ts + ')');
  ts = await add('Alex (sample)');
  ok(/Only 1 day's notice\. Check it works for Alex\./.test(ts) && !/days'/.test(ts), 'someone else, tomorrow: "Only 1 day\'s notice" (' + ts + ')');
  await page.evaluate(() => { const s = SSApp.state(); s.shifts.sched[s.site] = []; SSApp.save(true); SSApp.route(); }); await page.waitForTimeout(500);
  ts = await add('Alex (sample)');
  ok(/^Saved: Alex/.test(ts) && !/notice/.test(ts), 'a second shift for Alex: said once already, not again (' + ts + ')');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
