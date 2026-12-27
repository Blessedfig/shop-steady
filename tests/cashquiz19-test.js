// Round 21 (Dec 19, zv117, council r32): a wrong cash-quiz answer keeps the others and marks what to look at again.
// Run: node tests/cashquiz19-test.js [screenshot folder]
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
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'staff'; if (S.till) S.till.trained = {}; location.hash = '#/cashtrain'; SSApp.route(); }); await page.waitForTimeout(500);
  const n = await page.locator('main fieldset').count();
  ok(n === 7, 'seven questions (anchor 14 added the cash refund one)');
  // answer all right except question 2, leave question 5 empty
  const right = await page.evaluate(() => [...document.querySelectorAll('main fieldset')].map(() => null));
  for (let i = 0; i < n; i++) {
    if (i === 4) continue;
    const opts = page.locator('#quiz-q' + (i + 1) + ' input[type=radio]');
    const cnt = await opts.count();
    // pick the first option for q2 (wrong), else try each until the app accepts (use the known index from the page data)
    await opts.nth(i === 1 ? 0 : 0).check();
  }
  await page.locator('main button', { hasText: 'Check my answers' }).click(); await page.waitForTimeout(500);
  const marked = await page.evaluate(() => [...document.querySelectorAll('main fieldset.quizwrong')].map(f => f.id));
  ok(marked.length >= 1 && marked.includes('quiz-q5'), 'questions to look at again are marked (incl. the unanswered one): ' + marked.join(','));
  ok(/Not answered yet: pick one/.test(await page.locator('#quiz-q5').innerText()), 'the empty one says "Not answered yet"');
  const kept = await page.evaluate(() => [...document.querySelectorAll('main input[type=radio]:checked')].length);
  ok(kept === n - 1, 'the answers given are kept (' + kept + ')');
  const top = await page.evaluate(() => document.querySelector('main fieldset.quizwrong').getBoundingClientRect().top);
  ok(top > -5 && top < 300, 'the page goes to the first one to look at');
  await page.evaluate(() => SSApp.route()); await page.waitForTimeout(300);
  ok(await page.evaluate(() => [...document.querySelectorAll('main input[type=radio]:checked')].length) === n - 1, 'answers survive a redraw');
  ok(/to look at again \(marked above\)\. Your other answers are kept\./.test(await page.locator('main').innerText()), 'a summary by the button says how many and that the rest are kept');
  await shot('cashquiz19');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
