// Round 17 (Dec 19, council r18): the ? help box answers from Need a decision? first (strong matches), steps one per line.
// Run: node tests/helpbox19-test.js [screenshot folder]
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
  await page.evaluate(() => { SSApp.state().tier = 'staff'; location.hash = '#/pickup'; SSApp.route(); }); await page.waitForTimeout(500);
  await page.locator('button.junefab').click(); await page.waitForTimeout(300);
  const sheet = page.locator('.junesheet');
  const ask = async q => { await sheet.locator('input[aria-label="Ask a question"]').fill(q); await sheet.locator('button[type=submit]').click(); await page.waitForTimeout(500);
    const last = sheet.locator('.junerow').last(); return { t: await last.innerText(), href: await last.locator('a').first().getAttribute('href').catch(() => '') }; };
  let r = await ask('customer has a dog in a vest');
  ok(/bring a dog/.test(r.t) && /Is the dog needed because of a disability/.test(r.t) && r.href === '#/away/pets', 'dog in a vest -> the pets answer');
  r = await ask('are dogs allowed');
  ok(r.href === '#/away/pets' && !/Dog Man/.test(r.t), 'are dogs allowed -> pets, not Dog Man books');
  r = await ask('kid spilled soda by register');
  ok(r.href === '#/away/spill' && !/18\+/.test(r.t), 'kid spilled soda -> the spill answer, not the 18+ warning');
  ok(/\n1\. .+\n2\. /.test(r.t) && !/hasn't written their own rule/.test(r.t), 'steps one per line; staff see no "no rule yet" line (fixp1: managers and the owner only)');
  await shot('helpbox19');
  r = await ask('mop wet floor sign');
  ok(r.href === '#/away/spill', 'mop wet floor sign -> spill, not Sign-in safety');
  // Round 18 (council r21): loose matches say "not sure"; fixed intents; limits open their form.
  r = await ask('what is left before i can run the store alone');
  ok(r.href === '#/runweek' && !/Gift card/.test(r.t), 'what is left before I can run the store alone -> the week list, not gift cards');
  r = await ask("How do I share today's numbers?");
  ok(r.href === '#/till' && !/uncomfortable/i.test(r.t), "share today's numbers -> the Day 5 how-to and Cash drawer");
  r = await ask('refund 30 no receipt');
  // Wave 6 (zv298 #3): the no-receipt answer states the owner's own limit inline (ask-w6-test checks $25.00), so the
  // round 18 "no amount" check became "never the customer's amount": Ask doesn't okay the $30 they asked about.
  ok(r.href === '#/away/refund' && /limit the owner set|starter limit/i.test(r.t) && !/Gift wrap/.test(r.t) && !/\$30\b/.test(r.t), 'refund with no receipt -> the refund limit form, never okays the amount asked about');
  r = await ask('customer wants a refund without receipt');
  ok(r.href === '#/away/refund', 'customer wants a refund without receipt -> refund');
  r = await ask('no price on book');
  ok(!/sell us used books/.test(r.t.split('\n')[0]) && (/Not sure/.test(r.t) || r.href === '#/away/pricetag'), 'no price on book -> the price answer or "not sure" with choices, never a wrong card: ' + r.t.split('\n')[0]);
  r = await ask("Something's broken");
  ok(/call 911 first/.test(r.t), 'the Something\'s broken chip keeps its building / 911 reply');
  await page.evaluate(() => { location.hash = '#/away/spill'; SSApp.route(); }); await page.waitForTimeout(500);
  ok(await page.locator('main .away-ans .stepsans ol li').count() >= 5, 'Need a decision? shows the starter steps one per line');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
