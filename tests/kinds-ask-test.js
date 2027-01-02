// Round k1 (Jan 2027): a coffee shop, a cleaning business and a game shop ask the app and use Need a decision?
//   1. one common word ("make", "keep", "log", "charge") never picks a procedure or a safety card; profit, cover and slow
//      stock questions go to the right screen for that person
//   2. the rules the owner wrote answer first
//   3. Need a decision? shows the topics that fit, 8 first and the rest folded; the answer opens under the tapped topic
//   4. starter answers per kind; the refund helper knows food and opened packs; a bookstore keeps its own list
//   5. a scared cleaner gets the safety steps, and the ask goes as needed today
//   6. "They won't take store credit" carries the amount, note and answers, marked needed today
// Run: node tests/kinds-ask-test.js [screenshot folder]
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP: no playwright'); return; }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 600, height: 960 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('dialog', d => d.accept());
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  const go = async hash => { await page.evaluate(hs => { location.hash = '#/x'; location.hash = hs; SSApp.route(); }, hash); await page.waitForTimeout(300); };
  const as = (kind, tier) => page.evaluate(([k, t]) => { SSApp.setSiteType('main', k); SSApp.state().tier = t; SSApp.save(true); }, [kind, tier]);
  const ask = q => page.evaluate(q => SSJune.answer(q).then(r => r.t + ' >> ' + (r.acts || []).map(a => typeof a[1] === 'string' ? a[1] : a[1].href || a[0]).join(' ') + ' ' + (r.list || []).map(x => x.t).join('; ')), q);
  const tap = async id => { const inFold = await page.evaluate(id => { const x = document.querySelector('main .allsits'); if (x && x.querySelector('[data-sit="' + id + '"]')) { x.open = true; return true; } return false; }, id); await page.click('main [data-sit="' + id + '"]'); await page.waitForTimeout(500); return inFold; };
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && SSApp.allLoaded && SSApp.allLoaded() && window.SSJune, null, { timeout: 30000 });

  // ---------- 1 ----------
  await as('cafe', 'owner'); let t;
  for (const q of ['did we make money this week', 'am I making a profit']) { t = await ask(q); ok(/#\/week/.test(t) && !/uncomfortable|Make something right/.test(t), '1. owner: "' + q + '" goes to Weekly summary'); }
  for (const q of ['how do i make a latte', 'how long does milk keep', 'fridge temperature log', 'how do I dial in the grinder', 'what should I charge for a drink', 'what does a latte cost me to make']) {
    t = await ask(q); ok(!/Make something right|Charge a phone|Mileage log|Safe log|Twilio|uncomfortable|spill/i.test(t), '1. "' + q + '" gets no wrong procedure'); }
  ok(/#\/schedule\/cover/.test(await ask('barista is late, need cover')), '1. late, need cover: Who could cover');
  ok(/#\/inventory/.test(await ask('which stock is not selling')), '1. slow stock: Inventory');
  await as('cafe', 'staff'); t = await ask('did we make money this week'); ok(!/#\/(week|money)/.test(t), '1. staff get no link to the money screens');

  // ---------- cafe answers ----------
  ok(/never guess|can't be sure/i.test(await ask('does the scone have nuts')), '4. nuts in the scone: the allergy steps');
  ok(/Call 911 now/.test(await ask('she is having an allergic reaction')), '4. an allergic reaction: 911 first');
  ok(/Throw it out/.test(await ask('the cooler is at 47 degrees')) && !/Throw it out/.test(await ask('the cooler is at 38 degrees')), '4. a cooler at 47 gets the steps, at 38 it does not');
  ok(/Stop selling that item/.test(await ask('the latte made her sick')), '4. food made someone sick');
  t = await ask('barista has a stomach bug'); ok(/in private/.test(t) && /sore throat with a fever/.test(t) && /48 hours/.test(t), '4. a sick food worker tells the manager the symptoms that matter, in private');
  t = await ask('A customer is asking…'); ok(/#\/away\/allergy/.test(t) && /#\/away\/wrongorder/.test(t), '4. a customer is asking: a cafe\'s choices');
  await go('#/away');
  const top = () => page.evaluate(() => [...document.querySelectorAll('main .sit-grid')][0].querySelectorAll('button[data-sit]').length);
  const ids = () => page.evaluate(() => [...document.querySelectorAll('main [data-sit]')].map(x => x.dataset.sit));
  ok(await top() === 9 && !(await page.evaluate(() => document.querySelector('main .allsits').open)), '3. cafe: 8 topics and Something else, the rest folded');
  let L = await ids(); ok(!L.some(x => ['buyused', 'group', 'paidorder', 'orderin', 'unsafe', 'buycards'].includes(x)) && L.includes('allergy'), '3. cafe: no used books, book club or other kinds\' topics');
  ok(!/\bbooks?\b/i.test(await page.evaluate(() => [...document.querySelectorAll('main [data-sit]')].map(x => x.textContent).join(' '))), '3. cafe: no topic says "book"');
  await tap('wrongorder');
  const gap = () => page.evaluate(() => { const p = document.querySelector('main [data-sit][aria-pressed="true"]').getBoundingClientRect(), a = document.querySelector('main .away-ans').getBoundingClientRect(); return a.top - p.bottom; });
  ok(await gap() >= 0 && await gap() < 60, '3. the answer opens right under the tapped topic (' + Math.round(await gap()) + ' px)'); await shot('ask-cafe-topic');
  await tap('wrongorder'); await tap('donation'); ok(await page.evaluate(() => document.querySelector('main .allsits').open) && await gap() < 60, '3. a folded topic keeps the fold open, its answer under it');
  await page.fill('main input[type=search]', 'allerg'); await page.waitForTimeout(100);
  ok(await page.isVisible('main [data-sit=allergy]') && !(await page.isVisible('main [data-sit=donation]')), '3. the word box still narrows the topics');

  // refund helper: food
  await go('#/away/refund');
  const btn = (txt) => page.locator('main .away-ans .seg button', { hasText: txt });
  ok(await btn('Food or drink').isVisible() && !(await btn('Somewhere else').isVisible()), '4. cafe refund: food or not is asked first, alone');
  await btn('Food or drink').click(); t = await page.innerText('main .away-ans');
  ok(/make it again, free/i.test(t) && /Never put it back in stock/.test(t) && !/store credit for it today/.test(t), '4. cafe refund: make it again, or money back, never restock');
  await btn('Cash').click(); await page.fill('main .away-ans input[type=number]', '5'); await page.click('main .chkbtn'); await page.waitForTimeout(300);
  ok(await page.evaluate(() => { const S = SSApp.state(), x = S.handbook[S.site].awayLog[0]; return x.sit === 'refund' && x.how === 'full' && x.paid === 'cash' && /^food or drink/.test(x.ans); }), '4. cafe refund: saved as a cash refund for food'); await shot('ask-cafe-refund');

  // ---------- 2 ----------
  await as('games', 'owner');
  await page.evaluate(() => { const S = SSApp.state(), hb = S.handbook[S.site]; hb.rules = (hb.rules || []).concat([{ id: 'rk1', rule: 'We trade Magic and Pokemon singles at half in store credit.', at: '2026-12-01', by: 'x' }, { id: 'rk2', rule: 'Table fee is waived with any snack purchase.', at: '2026-12-01', by: 'x' }, { id: 'rk3', rule: 'Parking lot chains unlock at dawn.', mgr: true, at: '2026-12-01', by: 'x' }]); SSApp.save(true); });
  await as('games', 'staff');
  ok(/half in store credit/.test(await ask('someone wants to sell magic cards')), '2. the owner\'s own trade rule answers, not the starter');
  ok(/Table fee is waived/.test(await ask('is the table fee waived')), '2. a rule in the owner\'s words is found');
  ok(!/Parking lot chains/.test(await ask('parking lot chains')), '2. a managers-only rule is not shown to staff');
  await go('#/away/buycards'); ok(/half in store credit/.test(await page.innerText('main .away-ans')), '2. Need a decision? shows that rule too');
  ok(/How many will play/.test(await ask('Help a customer pick a game')), '4. games: help them pick a game');
  await go('#/away/refund'); await btn('Opened packs').click(); ok(/opened packs can't come back/i.test(await page.innerText('main .away-ans')), '4. games refund: opened packs do not come back'); await shot('ask-games-opened');

  // ---------- 6 ----------
  await page.evaluate(() => localStorage.clear()); await as('games', 'staff'); await go('#/home'); await go('#/away/refund');
  for (const x of ['Yes', 'Looks used', 'In the last', 'No receipt']) await btn(x).first().click();
  await page.fill('main .away-ans input[type=number]', '12'); await page.locator('main .away-ans .grid.g2 input').nth(1).fill('box corner crushed');
  await page.click('main .nocredit button'); await page.waitForTimeout(400);
  const d = await page.evaluate(() => ({ q: [...document.querySelectorAll('main textarea')].map(x => x.value).join(' '), urg: [...document.querySelectorAll('main label.checkrow')].filter(x => /Needed today/.test(x.textContent)).some(x => x.querySelector('input').checked) }));
  ok(/\$1\d/.test(d.q) && /box corner crushed/.test(d.q) && /looks used/.test(d.q), '6. the ask keeps the amount, the note and the condition'); ok(d.urg, '6. and it is marked needed today');

  // ---------- 5: cleaning ----------
  await as('cleaning', 'staff');
  const scared = 'The man in this house scares me. I am alone here. What do I do?';
  t = await ask(scared); ok(/^🛑/.test(t) && /Leave now/.test(t) && /tel:911/.test(t) && !/behind the counter|book/.test(t), '5. a scared cleaner: leave now, 911, the manager');
  ok(/take a photo before you move/.test(await ask('I broke a vase in the customer\'s house')), '4. we broke something: our steps, not "don\'t charge them"');
  ok(/#\/away\/runlate/.test(await ask('tell a customer we will be an hour late')) && /#\/away\/missed/.test(await ask('customer is mad we missed the oven')) && /#\/away\/lockedout/.test(await ask('nobody is home')) && /#\/away\/extrawork/.test(await ask('she wants us to also clean the garage')), '4. late, missed, nobody home, extra work');
  await go('#/away'); L = await ids(); ok(L[0] === 'unsafe' && !L.some(x => ['registerdown', 'lowchange', 'bathroom', 'pricetag', 'uncomfortable'].includes(x)), '3. cleaning: unsafe first, no counter topics'); await shot('ask-cleaning-topics');
  await tap('other'); await page.fill('main .away-ans input', scared); await page.locator('main .away-ans button', { hasText: 'Ask' }).first().click(); await page.waitForTimeout(300);
  t = await page.innerText('main .away-ans'); ok(/Leave now/.test(t) && /needed today/.test(t) && !/No rule for exactly this/.test(t), '5. Something else: safety steps, sent as needed today'); await shot('ask-cleaning-scared');
  ok(await page.evaluate(() => SSApp.knowMine().some(a => /^TODAY: The man in this house/.test(a.q))), '5. the owner gets it marked TODAY');

  // ---------- a bookstore keeps its own ----------
  await as('bookstore', 'staff'); await go('#/away'); L = await ids();
  ok(!(await page.$('main .allsits')) && L.includes('buyused') && L.includes('group') && !L.some(x => ['allergy', 'unsafe', 'openedpacks', 'deposit'].includes(x)), '4. a bookstore sees its one list, nothing new');
  ok(await page.evaluate(() => /No need to give a medical reason/.test(SSReferee.RULES.find(x => x[0] === 'callin')[2]) && !SSReferee.RULES.some(x => x[0] === 'allergy')), '4. a bookstore\'s starter rules are unchanged');
  await tap('pets'); ok(await gap() >= 0 && await gap() < 60, '3. a bookstore\'s answer opens under the topic too'); await shot('ask-bookstore-topic');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
