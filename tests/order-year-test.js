// Run: node tests/order-year-test.js [screenshot folder]
// The customer order screens after a full year of orders (the year run, Jan 2027). Made-up names. Clock: Dec 20 2026.
//   A. Customers: who is waiting comes first, 15 at a time, finished orders folded, and a search finds them all
//   B. one record of what was told: "It's here, told them" and a late notice show on every order screen, with who and when
//   C. an order with no arrival day says so; an evening pickup keeps its own day
//   D. Customer pickup: holds that ran out are folded, one tap puts them back (not one with money on it), with Undo
//   E. old "asked for" notes are folded on Where is it?
//   F. a paid order that is stopped asks about the money, with the tax; paid in full asks if the tax was in it
//   G. June: "what won't make it by Christmas?"
//   H. Talk it through: no price, no script and no "They said yes"
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.log('SKIP (no Playwright)'); return; }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block', hasTouch: true, timezoneId: 'America/Chicago' });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  let lib = 'down';
  await c.route(/^https:\/\/(?!shop\.test)/, r => /openlibrary/.test(r.request().url()) && lib === 'none' ? r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"docs":[]}' }) : r.abort());
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message));
  page.on('dialog', d => { errs.push('browser dialog: ' + d.message()); d.dismiss(); });
  await page.clock.install({ time: new Date('2026-12-20T16:00:00Z') });
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  const step = async (n, fn) => { try { await fn(); } catch (e) { ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]); } };
  const main = () => page.locator('main').innerText();
  const go = async hash => { await page.evaluate(hs => { location.hash = hs; SSApp.route(); }, hash); await page.waitForTimeout(500); };
  const order = id => page.evaluate(i => Object.values(SSApp.state().people.customers).flat().flatMap(x => x.orders).find(o => o.id === i), id);

  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor(); await page.waitForTimeout(800);
  await page.evaluate(() => { const s = SSApp.state(), day = n => SSApp.addDays('2026-12-20', -n); s.tier = 'owner';
    const o = (id, item, x) => Object.assign({ id, at: day(30), item, price: 20, paid: 0, status: 'Ordered', when: { Ordered: day(29) }, orderRef: 'R' + id, expected: '2026-12-22' }, x);
    const cs = Array.from({ length: 22 }, (_, i) => ({ id: 'f' + i, n: 'Finished ' + String(i).padStart(2, '0'), phone: '', orders: Array.from({ length: 4 }, (_, k) => o('f' + i + '_' + k, 'Old Title ' + i + '-' + k, { status: 'Picked up', when: { 'Picked up': day(60) } })) }));
    cs.push({ id: 'w', n: 'Zed Waiting', phone: '715-555-0188', orders: [
      o('here', 'Arrived Book', { status: 'Arrived', when: {}, at: '2026-11-01' }),
      o('late', 'Late Book', { expected: '2026-12-29', needBy: '2026-12-24' }), o('fine', 'Fine Book'), o('unord', 'Forgotten Book', { status: 'To order', when: {}, orderRef: '', expected: '' }),
      o('paid', 'Paid Book', { price: 20, paid: 20 }), o('eve', 'Evening Book', { status: 'Picked up', when: {}, pickedAt: '2026-12-04T01:30:00Z', pickedBy: 'Sam' })] });
    s.people = s.people || {}; s.people.customers = { [s.site]: cs };
    const hold = (id, title, until, x) => Object.assign({ id, site: s.site, at: day(20) + 'T15:00:00Z', text: 'Hold: ' + title, title, name: 'H ' + id, hold: true, holdUntil: until, status: 'new', by: 'Sam' }, x);
    s.wants = { list: [hold('h1', 'Good Hold', '2026-12-23'), hold('h2', 'Old Hold One', '2026-12-01'), hold('h3', 'Old Hold Two', '2026-06-01'), hold('h4', 'Old Paid Hold', '2026-10-01', { paid: 5 })]
      .concat(Array.from({ length: 5 }, (_, i) => ({ id: 'q' + i, site: s.site, at: day(120) + 'T15:00:00Z', text: 'Asked Long Ago ' + i, title: 'Asked Long Ago ' + i, name: 'Q' + i, status: 'new', by: 'Sam' }))) };
    SSApp.salesTax = () => 5.5; SSApp.save(); });

  await step('A', async () => {
    await go('#/customers'); const t = await main();
    ok(t.indexOf('Zed Waiting') > -1 && t.indexOf('Zed Waiting') < t.indexOf('Finished 00'), 'A. the customer waiting for something is first');
    ok(!/Finished 20/.test(await page.locator('.custout').innerText()) && /Show more \(8\)/.test(t), 'A. 15 customers, then Show more (8)');
    ok(!/Old Title 0-0/.test(t) && /Finished orders \(4\)/.test(t), 'A. finished orders are folded');
   
    const tall = await page.evaluate(() => document.documentElement.scrollHeight); ok(tall < 14000, 'A. the page is ' + tall + ' px tall'); await shot('customers');
    await page.locator('.custfind').fill('old title 21-2'); await page.waitForTimeout(150);
    ok(/Finished 21/.test(await main()) && /Old Title 21-2 · Picked up Oct 21/.test(await main()) && !/Zed/.test(await page.locator('.custout').innerText()), 'A. a search finds a finished order, one line');
    await page.locator('.doneorder summary').first().click(); await page.waitForTimeout(150);
    ok(await page.locator('.doneorder [aria-pressed="true"]').innerText() === 'Picked up', 'A. opened, it can still be changed');
    await page.locator('.custfind').fill('5550188'); await page.waitForTimeout(150); ok(/Zed Waiting/.test(await page.locator('.custout').innerText()), 'A. a phone number finds them');
  });

  await step('C', async () => {
    await go('#/customers'); const t = await main();
    ok(/Arrived · no arrival day written down, asked for Nov 1, 2026 · not contacted yet/.test(t), 'C. no arrival day: says so, not "49 days since it arrived"');
    await go('#/trace'); await page.locator('main [placeholder="Title or name"]').fill('evening book'); await page.waitForTimeout(500); ok(/Picked up on Dec 3/.test(await main()), 'C. picked up at 7:30 PM on Dec 3 reads Dec 3');
  });

  await step('B', async () => {
    await go('#/pickup');
    await page.evaluate(() => { const o = Object.values(SSApp.state().people.customers).flat().flatMap(x => x.orders).find(x => x.id === 'late'); SSApp.orderTold(o, 'told it is late', { eta: '2026-12-29' }); SSApp.save(); });
    await page.locator('.deskfind input, input[type="search"]').first().fill('Zed'); await page.waitForTimeout(400);
    ok(/told them it is late \(new day Dec 29/.test(await main()), 'B. Customer pickup shows the late notice'); await shot('pickup-zed');
    await page.locator('main button:visible', { hasText: /told them/i }).first().click(); await page.waitForTimeout(300);
    const o = await order('here'); ok(o.contacts && o.contacts[0].k === 'here' && o.when['Customer told'] === '2026-12-20' && !o.when.Arrived, 'B. "It\'s here, told them" writes who, when and the days: ' + JSON.stringify(o.when));
    await go('#/customers'); ok(!/not contacted yet/.test(await main()) && /Dec 20, 2026: told them it is in \(/.test(await main()), 'B. Customers no longer says "not contacted yet"');
    await go('#/trace'); await page.locator('main [placeholder="Title or name"]').fill('late book'); await page.waitForTimeout(500); await page.locator('details', { has: page.locator('.tracestory') }).first().locator('summary').first().click(); await page.waitForTimeout(150);
    const st = await page.locator('.tracestory').first().innerText();
    ok(/Nov 20: Asked for, needed by Dec 24/.test(st) && /Ordered.*order Rlate, due Dec 29/.test(st) && /Dec 20: Told them it is late/.test(st), 'B. Where is it? tells the whole story: ' + st.replace(/\n/g, ' | ')); await shot('story');
  });

  await step('D', async () => {
    await go('#/pickup'); const t = await page.locator('[aria-label="On hold behind the counter"]').innerText();
    ok(/Good Hold/.test(t) && !/Old Hold One/.test(t) && /Holds that ran out \(3\)/.test(t), 'D. old holds are folded under the current one');
    await page.locator('.oldholds summary').click(); await page.locator('.clearholds').click(); ok(/Take 2 old holds off the list\? 1 with a deposit stays/.test(await main()), 'D. asks first, and names the one with money'); await shot('holds');
    await page.locator('button', { hasText: 'Yes, all 2' }).click(); await page.waitForTimeout(300);
    const left = () => page.evaluate(() => SSApp.state().wants.list.filter(x => x.hold && x.status === 'new').map(x => x.id).join());
    ok(await left() === 'h1,h4', 'D. both are off the list'); await page.locator('#toasttray button', { hasText: /undo/i }).first().click(); await page.waitForTimeout(200); ok(await left() === 'h1,h2,h3,h4', 'D. Undo puts them back');
  });

  await step('E', async () => {
    await go('#/trace'); await page.locator('main [placeholder="Title or name"]').fill(''); await page.waitForTimeout(500); const t = await main(); ok(/Asked for over 60 days ago, nothing paid \(5\)/.test(t) && !/Asked Long Ago 1/.test(t), 'E. old asks are folded on Where is it?'); await shot('trace');
  });

  await step('G', async () => {
    const r = await page.evaluate(() => SSApp.willMiss('2026-12-25').map(x => x.it.what + ':' + x.k).join()); ok(r === 'Late Book:late,Forgotten Book:notordered', 'G. the two that will miss Christmas: ' + r);
    await go('#/home'); const q = page.locator('form.askline input').first(); await q.fill("what won't make it by Christmas?"); await q.press('Enter'); await page.waitForTimeout(600); const say = await page.evaluate(() => document.querySelector('.junesheet .junelog').innerText); ok(/2 orders may not make Christmas/.test(say) && /Zed Waiting, Late Book: due Dec 29/.test(say), 'G. June says which: ' + say.replace(/\n/g, ' | '));
  });

  await step('F', async () => {
    await go('#/customers'); const card = page.locator('.item', { hasText: 'Paid Book' }).last();
    await card.locator('button', { hasText: /^Not coming$/ }).click(); const t = await page.locator('.stopask').innerText(); ok(/paid \$21\.10 with tax on this/.test(t), 'F. stopping asks: ' + t.replace(/\n/g, ' ')); await shot('stop');
    ok((await order('paid')).status === 'Ordered', 'F. nothing changed yet'); await page.locator('.stopask button', { hasText: 'given back' }).click(); await page.waitForTimeout(200);
    const o = await order('paid'); ok(o.status === 'Not coming' && o.owe.amt === 21.1 && o.owe.doneAt, 'F. the refund is written down as given');
    await page.locator('input[name=cost]').first().fill('10'); await page.waitForTimeout(150); const pr = await page.evaluate(() => +(/\$([\d.]+)/.exec(document.querySelector('#quoteOut').innerText) || [])[1]);
    await page.locator('input[name=paid]').first().fill('500'); await page.waitForTimeout(150); ok(await page.locator('.taxask').isVisible(), 'F. paid in full asks if the sales tax was in it (price ' + pr + ')');
    await page.evaluate(() => { const o = Object.values(SSApp.state().people.customers).flat().flatMap(x => x.orders).find(x => x.id === 'fine'); Object.assign(o, { status: 'Arrived', paid: 20, taxPaid: false }); SSApp.save(); });
    await go('#/pickup'); await page.locator('.deskfind input, input[type="search"]').first().fill('Zed'); await page.waitForTimeout(400); ok(/Collect \$1\.10/.test(await main()), 'F. tax not paid yet: pickup collects $1.10');
  });

  await step('H', async () => {
    await go('#/talk'); await page.locator('[aria-label="What the customer said"]').fill('I want Dog Man. I need Diary of a Wimpy Kid for my son'); await page.locator('button', { hasText: 'Price it now' }).click(); await page.waitForTimeout(200);
    await page.locator('button', { hasText: /^Price it$/ }).click(); await page.waitForTimeout(600); let t = await main();
    ok(/lookup isn't answering right now/.test(t) && !/\$0\.00/.test(t) && !/Say this/.test(t) && !/They said yes$/m.test(t) && !/null/.test(t), 'H. no price: no $0.00, no script, no yes: ' + t.slice(t.indexOf('3. The quote'), t.indexOf('3. The quote') + 700).replace(/\n/g, ' | ')); await shot('talk');
    const n = await page.locator('[aria-label^="List price for"]').count(); for (let i = 0; i < n; i++){ const x = page.locator('[aria-label^="List price for"]').nth(i); await x.fill('12.99'); await x.blur(); await page.waitForTimeout(200); }
    t = await main(); ok(n > 0 && /Say this/.test(t) && /They said yes/.test(t), 'H. typed prices bring both back (' + n + ' books)');
    lib = 'none'; await page.locator('button', { hasText: 'Look them up again' }).click(); await page.waitForTimeout(600); ok(/Not found\. Type the ISBN/.test(await main()), 'H. a real "no such book" still says Not found');
  });

  ok(!errs.length, 'no page errors ' + errs.slice(0, 3).join(' / '));
  await b.close(); console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
