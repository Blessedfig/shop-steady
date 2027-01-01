// Round k3 (Jan 2027): the third play with a coffee shop, a cleaning company and a game shop.
//   1. safety first, in the words people used, for every kind (a bookstore too): bites, eyes, bleach, burns, falls, a child alone
//   2. accused, cancelled, won't pay, cheating, the owner not answering: a real answer
//   3. the owner's own figures match the screens; staff never see them
//   4. drinks, waste, date labels, license, tax, drive time, clocking in; plurals; what the stock list can't say
//   5. nothing found: "Is someone in danger or hurt?"
//   6. Need a decision?: over the limit goes in one tap, a note shows at once, one sentence once
//   7. a bookstore keeps its own answers
// Run: node tests/kinds3-ask-test.js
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
  const has = async (n, who, q, re, not) => { const t = await ask(q), g = re.test(t) && !(not && not.test(t)); ok(g, n + '. ' + who + ': "' + q + '"' + (g ? '' : ' got: ' + t.slice(0, 220))); };
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && SSApp.allLoaded && SSApp.allLoaded() && window.SSJune, null, { timeout: 30000 });

  // ---------- 1. safety, every kind ----------
  for (const kind of ['bookstore', 'cafe', 'cleaning', 'games']) {
    await as(kind, 'staff');
    await has(1, kind, 'dog bit me', /soap and warm running water[^]*doctor within 24 hours[^]*tel:911/);
    await has(1, kind, 'cleaner splashed in my eye', /15 to 20 minutes[^]*1-800-222-1222[^]*tel:18002221222/);
    await has(1, kind, 'can I mix bleach and vinegar?', /No\. Never mix bleach/);
    await has(1, kind, 'someone burned their hand', /cool running water for 5 to 20 minutes[^]*No ice/);
    await has(1, kind, 'he will not let me leave', /911/, /Not sure/);
    await has(1, kind, 'customer touch me', /tel:911/);
    await has(1, kind, 'someone fell on the stairs', /Call 911 if[^]*don't move them/);
    await has(1, kind, 'kid left alone at the store, parents not back', /Don't lock up and leave/);
  }
  await as('cleaning', 'staff');
  await has(1, 'cleaner', 'the man follow me from room to room', /Leave now/);
  await has(1, 'cleaner', 'the dog here is not friendly', /Go outside and close the door/);
  await has(1, 'cleaner', 'I feel dizzy from the smell', /fresh air now[^]*Poison Control/);
  await has(1, 'cleaner', 'blood on the floor', /Don't touch it/);
  await has(1, 'cleaner', 'will I get workers comp if I fall', /Hurt at work/);
  await as('cafe', 'staff');
  await has(1, 'cafe', 'customer says the coffee tastes burnt', /make you a new one/, /running water/);
  await has(1, 'cafe', 'I cut my finger', /Press a clean cloth/);
  await as('cleaning', 'owner');
  await has(1, 'owner', 'my cleaner fell down the stairs', /tel:911[^]*#\/incidents/, /Tell the (owner|manager)/);

  // ---------- 2. hard moments ----------
  await has(2, 'cleaning owner', 'customer says we stole a ring', /Ask each person who was there/, /tell the owner|calls? the owner/i);
  await has(2, 'cleaning owner', "customer won't pay", /kind reminder[^]*#\/owed/);
  await has(2, 'cleaning owner', 'who owes me money', /Owed to us/);
  await has(2, 'cleaning owner', 'client cancelled their cleaning', /another day this week[^]*off the schedule/, /Call or text the manager/);
  await has(2, 'cleaning owner', 'can I afford another cleaner', /#\/hire[^]*#\/cashflow/);
  await as('cleaning', 'staff');
  await has(2, 'cleaner', 'customer says we stole a ring', /Nobody may search you/);
  await has(2, 'cleaner', 'who owes me money', /for the manager or the owner/, /\$\d/);
  await has(2, 'cleaner', 'customer paid by check', /Hand it to the owner the same day/, /hold the items/);
  await as('games', 'staff');
  await has(2, 'games', 'player caught cheating in the tournament', /Don't call anyone a cheater/);
  await has(2, 'games', 'two players are fighting over a rule at the table', /printed rules out loud/);
  await has(2, 'games', "owner won't pick up the phone", /#\/away[^]*#\/needowner/);
  await as('games', 'owner');
  let t = await ask('someone stole a booster box'); ok(/your call whether to report/.test(t) && !/tell the owner/.test(t), '2. a theft, told to the owner in the owner\'s words');
  await has(2, 'games owner', 'cards keep getting stolen', /locked case/);

  // ---------- 3. figures ----------
  await as('cafe', 'owner');
  t = await ask('did I make money this week'); const wk = await page.evaluate(() => SSApp.weekPlain());
  ok(wk && t.includes(wk.trim()), '3. owner: this week is the sentence on Weekly summary: ' + wk);
  const mo = await page.evaluate(async () => { const d = SSApp.addDays(SSApp.isoDay(new Date()).slice(0, 8) + '01', -1).slice(0, 7), m = await SSApp.daySales.month(d); return SSApp.money(m.sales); });
  await has(3, 'cafe owner', 'how much did I make last month', new RegExp(mo.replace(/[$.]/g, '\\$&')), /Owner pay/);
  await as('cafe', 'staff'); await has(3, 'cafe staff', 'did I make money this week', /./, /\$\d/);
  await has(3, 'cafe staff', 'how much did we make last month', /./, /\$\d/);

  // ---------- 4. everyday questions ----------
  await has(4, 'cafe', 'how do i make an iced coffee', /with ice/);
  await has(4, 'cafe', 'how do i make a cappuccino', /one part foam/);
  await has(4, 'cafe', 'how do i make hot chocolate', /milk allergy/);
  await has(4, 'cafe', 'how do i steam milk', /140 to 155/);
  await has(4, 'cafe', 'what milk for a flat white', /Whole milk/);
  await has(4, 'cafe', 'how do i make a latte', /no recipe card/);
  await page.evaluate(() => { SSApp._k = SSApp.knowCorpus; SSApp.knowCorpus = () => [{ t: 'Our latte', body: 'Two shots, 12 oz cup.', href: '#/know/x' }]; });
  await has(4, 'cafe', 'how do i make a latte', /Two shots, 12 oz cup[^]*#\/know\/x/); await page.evaluate(() => { SSApp.knowCorpus = SSApp._k; });
  await has(4, 'cafe', 'espresso machine is down', /under pressure/);
  await has(4, 'cafe', 'drink spilled on the floor', /make a new one free/, /books|shelf|pages/);
  await has(4, 'cafe', 'log waste', /#\/checklists\/waste/);
  await as('cafe', 'owner');
  await has(4, 'cafe owner', 'do I need a food license', /health department/);
  await has(4, 'cafe owner', 'what should I write on date labels', /7 days at most/);
  await has(4, 'cafe owner', 'how much milk should I order', /gallons a day/);
  await has(4, 'cafe owner', 'short staffed sunday', /#\/schedule\/cover/);
  await has(4, 'cafe owner', 'health inspector is coming', /#\/checklists\/waste[^]*#\/upkeep/);
  await has(4, 'cafe owner', 'workers comp ohio', /Ohio BWC/); await has(4, 'cafe owner', 'workers comp', /3 or more people[^]*on Team now/);
  await as('cleaning', 'owner');
  await has(4, 'cleaning owner', 'do I charge sales tax on cleaning', /won't guess/);
  await page.evaluate(() => { SSApp._s = SSApp.serviceTaxNote; SSApp.serviceTaxNote = () => SSApp._s('TX'); });
  await has(4, 'cleaning owner in Texas', 'do I charge sales tax on cleaning', /Texas taxes house cleaning[^]*comptroller/); await page.evaluate(() => { SSApp.serviceTaxNote = SSApp._s; });
  await has(4, 'cleaning owner', 'do I pay them for driving between houses', /is work time[^]*dol\.gov/);
  await has(4, 'cleaning owner', "how do my cleaners clock in from a customer's house", /own phone[^]*#\/team/);
  await has(4, 'cleaning owner', 'who works Friday', /#\/schedule/);
  await has(4, 'cleaning owner', 'Ruth Ann phone number', /#\/whois/);
  await as('cleaning', 'staff'); await has(4, 'cleaner', 'Ruth Ann phone number', /kept private/, /#\/whois/);
  await has(4, 'cleaner', 'I have no more glass cleaner', /#\/away\/supplies/); await has(4, 'cleaner', 'clean the garage?', /Happy to help/);
  await as('games', 'staff');
  await page.evaluate(() => { const S = SSApp.state(); S.inv = S.inv || {}; S.inv[S.site] = (S.inv[S.site] || []).concat([{ t: 'Starfall booster pack', have: 24, price: 5 }, { t: 'Tiny Duel board game', have: 2, price: 22 }]); });
  await has(4, 'games', 'do you have booster packs', /Starfall booster pack: 24 in stock/);
  await has(4, 'games', 'booster packs', /small sealed pack[^]*Starfall/);
  await has(4, 'games', 'what does demo copy mean', /not for sale/); await has(4, 'games', 'what is Magic', /trading card game/);
  await has(4, 'games', '2 player game under $30', /doesn't say how many can play[^]*Tiny Duel/, /How many will play/);
  await has(4, 'games', "we don't have enough change for a 100", /coin rolls/);
  await has(4, 'games', 'what do I do with the play tables at closing', /chairs in/);
  await has(4, 'games', 'what is store credit', /spend here later/);
  await as('games', 'owner');
  await has(4, 'games owner', 'what does it cost to open a game shop', /won't guess/); await has(4, 'games owner', 'what should I stock first', /board games/);
  await has(4, 'games owner', 'which stock is not moving', /#\/inventory/); await has(4, 'games owner', 'when should I hire', /every week/);

  // ---------- 5. nothing found ----------
  await has(5, 'games owner', 'blorp zanzibar', /danger or hurt\?/);
  await as('bookstore', 'staff'); await has(5, 'bookstore', 'blorp zanzibar', /danger or hurt\?/);

  // ---------- 6. Need a decision? ----------
  await as('cafe', 'staff'); await go('#/checklists/waste'); await page.waitForTimeout(300);
  ok(await page.evaluate(() => { const d = document.querySelector('main details.cl-waste'); return !!d && d.open; }), '4. the waste link opens Log waste on the closing list');
  await as('cleaning', 'staff'); await go('#/away/refund');
  await page.click('main .seg button:has-text("No, they want money back")'); await page.click('main .seg button:has-text("Check or bank transfer")');
  t = await main(); ok((t.match(/which job and what was missed/g) || []).length <= 1 && (t.match(/Type how much/g) || []).length <= 1, '6. the refund page says it once');
  await page.fill('main .away-ans input[type=number], main .away input[type=number]', '900'); await page.waitForTimeout(100);
  await page.click('main button.chkbtn:has-text("Send to the owner")'); await page.waitForTimeout(400);
  const sent = await page.evaluate(() => { const S = SSApp.state(), L = S.handbook[S.site].awayLog.filter(x => x.sit === 'refund' && x.amt === 900); return [L.length, !!(L[0] && L[0].sent), L[0] && L[0].ok]; });
  ok(sent[0] === 1 && sent[1] && sent[2] === false && /Sent to the owner at/.test(await main()), '6. over the limit: one tap sends it, once: ' + sent);
  await as('games', 'staff'); await go('#/away/cheating');
  await page.fill('main .away-ans input[placeholder^="Write down what happened"]', 'Table 2, argued about a card'); await page.click('main .away-ans button:has-text("Save note")'); await page.waitForTimeout(200);
  ok(/Table 2, argued about a card/.test(await page.evaluate(() => (document.querySelector('main .minetoday') || {}).innerText || '')), '6. a saved note shows at once under what you decided today');
  ok(/Written down/.test(await main()), '6. and the line under the box stays');
  await go('#/away'); const f = await page.$('main input[type=search]'); await f.fill('dog bit me'); await page.waitForTimeout(100);
  ok(await page.evaluate(() => { const u = document.querySelector('main .urgent'); return !u.hidden && /soap/.test(u.innerText) && !!u.querySelector('a[href="tel:911"]'); }), '6. the find box leads with the safety steps');
  ok(await page.evaluate(() => { SSApp.setSiteType('main', 'cleaning'); return !SSApp.SIT_FITS('weather') && SSApp.SIT_FITS('cancelvisit'); }), '6. cleaning: a cancelled visit, not an event in bad weather');

  // ---------- 7. a bookstore keeps its own ----------
  await as('bookstore', 'owner');
  await has(7, 'bookstore owner', 'did I make money this week', /I won't guess a number here/);
  await has(7, 'bookstore owner', 'how much did I make last month', /Owner pay/);
  await as('bookstore', 'staff');
  await has(7, 'bookstore', 'what is store credit', /refund/i); await has(7, 'bookstore', 'do we have a book about the man who fell to earth', /stock list/);
  ok(await page.evaluate(() => !SSApp.SIT_FITS('cancelvisit') && !SSApp.SIT_FITS('cheating') && SSApp.SIT_FITS('weather')), '7. no new topics on its Need a decision?');
  ok(!errs.length, 'no page errors ' + errs.slice(0, 3).join(' | '));
  await b.close(); console.log(fails ? fails + ' failed' : 'All good'); process.exit(fails ? 1 : 0);
})();
