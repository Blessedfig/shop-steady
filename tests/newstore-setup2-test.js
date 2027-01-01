// A new store's first screens, from four testers who set one up. Names and numbers are made up.
// Run: node tests/newstore-setup2-test.js [screenshot folder]
//   A. an invite that did not go out stays on screen through redraws until used; the next person starts blank
//   B. "Are your services taxed?" says it depends on the state, and never to pick No when unsure
//   C. "Are you open yet?": an answer is asked for; open now = no opening card; not open = the card with the days left
//      and nothing says to type today's sales; no answer (stores set up before) = as it was
//   D. Set it all up asks the hours (none filled in), and does not ask for a team that is there
//   E. Money says when no rent or bills are logged, and stops once one is
//   F. "Type today's sales" is on a manager's Today once
//   G. another kind of store never reads "Opening a bookstore"
const path = require('path');
const { open, ok, end, APP } = require('./helpers-signedin.js');

const OUT = process.argv[2] || '',
  REF = 'z'.repeat(20),
  STORE = { code: 'zed-9', url: `https://${REF}.supabase.co`, key: 'sb_publishable_zedzedzedzed' },
  ME = 'zed@zed.test';

(async () => {
  const facts = {},
    members = [{ email: ME, role: 'owner', name: 'Zed' }];
  let mailWorks = false;
  const keep = (k, val) => (facts[k] = { site: 'main', key: k, val, source: 'typed', at: '2026-12-30T12:00:00Z', by: ME });
  const x = await open({
    roles: { [ME]: 'owner' },
    docs: {},
    rpc: {
      facts_read: () => ({ rank: 4, facts: Object.values(facts), spaces: [], routines: [] }),
      fact_set: a => {
        if (a.p_val == null) delete facts[a.p_key];
        else keep(a.p_key, a.p_val);
        return true;
      },
      shopify_status: () => ({ connected: false }),
      set_pin: () => 'ok',
      list_members: () => members,
      set_member: a => {
        if (!members.some(m => m.email === a.p_email)) members.push({ email: a.p_email, role: a.p_role, name: a.p_name });
        return true;
      },
    },
  });
  const { p } = x,
    cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  await x.ctx.route(/\/functions\/v1\/invite-member/, r =>
    r.fulfill({
      status: mailWorks || r.request().method() === 'OPTIONS' ? 200 : 500,
      contentType: 'application/json',
      headers: cors,
      body: JSON.stringify(mailWorks ? { ok: true } : { error: 'mail is down' }),
    }),
  );
  const main = () => p.locator('main').innerText();
  const go = async hash => {
    await p.evaluate(hh => {
      if (location.hash === hh) SSApp.route();
      else location.hash = hh;
    }, hash);
    await p.waitForTimeout(900);
    return main();
  };
  const sync = async () => {
    await p.evaluate(() => {
      SSApp.keepTyped = true; // as sync.js does when something new arrives
      SSApp.route();
    });
    await p.waitForTimeout(400);
  };
  const shot = n => OUT && p.screenshot({ path: path.join(OUT, 'setup2-' + n + '.png'), fullPage: true });
  const step = n =>
    p.evaluate(k => {
      const s = SSApp.state();
      s.setup.main = s.setup.main || {};
      s.setup.main.quick = { step: k };
      SSApp.save(true);
    }, n);
  const tap = async t => {
    await p.locator('main .qs button', { hasText: t }).first().click();
    await p.waitForTimeout(700);
  };

  await x.blank();
  await p.evaluate(s => localStorage.setItem('stube-store', JSON.stringify(s)), STORE);
  await x.setLogin(ME, 3600, 'store:zed-9:', REF);
  await p.goto(APP);
  ok(await x.wait('in'), 'the new store opens');
  await p.waitForTimeout(1500);

  // ---------- B, C: step 1 ----------
  await step(0);
  let t = await go('#/start');
  await p.fill('main .qs input[aria-label="Business name"]', 'Zed Cleaning');
  await p.selectOption('main .qs select[aria-label="State the store is in"]', 'TX');
  await p.locator('main .qs .qstype[data-kind=cleaning]').click();
  t = await p.locator('main fieldset.svctax:not(.qsopen)').innerText();
  ok(/Are your services taxed in Texas\?/.test(t) && /Texas taxes cleaning a home/.test(t), 'B. Texas cleaning: it is taxed');
  ok(!/Usually no|Pick No/i.test(t), 'B. nobody is told to pick No');
  await p.selectOption('main .qs select[aria-label="State the store is in"]', 'MI');
  t = await p.locator('main fieldset.svctax:not(.qsopen)').innerText();
  ok(/It depends on the state.*Michigan's tax department/.test(t) && !/Texas/.test(t), 'B. another state: depends, and where to check');
  await shot('step1');
  await tap(/^Next$/);
  ok((await p.evaluate(() => !SSApp.state().setup.main.type)) && /Are you open yet\?/.test(await main()), 'C. Next asks for an answer first');
  await p.locator('main .qsopen label', { hasText: 'Open now' }).locator('input').check();
  await sync();
  ok(await p.locator('main .qsopen input[value=yes]').isChecked(), 'C. the answer is kept through a redraw');
  await tap(/^Next$/);
  ok(await p.evaluate(() => SSApp.state().setup.main.openNow && !SSApp.state().tax.notOpen && !SSApp.state().tax.opened), 'C. Open now, no day made up');
  ok(!(await p.evaluate(() => SSApp.openShop.notSelling())), 'C. an open store is not "opening"');
  ok(!/Stage 1 of/.test(await go('#/home')), 'C. and Today has no opening card');

  // not open yet, with a planned day
  await step(0);
  await go('#/start');
  ok(await p.locator('main .qsopen input[value=yes]').isChecked(), 'C. coming back shows the answer');
  await p.locator('main .qsopen label', { hasText: 'Not open yet' }).locator('input').check();
  const day = await p.evaluate(() => SSApp.addDays(SSApp.isoDay(new Date()), 12));
  await p.fill('main .qs input[aria-label="Day you plan to open"]', day);
  await tap(/^Next$/);
  ok(
    await p.evaluate(d => {
      const s = SSApp.state();
      return s.tax.planOpen === d && s.tax.notOpen === SSApp.isoDay(new Date()) && !s.setup.main.openNow && SSApp.books.notOpenYet();
    }, day),
    'C. Not open yet is saved as before, the planned day beside it',
  );
  await p.evaluate(() => {
    SSApp.state().setup.main.quick = { done: true };
    SSApp.registerLater(true);
  });
  t = await go('#/home');
  await shot('notopen');
  ok(/Opening in 12 days/.test(t) && /Stage \d of/.test(t), 'C. Today: "Opening in 12 days"');
  ok(!/type today's (sales|total)/i.test(t), 'C. and nothing to type for today');
  ok(/Opening your store/.test(t) && !/bookstore/i.test(t), 'G. a cleaning company opens "your store"');
  t = await go('#/openshop');
  ok(/Opening in 12 days/.test(t) && !/bookstore/i.test(t), 'G. nor does its page say bookstore');
  await p.evaluate(() => (SSApp.state().tax.planOpen = SSApp.addDays(SSApp.isoDay(new Date()), -2)));
  ok(/You planned to open on .*Open now, or a new day\?/.test(await go('#/home')), 'C. a planned day gone by asks');
  // a store set up before this was asked
  await p.evaluate(() => {
    const s = SSApp.state();
    s.tax = {};
    delete s.setup.main.openNow;
    SSApp.save(true);
  });
  ok(/Stage \d of/.test(await go('#/home')), 'C. no answer and no sales: as it was');

  // ---------- A ----------
  await step(2);
  await go('#/start');
  const add = async (n, pin, em, pay) => {
    await p.fill('main .qs input[aria-label="Their name"]', n);
    await p.fill('main .qs input[aria-label="Their PIN, 4 to 6 digits"]', pin);
    await p.fill('main .qs input[aria-label="Their email, optional"]', em);
    await p.fill('main .qs input[aria-label="Their hourly pay in dollars, optional"]', pay);
    await tap(/^Add$/);
    await p.waitForTimeout(1200);
  };
  await add('Ada', '4821', 'ada@zed.test', '15');
  ok((await p.locator('main .invitetrouble').count()) === 1, 'A. the invite did not go out: it says so');
  await sync();
  await sync();
  await shot('trouble');
  t = await main();
  ok(/Copy the invite link/.test(t) && /Try the email again/.test(t) && /Go on/.test(t), 'A. still there after two syncs');
  await tap(/^Go on$/);
  ok(!(await p.locator('main .invitetrouble').count()) && /Anyone else who helps you/.test(await main()), 'A. Go on goes on');
  await tap(/^Add another$/);
  const boxes = await p.$$eval('main .qs input:not([type=checkbox])', l => l.map(e => e.value));
  ok(boxes.length === 4 && boxes.every(v => v === ''), 'A. the next person starts blank ' + JSON.stringify(boxes));
  await add('Ben', '5932', 'ben@zed.test', '14');
  mailWorks = true;
  await tap(/^Try the email again$/);
  await sync();
  ok(!(await p.locator('main .invitetrouble').count()) && /Anyone else who helps you/.test(await main()), 'A. Try again that works closes it');

  // ---------- D ----------
  t = await go('#/easysetup');
  await shot('easy');
  ok((await p.inputValue('main input[aria-label="Opens"]')) === '' && !(await p.locator('main .easyday[aria-pressed=true]').count()), 'D. hours are asked, not guessed');
  ok(/Only you can do these/.test(t) && !/Add your team/.test(t), 'D. no asking for the team that is there');
  await p.locator('main .easyday', { hasText: 'Mon' }).click();
  await p.fill('main input[aria-label="Opens"]', '06:30');
  await sync();
  ok(
    (await p.inputValue('main input[aria-label="Opens"]')) === '06:30' &&
      (await p.locator('main .easyday[aria-pressed=true]').count()) === 1,
    'D. days and hours picked so far stay through a redraw',
  );
  await p.fill('main input[type=number]', '6');
  await p.locator('main button', { hasText: 'Set it all up' }).click();
  await p.waitForTimeout(600);
  ok(await p.evaluate(() => !SSApp.facts.get('hours.week')), 'D. no hours are saved until both are typed');
  await p.fill('main input[aria-label="Closes"]', '15:00');
  await p.locator('main button', { hasText: 'Set it all up' }).click();
  await p.waitForTimeout(900);
  ok((facts['hours.week'] || { val: {} }).val.mon + '' === '06:30,15:00', 'D. then they are saved as typed');

  // ---------- E, F ----------
  await p.evaluate(() => {
    const s = SSApp.state(),
      d = SSApp.isoDay(new Date());
    s.setup.main.quick = { done: true };
    s.tax = { opened: d };
    SSApp.save(true);
  });
  await go('#/home');
  await p.waitForTimeout(1200);
  t = await main();
  await shot('today');
  ok((t.match(/Type today's sales/g) || []).length === 1, 'F. "Type today\'s sales" once on Today');
  await p.evaluate(() => (SSApp.state().tier = 'manager'));
  await go('#/home');
  await p.waitForTimeout(1200);
  t = await main();
  ok((t.match(/Type today's sales/g) || []).length === 1, 'F. and once for a manager: ' + (t.match(/Type today's sales/g) || []).length);
  await p.evaluate(() => (SSApp.state().tier = 'owner'));
  await go('#/sales');
  await p.fill('main input[name=total]', '360');
  await p.locator('main form button[type=submit]').first().click();
  await p.waitForTimeout(900);
  await go('#/money');
  await p.waitForTimeout(3500);
  t = await main();
  await shot('money');
  ok((t.match(/No rent or bills logged yet/g) || []).length === 1, 'E. Money: no rent or bills logged yet, once');
  ok(!/Not in these numbers/.test(t), 'E. and not said twice another way');
  await p.evaluate(() => {
    const s = SSApp.state();
    s.exp = [{ id: 'e1', site: 'main', date: SSApp.isoDay(new Date()), cat: 'Rent or mortgage', payee: 'Oak St', amt: 100 }];
    SSApp.save(true);
  });
  await go('#/home');
  await go('#/money');
  await p.waitForTimeout(3500);
  ok(!/No rent or bills logged yet/.test(await main()), 'E. gone once rent is logged');
  ok(!x.errs.length, 'no page errors ' + x.errs.slice(0, 2).join(' | '));
  end();
})();
