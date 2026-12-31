// Run: node tests/sched-w8-test.js [screenshot folder]
// Schedule fixes from bot wave 8 (Dec 24; zv322 #1, zv319 #6; council r125 group E), in the demo app:
//   1. after a refused shift (under 16), Day, Who and times stay as picked, also after a redraw; a save says
//      "Saved: who, day, time"
//   2. Planned hours count open (unassigned) shifts on their own line
//   3. the owner can be picked in Who, with no wage and no overtime chip
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const pickDay = async (f, d) => { while (await f.locator('input[name=rep]:checked').count()) await f.locator('input[name=rep]:checked').first().uncheck(); await f.locator('input[name=rep][value="' + d + '"]').check(); }; // anchor 10: the day boxes are the Day

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP browser part: no playwright'); return done(); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  const go = async hash => { await page.evaluate(x => { location.hash = x; }, hash); await page.waitForTimeout(700); };
  const txt = () => page.innerText('main');
  await go('#/schedule'); await page.waitForSelector('text=Add a shift', { timeout: 10000 });
  // an empty schedule, Sam marked under 16
  await page.evaluate(() => { const s = SSApp.state(); s.shifts.sched[s.site] = []; (s.shifts.team[s.site] || []).forEach(p => { if (/^Sam/.test(p.n)) p.under16 = true; }); SSApp.save(true); SSApp.route(); });
  await page.waitForTimeout(600);
  // next week, so the dates are always ahead; Wednesday is a school day unless it falls in summer or a holiday
  await page.locator('button[aria-label="Next week"]').click(); await page.waitForTimeout(600);
  const wk = await page.evaluate(() => { const t = SSApp.isoDay(new Date()), d = new Date(t + 'T12:00:00'); return SSApp.addDays(t, 7 - d.getDay()); });
  const thu = await page.evaluate(w => SSApp.addDays(w, 4), wk), fri = await page.evaluate(w => SSApp.addDays(w, 5), wk);
  const form = () => page.locator('form', { hasText: 'Add a shift' });
  const vals = () => form().evaluate(f => [[...f.querySelectorAll('input[name=rep]:checked')].map(b => b.value).join(',')].concat(['start', 'end', 'who'].map(n => f.querySelector('[name=' + n + ']').value)));
  const count = () => page.evaluate(() => { const s = SSApp.state(); return s.shifts.sched[s.site].length; });
  let toastT = '';
  const lastToast = async () => { toastT = await page.evaluate(() => { const l = [...document.querySelectorAll('.toast')]; return l.length ? l[l.length - 1].textContent : ''; }); return toastT; };

  // 1. a refused shift keeps what was picked
  await pickDay(form(), thu);
  await form().locator('input[name=start]').fill('07:00'); await form().locator('input[name=end]').fill('20:30');
  await form().locator('select[name=who]').selectOption('Sam (sample)');
  await form().locator('button[type=submit]').click(); await page.waitForTimeout(500); await lastToast();
  ok(await count() === 0 && /under 16/.test(toastT), 'a 7 AM to 8:30 PM shift for Sam (under 16) is refused (' + toastT + ')');
  ok(JSON.stringify(await vals()) === JSON.stringify([thu, '07:00', '20:30', 'Sam (sample)']), 'after the refusal Day, times and Who stay as picked: ' + (await vals()).join(','));
  await page.evaluate(() => { SSApp.keepTyped = true; SSApp.route(); }); await page.waitForTimeout(800); // a sync redraw
  ok(JSON.stringify(await vals()) === JSON.stringify([thu, '07:00', '20:30', 'Sam (sample)']), 'a redraw keeps them too: ' + (await vals()).join(','));
  await form().locator('input[name=end]').fill('10:00'); await form().locator('button[type=submit]').click(); await page.waitForTimeout(600); await lastToast();
  const saved = await page.evaluate(() => { const s = SSApp.state(); return s.shifts.sched[s.site][0]; });
  ok(saved && saved.date === thu && saved.who === 'Sam (sample)' && saved.end === '10:00', 'the fixed shift saves on the day and person picked');
  ok(/^Saved: Sam, \w{3} /.test(toastT) && /7am to 10am/.test(toastT), 'the save says what was saved (' + toastT + ')');
  ok(/Saved: Sam, /.test(await form().innerText()), 'the form shows the Saved line after the redraw');

  // 2. open shifts count in Planned hours
  await pickDay(form(), fri);
  await form().locator('input[name=start]').fill('12:00'); await form().locator('input[name=end]').fill('16:30');
  await form().locator('select[name=who]').selectOption('');
  await form().locator('button[type=submit]').click(); await page.waitForTimeout(600); await lastToast();
  let t = await txt();
  ok(/Saved: Open shift, /.test(toastT), 'an open shift saves as "Saved: Open shift, ..." (' + toastT + ')');
  ok(/Unassigned \(open shifts\): 4\.5 h/.test(t), 'Planned hours counts the open shift: "Unassigned (open shifts): 4.5 h"');

  // 3. the owner in Who
  const opts = await form().locator('select[name=who] option').allTextContents();
  ok(opts.some(o => /^Owner \(no wage\)$/.test(o)), 'Who lists the owner, with no wage: ' + opts.join(' | '));
  await pickDay(form(), wk);
  await form().locator('input[name=start]').fill('09:00'); await form().locator('input[name=end]').fill('13:00');
  await form().locator('select[name=who]').selectOption('Owner');
  await form().locator('button[type=submit]').click(); await page.waitForTimeout(600);
  t = await txt();
  ok(await page.evaluate(() => { const s = SSApp.state(); return s.shifts.sched[s.site].some(x => x.who === 'Owner'); }), 'the owner\'s shift is saved');
  ok(/Owner: 4 h \(no wage\)/.test(t), 'Planned hours shows the owner\'s hours, marked no wage');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'sched-w8-phone.png'), fullPage: true });
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close(); done();
})().catch(e => { console.error(e); process.exit(1); });
function done(){ console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0); }
