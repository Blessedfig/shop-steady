// Round 30 (Dec 19, zv154, zv147, council r61): a "can they / do we" question with no store rule is never answered from
// one word in it ("register", "store credit"): it says there's no rule yet, puts it on the owner's list, and shows the
// how-to only as maybe related. Payment and how-to questions still answer straight away.
// Run: node tests/askmaybe30-test.js [screenshot folder]
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, hasTouch: true });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => { errs.push('browser dialog: ' + d.message()); d.dismiss(); });
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor(); await page.waitForTimeout(800);
  const m = await page.evaluate(() => Object.fromEntries([
    'Can a customer leave flyers for a church concert by the register?', 'do we buy used comics for cash or store credit?',
    'can a customer pay with two cards?', 'the card reader is down', 'customer wants a refund, no receipt', 'is it ok if someone eats lunch by the register?', "what's our policy on flyers by the register?", 'are customers allowed to charge their phone at the register?', 'how do I ring up a sale on the register?', 'can a customer bring their dog in', 'can someone film a video in the store?',
  ].map(q => { const l = SSApp.askLocal(q); return [q, l ? (l.maybe ? 'maybe' : 'answer') : 'none']; })));
  ok(m['Can a customer leave flyers for a church concert by the register?'] !== 'answer', 'flyers by the register is not answered with register steps: ' + JSON.stringify(m));
  ok(m['do we buy used comics for cash or store credit?'] !== 'answer', 'buying used comics is not answered with the refund rule');
  ok(m['is it ok if someone eats lunch by the register?'] !== 'answer', 'eating by the register is not a register how-to');
  ok(m["what's our policy on flyers by the register?"] !== 'answer' && m['are customers allowed to charge their phone at the register?'] !== 'answer', 'policy and allowed-to phrasings are not answered from one word');
  ok(m['how do I ring up a sale on the register?'] !== 'maybe', 'a real how-to is not blocked');
  ok(m['can a customer bring their dog in'] === 'answer' && m['can someone film a video in the store?'] === 'answer', 'policy questions with a store rule (pets, filming) still answer from the rule');
  ok(m['can a customer pay with two cards?'] === 'answer', 'two cards still answers');
  ok(m['customer wants a refund, no receipt'] === 'answer', 'a refund still answers');
  // the ? box (June) and Something else say "no rule yet" first
  const j = await page.evaluate(async () => { const r = await SSJune.answer('Can a customer leave flyers for a church concert by the register?'); return { t: r.t, acts: (r.acts || []).map(a => a[0]) }; });
  ok(/Nothing is written about this yet/.test(j.t) && !/Tap Checkout/.test(j.t) && j.acts.some(a => /^Maybe related/.test(a)), 'the ? box says nothing is written yet and offers the how-to only as maybe related: ' + JSON.stringify(j));
  await page.evaluate(() => { location.hash = '#/away/other'; SSApp.route(); }); await page.waitForTimeout(500);
  await page.fill('main input[aria-label="What do you need to know?"]', 'Can a customer leave flyers for a church concert by the register?');
  await page.locator('main button', { hasText: /^Ask$/ }).click(); await page.waitForTimeout(400);
  const t = await page.locator('main .away').innerText();
  ok(/No rule for exactly this yet/.test(t) && !/Tap Checkout/.test(t) && /Maybe related/.test(t), 'Something else says no rule yet first, with the how-to only as maybe related');
  await shot('askmaybe30');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
