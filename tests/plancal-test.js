// Run: node tests/plancal-test.js [screenshot folder]
// Master calendar (#/calendar):
//   A. the cost: ten people at mixed pay, overtime past 40 in the Sunday to Saturday week, employer taxes with their
//      yearly limits, workers' comp, the owner's own hours, open shifts, people with no rate
//   B. a manager drags a shift with a mouse and with a finger: the full cost moves, the Schedule doesn't until Save,
//      Undo works, a shift another device changed is left alone, a day that is over refuses
//   C. the tap-to-edit way in, positions, moving an event, bills staying put
//   D. Front desk sees who works and what is coming, and no pay, bills or to-dos anywhere on the page
const fs = require('fs'),
  path = require('path');
const ROOT = path.join(__dirname, '..'),
  OUT = process.argv[2] || '';
const PC = require('../app/plancost.js');
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};
const near = (a, b) => Math.abs(a - b) < 0.005;

// ---------- A: the cost, checked by hand ----------
const day = i => '2027-03-' + String(7 + i).padStart(2, '0'); // Sunday March 7 2027
const sh = (who, i, start, end) => ({ id: who + i + start, who, date: day(i), start, end });
{
  const k = PC.weekCost({ shifts: [1, 2, 3, 4, 5].map(i => sh('Ann', i, '09:00', '18:00')), people: [{ n: 'Ann', rate: 10 }], ytd: { Ann: 20000 }, wc: 1 });
  ok(near(k.wages, 450) && near(k.otExtra, 25), '45 hours at $10: $450 wages plus $25 overtime extra');
  ok(near(k.fica, 475 * 0.0765) && near(k.unemployment, 0) && near(k.wc, 4.75), '7.65% on all of it; no unemployment tax past the yearly limits; comp at $1 per $100');
  ok(near(k.total, 475 + 36.3375 + 4.75), 'Full cost adds up to ' + k.total.toFixed(2));
  ok(k.byShift['Ann509:00'] > k.byShift['Ann109:00'], 'The overtime lands on the shift that goes past 40');
}
{
  const o = { shifts: [sh('Bo', 1, '10:00', '20:00')], people: [{ n: 'Bo', rate: 10 }], sui: 3.05, wc: 0 };
  ok(near(PC.weekCost(o).unemployment, 100 * 0.0365), 'Early in the year unemployment tax is on every dollar');
  ok(near(PC.weekCost({ ...o, ytd: { Bo: 6950 } }).unemployment, 50 * 0.006 + 100 * 0.0305), 'Federal unemployment stops at $7,000 partway through a shift');
}
{
  const k = PC.weekCost({ shifts: [sh('Boss', 1, '09:00', '17:00'), sh(null, 2, '10:00', '15:00'), sh('New', 3, '10:00', '12:00')], people: [{ n: 'Boss', owner: true }, { n: 'New', rate: 0 }, { n: 'Al', rate: 12 }] });
  ok(k.total === 0 && k.noRate.join() === 'New' && k.open.n === 1 && k.open.about > 60, 'Owner hours cost no wage; no pay rate and open shifts are both called out');
}
{
  const rates = [11, 13, 11, 12, 13, 15, 11, 12.5, 14, 11],
    long = [40, 40, 40, 20, 20, 20, 15, 12, 10, 8];
  const people = rates.map((rate, i) => ({ n: 'P' + i, rate })),
    shifts = [];
  long.forEach((h, i) => {
    for (let d = 1, left = h; left > 0; d++, left -= 8) shifts.push(sh('P' + i, d, '09:00', String(9 + Math.min(8, left)).padStart(2, '0') + ':00'));
  });
  const k = PC.weekCost({ shifts, people, wc: 1 }),
    wages = rates.reduce((a, r, i) => a + r * long[i], 0);
  ok(near(k.wages, wages) && k.otMin === 0 && near(k.total, wages * (1 + 0.0765 + 0.0365 + 0.01)), 'Ten people, 40 down to 8 hours, $11 to $15: $' + wages + ' in wages is really $' + k.total.toFixed(2));
  shifts.find(s => s.who === 'P3').who = 'P0';
  const m = PC.weekCost({ shifts, people, wc: 1 });
  ok(m.otMin === 480 && m.total > k.total, 'Giving a $12 shift to an $11 person already at 40 costs more, not less (+$' + (m.total - k.total).toFixed(2) + ')');
}
ok(near(PC.salesNeeded(450, 55), 1000), '$450 of costs with 55% going back into stock needs $1,000 of sales');

// ---------- B to D: in the demo app ----------
(async () => {
  let chromium;
  try {
    ({ chromium } = require('playwright'));
  } catch (e) {
    console.log('SKIP browser part: no playwright');
    return finish();
  }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const br = await chromium.launch();
  // Wednesday, so there are days on both sides of today in the week on screen
  const NOW = new Date('2027-03-10T10:00:00');
  const open = async (viewport, tier, touch) => {
    const c = await br.newContext({ viewport, hasTouch: !!touch, isMobile: !!touch, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
    await c.route('https://shop.test/**', rt => {
      let q = decodeURIComponent(new URL(rt.request().url()).pathname.replace(/^\/shop-steady/, ''));
      if (q.endsWith('/')) q += 'index.html';
      const f = path.join(ROOT, q);
      if (!fs.existsSync(f)) return rt.fulfill({ status: 404, body: 'nf' });
      rt.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
    });
    const page = await c.newPage();
    page.setDefaultTimeout(4000);
    page.errs = [];
    page.on('pageerror', e => page.errs.push(e.message));
    await page.clock.setFixedTime(NOW);
    await page.goto('https://shop.test/shop-steady/app/?demo#/home');
    await page.waitForFunction(() => window.SSPlanCal && window.SSShifts && SSApp.allLoaded() && SSApp.state().shifts);
    await page.evaluate(tier => {
      const S = SSApp.state(), x = S.shifts, site = S.site, D = i => '2027-03-' + String(7 + i).padStart(2, '0');
      if (window.SSRamp) SSRamp.setMode('expert');
      S.tier = tier;
      const crew = [['Alex', 11], ['Bea', 13], ['Cal', 11], ['Dee', 12], ['Eli', 13], ['Fay', 15], ['Gus', 11], ['Hal', 12.5], ['Ivy', 14], ['Jo', 11]];
      x.team[site] = crew.map(([n, rate], i) => ({ id: 't' + i, n, tier: i === 5 ? 'manager' : 'staff' })).concat({ id: 'o', n: 'Owner', tier: 'owner' });
      S.pay = { people: Object.fromEntries(crew.map(([n, rate], i) => ['t' + i, { rate }])) };
      const L = (x.sched[site] = []);
      const put = (who, days, start, end, pos) => days.forEach(d => L.push({ id: who + d, who, date: D(d), start, end, pos }));
      put('Alex', [1, 2, 3, 4, 5], '09:00', '17:00', 'Front desk'); put('Bea', [2, 3, 4, 5, 6], '10:00', '18:00', 'Front desk');
      put('Cal', [3, 5], '12:00', '18:00', 'Receiving'); put('Dee', [4, 6], '10:00', '15:00', 'Shelves and stock');
      put('Eli', [5], '14:00', '19:00', 'Front desk'); put('Fay', [1, 3, 6], '09:00', '17:00'); put('Gus', [6], '10:00', '15:00', 'Events');
      L.push({ id: 'open6', who: null, date: D(6), start: '15:00', end: '19:00', pos: 'Front desk' });
      x.punches[site] = [];
      x.team[site][2].can = ['Receiving'];
      S.receiving = [{ id: 'r1', site, ven: 'Penguin Random House', ref: '', status: 'ordered', eta: D(4), lines: [] }, { id: 'r2', site, ven: 'VIZ via Faire', ref: '', status: 'ordered', eta: D(5), lines: [] }];
      S.cal = [{ id: 'e1', site, date: D(6), time: '11:00', dur: 60, t: 'Story time', kind: 'event', note: '' }];
      S.people = S.people || {}; S.people.customers = S.people.customers || {}; S.people.customers[site] = [{ id: 'c1', n: 'Maya Thao', orders: [{ id: 'o1', item: 'The Hobbit', status: 'Ordered', needBy: D(5), price: 20, paid: 20, at: D(1) }] }];
      S.cashflow = S.cashflow || {}; S.cashflow[site] = { sales: 6000, bills: [{ id: 'b1', t: 'Electric bill', amt: 420, every: 'month', next: D(5) }] };
      S.duties = {}; S.duties[site] = { since: D(3), a: {}, done: {}, dates: {}, day: {}, off: {}, mine: [], seen: {}, todos: [{ id: 'td', t: 'Call the bank about the new card', due: D(4), done: '' }] };
      SSApp.save(true); location.hash = '#/calendar';
    }, tier);
    await page.waitForSelector('.pcboard');
    await page.waitForTimeout(300);
    return page;
  };
  const shot = async (page, name, full) => OUT && page.screenshot({ path: path.join(OUT, name + '.png'), fullPage: !!full });
  const saved = (page, id) => page.evaluate(id => { const s = SSShifts.plan.sched().find(s => s.id === id); return s ? s.who + ' ' + s.date + ' ' + s.start + ' ' + s.end : ''; }, id);
  const total = async page => +(await page.textContent('.pctotal')).replace(/[^\d.]/g, '');
  const mid = async loc => { const b = await loc.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  const chip = (page, id) => page.locator('.pc [data-id="' + id + '"]');
  const cell = (page, d, row) => page.locator('.pc [data-day="2027-03-' + d + '"][data-row="' + row + '"]');
  const mouse = async (page, from, to, hover) => {
    await from.scrollIntoViewIfNeeded();
    const a = await mid(from);
    await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move(a[0] + 8, a[1] + 8);
    const b = await mid(to); await page.mouse.move(...b, { steps: 6 });
    if (hover) await hover();
    await page.mouse.up(); await page.waitForTimeout(80);
  };

  // B: the owner on a computer
  let p = await open({ width: 1280, height: 1500 }, 'owner');
  let t = await p.textContent('main');
  ok(/Penguin Random House/.test(t) && /Story time/.test(t) && /Electric bill/.test(t) && /Call the bank about the new card/.test(t) && /needs The Hobbit/.test(t), 'Shifts, boxes, an event, a customer date, a bill and a to-do share one calendar');
  await shot(p, 'calendar-1-owner', true);
  const t0 = await total(p);
  let hint = '';
  // Eli's 5 hours go to Alex, who already has 40
  await mouse(p, chip(p, 'Eli5'), cell(p, 12, 'Alex'), async () => { hint = await p.textContent('.pcif'); await shot(p, 'calendar-2-dragging'); });
  const t1 = await total(p);
  ok(/Drop here: \+/.test(hint) && t1 > t0, 'Hovering says what the drop costs (' + hint + '); moving $13 hours to an $11 person past 40 costs more: ' + t0 + ' to ' + t1);
  ok(/5 h overtime/.test(await p.textContent('.pcgrid')), 'The overtime shows beside the person');
  ok(/already on/.test(await p.textContent('#toasttray')), 'Overlapping hours get a heads-up');
  ok((await saved(p, 'Eli5')).startsWith('Eli'), 'The Schedule is untouched while trying');
  await p.click('.pcbar button:has-text("Undo")');
  ok((await total(p)) === t0 && !(await p.locator('.pcbar.trying').count()), 'Undo steps back to the saved plan');
  await mouse(p, chip(p, 'Cal5'), cell(p, 11, 'Dee'));
  await p.click('.pcbar button:has-text("Save")');
  ok((await saved(p, 'Cal5')) === 'Dee 2027-03-11 12:00 18:00', 'Save writes the new day and person to the Schedule');
  ok(/Let them know: Cal, Dee/.test(await p.textContent('#toasttray')), 'Saving names who to tell');
  await p.click('#toasttray button:has-text("Undo")');
  ok((await saved(p, 'Cal5')) === 'Cal 2027-03-12 12:00 18:00', 'Undo after saving puts it back');
  await mouse(p, chip(p, 'Dee4'), cell(p, '08', 'Dee'));
  ok(/That day is over/.test(await p.textContent('#toasttray')) && !(await p.locator('.pcbar.trying').count()), 'A day that is over refuses the drop');
  await mouse(p, chip(p, 'Dee4'), cell(p, 12, 'Dee'));
  await p.evaluate(() => { SSShifts.plan.sched().find(s => s.id === 'Dee4').start = '11:00'; });
  await p.click('.pcbar button:has-text("Save")');
  ok((await saved(p, 'Dee4')) === 'Dee 2027-03-11 11:00 15:00' && /someone else changed it first/.test(await p.textContent('#toasttray')), 'A shift changed on another device meanwhile is left alone, and it says so');

  // C: the editor, positions, other things that move
  await chip(p, 'Bea6').click();
  ok(await p.locator('.pcsheet').isVisible(), 'A tap opens the editor');
  const c0 = await total(p);
  await p.locator('.pcsheet input[type=range]').nth(1).fill('240');
  ok((await total(p)) < c0 && /10am to 2pm/.test(await p.textContent('.pcsheet')), 'Sliding a shift shorter lowers the cost as it moves');
  await shot(p, 'calendar-3-editor');
  await p.keyboard.press('Escape');
  ok((await total(p)) === c0 && !(await p.locator('.pcsheet').count()), 'Escape puts it back');
  await p.click('button:has-text("By position")');
  await mouse(p, chip(p, 'Cal5'), cell(p, 12, 'Front desk'));
  ok(/isn't marked for Front desk/.test(await p.textContent('#toasttray')), 'A position someone is not marked for gets a heads-up');
  await shot(p, 'calendar-4-positions');
  await p.click('.pcbar button:has-text("Undo")');
  await mouse(p, chip(p, 'cal-e1'), p.locator('.pcrow:nth-child(2) [data-day="2027-03-12"]'));
  await p.click('.pcbar button:has-text("Save")');
  ok((await p.evaluate(() => SSApp.state().cal[0].date)) === '2027-03-12', 'An event drags to another day and saves');
  await p.click('#toasttray button:has-text("Undo")');
  ok((await p.evaluate(() => SSApp.state().cal[0].date)) === '2027-03-13', 'and Undo puts it back');
  await p.locator('.pcitem.bill').first().click();
  ok(/set by who you owe/.test(await p.textContent('.pcsheet')), 'A bill says why it stays put');
  await p.click('.pcsheet button:has-text("Close")');
  await p.click('.pc button:has-text("Month")');
  ok((await p.locator('.pcmonth [data-day]').count()) >= 28, 'The month shows every day');
  await shot(p, 'calendar-5-month');
  await p.evaluate(() => (location.hash = '#/calendar/list')); await p.waitForTimeout(200);
  ok(/Add to the calendar/.test(await p.textContent('main')), 'The store calendar list still adds events');
  ok(!p.errs.length, 'No page errors on the computer' + p.errs.join(' | '));

  // B by finger, on a tablet and a phone
  const finger = async (page, from, to, hold) => {
    await from.scrollIntoViewIfNeeded();
    const s = await page.context().newCDPSession(page), a = await mid(from), b = await mid(to);
    const send = (type, pt) => s.send('Input.dispatchTouchEvent', { type, touchPoints: pt ? [{ x: pt[0], y: pt[1] }] : [] });
    await send('touchStart', a); await page.waitForTimeout(hold ? 400 : 20);
    for (let i = 1; i <= 8; i++) { await send('touchMove', [a[0] + ((b[0] - a[0]) * i) / 8, a[1] + ((b[1] - a[1]) * i) / 8]); await page.waitForTimeout(16); }
    await send('touchEnd'); await page.waitForTimeout(150);
  };
  p = await open({ width: 1024, height: 768 }, 'manager', true);
  await finger(p, chip(p, 'Cal5'), cell(p, 12, 'Dee'), true);
  await p.click('.pcbar button:has-text("Save")');
  ok((await saved(p, 'Cal5')).startsWith('Dee 2027-03-12'), 'Tablet: hold with a finger, drag to another person, save');
  ok(!/Call the bank about the new card/.test(await p.textContent('main')), "A manager doesn't see the owner's to-dos");
  await shot(p, 'calendar-6-tablet');
  p = await open({ width: 390, height: 844 }, 'manager', true);
  await finger(p, chip(p, 'Bea4'), p.locator('.pcday[data-day="2027-03-12"] h3'), true);
  ok((await p.locator('.pcday[data-day="2027-03-12"] [data-id="Bea4"].changed').count()) === 1, 'Phone: hold and drag a shift to the next day');
  await shot(p, 'calendar-7-phone');
  await p.click('.pcbar button:has-text("Put all back")');
  const y0 = await p.evaluate(() => scrollY);
  await finger(p, chip(p, 'Bea4'), p.locator('.pcday[data-day="2027-03-10"] h3'), false);
  ok(!(await p.locator('.pcbar.trying').count()) && (await p.evaluate(() => scrollY)) !== y0, 'Phone: a quick swipe scrolls and moves nothing');
  // a swipe glides on for a moment, and a tap on a gliding page only stops it: wait until it is still, as a person would
  for (let was = -1, n = 0; n < 40; n++) {
    const y = await p.evaluate(() => scrollY);
    if (y === was) break;
    was = y;
    await p.waitForTimeout(150);
  }
  await chip(p, 'Bea4').tap();
  ok(await p.locator('.pcsheet').isVisible(), 'Phone: a tap opens the editor');
  await shot(p, 'calendar-8-phone-editor');
  ok((await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, 'Phone: nothing runs off the side');
  ok(!p.errs.length, 'No page errors by touch' + p.errs.join(' | '));

  // D: front desk
  for (const [name, size] of [['tablet', { width: 1024, height: 768 }], ['phone', { width: 390, height: 844 }]]) {
    p = await open(size, 'staff', true);
    t = await p.textContent('main');
    ok(/Bea/.test(t) && /Penguin Random House/.test(t) && /Story time/.test(t), 'Front desk (' + name + ') sees who works, boxes and events');
    ok(!/\$|cost|overtime|Electric bill|Payday|credit union/i.test(t), 'Front desk (' + name + ') sees no pay, cost, bills or to-dos');
    await finger(p, chip(p, 'Bea5'), chip(p, 'Bea3'), true);
    ok(!(await p.locator('.pcbar.trying').count()), 'Front desk (' + name + ") can't move shifts");
    await shot(p, 'calendar-9-frontdesk-' + name);
  }
  await p.evaluate(() => (location.hash = '#/home')); await p.waitForTimeout(300);
  ok((await p.locator('a[href="#/calendar"]').count()) > 0, 'Front desk has a way in from Home');
  await br.close();
  finish();
})().catch(e => {
  console.error(e);
  fails++;
  finish();
});
function finish() {
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
}
