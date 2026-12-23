// Run: node tests/brokeit-test.js [screenshot folder]
// "I broke something" (Christian, Dec 10 2026): staff tell about a break with no blame, the owner thanks first, sorts
// it, shows the fix to the team, and sees what the break really costs after the write-off (still a loss).
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '/tmp';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, serviceWorkers: 'block', hasTouch: true });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let p = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(ROOT, p);
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSBroke && window.SSBrokeData && document.querySelector('main .view'));
  const view = async (tier, hash) => { await page.evaluate(o => { const A = window.SSApp; A.state().tier = o.tier; A.save(true); A.fillSwitchers && A.fillSwitchers(); if (location.hash === o.hash) A.route(); else location.hash = o.hash; }, { tier, hash }); await page.waitForTimeout(350); };
  const txt = () => page.locator('main').innerText();
  const shot = n => page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true });

  // the math: $1,000 at the Ripple default tax picture (28% once Wisconsin starts at 4.4%, PR 186) still costs about $720
  const m = await page.evaluate(() => { const r = SSBroke.defaultRate(), rip = Math.round(100 * Ripple.taxRate(Object.assign({}, Ripple.DEFAULTS)).all); return { r, rip, a: SSBroke.moneyOf(1000, 0, r), b: SSBroke.moneyOf(1000, 600, r), c: SSBroke.moneyOf(1000, 0, 0) }; });
  ok(m.r === m.rip && [28, 29].includes(m.r) && m.a.saved === m.r * 10 && m.a.real === 1000 - m.r * 10, '$1,000 break at the Ripple default (' + m.r + '%): write-off gives back $' + m.r * 10 + ', still out $' + (1000 - m.r * 10) + ' ' + JSON.stringify(m.a));
  ok(m.b.out === 400 && Math.abs(m.b.real - (400 - 4 * m.r)) < 0.01, 'insurance pays $600: only $400 is written off, still out $' + (400 - 4 * m.r));
  ok(m.c.real === 1000, 'no profit this year: the store is out the whole $1,000');

  // lessons
  const ids = await page.evaluate(() => SSBrokeData.lessons);
  ok(ids.join() === 'brokeit,brokereply', '2 lessons (' + ids.join(', ') + ')');
  const back = await page.evaluate(ids => ids.map(id => { const l = SSBasicsData.lessons[id], x = SSEvidence.backing('lesson:' + id, {ev:l.ev, ch:l.ch}); return id + ':' + x.level + ':' + x.unchecked.length; }), ids);
  ok(back.every(s => /:0$/.test(s) && !/:none:/.test(s)), 'every lesson is backed and every source is graded ' + back.join(' '));
  await view('staff', '#/lesson/brokeit'); let t = await txt();
  ok(/never punished/.test(t) && /photo/i.test(t) && /103\.455|written|in writing/.test(t), 'staff lesson: no-blame promise, photo first, pay rule');
  await view('owner', '#/lesson/brokereply'); t = await txt();
  ok(/\$720/.test(t) && /28%/.test(t) && /still a loss|not a refund/i.test(t) && /Thanks for telling me/.test(t), 'owner lesson: thanks first, 28%, $720, still a loss');
  ok(await page.evaluate(() => (SSBasicsData.learnAt.broke || []).length === 2 && !!SSWhy.screens.broke), 'the screen has its why line and both lessons in Learn this');

  // staff report
  await view('staff', '#/broke'); t = await txt();
  ok(/Our promise/.test(t) && /never come out of your pay/.test(t) && /Make it safe first/.test(t), 'staff see the promise and "make it safe first"');
  await page.locator('main input[name=what]').fill('glass on the front display case');
  await page.locator('main input[name=how]').fill('I turned with a box and bumped it');
  await page.locator('main input[name=unsafe]').check();
  await page.locator('main form button[type=submit]').click(); await page.waitForTimeout(400);
  t = await txt();
  ok(/What you told us/.test(t) && /glass on the front display case/.test(t) && /will answer here/.test(t), 'staff see their report waiting for an answer');
  await shot('broke-staff-phone');
  const staffSees = await page.evaluate(() => JSON.stringify(SSApp.state().handmoney || {}).includes('"broke"'));
  ok(!staffSees, 'nothing about sorting or money is written to the private area by a staff report');

  // owner answers
  await view('owner', '#/home');
  const needs = await page.evaluate(() => (window.SSAreas ? SSAreas.needs.flatMap(f => { try { return f() || []; } catch(e){ return []; } }) : []).map(n => n.t).join(' | '));
  ok(/1 break report to thank/.test(needs), 'the owner gets "1 break report to thank" (' + needs.slice(0, 120) + ')');
  await view('owner', '#/broke'); t = await txt();
  ok(/Reports to answer \(1\)/.test(t) && /Say thanks first/.test(t) && /isn.t safe yet/.test(t), 'owner sees the report, thanks first, and the unsafe warning');
  await page.getByRole('button', { name: 'Send thanks' }).click(); await page.waitForTimeout(350);
  await page.locator('main input[type=radio][value=mistake]').check(); await page.waitForTimeout(350);
  t = await txt();
  ok(/Thanked/.test(t) && /Only you and managers see this/.test(t), 'thanked, sorted as an honest mistake (private)');
  await page.locator('main details summary').first().click();
  const cost = page.locator('main details input[type=number]').first();
  await cost.fill('1000'); await page.waitForTimeout(200);
  t = await txt();
  ok(/Still a loss/.test(t) && t.includes('$' + (1000 - m.r * 10)) && t.includes('$' + m.r * 10) && t.includes((100 - m.r) + '¢'), 'money card: write-off gives back $' + m.r * 10 + ', still a loss of $' + (1000 - m.r * 10));
  ok(/Proof to keep/.test(t) && /103\.455/.test(t), 'money card lists the proof and the pay-deduction rule');
  await shot('broke-owner-money-phone');
  await page.getByRole('button', { name: /Log the receipt/ }).click(); await page.waitForTimeout(500);
  ok(await page.evaluate(() => location.hash) === '#/taxlog', 'Log the receipt opens Tax records');
  const pre = await page.evaluate(() => { const f = document.querySelector('main form input[name=payee]') && document.querySelector('main form input[name=payee]').form; return f ? {cat:f.cat.value, amt:f.amt.value, note:f.note.value} : null; });
  ok(pre && pre.cat === 'Repairs' && pre.amt === '1000' && /glass on the front display case/.test(pre.note), 'receipt form is filled in: Repairs, $1000, the note ' + JSON.stringify(pre));
  await page.locator('main form input[name=payee]').fill('Antigo Glass');
  await page.locator('main form input[name=payee]').evaluate(e => e.form.requestSubmit()); await page.waitForTimeout(500);
  const tagged = await page.evaluate(() => (SSApp.state().exp || []).filter(x => x.broke).length);
  ok(tagged === 1, 'the saved receipt is tied to the break');
  await view('owner', '#/broke');
  await page.locator('main details summary').first().click(); t = await txt();
  ok(/✓ The receipt or invoice/.test(t), 'the proof list ticks off the logged receipt');
  await page.locator('main input[placeholder^="e.g. move the case"]').fill('Moved the display case two feet from the door');
  await page.getByRole('button', { name: "It's done" }).click(); await page.waitForTimeout(350);
  t = await txt();
  ok(/Fixes we made after a break/.test(t) && /Moved the display case/.test(t) && /1 break told, 1 fix made/.test(t), 'the fix shows for the whole team');

  // the reporter sees the loop close
  await view('staff', '#/broke'); t = await txt();
  ok(/Thanks for telling me right away/.test(t) && /Fixed: Moved the display case/.test(t), 'the reporter sees the thanks and the fix');
  ok(!/Still a loss|Honest mistake:|\$7[12]0/.test(t), 'staff never see the money or how it was sorted');

  // the owner logs their own break: no thanks to wait for
  await view('owner', '#/broke');
  await page.locator('main input[name=what]').fill('the sandwich board sign');
  await page.locator('main form button[type=submit]').first().click(); await page.waitForTimeout(400);
  t = await txt();
  ok(/Owners break things too/.test(t) && !/Say thanks first/.test(t), 'the owner\'s own break is logged without waiting for thanks');
  await view('owner', '#/broke'); ok(!/\bnull\b/.test(await txt()), 'no stray "null" text on the screen');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
})();
