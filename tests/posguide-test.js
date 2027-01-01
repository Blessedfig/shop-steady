// Run: node tests/posguide-test.js [screenshot folder]
// "Guide me in Shopify POS" (app/posguide-data.js + app/posguide.js):
//   A. rules without a browser: steps for POS Pro or not, the Done-right checks, the where-people-get-stuck counts
//   B. in the demo app (needs Playwright): staff open a guide from Front desk, step through, jump with "Where are you?",
//      tap "I'm stuck" and hand the step to Ask, finish, run Done right? on the demo order; a manager sees the counts
//      with no names; the owner's settings change the exchange steps; no page errors
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
const P = require(path.join(ROOT, 'app', 'posguide-data.js'));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

// A. rules
const ex = P.guideById('exchange');
ok(P.stepsFor(ex, false).some(s => s.id === 'lite') && !P.stepsFor(ex, false).some(s => s.id === 'pro'), 'exchange without POS Pro: return, then a new sale');
ok(P.stepsFor(ex, true).some(s => s.id === 'pro') && !P.stepsFor(ex, true).some(s => s.id === 'lite'), 'exchange with POS Pro: one step');
ok(P.GUIDES.every(g => (g.tile ? g.src === '' || /^https:\/\//.test(g.src) : g.src.startsWith('https://help.shopify.com/')) && g.checked && g.steps.every(s => s.see && s.do)), 'every guide links Shopify\'s page (none for our own tiles), has a checked date, every step says what you see and what to do');
ok(/no "select all"/i.test(P.guideById('return').steps.find(s => s.id === 'qty').do), 'return guide says there is no select all');

const day = 86400000, now = Date.parse('2026-12-19T15:00:00Z');
const base = {name:'#1042', createdAt:new Date(now - 6 * day).toISOString(), transactions:[{kind:'SALE', status:'SUCCESS', gateway:'shopify_payments', amount:21.38}]};
const good = Object.assign({}, base, {refunds:[{createdAt:new Date(now).toISOString(), transactions:[{kind:'REFUND', status:'SUCCESS', gateway:'shopify_payments', amount:10.69}],
  lines:[{qty:1, restock:'RETURN', title:'Spy x Family, Vol. 1', amount:9.99}]}], returns:[{lines:[{qty:1, reason:'UNWANTED'}]}]});
let r = P.checkReturn(good, {days:30});
ok(P.verdict(r) === 'good' && r.some(x => x.k === 'way' && x.ok) && r.some(x => x.k === 'restock' && x.ok) && r.some(x => x.k === 'reason' && x.ok), 'a clean card-to-card return with restock and reason is "Done right"');
ok(P.verdict(P.checkReturn(Object.assign({}, base, {refunds:[]}))) === 'fix' && /no refund/i.test(P.checkReturn(Object.assign({}, base, {refunds:[]}))[0].t), 'no refund yet: fix it, with how');
ok(P.checkReturn(null)[0].k === 'found', 'order not found');
const cash = JSON.parse(JSON.stringify(good)); cash.refunds[0].transactions[0].gateway = 'Cash';
r = P.checkReturn(cash); ok(P.verdict(r) === 'fix' && r.some(x => x.k === 'way' && x.ok === false && /scam/.test(x.fix)), 'card sale refunded in cash: tell the owner');
const credit = JSON.parse(JSON.stringify(good)); credit.refunds[0].transactions[0].gateway = 'store-credit';
ok(P.checkReturn(credit).find(x => x.k === 'way').ok !== false, 'store credit back is fine');
const noRe = JSON.parse(JSON.stringify(good)); noRe.refunds[0].lines[0].restock = 'NO_RESTOCK'; noRe.returns[0].lines[0].reason = 'UNKNOWN';
r = P.checkReturn(noRe); ok(P.verdict(r) === 'look' && r.find(x => x.k === 'restock').ok === null && /Require return reasons/.test(r.find(x => x.k === 'reason').fix), 'not restocked and no reason: things to look at, with where to fix');
const old = JSON.parse(JSON.stringify(good)); old.createdAt = new Date(now - 45 * day).toISOString();
ok(/45 days/.test(P.checkReturn(old, {days:30}).find(x => x.k === 'age').t) && !P.checkReturn(old, {days:0}).some(x => x.k === 'age'), 'past the return window is pointed out; 0 days = no limit');
const over = JSON.parse(JSON.stringify(good)); over.refunds.push(JSON.parse(JSON.stringify(over.refunds[0]))); over.refunds[1].transactions[0].amount = 15;
ok(P.checkReturn(over).some(x => x.k === 'over' && x.ok === false), 'refunded more than was paid: fix');
const nolink = JSON.parse(JSON.stringify(good)); nolink.returns = null;
ok(/connected again/.test(P.checkReturn(nolink).find(x => x.k === 'reason').t), 'no return-reason permission yet: says to connect again');
const zero = JSON.parse(JSON.stringify(good)); zero.refunds[0].transactions = [];
ok(P.checkReturn(zero).some(x => x.k === 'money' && x.ok === false), 'items back but no money back: fix');

const ev = [
  {g:'return', k:'start', d:'a', at:'2026-12-18T10:00:00Z', r:'staff'}, {g:'return', k:'step', s:'order', d:'a', at:'2026-12-18T10:00:01Z'}, {g:'return', k:'step', s:'qty', d:'a', at:'2026-12-18T10:01:00Z'},
  {g:'return', k:'stuck', s:'qty', d:'a', at:'2026-12-18T10:02:00Z'}, {g:'return', k:'done', d:'a', at:'2026-12-18T10:05:00Z'}, {g:'return', k:'check', s:'look', d:'a', at:'2026-12-18T10:06:00Z'},
  {g:'return', k:'start', d:'b', at:'2026-12-18T11:00:00Z', r:'staff'}, {g:'return', k:'step', s:'refund', d:'b', at:'2026-12-18T11:01:00Z'},
  {g:'return', k:'start', d:'c', at:'2026-12-18T12:00:00Z', r:'lead'}, {g:'return', k:'step', s:'refund', d:'c', at:'2026-12-18T12:01:00Z'}, {g:'return', k:'ask', s:'refund', d:'c', at:'2026-12-18T12:02:00Z'},
  {g:'giftcard', k:'start', d:'old', at:'2026-10-01T10:00:00Z'}];
const st = P.stats(ev, Date.parse('2026-11-19T00:00:00Z'));
ok(st.return.starts === 3 && st.return.done === 1 && st.return.rate === 33 && st.return.asks === 1 && st.return.checks.look === 1, 'counts: 3 started, 1 finished (33%), 1 asked, 1 check to look at');
ok(st.return.hardest[0].s === 'refund' && st.return.hardest[0].n === 2 && st.return.hardest[1].s === 'qty', 'hardest step: refund (2 quit there), then qty (1 stuck)');
ok(!st.giftcard, 'older than the window is left out');
ok(!JSON.stringify(ev).match(/"who"|"name"/), 'events carry a level, never a name');

// voice commands + pictures (Christian, Dec 20 2026)
const want = {'order book for guest':'order', 'gift card':'giftcard', 'checkout':'checkout', 'look up':'lookup', 'how much is this one':'lookup',
  'she wants to return this':'return', 'swap it for a different copy':'exchange', 'the card reader won\'t connect':'open', 'did my special order come in':'specials',
  'ring it up, she\'s paying cash':'checkout', 'take something off the sale':'remove', 'apply a coupon':'discount', 'sell a gift card for cash':'giftcard'};
// Dec 20 playtest: everyday phrasing, split verbs, repeats from dictation
Object.entries({'I need help checking this guy out':'checkout', 'I need help checking this guy out. I need help checking this guy out':'checkout',
  'ring her up':'checkout', 'can you look this up for me':'lookup', 'give him his money back':'return', 'customer wants a book we dont have':'order',
  'scanned the wrong thing':'remove'}).forEach(([t, id]) => { const m = P.matchCommand(t); ok(m && m.id === id, 'everyday: "' + t + '" -> ' + id + (m ? ' (got ' + m.id + ')' : ' (no match)')); });
ok(P.guessCommands('xyzzy').length === 0 && P.matchCommand('help') === null, 'filler alone matches nothing, no wild guesses');
Object.entries(want).forEach(([t, id]) => { const m = P.matchCommand(t); ok(m && m.id === id, 'voice: "' + t + '" -> ' + id + (m ? ' (got ' + m.id + ')' : ' (no match)')); });
ok(P.matchCommand('order book for guest').tile === 'Customer order' && P.matchCommand('look up').tile === 'Stock check' && P.matchCommand('xyzzy') === null, 'commands that use our own tiles name the tile; nonsense matches nothing');
ok(P.matchMove('what next') === 'next' && P.matchMove('I\'m stuck') === 'stuck' && P.matchMove('go back') === 'back' && P.matchMove('say that again') === 'again' && P.matchMove('stop') === 'stop', 'hands-free: next, stuck, back, again, stop');
const noArt = []; P.GUIDES.forEach(g => g.steps.forEach(st => { const a = P.artFor(g, st); if (!a || !fs.existsSync(path.join(ROOT, 'app', a))) noArt.push(g.id + '.' + st.id); }));
ok(!noArt.length, 'every step has a picture with the button circled' + (noArt.length ? ': missing ' + noArt.join(', ') : ''));
ok(/^Step 1 of 7\. Tap Orders/.test(P.sayStep(P.guideById('return'), P.guideById('return').steps[0], 0, 7)), 'read-aloud words: step number, then what to tap');

// B. in the browser
(async () => {
  let pw; try { pw = require('playwright'); } catch (e) { console.log('SKIP browser part (no Playwright)'); return done(); }
  const b = await pw.chromium.launch();
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.wasm': 'application/wasm' };
  for (const [vp, tag] of [[{ width: 390, height: 844 }, 'phone'], [{ width: 1280, height: 900 }, 'desktop']]) {
    const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 1, serviceWorkers: 'block' });
    await ctx.route('https://shop.test/**', r => {
      const u = new URL(r.request().url()); let p = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
      if (p.endsWith('/')) p += 'index.html';
      const f = path.join(ROOT, p);
      if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
      r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
    });
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
    await page.goto('https://shop.test/shop-steady/app/?demo#/home');
    await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
    const go = async (tier, hash) => { await page.evaluate(o => { const A = SSApp; A.state().tier = o.tier; A.save(true); A.fillSwitchers && A.fillSwitchers(); if (location.hash === o.hash) A.route(); else location.hash = o.hash; }, { tier, hash }); await page.waitForTimeout(250); };
    const txt = () => page.locator('main').innerText();
    await go('staff', '#/home');
    ok(await page.locator('a[href="#/posguide"], button', { hasText: 'Guide me in Shopify POS' }).count() > 0, tag + ': front desk home has "Guide me in Shopify POS"');
    await go('staff', '#/posguide');
    { const t = await txt(); ok(/Return or refund a sale/.test(t) && /Sell a gift card/.test(t) && /Done right\?/.test(t) && !/\bundefined\b|\bnull\b/.test(t) && !/Where people get stuck/.test(t), tag + ': staff see the guides and the check, not the manager link'); }
    if (OUT && tag === 'phone') await page.screenshot({ path: path.join(OUT, 'posguide-1-list-phone.png'), fullPage: true });
    await page.locator('a[href="#/posguide/return"]').click(); await page.waitForTimeout(250);
    ok(/Step 1 of 7/.test(await txt()) && /Our rule:/.test(await txt()) && /Tap Orders/.test(await txt()), tag + ': return guide starts at step 1 with the store rule');
    await page.getByRole('button', { name: /Done, next/ }).click(); await page.waitForTimeout(150);
    ok(/Step 2 of 7/.test(await txt()) && /Return or exchange/.test(await txt()), tag + ': Next goes to step 2');
    // jump: "where are you?"
    await page.locator('main summary', { hasText: 'Where are you?' }).click();
    await page.getByRole('button', { name: /"Restock at this location" switch/ }).click(); await page.waitForTimeout(150);
    ok(/Step 5 of 7/.test(await txt()), tag + ': "Where are you?" jumps to the step on screen');
    await page.getByRole('button', { name: /I'm stuck/ }).click(); await page.waitForTimeout(100);
    ok(/Try this:/.test(await txt()) && /back for the owner/.test(await txt()), tag + ': I\'m stuck shows what to try');
    if (OUT && tag === 'phone') await page.screenshot({ path: path.join(OUT, 'posguide-2-step-stuck-phone.png'), fullPage: true });
    await page.getByRole('button', { name: /Ask about this step/ }).click(); await page.waitForTimeout(300);
    ok(/#\/ask/.test(page.url()) && /Restock at this location/.test(await page.getByLabel('Your question').inputValue()), tag + ': Ask opens with the step already typed');
    await go('staff', '#/posguide/return');
    ok(/Step 5 of 7/.test(await txt()), tag + ': coming back keeps the step');
    await page.getByRole('button', { name: /Done, next/ }).click(); await page.waitForTimeout(100);
    await page.getByRole('button', { name: /Done, next/ }).click(); await page.waitForTimeout(100);
    await page.getByRole('button', { name: /Finished/ }).click(); await page.waitForTimeout(200);
    ok(/✓ Return or refund a sale/.test(await txt()), tag + ': finish screen');
    await page.getByLabel('Order number').fill('1042'); await page.getByRole('button', { name: 'Check it' }).click();
    await page.waitForSelector('text=Something to fix', { timeout: 3000 }).catch(() => {});
    { const t = await txt(); ok(/Refund recorded on #1042/.test(t) && /Not put back in stock/.test(t) && /Require return reasons/.test(t), tag + ': Done right? reads the demo order: refund, not restocked, no reason'); }
    if (OUT && tag === 'phone') await page.screenshot({ path: path.join(OUT, 'posguide-3-check-phone.png'), fullPage: true });
    // manager: where people get stuck
    await go('manager', '#/stuckmap');
    { const t = await txt(); ok(/Return or refund a sale/.test(t) && /1 started · 1 finished \(100%\)/.test(t) && /1 asked for help/.test(t) && /Activity log/.test(t), tag + ': manager sees counts, asks and Shopify\'s activity log tip');
      ok(await page.evaluate(() => SSApp.state().posguide.ev.every(e => !('who' in e) && ['staff','lead','manager','owner',''].includes(e.r))), tag + ': stored events have a level, no names'); }
    if (OUT && tag === 'desktop') await page.screenshot({ path: path.join(OUT, 'posguide-4-stuckmap.png'), fullPage: true });
    // owner settings: POS Pro changes the exchange steps
    await go('owner', '#/posguide/settings');
    await page.getByLabel(/This store has Shopify POS Pro/).check();
    await go('staff', '#/posguide/exchange');
    ok(/With POS Pro/.test(await page.locator('main details', { hasText: 'Where are you?' }).innerText().catch(() => '')) || /Step 1 of 4/.test(await txt()), tag + ': with POS Pro the exchange has the one-step path');
    ok(!errs.length, tag + ': no page errors ' + errs.join(' | '));
    await ctx.close();
  }
  await b.close(); done();
})();
function done(){ console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0); }
