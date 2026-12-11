// Run the store in a week (runweek.js): start a week, pass checks, both practice rooms, the solo day, scorecard,
// results card (no name without OK) and certificate. Demo store only.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 420, height: 900 } });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.dismiss());
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSRamp && window.SSApp.runWeek && document.querySelector('main .view'));
  const go = async (hash, tier) => { await page.evaluate(([h, t]) => { if (t) SSApp.state().tier = t; location.hash = h; SSApp.route(); }, [hash, tier]); await page.waitForTimeout(250); };
  const text = () => page.locator('main').innerText();

  ok(await page.evaluate(() => SSRamp.TRACKS.week && SSRamp.TRACKS.week.days.length === 7), 'the week is a 7-day First days track');

  // Owner starts a week
  await go('#/runweek', 'owner');
  ok((await text()).includes('Run the store in a week'), 'challenge page opens');
  await page.fill('form input[placeholder="First name"]', 'Simone');
  await page.click('form button:has-text("Start the week")');
  await page.waitForTimeout(300);
  const id = await page.evaluate(() => (SSRamp.plans().find(p => p.who === 'Simone' && p.track === 'week') || {}).id);
  ok(!!id, 'week plan made');
  ok(/day 1 of 7/i.test(await text()), 'shows day 1');
  ok((await text()).includes('To pass today'), 'shows the pass check');

  // Pass day 1 with counts, day 4 orders
  await page.locator('.rw-days li').nth(0).locator('input[type=number]').nth(0).fill('5');
  await page.locator('.rw-days li').nth(0).locator('input[type=number]').nth(1).fill('5');
  await page.locator('.rw-days li').nth(0).locator('button:has-text("Passed")').click();
  await page.waitForTimeout(200);
  await page.locator('.rw-days li').nth(3).locator('input[type=number]').nth(0).fill('2');
  await page.locator('.rw-days li').nth(3).locator('input[type=number]').nth(1).fill('3');
  await page.locator('.rw-days li').nth(3).locator('button:has-text("Passed")').click();
  await page.waitForTimeout(200);
  ok(await page.evaluate(id => SSApp.runWeek.passed(SSRamp.plans().find(p => p.id === id), 0), id), 'day 1 marked passed');
  ok((await text()).includes('2 of 3'), 'orders right shows on the scorecard');

  // Ask the owner + helped a customer
  await page.click('button:has-text("I had to ask the owner")');
  await page.fill('input[placeholder^="What did you need to ask"]', 'Where are the gift bags?');
  await page.click('.rw-askbox button:has-text("Save")');
  await page.waitForTimeout(200);
  await page.click('button:has-text("Helped a customer")');
  await page.waitForTimeout(200);
  const w = await page.evaluate(id => SSRamp.plans().find(p => p.id === id).wk, id);
  ok(w.asks.length === 1 && w.asks[0].why.includes('gift bags'), 'owner question logged with its reason');
  ok(Object.values(w.helped).reduce((a, b) => a + b, 0) === 1, 'customer helped counted');

  // Rooms as Simone (view as staff so the plan is "mine")
  await go('#/room/closing', 'staff');
  ok(/lock 1 of 5/i.test(await text()), 'Closing Time opens at lock 1');
  await page.click('button:has-text("Hint from")');
  await page.fill('.rw-lock input[type=number]', '237.90'); await page.click('.rw-lock button:has-text("Check")'); await page.waitForTimeout(150);
  ok((await text()).includes('Unlocked'), 'drawer lock opens with the right sum');
  await page.click('.rw-lock button:has-text("Next")'); await page.waitForTimeout(150);
  await page.click('.rw-choices button:has-text("Lori")'); await page.waitForTimeout(150); await page.click('.rw-lock button:has-text("Next")'); await page.waitForTimeout(150);
  await page.click('.rw-choices button:has-text("The mug")'); await page.waitForTimeout(150);
  ok(!(await text()).includes('Unlocked'), 'a wrong answer does not open the lock');
  await page.click('.rw-choices button:has-text("The puzzle")'); await page.waitForTimeout(150); await page.click('.rw-lock button:has-text("Next")'); await page.waitForTimeout(150);
  await page.click('.rw-choices button:has-text("Get everyone out")'); await page.waitForTimeout(150); await page.click('.rw-lock button:has-text("Next")'); await page.waitForTimeout(150);
  for (const s of ['Money into the safe', 'Check nobody is inside', 'Lock the doors', 'Set the alarm']) { await page.click('.rw-lock button:has-text("' + s + '")'); await page.waitForTimeout(120); }
  await page.click('.rw-lock button:has-text("Finish")'); await page.waitForTimeout(200);
  ok((await text()).includes('Lights out'), 'win moment');
  ok(await page.evaluate(id => SSRamp.plans().find(p => p.id === id).wk.rooms.closing.best === 4, id), 'score saved: 4 stars after one hint');

  await go('#/room/whatifs', 'staff');
  const right = ['Count again slowly', 'Look them up on Customer pickup', 'Stay friendly', 'Keep everyone calm', 'Listen, say what you can do'];
  for (const r of right) { await page.click('.rw-choices button:has-text("' + r + '")'); await page.waitForTimeout(120); await page.click('.rw-lock button:has-text("Next"), .rw-lock button:has-text("Finish")'); await page.waitForTimeout(150); }
  ok((await text()).includes('5 of 5'), 'What-ifs all right');
  ok(await page.evaluate(id => SSApp.runWeek.passed(SSRamp.plans().find(p => p.id === id), 5), id), 'day 6 passes by itself at 4+ right');

  // First sale room
  await go('#/room/sale', 'staff');
  await page.fill('.rw-lock input[type=number]', '24.78'); await page.click('.rw-lock button:has-text("Check")'); await page.waitForTimeout(120); await page.click('.rw-lock button:has-text("Next")'); await page.waitForTimeout(120);
  await page.fill('.rw-lock input[type=number]', '15.22'); await page.click('.rw-lock button:has-text("Check")'); await page.waitForTimeout(120); await page.click('.rw-lock button:has-text("Next")'); await page.waitForTimeout(120);
  for (const s of ['Say the total out loud', 'Say what they gave you', 'Count the change into their hand', 'Put their bills in the drawer']) { await page.click('.rw-lock button:has-text("' + s + '")'); await page.waitForTimeout(100); }
  await page.click('.rw-lock button:has-text("Next")'); await page.waitForTimeout(120);
  await page.click('.rw-choices button:has-text("Finish one thing at a time")'); await page.waitForTimeout(120); await page.click('.rw-lock button:has-text("Next")'); await page.waitForTimeout(120);
  await page.click('.rw-choices button:has-text("Look the sale up")'); await page.waitForTimeout(120); await page.click('.rw-lock button:has-text("Finish")'); await page.waitForTimeout(150);
  ok((await text()).includes('First sale, done right') && await page.evaluate(id => SSRamp.plans().find(p => p.id === id).wk.rooms.sale.best === 5, id), 'First sale room: 5 stars saved');

  // A course passed under the full name ("Simone Collins") counts for a plan named "Simone" (bot playtest Dec 10)
  await page.evaluate(() => { const t = SSApp.state().training = SSApp.state().training || {}; t.done = t.done || {}; t.done.frontdesk = { 'Simone Collins': new Date().toISOString() }; SSApp.save(); });
  ok(await page.evaluate(id => SSRamp.status(SSRamp.plans().find(p => p.id === id)).days[0].left.every(t => t.id !== 'wfd'), id), 'course passed under the full name ticks the job');
  await go('#/runweek/' + id, 'owner');
  ok((await text()).includes('Still to do:'), 'unpassed days say what is still to do');

  // Today card for the person doing the week
  await go('#/home', 'staff');
  ok(/day \d of 7/i.test(await text()), 'Do this next on Today shows the week');

  // Solo day: over the call limit fails, then within passes
  await go('#/runweek/' + id, 'owner');
  const solo = page.locator('.card', { has: page.locator('h2:has-text("solo day")') });
  await solo.locator('input[type=number]').nth(0).fill('4'); await solo.locator('input[type=number]').nth(1).fill('0');
  await solo.locator('input[type=checkbox]').nth(0).check(); await solo.locator('input[type=checkbox]').nth(1).check();
  await solo.locator('button:has-text("Grade the solo day")').click(); await page.waitForTimeout(200);
  ok(await page.evaluate(id => !SSRamp.plans().find(p => p.id === id).wk.solo.ok, id), 'too many owner calls: not passed');
  const solo2 = page.locator('.card', { has: page.locator('h2:has-text("solo day")') });
  await solo2.locator('input[type=number]').nth(0).fill('1'); await solo2.locator('button:has-text("Grade the solo day")').click(); await page.waitForTimeout(200);
  ok(await page.evaluate(id => SSRamp.plans().find(p => p.id === id).wk.solo.ok, id), 'within limits: passed');
  ok((await text()).includes('Ran the store alone'), 'scorecard headline');

  await go('#/weekcard/' + id, 'owner');
  let t = await text();
  ok(t.includes('A new hire') && !t.includes('Simone'), 'results card hides the name without their OK');
  await go('#/runweek/' + id, 'owner');
  await page.locator('label:has-text("on the results card") input').check(); await page.waitForTimeout(200);
  await go('#/weekcard/' + id, 'owner');
  ok((await text()).includes('Simone'), 'name shows once they say yes');
  await go('#/weekcert/' + id, 'owner');
  t = await text();
  ok(t.includes('Ran the store alone') && t.includes('Simone'), 'certificate');

  // Plan page links to the challenge; the First days form offers the week
  await go('#/ramp/' + id, 'owner');
  ok((await text()).includes('the challenge page'), 'plan page links to the challenge');
  ok(await page.locator('option[value=week]').count() > 0, 'First days offers the week');
  // Every level opens the page without errors
  for (const tier of ['staff', 'lead', 'manager']) { await go('#/runweek', tier); }
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
