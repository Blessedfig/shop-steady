// Run: node tests/owed2-p16-test.js [screenshot folder]
// Pass 16 rescores: p34 (a manager invoicing a school, net 30) and p33 (an owner's first hire). app/owed.js, custmem.js,
// daysales.js, june.js, styles.css (limits table), backroom-data.js (lesson), hr.js, payroll.js, glance.js, shifts.js
// (Timesheets), hiretrust.js, sitcom.js. Demo app, clock pinned to Sun Jan 3 2027, 11 AM (CI is UTC). Made-up names.
//   A. Ask "make an invoice ... 647.40 net 30": Add opens filled in, and an open entry is named; pricing gives the math
//   B. "Rung on the register already?" has no answer picked and must be answered; the advice is next to it
//   C. Customer memory card lists the customer's open and late invoices (linked by id, or an old one by name)
//   D. Money: a month with only a paid, not-rung invoice is not "Nothing in yet"
//   E. Need a decision? limits table fits an 820px tablet
//   F. Mark paid takes a check number; buttons named apart; Remove keeps it for the owner's "Removed" fold; own lesson
//   G. Payroll "Each new hire" and the HR file paperwork are one list, and the count updates at once
//   H. Owner's Today "Waiting on you": first day, I-9 and new-hire report due; Timesheets skips a hire not started
//   I. Hiring: "Note who sent each person" ticks from candidates; after Hired, "Hired <name>. Steps done."
//   J. Payday moved by Save: "tell them" + Tell the team; pay run names the service fee
//   K. Comic cast name swapped when it matches the team; Light level asks 4 questions; must-haves by comma
const fs = require('fs'),
  path = require('path');
const ROOT = path.join(__dirname, '..'),
  OUT = process.argv[2] || '';
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};

(async () => {
  let chromium;
  try {
    ({ chromium } = require('playwright'));
  } catch (e) {
    console.log('SKIP browser part (no Playwright)');
    return done();
  }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.route('https://shop.test/**', rt => {
    const u = new URL(rt.request().url());
    let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q);
    if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' });
  });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage();
  const errs = [];
  page.on('pageerror', x => errs.push(x.message));
  page.on('console', m => {
    if (m.type() === 'error' && !/404|Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text());
  });
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2027-01-03T11:00:00') });
  const shot = n => (OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null);
  const step = async (n, fn) => {
    try {
      await fn();
    } catch (e) {
      ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]);
    }
  };
  const go = async (hash, tier) => {
    await page.evaluate(
      ([hs, t]) => {
        if (t) SSApp.state().tier = t;

        if (t) SSApp.state().tier = t;
        SSApp.save(true);
        location.hash = '#/x';
        location.hash = hs;
        SSApp.route();
      },
      [hash, tier],
    );
    await page.waitForTimeout(700);
  };
  const flat = t => String(t || '').replace(/\s+/g, ' ').trim();
  const txt = async () => flat(await page.locator('main').innerText());
  const boot = async () => {
    await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'), null, { timeout: 60000 });
    await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && window.SSJune && SSApp.facts, null, { timeout: 30000 });
  };
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await boot();
  const ask = q =>
    page.evaluate(q => SSJune.answer(q).then(r => ({ t: r.t, acts: (r.acts || []).map(a => [a[0], typeof a[1] === 'string' ? a[1] : a[1].href || '']) })), q);
  // a customer in Customer memory, and an old invoice for the same name (no id)
  const custId = await page.evaluate(() => {
    const s = SSApp.state(), L = SSApp.peopleData().customers[s.site];
    L.push({ id: 'oakpta', n: 'Oak Elementary PTA', email: '', phone: '', orders: [], since: '2026-11-01' });
    s.cashflow = s.cashflow || {};
    const c = (s.cashflow[s.site] = s.cashflow[s.site] || {});
    c.owed = [{ id: 'old1', no: 1001, who: 'Oak Elementary PTA', what: 'Book fair', amt: 120, sent: '2026-11-15', terms: '30', due: '2026-12-15', rung: true }];
    c.owedNo = 1001;
    SSApp.save();
    return 'oakpta';
  });

  await step('A', async () => {
    await go('#/home', 'manager');
    const r = await ask('make an invoice for the school, 647.40 net 30');
    ok(/Already on Owed to us, not paid: Oak Elementary PTA \$120\.00/.test(r.t), 'A. names the open entry (' + r.t.slice(0, 120) + ')');
    ok(r.acts[0][0] === 'Add what someone owes: $647.40, net 30' && r.acts[0][1] === '#/owed/new', 'A. Add button carries the amount (' + r.acts[0] + ')');
    await page.evaluate(() => SSJune.answer('make an invoice for Lincoln Middle School, 647.40 net 30').then(r => r.acts[0][1]()));
    await page.waitForTimeout(700);
    const f = page.locator('.owedform');
    ok((await f.getByLabel('Amount ($)').inputValue()) === '647.4' && (await f.getByLabel('They pay in').inputValue()) === '30', 'A. Add opens with the amount and net 30');
    ok((await f.getByLabel('Who owes it').inputValue()) === 'Lincoln Middle School', 'A. the named customer too');
    await go('#/owed/new', 'manager');
    ok((await page.locator('.owedform').getByLabel('Amount ($)').inputValue()) === '', 'A. used once: the next Add is blank');
    const p = await ask('how should I price 60 copies at $11.99 for the school with 10% off?');
    ok(/60 × \$11\.99 = \$719\.40/.test(p.t) && /10% off: \$647\.46/.test(p.t) && /keeps about/.test(p.t) && /Cost to the store: about \$/.test(p.t), 'A. pricing shows the math (' + p.t.replace(/\n/g, ' | ').slice(0, 260) + ')');
    ok(p.acts.some(a => a[1] === '#/owed') && p.acts.some(a => a[0] === 'Note to the owner') && !p.acts.some(a => a[0] === 'I need the owner'), 'A. links Owed to us and Note to the owner');
  });

  await step('B', async () => {
    await go('#/owed/new', 'manager');
    const f = page.locator('.owedform');
    ok((await f.locator('input[name=owedrung]:checked').count()) === 0, 'B. no answer picked');
    ok(/If you rang it on the register, pick Yes: the register already counts it/.test(await f.innerText()), 'B. the advice is next to it');
    await f.getByLabel('Who owes it').fill('Oak Elementary PTA');
    ok(/Already on the list, not paid: \$120\.00 \(invoice 1001\)/.test(await f.locator('.owedopen').innerText()), 'B. the form says they already owe');
    await f.getByLabel('Amount ($)').fill('80');
    await f.getByLabel('Invoice date').fill('2026-11-20');
    await f.getByRole('button', { name: 'Add it' }).click();
    await page.waitForTimeout(400);
    ok(/owed\/new/.test(await page.evaluate(() => location.hash)) && /Rung on the register already/.test(await page.locator('#toasttray').innerText()), 'B. not saved until answered');
    await f.getByLabel('No', { exact: true }).check();
    await f.getByRole('button', { name: 'Add it' }).click();
    await page.waitForTimeout(600);
    const x = await page.evaluate(() => SSApp.state().cashflow[SSApp.state().site].owed.find(y => y.amt === 80));
    ok(x && x.rung === false && x.cust === 'oakpta', 'B. saved, not rung, linked to the customer (' + JSON.stringify(x && { r: x.rung, c: x.cust }) + ')');
  });

  await step('C', async () => {
    await go('#/regular/' + custId, 'manager');
    const t = await txt();
    ok(/Not paid yet/.test(t) && /Invoice 1001: \$120\.00/.test(t) && /19 days late/.test(t) && /Invoice 1002: \$80\.00/.test(t), 'C. card lists both invoices, late (' + t.slice(t.indexOf('Not paid yet'), t.indexOf('Not paid yet') + 200) + ')');
    ok(!/They don't owe anything/.test(t), 'C. never "They don\'t owe anything" with invoices open');
    ok(!/Paying later \(invoice, net 30\)\? Add it/.test(t), 'C. no "Add it" line while they owe');
    await shot('owed2-p16-c-card');
    await go('#/regular/' + custId, 'staff');
    ok(!/Invoice 1001/.test(await txt()), 'C. front desk sees none');
  });

  await step('D', async () => {
    const m = await page.evaluate(async () => {
      const s = SSApp.state(), was = s.site;
      s.tier = 'owner';
      s.site = 'zz2';
      const sh = SSApp.shopHere;
      SSApp.shopHere = () => false; // no register sales in this store
      s.cashflow.zz2 = { owed: [{ id: 'p1', who: 'Test Library', amt: 50, sent: '2026-12-01', due: '2026-12-31', terms: '30', rung: false, paid: { on: '2027-01-02', how: 'check' } }] };
      let r;
      try {
        r = await SSApp.daySales.thisMonth(false);
      } finally {
        s.site = was;
        SSApp.shopHere = sh;
        delete s.cashflow.zz2;
      }
      return { src: r.src, sales: r.sales };
    });
    ok(m.src === 'invoice' && m.sales === 50, 'D. only a paid invoice: sales in, not "nothing in" (' + JSON.stringify(m) + ')');
  });

  await step('E', async () => {
    await page.setViewportSize({ width: 820, height: 1180 });
    await go('#/away', 'manager');
    const w = await page.evaluate(() => {
      const t = document.querySelector('.mylimits .limtable');
      return t ? [t.scrollWidth, t.parentElement.clientWidth, document.documentElement.scrollWidth, innerWidth] : null;
    });
    ok(w && w[0] <= w[1] + 1 && w[2] <= w[3], 'E. limits table fits 820px (' + w + ')');
    await shot('owed2-p16-e-limits');
    await page.setViewportSize({ width: 390, height: 844 });
  });

  await step('F', async () => {
    await go('#/owed', 'manager');
    const labs = await page.locator('button', { hasText: /^Mark paid$/ }).evaluateAll(l => l.map(b => b.getAttribute('aria-label')));
    ok(labs.length === 2 && labs[0] !== labs[1] && /Mark paid: Oak Elementary PTA, \$/.test(labs[0]), 'F. Mark paid buttons named apart (' + labs + ')');
    await page.getByRole('button', { name: 'Mark paid: Oak Elementary PTA, $80.00' }).click();
    await page.getByLabel('How they paid').selectOption('card');
    ok(await page.locator('.owednum').isHidden(), 'F. check number box only for a check');
    await page.getByLabel('How they paid').selectOption('check');
    await page.getByLabel('Check number (optional)').fill('4417');
    await page.getByRole('button', { name: 'Save: paid' }).click();
    await page.waitForTimeout(500);
    const pd = await page.evaluate(() => SSApp.state().cashflow[SSApp.state().site].owed.find(y => y.amt === 80).paid);
    ok(pd && pd.num === '4417' && pd.how === 'check', 'F. check number kept (' + JSON.stringify(pd) + ')');
    await page.locator('details', { hasText: /^Paid/ }).first().evaluate(d => (d.open = true));
    ok(/Check 4417/.test(await txt()), 'F. shown on the paid row');
    ok((await page.locator('.lt-mini a, .learnthis a, main a[href^="#/lesson/"]').first().getAttribute('href')) === '#/lesson/owedus', 'F. Learn goes to the owed lesson');
    await go('#/lesson/owedus', 'manager');
    ok(/Money owed to the store/.test(await txt()) && /Mark paid/.test(await txt()), 'F. the lesson opens');
    await go('#/owed/edit.old1', 'manager');
    await page.getByRole('button', { name: 'Remove (typed by mistake)' }).click();
    await page.waitForTimeout(500);
    const rm = await page.evaluate(() => SSApp.state().cashflow[SSApp.state().site].owed.find(y => y.id === 'old1'));
    ok(rm && rm.removed && rm.removed.at, 'F. removed is kept with who and when');
    ok(!/Book fair/.test(await txt()) && !/Removed \(/.test(await txt()), 'F. gone from the manager\'s list, no fold for them');
    await go('#/owed', 'owner');
    const ot = await txt();
    ok(/Removed \(1\)/.test(ot), 'F. the owner sees a Removed fold');
    await page.locator('.owedgone summary').click();
    ok(/Removed by .+ on Jan 3, 2027/.test(await page.locator('.owedgone').innerText()), 'F. "Removed by <name> on <date>"');
    ok(await page.evaluate(() => SSApp.owedPaidIn('2026-01-01', '2028-01-01') === 80 && SSApp.owedLate().length === 0), 'F. removed counts nowhere');
  });

  await step('G', async () => {
    await go('#/payrollsetup', 'owner');
    await page.waitForTimeout(800);
    const d = page.locator('details.item', { hasText: 'Alex (sample)' }).first();
    await d.evaluate(x => (x.open = true));
    const before = await d.locator('.hirecount').innerText();
    await d.getByLabel(/Form W-4/).check();
    await page.waitForTimeout(300);
    const after = await d.locator('.hirecount').innerText();
    ok(before === '0 of 5 done' && after === '1 of 5 done', 'G. count updates at once (' + before + ' → ' + after + ')');
    const alex = await page.evaluate(() => SSApp.state().shifts.team[SSApp.state().site].find(p => p.n === 'Alex (sample)').id);
    const hr = await page.evaluate(id => (SSApp.state().hr.people[id] || {}).paper, alex);
    ok(hr && hr.w4 && hr.w4.done, 'G. the HR file has the W-4 ticked');
    await go('#/hrfile/' + alex, 'owner');
    await page.getByLabel(/Reported as a new hire/).check();
    await page.waitForTimeout(400);
    await go('#/payrollsetup', 'owner');
    await page.waitForTimeout(800);
    const d2 = page.locator('details.item', { hasText: 'Alex (sample)' }).first();
    await d2.evaluate(x => (x.open = true));
    ok((await d2.locator('.hirecount').innerText()) === '2 of 5 done' && (await d2.getByLabel(/new-hire report/).isChecked()), 'G. a tick in the HR file shows in Payroll');
  });

  await step('H', async () => {
    const r = await page.evaluate(() => {
      const s = SSApp.state(), p = s.shifts.team[s.site].find(x => x.n === 'Sam (sample)');
      p.n = 'Sam Lake';
      p.start = '2027-01-06';
      s.hr.people[p.id] = { paper: {}, reviews: [], actions: [] };
      SSApp.save();
      s.tier = 'owner';
      return (SSApp.inboxLine() || {}).textContent || '';
    });
    ok(/Sam starts Jan 6/.test(r) && /Sam's I-9 due Jan 11/.test(r) && /New-hire report for Sam due Jan 26/.test(r), 'H. Waiting on you: first day and papers (' + r + ')');
    await go('#/timesheets', 'owner');
    await page.waitForTimeout(500);
    const nc = await page.locator('.noclock').allInnerTexts();
    ok(!nc.join(' ').includes('Sam'), 'H. Timesheets: no "0 h" for a hire not started (' + nc.join(' | ').slice(0, 160) + ')');
  });

  await step('I', async () => {
    await page.evaluate(() => {
      const s = SSApp.state();
      s.hr.trust = { level: 'light', ticks: {}, job: {}, found: [], cands: [{ id: 'c1', n: 'Robin Test', from: 'A regular', added: '2026-12-20', scores: {}, refs: [{}, {}], check: {}, weigh: {}, trial: [] }] };
      SSApp.save();
    });
    await go('#/hire', 'owner');
    const tick = page.locator('#hire-find label.checkrow', { hasText: 'Note who sent each person' }).locator('input');
    ok(await tick.isChecked(), 'I. "Note who sent each person" ticks from the candidate');
    await page.evaluate(() => {
      const c = SSApp.state().hr.trust.cands[0];
      c.decision = 'hired';
      c.decided = '2027-01-02';
      SSApp.save();
    });
    await go('#/hire', 'owner');
    ok(/Hired Robin Test\. Steps done\./.test(await txt()) && !/ steps done\. Next:/.test(await txt()), 'I. wrap-up after Hired');
    await shot('owed2-p16-i-hired');
  });

  await step('J', async () => {
    await page.evaluate(() => SSApp.payPeriods.setSched({ freq: 'semimonthly', anchor: '2026-12-01', lag: 0 }));
    await go('#/payrollsetup', 'owner');
    await page.waitForTimeout(800);
    const f = page.locator('form', { hasText: 'Set up pay periods' });
    await f.locator('select[name=provider]').selectOption({ index: 1 });
    await f.locator('input[name=lag]').fill('10');
    await f.getByRole('button', { name: 'Save', exact: true }).click();
    await page.waitForTimeout(800);
    const bx = page.locator('.paymoved');
    ok((await bx.count()) === 1 && /This changes when the team gets paid: tell them/.test(await bx.innerText()), 'J. "tell them" after the payday moved');
    await bx.getByRole('button', { name: 'Tell the team ›' }).click();
    await page.waitForTimeout(500);
    const n = await page.evaluate(() => (SSApp.state().handoff || []).map(x => x.soon).filter(Boolean));
    ok(n.some(t => /Payday is changing: pay now comes 10 days after each pay period ends\. Next payday:/.test(t)), 'J. a Note for next shift (' + n + ')');
    ok(/✓ Told/.test(await page.locator('.paymoved').innerText()), 'J. says it was told');
    await go('#/payroll', 'owner');
    await page.waitForTimeout(1200);
    const pt = await txt();
    ok(/service's fee: about \$[\d.]+ a month for \d+ (person|people)/.test(pt) || /yourself/i.test(pt), 'J. pay run names the fee (' + (pt.match(/plus [^.]{0,120}/) || [''])[0] + ')');
  });

  await step('K', async () => {
    const r = await page.evaluate(() => {
      const s = SSApp.state(), sam = s.shifts.team[s.site].find(p => p.n === 'Sam Lake');
      if (sam) sam.n = 'Sam (sample)';
      const a = SSApp.castName('Sam said hi to Walt');
      s.shifts.team[s.site].push({ id: 'realsam', n: 'Sam Real', tier: 'staff' });
      const b = SSApp.castName('Sam said hi to Walt');
      s.shifts.team[s.site].pop();
      return [a, b];
    });
    ok(r[0] === 'Sam said hi to Walt' && /^(Theo|Nell|Otis|Ruby|Milo|Ivy) said hi to Walt$/.test(r[1]), 'K. cast Sam swapped only when a real Sam works here (' + r + ')');
    await page.evaluate(() => {
      const t = SSApp.state().hr.trust;
      t.cands.push({ id: 'c2', n: 'Kit Test', added: '2027-01-03', scores: {}, refs: [{}, {}], check: {}, weigh: {}, trial: [] });
      t.job = { what: 'Register and shelves, Saturdays.', musts: 'Saturdays, likes books, can lift 30 lb, 1,000 titles known' };
      SSApp.save();
    });
    await go('#/hirecand/c2', 'owner');
    const qn = await page.evaluate(() => [...document.querySelectorAll('main select, main input[type=range], main .seg')].filter(e => /Tell me|Walk me|Is there anything|Why here|What would/.test((e.closest('label, .item, div') || {}).textContent || '')).length);
    const qt = await txt();
    const asked = ['found something valuable', "mistake you made at work", 'open the store from start to finish', 'schedule or the work that would be hard'].filter(x => qt.includes(x)).length,
      notAsked = ['cut a corner', 'customer who was hard to please', 'best job you'].filter(x => qt.includes(x)).length;
    ok(asked === 4 && notAsked === 0, 'K. Light level asks 4 questions (' + asked + ' in, ' + notAsked + ' extra, ' + qn + ')');
    await go('#/hire', 'owner');
    const post = await page.locator('.jobpost').first().evaluate(e => e.textContent).catch(() => '');
    ok(/- Saturdays\n- likes books\n- can lift 30 lb\n- 1,000 titles known/.test(post), 'K. must-haves split at commas (' + post.replace(/\n/g, ' | ').slice(0, 200) + ')');
  });

  ok(!errs.length, 'no page errors ' + errs.join(' | ').slice(0, 300));
  await b.close();
  done();
})();

function done() {
  console.log(fails ? fails + ' FAILED' : 'all passed');
  process.exit(fails ? 1 : 0);
}
