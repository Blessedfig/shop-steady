// Wave 9 (Dec 24 playtest zv326): returns and the book lookup.
//   1. After the return questions on Need a decision?, one plain result line from the store rule and the answers
//      ("Full refund to their card: $18.99", "Store credit: ...", or "Ask the owner" when the rule doesn't decide).
//      The result, how they paid and the answers are saved with the decision and shown on the owner's list and
//      Saved by you today.
//   2. The app's Content-Security-Policy lets the Google Books lookup through (www.googleapis.com, the host the code
//      calls), and a lookup blocked by it is called blocked, not "no internet".
//   3. Front-desk staff don't see the word "margin" on Order a book for a customer.
// Run: node tests/returns-w9-test.js [screenshot folder]
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  // the CSP in the page, and the host the lookup code calls
  const html = fs.readFileSync(path.join(ROOT, 'app/index.html'), 'utf8');
  const csp = (html.match(/connect-src([^;]*)/) || [])[1] || '';
  const hosts = new Set([...fs.readFileSync(path.join(ROOT, 'app/booklookup.js'), 'utf8').matchAll(/'https:\/\/([^/']+)\/books\//g)].map(m => m[1]));
  ok(hosts.size === 1 && hosts.has('www.googleapis.com'), 'the lookup calls one Google host: ' + [...hosts]);
  ok(csp.split(/\s+/).includes('https://www.googleapis.com/books/'), 'connect-src lets only the /books/ part of www.googleapis.com through');
  ok(!/googleapis\.com/.test(csp.replace('https://www.googleapis.com/books/', '')), 'connect-src adds only that one host (no wildcard)');

  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: OUT ? 2 : 1 });
  await ctx.clock.setFixedTime(new Date('2026-12-24T11:15:00'));
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  await ctx.route('https://www.googleapis.com/**', r => r.fulfill({ status: 200, body: '{"items":[]}', contentType: 'application/json', headers: { 'access-control-allow-origin': '*' } }));
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor();
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && window.SSBookLookup, null, { timeout: 20000 });
  const go = async (tier, hash, wait) => { await page.evaluate(([t, hs]) => { SSApp.state().tier = t; SSApp.save(true); location.hash = '#/x'; location.hash = hs; SSApp.route(); }, [tier, hash]); await page.waitForTimeout(wait || 700); };
  const main = () => page.locator('main').innerText();
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); const S = SSApp.state();
    S.handbook = S.handbook || {}; const hb = (S.handbook[S.site] = S.handbook[S.site] || {}); hb.awayLog = []; hb.away = Object.assign({}, hb.away, { lim: Object.assign({}, (hb.away || {}).lim, { refund: 25 }) }); SSApp.save(true); });

  // ---------- 2. the lookup host gets through; a block is called a block ----------
  const got = await page.evaluate(() => fetch('https://www.googleapis.com/books/v1/volumes?q=test').then(r => r.ok, () => false));
  ok(got, 'in the page, a fetch to the Google Books host is not blocked');
  ok((await page.evaluate(() => SSBookLookup.whyDown())) !== 'blocked', 'no block seen: the lookup is not called blocked');
  const why = await page.evaluate(() => { document.dispatchEvent(new SecurityPolicyViolationEvent('securitypolicyviolation', { blockedURI: 'https://www.googleapis.com/books/v1/volumes', effectiveDirective: 'connect-src', violatedDirective: 'connect-src', originalPolicy: '', disposition: 'enforce', statusCode: 0 }));
    return [SSBookLookup.whyDown(), SSBookLookup.blockedHost()]; });
  ok(why[0] === 'blocked' && why[1] === 'www.googleapis.com', 'a lookup refused by the security policy is "blocked" (' + why + ')');
  ok(/blocked by this app's security settings/.test(fs.readFileSync(path.join(ROOT, 'app/wantbook.js'), 'utf8')), 'the lookup message says blocked, not no internet');

  // ---------- 3. no "margin" for front-desk staff ----------
  await go('staff', '#/wantbook', 1200);
  let t = await main();
  ok(/price and the day it gets here/.test(t) && !/margin/i.test(t), 'staff: "price and the day it gets here", no "margin" on the screen');
  await go('owner', '#/wantbook', 1200);
  ok(/price, margin and the day it gets here/.test(await main()), 'the owner still sees margin');

  // ---------- 1. the return result line ----------
  const answer = async pairs => { for (const [g, v] of pairs) await page.locator('main [aria-label="' + g + '"] button', { hasText: v }).first().click(); await page.waitForTimeout(150); };
  await go('staff', '#/away/refund', 900);
  await answer([['Did they buy it here?', 'Yes'], ['How is it?', 'Like new or unopened'], ['When did they buy it?', 'In the last 30 days'], ['Proof they bought it here?', 'Receipt, or I found it under their name'], ['How did they pay?', 'Card']]);
  ok(/Full refund to their card( if it's \$[\d.]+ or less)?\./.test(await page.locator('main .retpin').innerText()), 'all answered: "Full refund to their card."');
  await page.locator('main input[aria-label="Amount in dollars"]').fill('18.99'); await page.waitForTimeout(150);
  ok(/Full refund to their card: \$18\.99/.test(await page.locator('main .retpin').innerText()), 'with the amount: "Full refund to their card: $18.99"');
  await shot('returns-w9-line');
  await page.locator('main button', { hasText: 'Check my limit' }).click(); await page.waitForTimeout(400);
  ok(/Saved: Full refund to their card: \$18\.99/.test(await main()), 'after Check: "Saved: Full refund to their card: $18.99"');
  let e = await page.evaluate(() => { const S = SSApp.state(); return S.handbook[S.site].awayLog[0]; });
  ok(e.res === 'Full refund to their card' && e.paid === 'card' && e.how === 'full' && e.ok === true, 'saved with the result and how they paid (' + e.res + ', ' + e.paid + ')');
  ok(/bought here, like new, in the last 30 days, receipt or found, paid by card/.test(e.ans || ''), 'saved with the answers: ' + e.ans);
  await go('staff', '#/away', 900);
  ok(/refund or return · Full refund to their card: \$18\.99/.test(await main()), 'What you decided today shows the result line');

  // store credit
  await go('staff', '#/away/refund', 900);
  await answer([['Did they buy it here?', 'Yes'], ['How is it?', 'Looks read or used'], ['When did they buy it?', 'In the last 30 days'], ['Proof they bought it here?', 'Receipt, or I found it under their name'], ['How did they pay?', 'Cash']]);
  await page.locator('main input[aria-label="Amount in dollars"]').fill('12'); await page.waitForTimeout(150);
  ok(/Store credit: \$12\.00/.test(await page.locator('main .retpin').innerText()), 'used book: "Store credit: $12.00"');
  await page.locator('main button', { hasText: 'Check my limit' }).click(); await page.waitForTimeout(400);

  // the rule doesn't decide: not sure it was bought here, no receipt
  await go('staff', '#/away/refund', 900);
  await answer([['Did they buy it here?', 'Not sure'], ['How is it?', 'Like new or unopened'], ['When did they buy it?', 'In the last 30 days'], ['Proof they bought it here?', 'No receipt']]);
  ok(/Ask the owner\./.test(await page.locator('main .retpin').innerText()) && /Ask the owner first/.test(await main()), 'not sure + no receipt: "Ask the owner"');
  await page.locator('main input[aria-label="Amount in dollars"]').fill('9'); await page.waitForTimeout(100);
  await page.locator('main button', { hasText: 'Check my limit' }).click(); await page.waitForTimeout(400);
  e = await page.evaluate(() => { const S = SSApp.state(); return S.handbook[S.site].awayLog[0]; });
  ok(e.how === 'ask' && e.ok === false && e.res === 'Ask the owner', 'saved as not given, ask the owner');
  ok(/Ask the owner: the store rule doesn't decide this one/.test(await main()) && /Send to the owner/.test(await main()), 'the answer says ask the owner, with Send to the owner');
  await shot('returns-w9-ask');

  // Saved by you today
  await go('staff', '#/jot/mine', 1200);
  t = await main();
  ok(/Full refund to their card: \$18\.99/.test(t) && /Store credit: \$12\.00/.test(t), 'Saved by you today shows the results');
  ok(/Not given: ask the owner/.test(t), 'Saved by you today: the undecided one says "Not given: ask the owner"');
  await shot('returns-w9-mine');

  // the owner's list
  await go('owner', '#/away', 1200);
  t = await page.locator('main .card', { hasText: 'While you were away' }).innerText();
  ok(/✓ Full refund to their card: \$18\.99/.test(t) && /Their answers: bought here, like new/.test(t), 'owner\'s list: result line and the answers');
  ok(/not given, ask the owner · Ask the owner: \$9\.50/.test(t), 'owner\'s list: the undecided one is marked (fixw42: no receipt = $9 sticker + 5.5% tax)');

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'all passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
