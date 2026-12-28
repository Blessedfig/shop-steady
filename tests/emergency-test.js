// Run: node tests/emergency-test.js [screenshot folder]
// Shoplifting and shooter safety (Christian, Dec 9 2026): 4 lessons backed by graded sources, the staff Safety course
// additions, the new safety plan fields, and the one-page emergency plan to print.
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
  await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  const view = async (tier, hash) => { await page.evaluate(o => { const A = window.SSApp; A.state().tier = o.tier; A.save(true); A.fillSwitchers && A.fillSwitchers(); if (location.hash === o.hash) A.route(); else location.hash = o.hash; }, { tier, hash }); await page.waitForTimeout(300); };
  const txt = () => page.locator('main').innerText();
  const shot = n => page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true });

  // lessons
  const ids = await page.evaluate(() => window.SSEmergencyData.lessons);
  ok(ids.join() === 'caught,aftertheft,shooter,emergplan', '4 lessons (' + ids.join(', ') + ')');
  const back = await page.evaluate(ids => ids.map(id => { const l = SSBasicsData.lessons[id], x = SSEvidence.backing('lesson:' + id, {ev:l.ev, ch:l.ch}); return id + ':' + x.level + ':' + x.unchecked.length; }), ids);
  ok(back.every(s => /:0$/.test(s) && !/:none:/.test(s)), 'every lesson is backed and every source is graded ' + back.join(' '));
  for (const id of ids){ await view('owner', '#/lesson/' + id); const t = await txt();
    ok(/What the research says/.test(t), 'lesson ' + id + ' opens with its research box'); }
  await view('staff', '#/lesson/caught'); let t = await txt();
  ok(/ring that up/.test(t) && /Never grab/.test(t), 'caught: the offer script and never grab');
  await shot('emergency-lesson-caught-phone');
  await view('owner', '#/lesson/aftertheft'); t = await txt();
  ok(/\$300/.test(t) && /895\.035/.test(t) && /no charges/i.test(t), 'aftertheft: minor cap, parents, no-charges report');
  await view('staff', '#/lesson/shooter'); t = await txt();
  ok(/Run/.test(t) && /Hide/.test(t) && /empty open hands/.test(t) && !/carry/i.test(t.split('The research')[0]), 'shooter: run, hide, fight, police arrival, no carry advice');
  await shot('emergency-lesson-shooter-phone');
  await view('staff', '#/course/safety'); t = await txt();
  ok(/Someone pockets something/.test(t) && /If someone starts shooting/.test(t), 'staff Safety course has the 2 new steps');

  await view('owner', '#/safetyplan/edit');
  await page.locator('main input[name=address]').fill('800 Main St at Elm, front door on Main');
  await page.locator('main input[name=exits]').fill('Front door; side door on Elm');
  await page.locator('main input[name=hide]').fill('Back office, locks inside');
  await page.locator('main input[name=meet]').fill('Across the street by the bank');
  await page.locator('main input[name=upstairs]').fill('Guests upstairs: text them, knock');
  await page.locator('main form button[type=submit]').click(); await page.waitForTimeout(400);
  ok(await page.locator('main a[href="#/safetyprint"]').count() >= 1, 'safety plan links the one-page plan');
  await view('staff', '#/safetyprint'); t = await txt();
  ok(/800 Main St at Elm/.test(t) && /Back office, locks inside/.test(t) && /Across the street/.test(t) && /Run: get out/.test(t), 'printed plan shows the store\'s own places and the steps');
  await shot('emergency-plan-print-phone');
  await page.setViewportSize({ width: 1100, height: 900 }); await page.emulateMedia({ media: 'print' }); await shot('emergency-plan-print-paper');
  await page.emulateMedia({ media: 'screen' });
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
})();
