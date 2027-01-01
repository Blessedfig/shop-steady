// Round k2 (Jan 2027): the second play with a coffee shop, a cleaning company and a game shop.
//   1. Ask knows the plain questions they asked (workers comp, bond, hire, food cost, lunch, keys, milk, grinder, prizes...)
//   2. a manager is never told to tell the manager, nor the owner that the owner decides
//   3. one warm-cooler rule on the checklist and on Need a decision?
//   4. late staff and trouble at a table have their own topics; a cleaning refund asks cleaning questions
//   5. "What you can approve yourself" has this kind's words; Call buttons use only the number already shown
//   6. a how-to the owner published wins on its title; a bookstore keeps its own answers
//   7. theft costs: example numbers say so
// Run: node tests/kinds2-ask-test.js
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP: no playwright'); return; }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 600, height: 960 }, serviceWorkers: 'block' });
  await c.route('https://shop.test/**', rt => { let q = decodeURIComponent(new URL(rt.request().url()).pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('dialog', d => d.accept());
  const go = async hash => { await page.evaluate(hs => { location.hash = '#/x'; location.hash = hs; SSApp.route(); }, hash); await page.waitForTimeout(350); };
  const as = (kind, tier) => page.evaluate(([k, t]) => { SSApp.setSiteType('main', k); SSApp.state().tier = t; SSApp.save(true); }, [kind, tier]);
  const ask = q => page.evaluate(q => SSJune.answer(q).then(r => r.t + ' >> ' + (r.acts || []).map(a => a[0] + ' ' + (typeof a[1] === 'string' ? a[1] : a[1].href || '')).join(' ') + ' ' + (r.list || []).map(x => x.t).join('; ')), q);
  const main = () => page.evaluate(() => document.querySelector('main').innerText);
  const has = async (who, q, re, not) => { const t = await ask(q), g = re.test(t) && !(not && not.test(t)); ok(g, '1. ' + who + ': "' + q + '"' + (g ? '' : ' got: ' + t.slice(0, 220))); };
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && SSApp.allLoaded && SSApp.allLoaded() && window.SSJune, null, { timeout: 30000 });

  // ---------- cafe ----------
  await as('cafe', 'owner');
  await has('cafe owner', 'where does my money go, food cost', /#\/money/, /911/);
  await has('cafe', 'how long can milk sit out', /2 hours/);
  await has('cafe', 'the milk expired yesterday', /Don't serve it/);
  await has('cafe', 'the grinder is jammed', /unplug it first/);
  await has('cafe', 'how do I backflush the espresso machine', /blind basket/);
  await has('cafe', 'how do I mix sanitizer', /strip/);
  await has('cafe', 'log waste', /what, how much, and why/);
  await has('cafe', 'we throw out too much milk', /cover days/);
  await has('cafe', 'how do I make a latte', /recipe card/);
  await has('cafe', 'what do I do first this morning', /Clock in[^]*checklist/);
  await has('cafe', 'running late', /#\/schedule\/cover/);
  ok(!/Tell the manager|They decide/.test(await ask('the latte made her sick')) && /health department/.test(await ask('the latte made her sick')), '2. owner, food made someone sick: calls the health department, is not told to tell the owner');
  await as('cafe', 'manager');
  await go('#/away/foodsick'); ok(/Running the place today/.test(await main()) && !!(await page.$('main .bosspart a[href="#/incidents"]')), '2. manager: the food-sick answer leads to Incidents');
  await go('#/away/coolwarm'); let t = await main(); const warm = await page.evaluate(() => SSApp.warmSteps());
  ok(warm.length === 5 && warm.every(x => t.includes(x)) && warm.some(x => /Throw it out/.test(x)) && !/Tell the manager/.test(warm.join(' ')), '3. the checklist and Need a decision? say the same about a warm cooler');
  await go('#/away'); t = await main(); ok(/A barista/.test(t) && !/A clerk|books? bought|Used-book/.test(t), '5. cafe manager: limits say barista, no used-book rows');
  ok(!(await page.evaluate(() => [...document.querySelectorAll('main [data-sit]')].map(x => x.textContent).join(' '))).match(/receipt paper/), '5. cafe: supplies are cups and milk');
  await page.evaluate(() => { const K = SSApp.knowCorpus; SSApp._k = K; SSApp.knowCorpus = () => [{ t: 'Take the fridge temperatures', body: 'Probe in the top shelf.', href: '#/know/x' }]; });
  ok(/Probe in the top shelf/.test(await ask('how do we take the fridge temperatures')), '6. the owner\'s own how-to answers its title');
  ok(/Throw it out/.test(await ask('fridge temperature is 47')), '6. a warm fridge still gets the safety steps');
  ok(!/Probe/.test(await ask('how do I log wasted milk')), '6. and it does not answer something else');
  await page.evaluate(() => { SSApp.knowCorpus = SSApp._k; });

  // ---------- cleaning ----------
  await as('cleaning', 'owner');
  await has('cleaning owner', 'workers comp', /hurt at work/, /coworker was rude/);
  await has('cleaning owner', 'do I need a surety bond', /janitorial bond pays a client back/i);
  await has('cleaning owner', 'a customer wants to know if I am bonded', /certificate/);
  await has('cleaning owner', 'what do I need before I hire a fourth cleaner', /#\/hire/);
  await has('cleaning owner', 'where do I put the customers key when I\'m done', /never a name or an address/i);
  ok(!/Call the manager|owner will call/.test(await ask('I broke a vase')), '2. cleaning owner broke something: not told to call the owner');
  await go('#/away/brokehome'); ok(/You're the owner/.test(await main()) && /receipt/.test(await main()), '2. and the page has the owner\'s own next steps');
  await as('cleaning', 'staff');
  await page.evaluate(() => { const S = SSApp.state(); S.shifts.openNote = S.shifts.openNote || {}; S.shifts.openNote[S.site] = { text: 'Max 715-555-0101' }; SSApp.save(true); });
  await go('#/away/unsafe'); ok(await page.evaluate(() => !!document.querySelector('main a[href="tel:911"]') && [...document.querySelectorAll('main .callboss a')].some(a => a.textContent === 'Call Max' && /7155550101/.test(a.href))), '5. unsafe: Call 911 and Call Max');
  await page.evaluate(() => { const S = SSApp.state(); delete S.shifts.openNote[S.site]; SSApp.save(true); });
  await go('#/away/unsafe'); ok((await page.$$('main .callboss a')).length === 1, '5. no number written: only 911');
  await go('#/away/rudeme'); ok(/your car/.test(await main()) && !/to the back/.test(await main()), '4. a rough moment in a home: outside, not the back');
  await has('cleaner', 'customer ask me clean garage', /Happy to help/);
  await has('cleaner', 'when do I take lunch', /Start meal break/);
  await has('cleaner', 'what order do I clean a house', /Floors last/);
  await has('cleaner', 'are you insured', /Don't guess/);
  await go('#/away/refund'); t = await main(); ok(/go back and fix it/.test(t) && !/Amazon|Like new|receipt under|gift card/i.test(t), '4. a cleaning refund asks cleaning questions');
  await page.click('main .seg button:has-text("No, they want money back")'); await page.click('main .seg button:has-text("Check or bank transfer")');
  await page.fill('main .away-ans input[type=number], main .away input[type=number]', '20'); await page.click('main button:has-text("Check my limit")'); await page.waitForTimeout(300);
  ok(/pay them back by check or bank transfer/.test(await main()), '4. and Check says how to pay it back');
  await go('#/away/missed'); ok(!!(await page.$('main .away a[href="#/away/refund"]')), '4. "A customer wants a refund" is a link');

  // ---------- games ----------
  await as('games', 'owner');
  await has('games owner', 'too much money stuck in sealed card boxes', /#\/inventory/);
  await has('games owner', 'how much should I spend on stock', /Buying budget/);
  await has('games owner', 'how do I run a card tournament', /#\/events/);
  await has('games owner', 'can I hand out store credit as tournament prizes', /Event prize/, /Returns and refunds/);
  t = await ask('someone wants to sell me their Magic cards'); ok(!/The owner decides/.test(t) && /license/.test(t), '2. games owner: buying cards is their call');
  await as('games', 'staff');
  await has('games staff', 'when is magic night', /planned|Event/i, /Wizards Play/);
  await has('games staff', 'what is a booster pack', /random cards/);
  await has('games staff', 'can they play here, is there a table fee', /owner sets this/i);
  await has('games staff', 'someone at the table is being gross to another player', /keep it friendly|uncomfortable|911/);
  await page.evaluate(() => { const S = SSApp.state(); S.inv = S.inv || {}; S.inv[S.site] = [{ id: 'g1', t: 'Two Towers Duel', have: 3, price: 24, cat: 'Board games' }, { id: 'g2', t: 'Big Box War', have: 2, price: 90, cat: 'Board games' }, { id: 'g3', t: 'Card pack', have: 9, price: 5, cat: 'Sealed cards' }]; });
  t = await ask('which 2 player games do we have in stock under $30'); ok(/Two Towers Duel/.test(t) && !/Big Box War|Card pack/.test(t) && /How old are they/.test(t) && !/How many will play/.test(t), '1. a 2 player game under $30: the questions and what is in stock');
  ok(/Check the \$100 first/.test(await ask('customer pays with a $100 bill for a $5 pack')), '1. a $100 bill: check it before the change');
  await as('games', 'manager'); await go('#/away'); ok(!/Used-book|books bought/.test(await main()), '5. games manager: no used-book rules');

  // ---------- 7 ----------
  await as('games', 'owner'); await page.evaluate(() => { const g = SSApp.compare.gather; SSApp._g = g; SSApp.compare.gather = async () => null; });
  await go('#/security'); t = await page.evaluate(() => document.querySelector('main').textContent); ok(/Example numbers/.test(t) && /Singles are small/.test(t), '7. example numbers say so, and card shops have their own advice');

  // ---------- bookstore ----------
  await as('bookstore', 'manager'); await go('#/away'); t = await main();
  const L = await page.evaluate(() => [...document.querySelectorAll('main [data-sit]')].map(x => x.dataset.sit));
  ok(/A clerk/.test(t) && !L.some(x => ['latestaff', 'tabletrouble', 'openplay'].includes(x)) && /receipt paper/.test(t), '6. a bookstore keeps its own list and words');
  ok(!/Check the \$100/.test(await ask('customer pays with a $100 bill for a $5 book')), '6. and its change answer');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 2).join(' | ') : ''));
  await b.close(); process.exit(fails ? 1 : 0);
})();
