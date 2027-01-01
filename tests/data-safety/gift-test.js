// Gift cards in the real app, on a local database: two front desk devices, one manager. node tests/data-safety/gift-test.js
// A. a card sold on one device is found by number on the other, without the name; the manager sees the name
// B. both use it: the second one is told first when the signal is good; from a device that was offline both uses stay, and it says
//    how much to collect; the manager's list shows it
// C. a manager's PIN typed on the front desk's login is a real OK
const path = require('path'), { chromium } = require('playwright');
const B = require('./bridge.js'), ROOT = path.join(__dirname, '..', '..');
let bad = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
(async () => {
  const b = await chromium.launch(), dev = {};
  const open = async (k, email) => { const ctx = await B.newDevice(b, ROOT), p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); await B.signIn(p, email);
    await p.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, {timeout:30000}); p.ctx = ctx; return dev[k] = p; };
  const go = async (p, h) => { await p.evaluate(x => { location.hash = '#/x'; location.hash = x; SSApp.route(); }, h); await p.waitForTimeout(700); };
  const txt = p => p.locator('main').innerText().then(t => t.replace(/\s+/g, ' '));
  const flush = async p => { await p.evaluate(() => SSApp.sync.flush()); await p.waitForTimeout(400); };
  const use = async (p, amt) => { await p.getByLabel("This sale's total, with tax ($)").fill(amt); await p.locator('main .gcuse button').first().click(); await p.waitForTimeout(1500); };
  const card = no => B.q("select x.value v, public.gift_left(x.value)::float n from public.app_docs d, jsonb_each(d.data) s, jsonb_array_elements(s.value -> 'cards') x where d.key = 'gift' and x.value ->> 'no' = $1", [no]).then(r => r.rows[0]);

  const m = await open('m', 'mgr@test.local');
  await m.evaluate(() => { SSShifts.ensure(); const S = SSApp.state(), T = S.shifts.team = S.shifts.team || {}; T[S.site] = [{id:'m1', n:'Max Ruiz', tier:'manager'}, {id:'p1', n:'Kayla', tier:'staff'}]; SSApp.save(); });
  await flush(m);
  const site = await m.evaluate(() => SSApp.state().site);
  ok(await m.evaluate(s => SSApp.sb.rpc('set_pin', {p_site:s, p_person:'m1', p_pin:'7294'}).then(r => r.data), site) === 'ok', 'set up: the manager has a PIN');
  const a = await open('a', 'staff@test.local');
  await go(a, '#/gift/new');
  const f = a.locator('main details.gcsell');
  await f.getByLabel('Amount ($)').fill('30'); await f.getByLabel('Card number (printed on it)').fill('GC-5001'); await f.getByLabel('Name (optional)').fill('Ann Example');
  await f.getByRole('button', {name:'Save the card'}).click(); await flush(a);
  ok((await card('GC-5001')).v.who === 'Ann Example' && !(await a.evaluate(() => JSON.stringify(SSApp.state().gift))).includes('Ann'), 'A. the store keeps the name; the front desk device does not');
  const c = await open('c', 'staff@test.local');
  const find = async p => { await go(p, '#/gift'); await p.locator('main .gclook input').fill('gc5001'); await p.getByRole('button', {name:'Find'}).click(); await p.locator('main a.item', {hasText:'GC-5001'}).click(); await p.waitForTimeout(500); };
  await find(c); ok(/GC-5001 · \$30\.00/.test(await txt(c)) && !/Ann/.test(await txt(c)), 'A. found by number on the other device, no name');
  await find(a);
  await m.evaluate(() => SSApp.sync.pull()); await go(m, '#/giftlist'); ok(/Ann Example/.test(await txt(m)), 'A. the manager sees the name');

  await use(a, '20'); await flush(a); ok((await card('GC-5001')).n === 10, 'B. used $20, sent at once');
  await use(c, '20');
  ok(/\$10\.00/.test(await txt(c)) && (await card('GC-5001')).n === 10 && /just used somewhere else/.test(await c.locator('#toasttray, .toast').allInnerTexts().then(x => x.join(' '))), 'B. the other device is told before it is used twice');
  // the signal drops on c; both use the last $10
  const cut = r => r.abort('internetdisconnected'); await c.ctx.route(B.SUPA + '/**', cut); await c.ctx.setOffline(true); await c.waitForTimeout(300); await go(c, await c.evaluate(() => location.hash));
  ok(/No signal: this is what this device last saw/.test(await txt(c)), 'B. offline: the page says it can\'t check');
  await use(c, '10'); ok(/Used \$10\.00/.test(await txt(c)), 'B. the offline use is kept on the device');
  await find(a); await use(a, '10'); await flush(a);
  await c.ctx.unroute(B.SUPA + '/**', cut); await c.ctx.setOffline(false); await c.waitForTimeout(3000); await flush(c);
  const two = await card('GC-5001'); ok(two.n === -10 && two.v.hist.length === 3 && two.v.hist[2].chk === 'over', 'B. both uses are in the history, the second marked (' + two.n + ')');
  await c.waitForTimeout(1500); ok(/More was used than this card had: \$10\.00 too much/.test(await txt(c)), 'B. back online, the device says what to collect');
  await m.evaluate(() => SSApp.sync.pull()); await go(m, '#/giftlist'); ok(/Worth a look \(1\)/.test(await txt(m)), 'B. the manager sees it');
  await m.getByRole('button', {name:'I looked at it'}).click(); await flush(m); ok((await card('GC-5001')).v.hist[2].seen && !/Worth a look/.test(await txt(m)), 'B. and ticks it off');

  await go(a, '#/gift/new');
  await f.getByLabel('Amount ($)').fill('250'); await f.getByLabel('Card number (printed on it)').fill('GC-5002'); await f.getByRole('button', {name:'Save the card'}).click(); await a.waitForTimeout(400);
  const pad = a.locator('main .cl-offask'); const box = pad.locator('input'); if (await box.count()){ await box.first().fill('7294'); await box.first().press('Enter'); } else for (const d of '7294') await pad.getByRole('button', {name:d, exact:true}).click();
  await a.waitForTimeout(600); const go1 = pad.getByRole('button', {name:/^(OK|Enter|Go|Done)/}); if (await go1.count()) await go1.first().click();
  await a.waitForTimeout(1500); await flush(a);
  const big = await card('GC-5002'); ok(big && big.v.ok === 'Max Ruiz' && !big.v.chk, 'C. a manager\'s PIN on the front desk\'s login is a real OK ' + JSON.stringify(big && {ok:big.v.ok, chk:big.v.chk}));
  for (const k in dev) ok(!dev[k].errs.length, k + ': no page errors ' + dev[k].errs.join(' | ').slice(0, 200));
  await b.close(); await B.pool.end(); console.log(bad ? bad + ' FAILED' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
