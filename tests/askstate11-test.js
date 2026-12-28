// Round 11 (council item E): every tap on Ask ends in something you can see, and owner message boxes keep long text.
// Ask with the assistant off, hanging, or throwing: "Looking…" at once, then the hold line and "on the owner's list".
// One question at a time. A re-draw while waiting still shows the answer. 300 characters stay in each owner box.
// Demo store only; the assistant is a stand-in inside the page.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.dismiss());
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSApp.runWeek && document.querySelector('main .view'));
  const go = async (hash, tier) => { await page.evaluate(([h, t]) => { if (t) SSApp.state().tier = t; location.hash = h; SSApp.route(); }, [hash, tier]); await page.waitForTimeout(300); };
  const text = () => page.locator('main').innerText();
  const asks = () => page.evaluate(() => (SSApp.knowMine ? SSApp.knowMine() : []).map(a => a.q));
  // The assistant as the app would meet it signed in: mode 'hang' never answers, 'off' says not switched on,
  // 'throw' fails outright, 'slow' answers after a second.
  const assistant = mode => page.evaluate(m => {
    window.__real = window.__real || { demo: SSApp.demo, sb: SSApp.sb }; window.__calls = 0;
    SSApp.demo = false;
    SSApp.sb = { functions: { invoke: () => { window.__calls++;
      if (m === 'hang') return new Promise(() => {});
      if (m === 'throw') return Promise.reject(new Error('Failed to fetch'));
      if (m === 'slow') return new Promise(r => setTimeout(() => r({ data: { answer: 'Stand-in answer: the gift bags are under the counter.', limit: 30, used: 1 } }), 1000));
      return Promise.resolve({ error: { message: 'Edge Function returned a non-2xx status code', context: { status: 500, json: async () => ({ error: 'no key' }) } } }); } } };
  }, mode);
  const restore = () => page.evaluate(() => { if (window.__real) { SSApp.demo = window.__real.demo; SSApp.sb = window.__real.sb; } });
  const askBtn = () => page.locator('main form button', { hasText: /^Ask$/ });

  // 1. Assistant doesn't answer at all: Looking… at once, one question at a time, then the hold line.
  await go('#/ask', 'staff');
  await assistant('hang');
  await page.fill('textarea[aria-label="Your question"]', 'Do we plow the alley behind the building ourselves?');
  await askBtn().click(); await page.waitForTimeout(150);
  let t = await text();
  ok(/Looking…/.test(await page.locator('main [role="status"]').first().innerText()), 'Looking… shows at once in a live status line');
  ok(await askBtn().isDisabled(), 'Ask is greyed out while it looks');
  await page.fill('textarea[aria-label="Your question"]', 'a second question while waiting');
  await page.locator('textarea[aria-label="Your question"]').press('Enter'); await page.waitForTimeout(100);
  ok((await page.evaluate(() => window.__calls)) === 1 && !/a second question while waiting\n/.test(await page.locator('.asklist').innerText()), 'a second send while waiting is ignored');
  await page.locator('main', { hasText: 'If a customer is waiting, say:' }).waitFor({ timeout: 9500 });
  t = await text();
  ok(/If a customer is waiting, say:/.test(t) && /Save for a call back/.test(t), 'no answer in time: the hold line shows');
  ok(/I couldn't answer this\. It's on the owner's list\./.test(t), 'says plainly it could not answer and the question is on the owner\'s list');
  ok(!/Looking…/.test(t) && !(await askBtn().isDisabled()), 'Looking… goes away and Ask works again');
  ok((await asks()).some(q => /plow the alley/.test(q)), 'the question is on the owner\'s list');

  // 2. Assistant switched off (error back): the hold line, quickly.
  await go('#/ask', 'staff');
  await page.locator('main button', { hasText: 'New conversation' }).click().catch(() => {}); await page.waitForTimeout(200);
  await assistant('off');
  await page.fill('textarea[aria-label="Your question"]', 'Can a customer charge their phone behind the counter?');
  await askBtn().click(); await page.waitForTimeout(800);
  t = await text();
  // Wave 3 (zv275): not on -> answered from the store's guides and Need a decision? (this one is the phone-charging favor)
  ok(/From your guides and rules:/.test(t) && !/switched the assistant on/.test(t), 'assistant off: answered from guides and rules');

  // 3. The call fails outright (offline, blocked): still the hold line, no page error.
  await assistant('throw');
  await page.fill('textarea[aria-label="Your question"]', 'Is the new Murderbot book in stock?');
  await askBtn().click(); await page.waitForTimeout(800);
  t = await page.locator('.asklist').innerText();
  ok(/Murderbot[\s\S]*I couldn't answer this/.test(t), 'a failed call still ends in the hold line');

  // 4. The screen re-draws (a sync) while waiting: the answer still shows on the new screen.
  await go('#/ask', 'staff');
  await page.locator('main button', { hasText: 'New conversation' }).click(); await page.waitForTimeout(200);
  await assistant('slow');
  await page.fill('textarea[aria-label="Your question"]', 'Where are the gift bags?');
  await askBtn().click(); await page.waitForTimeout(200);
  await page.evaluate(() => SSApp.route()); await page.waitForTimeout(200);
  ok(/Looking…/.test(await text()), 'Looking… stays after a re-draw');
  await page.waitForTimeout(1200);
  ok(/Stand-in answer: the gift bags are under the counter\./.test(await text()), 'the answer lands on the re-drawn screen');

  // 5. First tap counts even when a sync re-draw is waiting for typing to end.
  await assistant('slow');
  await askBtn().scrollIntoViewIfNeeded();
  await page.click('textarea[aria-label="Your question"]');
  await page.keyboard.type('What time do we open Sunday?');
  const n0 = await page.locator('.askmsg.me').count();
  // What sync.js does when new data came in while typing: re-draw 300 ms after the box loses focus.
  await page.evaluate(() => document.addEventListener('focusout', () => setTimeout(() => { SSApp.keepTyped = true; SSApp.route(); }, 300), { once: true }));
  const bb = await askBtn().boundingBox();
  await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.mouse.down(); await page.waitForTimeout(400); await page.mouse.up();
  await page.waitForTimeout(300);
  ok((await page.locator('.askmsg.me').count()) === n0 + 1, 'a slow first tap on Ask sends');
  await page.waitForTimeout(1200);
  await restore();

  // 6. Owner boxes keep 300 characters (they cut at 120-200 before) and count down only near the limit.
  const long = ('The customer from Tuesday wants ten copies for a book club and asks for a group discount. ').repeat(4).slice(0, 300);
  ok(long.length === 300, 'test text is 300 characters');
  await go('#/needowner', 'staff');
  const nq = page.locator('textarea[aria-label="What do you need the owner for?"]');
  await nq.fill(long);
  ok((await nq.inputValue()).length === 300, 'I need the owner: all 300 characters stay in the box');
  ok(!(await page.locator('main .charleft:visible').count()), 'no counter far from the limit');
  await page.locator('main button', { hasText: 'Send to the owner' }).click(); await page.waitForTimeout(300);
  ok((await asks()).some(q => q === long), 'I need the owner: all 300 characters reach the owner\'s list');
  await nq.fill('x'.repeat(940)); await nq.press('End'); await page.keyboard.type('y');
  ok(/59 characters left/.test(await text()), 'a small counter shows near the limit');

  await go('#/away/other', 'staff');
  const oq = page.locator('main input[placeholder="What do you need to know?"]');
  await oq.fill(long);
  ok((await oq.inputValue()).length === 300, 'Something else: all 300 characters stay in the box');
  await page.locator('main button', { hasText: /^Ask$/ }).click(); await page.waitForTimeout(300);
  ok(await page.evaluate(l => JSON.stringify(SSApp.state()).includes(l), long), 'Something else: the whole note is kept');

  await go('#/runweek', 'owner');
  await page.fill('form input[placeholder="First name"]', 'Testa');
  await page.click('form button:has-text("Start the week")'); await page.waitForTimeout(300);
  await page.click('button:has-text("I had to ask the owner")');
  const rq = page.locator('input[placeholder^="What did you need to ask"]');
  await rq.fill(long);
  ok((await rq.inputValue()).length === 300, 'I had to ask the owner: all 300 characters stay in the box');
  await page.click('.rw-askbox button:has-text("Save")'); await page.waitForTimeout(300);
  ok(await page.evaluate(l => SSRamp.plans().some(p => p.wk && (p.wk.asks || []).some(a => a.why === l)), long), 'I had to ask the owner: all 300 characters saved');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
