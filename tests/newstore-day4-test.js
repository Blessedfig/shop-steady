// Evenings, the first drawer count and a few words in a brand-new store (round 4, Jan 2 2027).
// Run: node tests/newstore-day4-test.js
//   A. 7 PM in Chicago is already tomorrow in UTC: the evening's drawer count, saves, decisions and logins keep their day
//   B. the same on the nights the clocks change, in Honolulu and in Tokyo
//   C. cash rung up before the first count: $146.00 counted with a $46.00 sale in it is a $100.00 start, counted once
//   D. the owner corrects the starting cash: the right box, the float from Drawer settings, and at once
//   E. a count-out opened in the morning does not keep "0.00" cash sales; "$75.00 was paid out." reads right
//   F. no float promised before one is set; no exemption form where there is no sales tax; the store code line
process.env.TZ = 'America/Chicago';
const { spawnSync } = require('child_process');
// The whole test runs at 7:05 PM on Saturday Jan 2, 2027 in Chicago (Jan 3, 01:05 in UTC), here and in the browser.
const Real = Date,
  ahead = Real.parse('2027-01-03T01:05:00Z') - Real.now();
global.Date = class extends Real {
  constructor(...a) {
    super(...(a.length ? a : [Real.now() + ahead]));
  }
  static now() {
    return Real.now() + ahead;
  }
};
const { open, ok, end } = require('./helpers-signedin.js');
const ago = m => new Date(Date.now() - m * 6e4).toISOString();
const team = [
  { id: 'o1', n: 'Pam Cole', tier: 'owner' },
  { id: 'l1', n: 'Eli Ray', tier: 'staff' },
];
const sale = (id, total, min) => ({
  id, no: id, at: ago(min), day: '2027-01-02', who: 'Pam Cole', lines: [{ t: 'Mug', qty: 1, price: total, tax: false }],
  sub: total, disc: 0, rate: 0, tax: 0, total, items: 1, pay: { method: 'Cash' }, refunds: [],
}); // prettier-ignore
const docs = (o = {}) => ({
  setup: {
    version: 1,
    data: { main: { name: 'Cedar Row', quick: { done: true }, type: 'bookstore', pos: 'none' } },
  },
  register: { version: 1, data: { sites: { main: { set: { kind: 'none' }, sales: o.sales || [], days: {} } } } },
  mods: { version: 1, data: { main: { sell: { on: true, tiers: ['staff', 'lead', 'manager', 'owner'] } } } },
  exp: { version: 1, data: [] },
  shifts: {
    version: 1,
    data: {
      v: 1, team: { main: team }, punches: { main: [{ id: 'p1', who: 'Eli Ray', in: ago(360), by: 'eli@t.local' }] },
      sched: { main: [] }, closed: { main: {} }, away: { main: [] }, opts: { main: {} },
    }, // prettier-ignore
  },
  till: { version: 1, data: { trained: { 'Eli Ray': { at: '2027-01-02' } }, sites: { main: o.till || {} } } },
});
const ZONE = `
  const fs = require('fs'), s = fs.readFileSync('app/shell.js', 'utf8');
  const pick = n => s.match(new RegExp('  const ' + n + ' = [\\\\s\\\\S]*?;\\\\n'))[0];
  const dayOf = new Function(pick('pad') + pick('isoDay') + pick('dayOf') + 'return dayOf;')();
  process.stdout.write(JSON.parse(process.argv[1]).map(dayOf).join(' '));`;
const inZone = (tz, list) =>
  spawnSync('node', ['-e', ZONE, JSON.stringify(list)], { env: { ...process.env, TZ: tz }, encoding: 'utf8', cwd: `${__dirname}/..` })
    .stdout;

(async () => {
  // ---------- B ----------
  // 2027 in the US: clocks go forward on Sunday March 14 and back on Sunday November 7, at 2 AM.
  // 11:30 PM CST on Mar 13 = 05:30Z on the 14th; 12:30 AM CST on the 14th = 06:30Z; 11:30 PM CDT on the 14th = 04:30Z on the 15th
  ok(
    inZone('America/Chicago', ['2027-03-14T05:30:00Z', '2027-03-14T06:30:00Z', '2027-03-15T04:30:00Z']) ===
      '2027-03-13 2027-03-14 2027-03-14',
    'B. the night the clocks go forward',
  );
  // 11:30 PM CDT on Nov 6 = 04:30Z on the 7th; 11:30 PM CST on the 7th = 05:30Z on the 8th
  ok(
    inZone('America/Chicago', ['2027-11-07T04:30:00Z', '2027-11-08T05:30:00Z']) === '2027-11-06 2027-11-07',
    'B. the night they go back',
  );
  ok(inZone('Pacific/Honolulu', ['2027-01-03T09:30:00+00:00']) === '2027-01-02', 'B. 11:30 PM in Honolulu');
  ok(inZone('Asia/Tokyo', ['2027-01-02T23:00:00Z']) === '2027-01-03', 'B. 8 AM in Tokyo is not yesterday');
  ok(inZone('America/Chicago', ['2027-01-02', '', 'x']) === '2027-01-02  x', 'B. a plain day stays as it is');

  const db = { roles: { 'pam@t.local': 'owner', 'eli@t.local': 'staff' }, docs: docs() };
  db.rpc = { my_name: (a, me) => (me.email === 'eli@t.local' ? 'Eli Ray' : 'Pam Cole') };
  const x = await open(db),
    { p } = x;
  // Playwright 1.49.1 notes the hour of this call and the page takes it off its own (real) clock: note the real hour
  const made = global.Date,
    time = made.now();
  global.Date = Real;
  await x.ctx.clock.install({ time });
  global.Date = made;
  const text = async () => (await p.locator('main').innerText()).replace(/\s+/g, ' ');
  const go = async h => {
    await p.evaluate(h => {
      location.hash = '#/x';
      location.hash = h;
    }, h);
    await p.waitForTimeout(900);
    return text();
  };
  // a busy test machine draws the page late: ask for the screen again until the part we need is there
  const until = async (h, sel) => {
    for (let i = 0; i < 15 && !(await p.$(sel)); i++) await go(h);
    await unfold();
  };
  const unfold = () => p.evaluate(() => document.querySelectorAll('main details').forEach(d => (d.open = true)));
  const fresh = async (who, o) => {
    db.docs = Object.assign({}, docs(o), (o || {}).more);
    await p
      .evaluate(async () => {
        localStorage.clear();
        for (const d of await window.__idb.databases()) window.__idb.deleteDatabase(d.name);
      })
      .catch(() => {});
    return x.start(who);
  };
  const session = n => p.evaluate(n => JSON.parse(JSON.stringify(SSApp.state().till.sites.main.sessions[n])), n || 0);
  const count = async c => {
    await until('#/till', 'main form[data-boxes^="Start"]');
    for (const k in c) await p.fill('main form[data-boxes^="Start"] input[name="' + k + '"]', String(c[k]));
    await p.click('main button:text-matches("Start my drawer|and start")');
    await p.waitForTimeout(500);
  };
  const finish = async (c, note) => {
    await go('#/till/out');
    await unfold();
    const f = p.locator('main form', { has: p.locator('button:has-text("Finish my drawer")') });
    for (const k in c) await f.locator('input[name="' + k + '"]').fill(String(c[k]));
    if (note) await p.fill('main input[name="outnote"]', note);
    for (let i = 0; i < 4 && !(await session()).closeAt; i++) {
      await p.click('main button:has-text("Finish my drawer")');
      await p.waitForTimeout(400);
    }
    return session();
  };

  // ---------- A ----------
  const evening = {
    id: 's1', site: 'main', who: 'Eli Ray', inAt: ago(360), inTotal: 100, inWant: 100, events: [], sales: 20, refunds: 0,
    closeAt: ago(10), closedBy: 'Eli Ray', outTotal: 120, expected: 120, diff: 0, left: 100, toSafe: 20,
  }; // prettier-ignore
  ok(await fresh('pam@t.local', { till: { float: 100, sessions: [evening] } }), 'A. the owner is in');
  ok((await p.evaluate(() => new Date().getHours() + ' ' + new Date().toISOString().slice(0, 10))) === '19 2027-01-03', 'A. the browser is at 7 PM in Chicago, Jan 3 in UTC');
  let t = await go('#/drawerlog');
  ok(/Jan 2, 2027/.test(t) && !/Jan 3/.test(t), 'A. All drawer counts: the evening shift is under Jan 2');
  await p.evaluate(() => {
    const S = SSApp.state(),
      now = new Date().toISOString(),
      hb = ((S.handbook = S.handbook || {})[S.site] = S.handbook[S.site] || {});
    hb.awayLog = [{ id: 'd1', sit: 'refund', by: SSApp.me(), at: now, amt: 12, ok: true, how: 'full', paid: 'cash' }];
    hb.awayLog.push({ ...hb.awayLog[0], id: 'd2', at: new Date(Date.now() - 2 * 36e5).toISOString() }); // 5:05 PM
  });
  ok(/Saved by you today \(2/.test(await go('#/home')), 'A. Saved by you today counts 5 PM and 7 PM together');
  ok(/What you asked or decided today/.test(await go('#/away')) && (await p.locator('section[aria-label="What you asked or decided today"] li, section[aria-label="What you asked or decided today"] .item').count()) >= 2, 'A. What you asked or decided today is still there at 7 PM'); // prettier-ignore
  await p.evaluate(() => (SSApp.state().shifts.punches.main[0].in = '2027-01-02T01:30:00.000Z')); // 7:30 PM on Jan 1
  const facts = await p.evaluate(() => SSApp.loginFacts({ email: 'eli@t.local', role: 'staff', name: 'Eli Ray' }).textContent);
  ok(/Last clock-in from their phone: Jan 1/.test(facts), 'A. Team logins: a Jan 1 evening clock-in says Jan 1: ' + facts);

  // ---------- C ----------
  // $46.00 rung up in cash, then the first count: $146.00 in the drawer. Started with 146 - 46 = $100.00.
  // At closing: 100 + 46 = 146 should be there. 146 counted: balanced; 100 stays, 46 to the safe.
  await fresh('pam@t.local', { sales: [sale('r1', 46, 1)] });
  await count({ b100: 1, b20: 2, b5: 1, b1: 1 });
  t = await text();
  ok(/Saved as your starting cash: \$100\.00\. Right\?/.test(t) && /\$46\.00 of it is cash rung up here/.test(t), 'C. the sale is taken off the starting cash, and it says so');
  let s = await finish({ b100: 1, b20: 2, b5: 1, b1: 1 });
  ok(s.sales === 46 && s.diff === 0 && s.left === 100 && s.toSafe === 46, 'C. counted once: ' + [s.sales, s.diff, s.left, s.toSafe]);
  // The second shift: $100.00 left, $10.00 rung up before the count, $110.00 in the drawer: it matches.
  await p.evaluate(x => SSApp.state().register.sites.main.sales.push(x), sale('r2', 10, 0));
  await p.evaluate(() => (SSApp.state().register.sites.main.sales[1].at = new Date().toISOString()));
  await count({ b100: 1, b10: 1 });
  s = await session(1);
  ok(s && s.inTotal === 100 && s.inWant === 100 && s.inRung === 10, 'C. the next count-in: $100.00 to start and $10.00 of sales');

  // ---------- D ----------
  await fresh('pam@t.local');
  await count({ b100: 1, b20: 2, b5: 1, b1: 1 }); // $146.00, nothing rung up
  await p.click('main button:has-text("No, fix it")');
  ok(/Starting cash, without any sales/.test(await p.locator('main .recountin label').innerText()), 'D. "No, fix it" asks for the starting cash');
  await unfold();
  await p.fill('main input[name="float"]', '100');
  await p.locator('main form', { has: p.locator('input[name="float"]') }).locator('button').click();
  await p.waitForTimeout(500);
  t = await text();
  ok(/Your starting cash is now \$100\.00/.test(t) && !/Saved as your starting cash: \$146/.test(t), 'D. a float set in Drawer settings ends the $146 question');
  await p.click('main .firstfloat button:has-text("$100.00")');
  await p.waitForTimeout(400);
  s = await session();
  ok(s.inTotal === 100 && s.fixes[0].was === 146 && !(await p.$('main .firstfloat')), 'D. today starts at $100.00 too, and the first number is kept');
  // $75.00 paid out, $46.00 of cash sales: 100 + 46 - 75 = 71 should be there
  await p.evaluate(x => {
    SSApp.state().register.sites.main.sales.push({ ...x, at: new Date().toISOString() });
    SSApp.state().till.sites.main.sessions[0].events.push({ id: 'e1', k: 'payout', amt: 75, note: 'help', at: new Date().toISOString() });
  }, sale('r3', 46, 0));
  await go('#/till');
  await unfold();
  await p.fill('main .startwrong input', '90');
  await p.click('main .startwrong button');
  await p.waitForTimeout(400);
  ok((await session()).inTotal === 90 && !/A manager sees both/.test(await text()), "D. the owner's own correction applies at once");
  await unfold();
  await p.fill('main .startwrong input', '100');
  await p.click('main .startwrong button');
  s = await finish({ b50: 1, b20: 1, b1: 1 });
  ok(s.diff === 0 && s.expected === 71, 'D. $71.00 counted, balanced: ' + [s.expected, s.diff]);
  t = await text();
  ok(/\$75\.00 was paid out\./.test(t) && !/It \$75/.test(t), 'E. "$75.00 was paid out." with no stray "It"');

  // ---------- E ----------
  await fresh('pam@t.local', { till: { float: 100, sessions: [] } });
  await count({ b100: 1 });
  await go('#/till/out');
  await unfold();
  await p.locator('main form', { has: p.locator('button:has-text("Finish my drawer")') }).locator('input[name="b20"]').fill('1'); // a look in the morning
  await p.evaluate(x => SSApp.state().register.sites.main.sales.push({ ...x, at: new Date().toISOString() }), sale('r4', 23.47, 0));
  // 100 + 23.47 = 123.47
  s = await finish({ b100: 1, b20: 1, b1: 3, c25: 1, c10: 2, c1: 2 });
  ok(s.sales === 23.47 && s.diff === 0, 'E. the day\'s $23.47 is filled in, not the morning\'s 0.00: ' + [s.sales, s.diff]);

  // a clerk still waits for the manager
  await fresh('eli@t.local', { till: { float: 100, sessions: [{ ...evening, closeAt: undefined, outTotal: undefined, inAt: ago(30) }] } });
  await until('#/till', 'main .startwrong');
  await p.fill('main .startwrong input', '90');
  await p.click('main .startwrong button');
  await p.waitForTimeout(400);
  s = await session();
  ok(s.inTotal === 100 && s.inSays.amt === 90, 'D. a clerk\'s word on it waits for a manager, as before');

  // ---------- F ----------
  await fresh('pam@t.local');
  t = await go('#/till');
  ok(/One count of every bill and coin/.test(t) && !/150\.00 float/.test(t), 'F. no $150.00 float before anyone set one');
  await fresh('pam@t.local', { till: { float: 120, sessions: [] } });
  ok(/takes off the \$120\.00 float itself/.test(await go('#/till')), 'F. a float that is set is named');
  const state = code =>
    p.evaluate(async code => {
      await SSApp.facts.set('business.state', code, { site: SSApp.state().site });
      await new Promise(r => setTimeout(r, 300));
      SSApp.stateLayer();
    }, code);
  const rule = () => p.evaluate(() => window.SSReferee.RULES.find(r => r[0] === 'taxexempt')[2]);
  await state('NE');
  ok(/Nebraska's sales tax exemption form/.test(await rule()), 'F. Nebraska still has its form');
  ok(/tax-exempt/i.test((await go('#/rules'), await p.locator('main').textContent())), 'F. and its starter rule');
  await state('NH');
  ok(/New Hampshire has no sales tax/.test(await rule()) && !/exemption form|with tax/.test(await rule()), 'F. New Hampshire: ' + (await rule()));
  ok(!/tax-exempt|exemption form/i.test((await go('#/rules'), await p.locator('main').textContent())), 'F. and it is not offered as a starter rule');
  await x.ctx.route(/\/auth\/v1\/token\?grant_type=password/, r =>
    r.fulfill({
      status: r.request().method() === 'OPTIONS' ? 204 : 400,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
      body: JSON.stringify({ code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' }),
    }),
  );
  await p.evaluate(() => localStorage.clear());
  await p.goto(x.APP);
  await x.wait('gate');
  await p.fill('#email', 'nell@t.local');
  await p.fill('#password', 'right-password-1');
  await p.click('#pwForm button[type=submit]');
  await x.wait('said', 'do not match');
  ok(/Store code missing\? It's in your invitation email/.test(await p.innerText('#gateMsg')), 'F. a miss with no store code says where the code is');
  ok(!x.errs.length, 'no page errors ' + x.errs.slice(0, 3));
  await x.b.close();
  end();
})().catch(e => {
  console.error(e);
  process.exit(1);
});
