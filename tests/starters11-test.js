// Run: node tests/starters11-test.js [screenshot folder]
// Round 11 (council item C): six moments had no store answer. Each is now a starter on Need a decision?, marked for the
// owner to confirm, written as numbered steps, and found by the words a new person types. A job applicant's name and
// phone go to the owner's list.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '/tmp';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

const NEW = ['cod', 'group', 'job', 'rude', 'favor', 'online'];
const WORDS = [['charge', 'favor'], ['charger', 'favor'], ['phone', 'favor'], ['bag', 'favor'], ['keep', 'favor'], ['counter', 'favor'], ['coat', 'favor'], ['umbrella', 'favor'], ['coats', 'favor'], ['COD', 'cod'], ['cash on delivery', 'cod'], ['driver', 'cod'],
  ['book club', 'group'], ['bulk', 'group'], ['group', 'group'], ['job', 'job'], ['apply', 'job'], ['application', 'job'], ['hiring', 'job'],
  ['rude', 'rude'], ['complain', 'rude'], ['coworker', 'rude'], ['Facebook', 'online'], ['message', 'online'], ['online', 'online'], ['in stock', 'online'],
  // round 9 matches still work
  ['dizzy', 'faint'], ['smashed', 'broke'], ['sticker', 'pricetag'], ['gift card', 'giftcard'], ['walmart', 'coupon']];

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSReferee && document.querySelector('main .view'));
  const txt = () => page.locator('main').innerText();

  // The data: each one a numbered rule with a situation button, under the round 11 starter comment.
  const d = await page.evaluate(ids => ids.map(id => {
    const R = SSReferee, r = R.RULES.find(x => x[0] === id), s = R.SITUATIONS.find(x => x[0] === id);
    return { id, rule: r && r[2], why: r && r[3], sit: s && s[3] === 'rule' && s[4] === id };
  }), NEW);
  for (const x of d) {
    ok(!!x.rule && /\b1\. /.test(x.rule) && /\b3\. /.test(x.rule), x.id + ': a starter rule in numbered steps');
    ok(!!x.why && x.sit, x.id + ': has its why and a Need a decision? button');
  }
  const src = fs.readFileSync(path.join(ROOT, 'app/referee-data.js'), 'utf8');
  const block = src.slice(src.indexOf('// Round 11'), src.indexOf("['filming'"));
  ok(NEW.every(id => block.includes("['" + id + "'")) && /starters the owner should confirm/.test(block), 'all six sit under the "starters the owner should confirm" note');
  const rd = d.map(x => x.rule).join(' ');
  ok(/Don't pay cash from the drawer/.test(rd) && /paid-out slip/.test(rd), 'COD: no drawer cash unless the owner says, paid-out slip');
  ok(/Don't promise anything/.test(rd) && /in private/.test(rd) && /can't be responsible/.test(rd), 'job, rude, favor: the safe defaults');
  ok(/Only answer the store's messages if the owner has said staff do/.test(rd) && /Shopify POS product search/.test(rd), 'online: only if the owner says, and how to check stock');

  // The screen: search finds each by everyday words, and the answer is marked as a starter.
  await page.evaluate(() => { SSApp.state().tier = 'staff'; location.hash = '#/away'; SSApp.route(); }); await page.waitForTimeout(500);
  const find = 'main input[type=search]';
  const vis = () => page.$$eval('.sit-grid button', bs => bs.filter(b => !b.hidden).map(b => b.dataset.sit));
  for (const [word, sit] of WORDS) {
    await page.fill(find, word); await page.waitForTimeout(120);
    ok((await vis()).includes(sit), '"' + word + '" finds ' + sit);
  }
  await page.fill(find, 'zzq layaway'); await page.waitForTimeout(120);
  ok(/Nothing written for that yet/.test(await txt()), 'a word with no match still gets the never-empty line');
  await page.fill(find, ''); await page.waitForTimeout(120);

  for (const id of NEW) {
    await page.evaluate(id => { SSApp.state().tier = 'manager'; location.hash = '#/away/' + id; SSApp.route(); }, id); await page.waitForTimeout(400); // fixp1: the starter line is for managers up
    const a = await page.locator('.away-ans').innerText().catch(() => '');
    ok(/Follow this\. It.s the standard way/.test(a) && /hasn.t written their own rule/.test(a) && (/1\. /.test(a) || (await page.locator('.away-ans .stepsans li').count()) > 1), id + ': answer opens, marked as a starter the owner confirms');
    if (id === 'favor') await page.screenshot({ path: path.join(OUT, 'starters11-favor-phone.png'), fullPage: false });
  }

  // A job applicant: a box for name, phone and when they can work, saved to the owner's list.
  await page.evaluate(() => { location.hash = '#/away/job'; SSApp.route(); }); await page.waitForTimeout(400);
  const asks = []; await page.exposeFunction('__ask', q => asks.push(q));
  await page.evaluate(() => { const o = SSApp.ownerAsk; SSApp.ownerAsk = (q, u, g) => { window.__ask(q); return o(q, u, g); }; });
  await page.locator('button', { hasText: 'Save for the owner' }).click(); await page.waitForTimeout(200);
  ok(!(await page.locator('button', { hasText: 'Saved for the owner' }).count()), 'job: nothing saved without a name and phone');
  await page.fill('input[aria-label="Their name"]', 'Sam Test');
  await page.fill('input[aria-label="Their phone"]', '715-555-0199');
  await page.fill('input[aria-label="When they can work"]', 'weekends');
  await page.locator('button', { hasText: 'Save for the owner' }).click(); await page.waitForTimeout(300);
  ok(/Saved for the owner ✓/.test(await txt()) && /we have your number/.test(await txt()), 'job: saved, with the line to say');
  ok(asks.some(q => /Sam Test/.test(q) && /715-555-0199/.test(q) && /weekends/.test(q)), 'job: name, phone and when go to the owner');
  const logged = await page.evaluate(() => { const s = SSApp.state(); return (s.handbook[s.site].awayLog || []).some(x => x.sit === 'job'); });
  ok(logged, 'job: shows under While you were away');
  await page.screenshot({ path: path.join(OUT, 'starters11-job-phone.png'), fullPage: false });

  // Links go where they say.
  await page.evaluate(() => { location.hash = '#/away/online'; SSApp.route(); }); await page.waitForTimeout(400);
  ok(await page.locator('.away-ans a[href="#/away/holds"]').count() > 0, 'online: links the hold rule');
  ok(await page.locator('.away-ans a[href="#/titles"]').count() > 0, 'online: links Title search');
  await page.evaluate(() => { location.hash = '#/away/group'; SSApp.route(); }); await page.waitForTimeout(400);
  ok(await page.locator('.away-ans a[href="#/away/discount"]').count() > 0, 'group: links the discount limit');

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
