// Run: node tests/goals-test.js [screenshot folder]
// Your goal (#/goal), owner only, in the demo app with made-up numbers (never anyone's real ones):
//   A. setup: one question at a time, a suggestion, the owner's own pick (even against the suggestion)
//   B. the goal: money and hours against the limits, the profit it takes, and the idea check's verdicts
//   C. check-in: saved, and due again after three months; the one-line reminder on other screens
//   D. managers and staff can't open it, and never see the reminder
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/json', '.png':'image/png', '.svg':'image/svg+xml', '.webp':'image/webp' };
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  const b = await chromium.launch();
  for (const [vp, tag] of [[{ width: 390, height: 844 }, 'phone'], [{ width: 1280, height: 900 }, 'desktop']]) {
    const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
    await ctx.route('https://shop.test/**', r => { const u = new URL(r.request().url()); let p = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (p.endsWith('/')) p += 'index.html';
      const f = path.join(ROOT, p); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' }); r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' }); });
    const page = await ctx.newPage(), errs = [];
    page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
    await page.goto('https://shop.test/shop-steady/app/?demo#/home');
    await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
    const go = async (tier, hash) => { await page.evaluate(o => { const A = window.SSApp; A.state().tier = o.tier; A.save(true); location.hash = o.hash; A.route(); }, { tier, hash }); await page.waitForTimeout(350); };
    const txt = () => page.locator('main').innerText();
    const tap = async name => { await page.locator('main').getByRole('button', { name, exact: true }).first().click(); await page.waitForTimeout(250); };
    const shot = async n => { if (!OUT) return; await page.evaluate(() => { document.activeElement.blur(); window.scrollTo(0, 0); }); await page.screenshot({ path: path.join(OUT, n + '-' + tag + '.png'), fullPage: true }); };
    const type = async (label, v) => { const f = page.getByLabel(label); await f.fill(String(v)); await f.press('Tab'); await page.waitForTimeout(250); };

    // A. setup
    await page.evaluate(() => { const s = SSApp.state(); s.household = { store: { mode: 'typed', typed: 4000 } }; SSApp.save(true); });
    await go('owner', '#/goal');
    ok(/Question 1 of 8/.test(await txt()) && /Which week sounds best/.test(await txt()), tag + ': opens on one question'); await shot('1-question');
    await tap('Home for dinner every night, and the bills are paid');
    await tap('Back'); ok(/Question 1 of 8/.test(await txt()), tag + ': Back works'); await tap('Home for dinner every night, and the bills are paid');
    await tap('Take time off, or put it away for the family'); await tap('Me some days, a small crew the rest'); await tap('Never being home');
    ok(/How much is enough/.test(await txt()), tag + ': asks for their own enough'); await type('My enough, a year after tax ($)', 60000); await shot('2-enough'); await tap('Next');
    await type('Most hours a week I want to work', 40); await type('Hours I work now in a usual week', 50); await type('Weeks off a year I want', 4); await tap('Next');
    await tap('Hand it to family');
    let t = await txt(); ok(/lean toward "Just big enough"/.test(t) && (t.match(/This is me/g) || []).length === 5, tag + ': suggests one, offers all five'); await shot('3-pick');
    await page.getByRole('button', { name: 'This is me' }).first().click(); await page.waitForTimeout(400);

    // B. the goal
    t = await txt(); ok(/short of enough/.test(t) && /10 hours a week over/.test(t), tag + ': shows the money gap and the hours over'); ok(!/\bnull\b|NaN|undefined/.test(t), tag + ': no null/NaN');
    const m = await page.evaluate(async () => { const G = SSApp.goals, g = SSApp.state().household.goal, now = await G.moneyNow(), gap = 60000 - now.take, need = G.profitFor(gap, now.keep);
      const rich = Object.assign({}, now, { take: 90000 }), low = Object.assign({}, g, { cap: 80 });
      return { take: now.take, gap, kept: now.keep(need), need, over: G.fit(g, now, { profit: 12000, hours: 10 }), rich: G.fit(g, rich, { profit: 12000, hours: 10 }).t, fits: G.fit(low, now, { profit: 12000, hours: 10 }).t,
        spare: G.fit(low, rich, { profit: 12000, hours: 10 }).t, lose: G.fit(g, now, { profit: -5000, hours: 5 }).t, buy: G.fit(g, now, { profit: -5000, hours: -10 }).t }; });
    ok(m.take > 30000 && m.take < 48000, tag + ': take-home is $48,000 less the tax set-aside (' + Math.round(m.take) + ')');
    ok(m.need > m.gap && m.kept >= m.gap && m.kept < m.gap + 200, tag + ': profit needed covers the gap after tax (' + m.need + ' for ' + Math.round(m.gap) + ')');
    ok(m.over.over === 20 && /hard on your time/.test(m.over.t), tag + ': idea over the hours limit is flagged');
    ok(Math.abs(m.over.perHour - m.over.kept / (10 * 48)) < 0.01 && m.over.kept < 12000, tag + ': pay per extra hour is after tax and time off');
    ok(/against your goal/.test(m.rich) && m.fits === 'This fits' && /don't need to/.test(m.spare) && /doesn't pay/.test(m.lose) && /buying time/.test(m.buy), tag + ': each kind of idea gets its own answer');
    await type('Extra profit a year, before tax ($)', 12000); await type('Extra hours a week from you', 10);
    ok(/hard on your time/.test(await txt()), tag + ': the idea check answers on screen'); await shot('4-goal');

    // full?
    const z = await page.evaluate(() => { const G = SSApp.goals, t = (a, b) => (G.fullness(a, b) || {}).t; return { none: t(0, 5), room: t(60, 30), busy: t(60, 45), near: t(60, 55), full: t(60, 60), over: G.fullness(60, 70).stretch, x5: G.fullness(100, 80).stretch, lose: G.canLose(10, 45) }; });
    ok(z.none === undefined && z.room === 'You have room' && z.busy === 'Comfortably busy' && z.near === 'Nearly full' && z.full === "You're full" && z.over === null, tag + ': how full, in four steps');
    ok(Math.abs(z.x5 - 5) < 0.001 && Math.abs(z.lose - 18.18) < 0.01, tag + ': waiting and price-rise math');
    await page.locator('summary', { hasText: 'Are you full?' }).click(); await type('Hours of work you and your team can do', 60); await type('Hours the work you have now really takes', 55);
    await page.getByLabel('What stops you from doing more?').selectOption('me'); await type('Raise prices by (%)', 10); await type('What you keep of each sale now', 45);
    t = await txt(); ok(/Nearly full/.test(t) && /Hand off one job/.test(t) && /lose up to 18%/.test(t), tag + ': the full check answers on screen'); await shot('5-full');

    await page.getByLabel('What do you sell?').selectOption('spots'); await page.waitForTimeout(300); await type('Spots you have in a week', 200); await type('Spots filled in a usual week', 140);
    t = await txt(); ok(/70%/.test(t) && /fill the slow times/.test(t) && !/waiting lines/.test(t), tag + ': classes and tables count spots, not hours');

    // staying this size: made-up jobs
    const s = await page.evaluate(() => { const J = [{ n: 'A', pay: 100, hrs: 4, times: 4, ease: 3 }, { n: 'B', pay: 160, hrs: 4, times: 4, ease: 1 }, { n: 'C', pay: 60, hrs: 4, times: 4, ease: 2, helps: true }, { n: 'No hours', pay: 50 }];
      const f = aim => { const r = SSApp.goals.sortWork(J, aim); return { o: r.list.map(x => x.n).join(''), avg: r.avg, last: r.last.n, ask: r.ask }; }; return { pay: f('pay'), easy: f('easy'), goal: f('goal'), two: SSApp.goals.sortWork(J.slice(0, 2), 'pay').last }; });
    ok(s.pay.o === 'BAC' && Math.abs(s.pay.avg - 26.67) < 0.01 && s.pay.ask === 110, tag + ': sorted by pay, with the price that matches the average');
    ok(s.easy.o === 'ACB' && s.easy.ask === null && s.goal.o === 'CBA' && s.two === null, tag + ': sorted by ease or another goal; no push to drop a job that pays well, or with only two');
    await page.locator('summary', { hasText: 'Staying this size?' }).click();
    for (const [i, n, pay, hrs] of [[1, 'Lake house', 160, 4], [2, 'Office, weekly', 90, 2], [3, 'Big old house', 100, 5]]) { await tap('+ Add a job'); const c = page.getByRole('group', { name: 'Job ' + i, exact: true });
      for (const [l, v] of [['Job or customer', n], ['Pay each visit', pay], ['Hours each visit', hrs], ['Visits a month', 4]]) { await c.getByLabel(l).fill(String(v)); await c.getByLabel(l).press('Tab'); } }
    t = await txt(); ok(/Change Big old house first/.test(t) && /At \$160 a visit/.test(t), tag + ': says which job to reprice or let go first'); await shot('6-work');
    await page.getByLabel('What stops you from doing more?').selectOption('trust'); ok(/Hire someone you can trust, step by step/.test(await txt()), tag + ': trust worry leads to the hiring steps');

    // C. check-in and reminders
    await tap('Yes, save where I am'); ok((await page.evaluate(() => SSApp.state().household.goal.log.length)) === 1, tag + ': check-in saved');
    ok(!(await page.evaluate(() => SSApp.goals.due(SSApp.state().household.goal))), tag + ': not due right after');
    await page.evaluate(() => { SSApp.state().household.goal.log[0].d = '2020-01-01'; SSApp.save(true); });
    await go('owner', '#/goal'); ok(/Time to check in/.test(await txt()), tag + ': due again after three months');
    for (const s of ['household', 'heading', 'decide']) { await go('owner', '#/' + s); ok(/Your goal: Just big enough/.test(await txt()), tag + ': reminder on ' + s); }
    await go('owner', '#/grow'); ok(/Your goal/.test(await txt()), tag + ': listed under Grow');
    await go('owner', '#/goal'); await tap('Change my goal'); ok(/Question 1 of 8/.test(await txt()), tag + ': can change it'); await tap('Keep my goal as it was'); ok(/Where you are now/.test(await txt()), tag + ': or keep it');

    // D. other levels
    for (const tier of ['manager', 'staff']) { await go(tier, '#/goal'); ok(!/Where you are now|Question 1/.test(await txt()), tag + ': ' + tier + ' can\'t open it');
      await go(tier, '#/decide'); ok(!/Your goal:/.test(await txt()), tag + ': ' + tier + ' sees no reminder'); }
    ok(!errs.length, tag + ': no page errors ' + errs.slice(0, 3).join(' | '));
    await ctx.close();
  }
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All goal checks passed.'); process.exit(fails ? 1 : 0);
})();
