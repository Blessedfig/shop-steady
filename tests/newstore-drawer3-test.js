// The cash drawer of a brand-new store with no register (round 3, Jan 1 2027).
// Run: node tests/newstore-drawer3-test.js
//   A. the first count is asked back ("Saved as your starting cash: $350.00. Right?") and fixing it fixes the float
//   B. cash paid out before the first count is not added to the float: $100 counted stays a $100 float
//   C. a staff login never tries to save the drawer settings, and still works from the first count
//   D. the owner corrects a count-in: float, flags, Today, the passed-on note and the history all agree
//   E. a wrong starting count found late: the clerk says so, the number stays, a manager puts it right in one tap
//   F. small lines: rung up here, an empty day, no register steps, one "The", deposits
//   G. Quick start step 1 keeps the typed tax rate when the page is loaded again
const { open, ok, end } = require('./helpers-signedin.js');
const pad = n => String(n).padStart(2, '0'),
  iso = d => [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-'),
  today = iso(new Date()),
  ago = m => new Date(Date.now() - m * 6e4).toISOString();
const team = [
  { id: 'o1', n: 'Olive Hart', tier: 'owner' },
  { id: 'l1', n: 'Lee Park', tier: 'staff' },
];
const docs = site => ({
  setup: { version: 1, data: { main: { name: 'Pebble', quick: { done: true }, type: 'bookstore', pos: 'none' } } },
  register: { version: 1, data: { sites: { main: { set: { kind: 'none' }, sales: [], days: {} } } } },
  mods: { version: 1, data: { main: { sell: { on: true, tiers: ['staff', 'lead', 'manager', 'owner'] } } } },
  exp: { version: 1, data: [] },
  shifts: {
    version: 1,
    data: {
      v: 1,
      team: { main: team },
      punches: { main: [{ id: 'p1', who: 'Lee Park', in: ago(300) }] },
      sched: { main: [] },
      closed: { main: {} },
      away: { main: [] },
      opts: { main: {} },
    },
  },
  till: { version: 1, data: { trained: { 'Lee Park': { at: today } }, sites: { main: site || {} } } },
});
const SETTINGS = ['allow', 'float', 'cap', 'mode'];

(async () => {
  const roles = { 'olive@t.local': 'owner', 'lee@t.local': 'staff' };
  const db = { roles, docs: docs() };
  // what till_keep() in supabase/secure.sql does with the settings from a login below manager
  let tried = 0;
  db.rpc = {
    my_name: (a, me) => (me.email === 'lee@t.local' ? 'Lee Park' : 'Olive Hart'),
    save_doc_kept: (a, me) => {
      const d = db.docs[a.p_key],
        v = d ? d.version : 0;
      if (d && v !== (a.p_base || 0)) return { v: -v };
      let kept = false;
      const data = JSON.parse(JSON.stringify(a.p_data));
      if (a.p_key === 'till' && roles[me.email] === 'staff') {
        const was = ((d.data || {}).sites || {}).main || {},
          now = data.sites.main;
        SETTINGS.forEach(k => {
          if (JSON.stringify(now[k]) === JSON.stringify(was[k])) return;
          kept = true;
          if (k === 'float') tried++;
          if (k in was) now[k] = was[k];
          else delete now[k];
        });
      }
      db.docs[a.p_key] = { data, version: v + 1 };
      db.saves.push(a.p_key);
      return { v: v + 1, kept, data: kept ? data : null };
    },
  };
  const x = await open(db),
    { p } = x;
  const text = async () => (await p.locator('main').innerText()).replace(/\s+/g, ' ');
  const go = async h => {
    await p.evaluate(h => {
      location.hash = '#/x';
      location.hash = h;
    }, h);
    await p.waitForTimeout(900);
    return text();
  };
  const sent = async () => {
    await p.evaluate(() => SSApp.sync.push());
    await x.wait('saved');
    await p.waitForTimeout(400);
  };
  const fresh = async (who, site) => {
    Object.assign(db.docs, docs(site));
    await p.evaluate(async () => {
      localStorage.clear();
      for (const d of await window.__idb.databases()) window.__idb.deleteDatabase(d.name);
    }).catch(() => {});
    return x.start(who);
  };
  const unfold = () => p.evaluate(() => document.querySelectorAll('main details').forEach(d => (d.open = true)));
  const atOut = async () => {
    await sent();
    await go('#/till/out');
    await unfold();
  };
  const st = () => p.evaluate(() => JSON.parse(JSON.stringify(SSApp.state().till.sites.main)));
  const count = async c => {
    for (const k in c) await p.fill('main input[name="' + k + '"]', String(c[k]));
    await p.click('main button:text-matches("Start my drawer|and start")');
    await p.waitForTimeout(500);
  };

  // ---------- A ----------
  ok(await x.start('olive@t.local'), 'A. the owner is in');
  await go('#/till');
  await unfold();
  await count({ b20: 14, b10: 3, b5: 5, b1: 10, c25: 20 }); // 280 + 30 + 25 + 10 + 5 = 350
  let t = await text();
  ok(/Saved as your starting cash: \$350\.00\. Right\?/.test(t), 'A. the first count is asked back');
  ok(!/It matches/.test(await p.locator('body').innerText()), 'A. nothing to match, so it does not say "It matches"');
  ok((await st()).float === 350, 'A. the float is the count');
  await p.click('main button:has-text("No, fix it")');
  await p.fill('main .recountin input', '150');
  await p.click('main button:has-text("Save the recount")');
  await p.waitForTimeout(500);
  t = await text();
  ok(/Counted in: \$150\.00/.test(t) && !/short at the start/.test(t), 'A. fixed: counted in $150.00, not short');
  ok(/Saved as your starting cash: \$150\.00/.test(t), 'A. and the starting cash says $150.00');
  let s = await st();
  ok(s.float === 150 && s.sessions[0].recount.was === 350, 'A. float 150; the first number is kept');
  ok(/first typed \$350\.00, then \$150\.00/.test(t), 'A. the screen says both numbers');

  // ---------- B ----------
  // Yesterday $12 went out for used books. Today $100.00 is in the drawer. The float is $100.
  // Count-out: 100 in the drawer + 18.50 of cash sales = 118.50. Leave 100, deposit 18.50.
  await fresh('olive@t.local', { held: [{ id: 'h1', k: 'payout', amt: 12, at: ago(900), by: 'Olive Hart', note: 'used books' }] });
  await go('#/till');
  await unfold();
  await count({ b20: 5 });
  s = await st();
  ok(s.float === 100, 'B. $100.00 counted, $12 paid out yesterday: float ' + s.float);
  await atOut();
  await p.fill('main input[name="sales"]', '18.50');
  const out = p.locator('main form', { has: p.locator('button:has-text("Finish my drawer")') });
  await out.locator('input[name="b20"]').fill('5');
  await out.locator('input[name="b10"]').fill('1');
  await out.locator('input[name="b5"]').fill('1');
  await out.locator('input[name="b1"]').fill('3');
  await out.locator('input[name="c25"]').fill('2');
  for (let i = 0; i < 3 && !(await st()).sessions[0].closeAt; i++) {
    await p.click('main button:has-text("Finish my drawer")');
    await p.waitForTimeout(500);
  }
  s = (await st()).sessions[0];
  ok(s.left === 100 && s.toSafe === 18.5 && s.diff === 0, 'B. leave $100.00, deposit $18.50, balanced: ' + [s.left, s.toSafe, s.diff]);

  // ---------- C ----------
  // the owner's phone has been on Today: 150 is there as a stand-in, still to be asked
  await fresh('lee@t.local', { float: 150, floatAsk: true, cap: 300, allow: 5, sessions: [] });
  const said = [];
  await p.exposeFunction('__said', m => said.push(m));
  await p.evaluate(() =>
    new MutationObserver(l => l.forEach(m => m.addedNodes.forEach(n => window.__said(n.textContent || '')))).observe(document.body, { childList: true, subtree: true }),
  );
  await go('#/till');
  await unfold();
  await count({ b20: 10 });
  t = await text();
  ok(/Saved as your starting cash: \$200\.00\. Right\?/.test(t), 'C. a clerk’s first count is asked back too');
  await sent();
  for (const h of ['#/home', '#/checklists', '#/till', '#/needowner', '#/till', '#/home']) await go(h);
  await sent();
  ok(tried === 0, 'C. the staff login never sent a float (' + tried + ')');
  ok(!said.some(m => /Not changed: the drawer settings/.test(m)), 'C. and never says "Not changed: the drawer settings"');
  ok(db.docs.till.data.sites.main.sessions.length === 1, 'C. the count itself is saved');
  t = await go('#/till');
  ok(/Counted in: \$200\.00/.test(t), 'C. it still shows');
  // the owner's device takes the count over
  const owner = async () => {
    await x.start('olive@t.local');
    await p.evaluate(() => {
      SSApp.state().tier = 'owner'; // this browser last showed Lee's level
      SSApp.save(true);
    });
  };
  await owner();
  await go('#/till');
  await p.evaluate(() => SSApp.save());
  await sent();
  ok(db.docs.till.data.sites.main.float === 200, 'C. the owner’s device makes it the float: ' + db.docs.till.data.sites.main.float);

  // ---------- D ----------
  // Lee typed 350 for 150. Cash sales 41.13. First count-out 191.13, recount 190.13.
  // Should be 350 + 41.13 = 391.13: $200.00 short, then $201.00 short. With 150: 191.13, so 190.13 is $1.00 short.
  const day1 = () => ({
    id: 's1', site: 'main', who: 'Lee Park', closedBy: 'Lee Park', inAt: ago(400), closeAt: ago(30),
    inTotal: 350, inWant: 350, inCount: { b20: 14 }, firstIn: true, events: [], sales: 41.13, refunds: 0,
    outTotal: 190.13, expected: 391.13, diff: -201, left: 190.13, toSafe: 0, outNote: 'I do not know why',
    recountOut: { was: 191.13, wasAt: ago(30), at: ago(28), by: 'Lee Park', want: 391.13 },
  });
  await fresh('olive@t.local', { float: 350, floatFrom: 's1', cap: 300, allow: 5, sessions: [day1()] });
  await p.evaluate(at => {
    const S = SSApp.state();
    S.handoff = [{ id: 'n1', site: 'main', by: 'Lee Park', at, numbers: 'Cash sales $41.13. Drawer $201.00 short. Store credit given: $20.27 (1).', seen: {} }];
    SSApp.save();
  }, ago(20));
  t = await go('#/home');
  ok(/1 count short past the limit/.test(t), 'D. before: Today has the short count');
  t = await go('#/drawerlog');
  ok(/recounted from \$200\.00 short to \$201\.00 short/.test(t), 'D. the recount, as it was');
  await p.evaluate(() => document.querySelectorAll('main details.drawerfix').forEach(d => (d.open = true)));
  await p.selectOption('main .drawerfix select', 'in');
  await p.fill('main .drawerfix input[type=number]', '150');
  await p.fill('main .drawerfix input[type=text]', 'typed 14 twenties for 4');
  await p.click('main .drawerfix button:has-text("Add the correction")');
  await p.waitForTimeout(600);
  s = await st();
  ok(s.float === 150 && s.sessions[0].diff === -1, 'D. float 150 and $1.00 short: ' + [s.float, s.sessions[0].diff]);
  ok(s.sessions[0].left === 190.13 && s.sessions[0].toSafe === 0, 'D. the cash did not move: $190.13 is still in the drawer');
  t = await text();
  ok(/\$1\.00 short/.test(t) && !/past the \$5\.00 limit/.test(t), 'D. no "past the $5.00 limit" beside $1.00 short');
  ok(/recounted from \$200\.00 short to \$201\.00 short; now \$1\.00 short, corrected by Olive/.test(t), 'D. the history says what each count said then, and who corrected it');
  ok(!/from [^.;)]* to \$1\.00 short/.test(t), 'D. and not that a recount went to $1.00 short');
  ok(/count-in \$350\.00 → \$150\.00/.test(t), 'D. both typed numbers stay');
  t = await go('#/home');
  ok(!/past the limit/.test(t), 'D. Today no longer has it');
  ok(/Drawer \$1\.00 short \(corrected by [^)]*; first \$201\.00 short\)\./.test(t) && /Store credit given: \$20\.27/.test(t), 'D. the passed-on note says so too');
  // Next day: $190.13 is left and counted in, no cash sales, $190.13 counted out. Leave 150, deposit 190.13 - 150 = 40.13.
  await p.evaluate(now => {
    const t = SSApp.state().till.sites.main;
    t.sessions.push({ id: 's2', site: 'main', who: SSApp.me(), inAt: now, inTotal: 190.13, inWant: 190.13, inCount: {}, events: [], sales: null, refunds: null });
    SSApp.save();
  }, ago(5));
  await atOut();
  await p.fill('main input[name="sales"]', '0');
  for (const [k, v] of Object.entries({ b20: 9, b10: 1, c10: 1, c1: 3 })) await out.locator('input[name="' + k + '"]').fill(String(v)); // 180+10+.10+.03
  for (let i = 0; i < 3 && !(await st()).sessions[1].closeAt; i++) {
    await p.click('main button:has-text("Finish my drawer")');
    await p.waitForTimeout(500);
  }
  s = (await st()).sessions[1];
  ok(s.left === 150 && s.toSafe === 40.13, 'D. next day: leave $150.00, deposit $40.13: ' + [s.left, s.toSafe]);

  // a manager's correction of their own count doesn't clear a short first count (security v396)
  await fresh('olive@t.local', { float: 150, cap: 300, allow: 5, sessions: [Object.assign(day1(), { inTotal: 150, expected: 191.13, outTotal: 191.13, diff: 0, recountOut: { was: 151.13, wasAt: ago(30), at: ago(28), by: 'Lee Park', want: 191.13 }, fixes: [{ at: ago(10), by: 'Lee Park', field: 'in', was: 150, now: 110, why: 'x', own: true }] })] });
  ok(await p.evaluate(() => SSApp.drawerFirstOff(SSApp.state().till.sites.main.sessions[0]) === -40), 'D. a $40 short first count stays $40 short after the counter’s own correction');

  // ---------- E ----------
  const openDrawer = m => ({ id: 's1', site: 'main', who: 'Lee Park', inAt: ago(m), inTotal: 350, inWant: 150, inCount: { b20: 14 }, events: [], sales: null, refunds: null });
  await fresh('lee@t.local', { float: 150, cap: 300, allow: 5, sessions: [openDrawer(5)] });
  await go('#/till');
  await x.wait('text', 'Typed it wrong?'); // a slow machine: the drawer may still be on its way
  t = await text();
  ok(/Typed it wrong\? Recount \(until /.test(t), 'E. within 15 minutes: a recount, with the time it ends');
  await fresh('lee@t.local', { float: 150, cap: 300, allow: 5, sessions: [openDrawer(360)] });
  t = await go('#/till');
  ok(!/Typed it wrong\? Recount/.test(t) && /Was the starting count typed wrong\?/.test(t), 'E. later: no recount, but a place to say so');
  await atOut();
  await p.fill('main input[name="sales"]', '41.13');
  for (const [k, v] of Object.entries({ b20: 9, b10: 1, b1: 1, c10: 1, c1: 3 })) await out.locator('input[name="' + k + '"]').fill(String(v)); // 191.13
  await p.click('main button:has-text("Finish my drawer")');
  await p.waitForTimeout(500);
  if (!/You started with/.test(await text())) await p.click('main button:has-text("Finish my drawer")');
  await p.waitForTimeout(300);
  t = await text();
  ok(/You started with \$350\.00\. Was that typed wrong\?/.test(t), 'E. at close, $200.00 short, it says the starting count may be wrong');
  await p.click('main .outsay button:has-text("Say so here")');
  await p.fill('main .startwrong input', '150');
  await p.click('main button:has-text("Save it for the manager")');
  await p.waitForTimeout(500);
  s = (await st()).sessions[0];
  ok(s.inTotal === 350 && s.inSays.amt === 150, 'E. the count stays $350.00, what Lee says is beside it');
  ok(/typed wrong: it was \$150\.00, not \$350\.00/.test(await p.inputValue('main input[name="outnote"]')), 'E. and it is written in the note for the manager');
  for (let i = 0; i < 4 && !(await st()).sessions[0].closeAt; i++) {
    await p.click('main button:has-text("Finish my drawer")');
    await p.waitForTimeout(500);
  }
  s = (await st()).sessions[0];
  ok(s.diff === -200, 'E. saying so does not make the drawer balance: ' + s.diff);
  await sent();
  await owner();
  t = await go('#/home');
  ok(/1 count short past the limit/.test(t), 'E. the owner has it on Today');
  t = await go('#/drawerlog');
  ok(/Lee says the starting count was typed wrong: it was \$150\.00, not \$350\.00\./.test(t), 'E. with what Lee says');
  await p.click('main button:has-text("Use $150.00")');
  await p.waitForTimeout(500);
  s = (await st()).sessions[0];
  ok(s.inTotal === 150 && s.diff === 0 && s.fixes[0].was === 350, 'E. one tap puts it right, the first number kept');
  ok(!/count short past|to look at/.test(await go('#/home')), 'E. and it is off Today');

  // ---------- F ----------
  await p.evaluate(d => {
    const r = SSApp.state().register.sites.main;
    r.sales = [];
    r.days[d] = { orders: 2, items: 3, sales: 86.5, untaxed: 86.5, tax: 0, discounts: 0, refunded: 0, refundTax: 0, taken: 86.5, pay: { Cash: 86.5 } };
    SSApp.save(true);
  }, today);
  t = await go('#/home');
  for (let i = 0; i < 40 && !/in sales today/.test(t); i++) {
    await p.waitForTimeout(250); // the figure comes after the screen, late on a busy machine
    t = await text();
  }
  ok(/\$86\.50 rung up in this app/.test(t) && !/Typed in on Today's sales/.test(t), 'F. Today says it was rung up here, to the cent');
  ok(/no longer kept one by one/.test(await go('#/receipts')), 'F. a day whose receipts are gone says so');
  await p.evaluate(d => {
    SSApp.state().register.sites.main.days[d] = { orders: 0, items: 0, sales: 0, untaxed: 0, tax: 0, discounts: 0, refunded: 0, refundTax: 0, taken: 0, pay: {} };
  }, today);
  t = await go('#/receipts');
  ok(!/no longer kept/.test(t) && /No sales this day/.test(t), 'F. an empty day is only empty');
  t = await go('#/away/refund');
  for (const a of ['Yes', 'Like new or unopened', 'In the last 30 days', 'Receipt, or I found it under their name', 'Card'])
    await p.locator('main button, main label', { hasText: new RegExp('^' + a + '$') }).first().click();
  await p.waitForTimeout(300);
  await unfold(); // "Why? The full rule and the register steps"
  t = await text();
  ok(!/On the register|your register|Orders →/.test(t), 'F. a refund: no steps for a register the store does not have');
  ok(/Once Check says yes: Sales and returns: open the receipt/.test(t), 'F. it names the screen here');
  ok(!/On the register/.test(await p.evaluate(() => SSApp.REG_LOOKUP)), 'F. "do we have it?" too');
  t = await go('#/course/pos');
  ok(/The register/.test(t) && !/Shopify POS/.test(t), 'F. the register course does not name Shopify POS');
  const found = await p.evaluate(async () => JSON.stringify(await SSJune.search('count change back to the customer')));
  ok(/The register course/.test(found) && !/The The/.test(found), 'F. Ask the app says "The register course", not "The The register"');
  ok(/deposit counts on the day it is rung up/.test(await go('#/sales')), 'F. Today’s sales says when a deposit counts');
  await p.evaluate(now => {
    SSApp.state().till.sites.main.sessions.push({ id: 's9', site: 'main', who: SSApp.me(), inAt: now, inTotal: 150, inWant: 150, inCount: {}, events: [], sales: null, refunds: null });
  }, ago(5));
  ok(/cash deposit from a customer is in here once it is rung up/.test(await go('#/till/out')), 'F. and so does the count-out');

  // ---------- G ----------
  await p.evaluate(() => {
    SSApp.state().setup.main.quick = { step: 0 };
    SSApp.save();
  });
  await sent();
  await go('#/start');
  const rate = p.locator('main input[aria-label^="Sales tax rate"]');
  ok((await rate.count()) === 1, 'G. Quick start, step 1');
  await rate.fill('8.25');
  await p.reload();
  await x.wait('in');
  await p.waitForTimeout(700);
  await go('#/start');
  ok((await rate.inputValue()) === '8.25', 'G. the typed rate is still there after the page loads again: ' + (await rate.inputValue()));

  ok(!x.errs.length, 'no page errors ' + x.errs.join(' | '));
  await x.b.close();
  end();
})();
