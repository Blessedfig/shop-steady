// Run: node tests/paper-p8-test.js [screenshot folder]
// Pass 8 (p17 new owner rescore, p18 closing follow-ups): app/gift.js, app/referee.js, app/handoff.js, app/events.js
// (repeats and the plan form), app/till.js, app/away.js, app/frontdesk.js. Demo app, clock pinned to Fri Jan 1 2027,
// 7:30 PM in Chicago:
//   A. rules: an undated paper card counts from its typing day unless the owner says it was owed before (owedFrom);
//      lookup "088" finds card 88; repeats up to 52 weekly, 12 monthly
//   B. #/giftlist: "1 paper card typed in after Dec 31 with no date on it ($40.00): was it owed on Dec 31?" and
//      "Yes, count them"; history line on the typing day, "dated …" / "no date on it" as a note
//   C. lookup "088" finds #88; a gift card and a credit slip both #88: "2 cards have this number"
//   D. a number already on the list: one "Not saved" box, not two
//   E. Use message for the owner: "Pick which way on Gift cards ›"; "Write 88 on the card" only for an app-made number
//   F. Store rules: area picked at Save (gift card rule guessed "Gift cards", not Returns); "Tell the team ›" on every
//      rule; "Shows at the top…" only once told; staff Today stacks new-rule notes above the shift note
//   G. events: 20 weekly story times in one row "· 20 dates"; the book only on the first unless ticked; after "Save
//      and plan another" a "Planned: …" line above the empty form
//   H. count-out: a cash refund not handed over yet is left out of Cash refunds given, and said
//   I. Need a decision? list: "Cash given 7:30 PM"; #/away/refund.<id> opens that refund; training link comes back
//   J. "Solved it myself" doesn't ring the bell
const fs = require('fs'),
  path = require('path');
const ROOT = path.join(__dirname, '..'),
  OUT = process.argv[2] || '';
const G = require(path.join(ROOT, 'app', 'gift.js'));
const EV = require(path.join(ROOT, 'app', 'events.js'));
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};

// A. rules
{
  const nd = { from: 'paper', amt: 40, day: '2027-01-01', nodate: true, at: '2027-01-01T17:00:00Z', hist: [] },
    dt = { from: 'paper', amt: 25, day: '2024-11-30', nodate: false, at: '2027-01-01T17:00:00Z', hist: [] };
  ok(G.undated(nd) && !G.undated(dt), 'A. undated: no date on the paper');
  ok(G.owedOn([nd, dt], '2026-12-31').sum === 25, 'A. an undated card is not owed before its typing day');
  ok(G.lateOn([nd, dt], '2026-12-31').length === 1 && G.lateOn([nd, dt], '2027-01-31').length === 0, 'A. asked only for month ends before it was typed');
  ok(G.owedOn([Object.assign({}, nd, { owedFrom: '2026-12-31' }), dt], '2026-12-31').sum === 65, 'A. owedFrom: owed on that month end');
  ok(!G.lateOn([Object.assign({}, nd, { owedNo: '2026-12-31' })], '2026-12-31').length, 'A. "No, they were new" asks no more');
  ok(G.find([{ no: '88' }, { no: '188' }], '088').length === 1, 'A. "088" finds 88 only');
  ok(EV.repDates('2027-01-02', 'week', 60).length === 52 && EV.repDates('2027-01-02', '2week', '', '2029-06-01').length === 52 && EV.repDates('2027-01-19', 'month', 20).length === 12, 'A. 52 weekly or 2-weekly, 12 monthly');
}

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
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block', timezoneId: 'America/Chicago' });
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
  await page.clock.install({ time: new Date('2027-01-02T01:30:00Z') }); // Fri Jan 1, 7:30 PM in Chicago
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
        SSApp.save(true);
        location.hash = '#/x';
        location.hash = hs;
        SSApp.route();
      },
      [hash, tier],
    );
    await page.waitForTimeout(600);
  };
  const flat = t => String(t || '').replace(/\s+/g, ' ').trim();
  const gift = () => page.evaluate(() => { const S = SSApp.state(); return ((S.gift || {})[S.site] || {}).cards || []; });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.tillCard, null, { timeout: 20000 });
  await page.evaluate(() => {
    SSShifts.ensure();
    const S = SSApp.state(),
      site = S.site;
    if (S.gift) delete S.gift[site];
    if (SSApp.tillSeedDemo) SSApp.tillSeedDemo();
    S.till.trained = {};
    S.till.sites[site].sessions = [];
    S.shifts.punches[site] = [];
    S.handbook = S.handbook || {};
    const hb = (S.handbook[site] = S.handbook[site] || {});
    hb.awayLog = [];
    hb.away = hb.away || {};
    hb.away.on = false;
    S.handoff = [];
    SSApp.save(true);
  });
  const paper = async o => {
    const f = page.locator('main details.gcpaper');
    if (!(await f.evaluate(d => d.open))) await f.locator('summary').click();
    await f.getByLabel('Kind').selectOption(o.kind || 'gift');
    await f.getByLabel('Number on it').fill(o.no || '');
    await f.getByLabel('Name on it').fill(o.who || '');
    await f.getByLabel('Amount left ($)').fill(String(o.amt));
    await f.getByLabel('Date on the card').fill(o.day || '');
    await f.getByRole('button', { name: 'Save the paper card' }).click();
    await page.waitForTimeout(400);
  };

  // ---------- B. undated paper cards at month end ----------
  await step('B', async () => {
    await go('#/gift', 'owner');
    await paper({ no: '88', who: 'Walt Example', amt: 40 });
    const toastT = flat(await page.locator('#toasttray').innerText());
    ok(/Typed in: 88, \$40\.00\./.test(toastT) && !/Write 88/.test(toastT), 'E. a number already on the paper: no "Write 88 on the paper card" (' + toastT + ')');
    await paper({ no: '55', who: 'Tom Sample', amt: 25, day: '2024-11-30' });
    const g = await gift();
    ok(g.find(x => x.no === '88').nodate === true && g.find(x => x.no === '55').nodate === false, 'B. no date on the paper is kept (nodate)');
    await go('#/giftlist', 'owner');
    const me = page.locator('main .gcmonthend');
    let t = flat(await me.innerText());
    ok(/Owed on Dec 31: \$25\.00/.test(t) && /1 paper card typed in after Dec 31 with no date on it \(\$40\.00\): was it owed on Dec 31\?/.test(t), 'B. the month-end line asks about the undated card (' + t + ')');
    await shot('paper-p8-1-late');
    await me.locator('button.gclateyes').click();
    await page.waitForTimeout(400);
    t = flat(await page.locator('main .gcmonthend').innerText());
    ok(/Owed on Dec 31: \$65\.00/.test(t) && !(await page.locator('main .gclate').count()), 'B. "Yes, count them": owed on Dec 31 is $65.00 (' + t + ')');
    ok((await gift()).find(x => x.no === '88').owedFrom === '2026-12-31', 'B. saved on the card as owedFrom');
    const c88 = (await gift()).find(x => x.no === '88'),
      c55 = (await gift()).find(x => x.no === '55');
    await go('#/gift/' + c55.id, 'owner');
    const h55 = flat(await page.locator('main .gchistlist li').first().innerText());
    ok(/^Jan 1, 2027 · \+\$25\.00 · Paper card typed in .* · dated Nov 30, 2024/.test(h55), 'B. history: typed Jan 1, "dated Nov 30, 2024" as a note (' + h55 + ')');
    await go('#/gift/' + c88.id, 'owner');
    const h88 = flat(await page.locator('main .gchistlist li').first().innerText());
    ok(/no date on it · counted as owed from Dec 31, 2026/.test(h88), 'B. undated card: "no date on it · counted as owed from Dec 31, 2026"');
  });

  // ---------- C. lookup ----------
  await step('C', async () => {
    await go('#/gift', 'staff');
    const look = async q => {
      await page.locator('main .gclook input').fill(q);
      await page.locator('main .gclook button', { hasText: 'Find' }).click();
      await page.waitForTimeout(300);
      return flat(await page.locator('main .gcfound').innerText());
    };
    let t = await look('088');
    ok(/Found 1 card/.test(t) && /88 · \$40\.00/.test(t), 'C. "088" finds card 88 (' + t.slice(0, 80) + ')');
    await page.evaluate(() => {
      const S = SSApp.state();
      S.gift[S.site].cards.push({ id: 'gcsc88', no: '88', kind: 'credit', amt: 10, day: '2026-10-01', from: 'paper', by: 'Owner', at: '2026-10-01T15:00:00Z', hist: [] });
      SSApp.save(true);
    });
    await go('#/gift', 'staff');
    t = await look('088');
    ok(/Found 2 cards/.test(t) && /2 cards have this number: check the name or the kind\./.test(t), 'C. two cards #88: "check the name or the kind"');
  });

  // ---------- D. one Not saved box ----------
  await step('D', async () => {
    await go('#/gift', 'staff');
    const box = page.locator('main details.gcsell');
    if (!(await box.evaluate(d => d.open))) await box.locator('summary').click();
    await box.locator('label.f', { hasText: 'Amount' }).locator('input').fill('25');
    await box.locator('label.f', { hasText: 'Card number' }).locator('input').fill('55');
    await box.locator('button', { hasText: 'Save the card' }).click();
    await page.waitForTimeout(500);
    ok((await box.locator('.gcdup').count()) === 1 && (await page.locator('main .notsaved').count()) === 0, 'D. one "Not saved" box');
    ok(await box.locator('.gcdup').evaluate(e => e.classList.contains('err')), 'D. it looks like a warning (not pale green)');
  });

  // ---------- E. Use message for the owner ----------
  await step('E', async () => {
    const id = (await gift()).find(x => x.no === '55').id;
    await go('#/gift/' + id, 'owner');
    await page.locator('main .gcuse input').first().fill('5');
    await page.locator('main .gcuse button', { hasText: /^Use/ }).click();
    await page.waitForTimeout(600);
    const d = page.locator('main .gcdone');
    ok(!/ask the owner which way/.test(flat(await d.innerText())) && (await d.locator('a.gcregpick').getAttribute('href')) === '#/giftlist/reg', 'E. owner: "Pick which way on Gift cards ›"');
  });

  // ---------- F. rules ----------
  await step('F', async () => {
    await go('#/rules', 'owner');
    const f = page.locator('main details.ownrule form');
    await f.locator('textarea[name="rule"]').fill('Gift cards are never refunded for cash.');
    await page.waitForTimeout(200);
    ok((await f.locator('select[name="area"]').inputValue()) === 'Gift cards', 'F. the area guess is "Gift cards" and can be changed by Save');
    await f.locator('button[type="submit"]').first().click();
    await page.waitForTimeout(600);
    await page.locator('main details.ownrule textarea[name="rule"]').fill('Returns within 14 days with a receipt.');
    await page.waitForTimeout(200);
    ok((await page.locator('main details.ownrule select[name="area"]').inputValue()) === 'Returns', 'F. a returns rule guesses "Returns"');
    await page.locator('main details.ownrule button[type="submit"]').first().click();
    await page.waitForTimeout(600);
    const r = await page.evaluate(() => ({ g: SSApp.storeRules().find(x => /Gift cards are/.test(x.rule)), ret: (SSApp.storeRule('returns') || {}).rule }));
    ok(r.g && r.g.area === 'Gift cards' && r.ret !== r.g.rule, 'F. saved under Gift cards, not the returns rule');
    const g1 = page.locator('main .rulecard', { hasText: 'Gift cards are never' }),
      g2 = page.locator('main .rulecard', { hasText: 'Returns within 14 days' });
    ok((await g1.locator('.ruletellbtn').count()) === 1 && (await g2.locator('.ruletellbtn').count()) === 1, 'F. "Tell the team ›" on both rules');
    ok(!/Shows at the top|shows at the top/.test(flat(await g1.innerText())), 'F. no "shows at the top" before it was sent');
    await g1.locator('.ruletellbtn').click();
    await page.waitForTimeout(400);
    await page.locator('main .rulecard', { hasText: 'Returns within 14 days' }).locator('.ruletellbtn').click();
    await page.waitForTimeout(400);
    ok(/✓ Told the team .* It shows at the top of everyone's Today until they tap Got it\./.test(flat(await page.locator('main .rulecard', { hasText: 'Gift cards are never' }).innerText())), 'F. "✓ Told the team … shows at the top" after');
    await shot('paper-p8-2-rules');
    // staff Today: both rule notes and a later shift note
    await page.evaluate(() => {
      const S = SSApp.state();
      S.handoff.forEach(n => (n.by = 'Pat Owner'));
      S.handoff.unshift({ id: 'shiftn', site: S.site, at: new Date().toISOString(), by: 'Alex Sample', odd: 'Back door sticks', seen: {} });
      SSApp.save(true);
    });
    await go('#/home', 'staff');
    const rules = page.locator('main .handrule');
    ok((await rules.count()) === 2 && (await page.locator('main .handoff:not(.handrule)', { hasText: 'Back door sticks' }).count()) === 1, 'F. staff Today: 2 new-rule notes stacked, and the shift note');
    await shot('paper-p8-3-today');
    await rules.first().getByRole('button', { name: 'Got it' }).click();
    await page.waitForTimeout(400);
    ok((await page.locator('main .handrule').count()) === 1, 'F. Got it closes one rule note');
  });

  // ---------- G. events ----------
  await step('G', async () => {
    await page.evaluate(() => {
      const S = SSApp.state();
      S.events = (S.events || []).filter(x => !/p8$/.test(x.title || ''));
      SSApp.save(true);
    });
    await go('#/events/plan', 'manager');
    const f = page.locator('main form.evplan').first();
    await f.getByLabel('Name').fill('Story time p8');
    await f.getByLabel('Kind').selectOption('story');
    await f.getByLabel('Date').fill('2027-01-02');
    await f.getByLabel('Starts').fill('10:30');
    await f.getByLabel('The book (optional)').fill('A Sample Picture Book');
    await f.locator('details.evrep summary').click();
    await f.getByLabel('Repeats').selectOption('week');
    await f.getByLabel(/How many times/).fill('20');
    ok(/20 events: Jan 2, Jan 9, Jan 16, Jan 23 … /.test(await f.locator('.evrepdays').innerText()) && (await f.getByLabel(/How many times/).getAttribute('max')) === '52', 'G. 20 weekly dates (up to 52), the list shortened');
    await f.getByRole('button', { name: 'Save and plan another' }).click();
    await page.waitForTimeout(800);
    const L = await page.evaluate(() => SSApp.state().events.filter(x => x.title === 'Story time p8').sort((a, b) => a.date.localeCompare(b.date)));
    ok(L.length === 20 && L[0].book === 'A Sample Picture Book' && L.slice(1).every(x => x.book === ''), 'G. the book on the first date only (' + L.length + ')');
    ok(/Planned: Story time p8, 20 dates from Sat, Jan 2\./.test(flat(await page.locator('main .evplanned').innerText())), 'G. "Planned: …" above the empty form');
    const grp = page.locator('main .evcoming details.evgrp');
    ok((await grp.count()) === 1 && /Story time p8 · 20 dates · next Sat, Jan 2 10:30 AM/.test(flat(await grp.locator('summary').innerText())), 'G. one row "· 20 dates" in Coming up');
    await shot('paper-p8-4-events');
  });

  // ---------- H + I. refunds ----------
  await step('H', async () => {
    await page.evaluate(() => {
      const S = SSApp.state(),
        site = S.site,
        me = (S.tier = 'staff', SSApp.me()),
        at = m => new Date(Date.now() - m * 6e4).toISOString();
      S.till.trained[me] = at(300);
      S.till.sites[site].sessions = [{ id: 'p8', site, who: me, inAt: at(120), inTotal: 150, events: [] }];
      S.handbook[site].awayLog = [
        { id: 'rf1', sit: 'refund', amt: 12, by: me, at: at(60), ok: true, how: 'full', paid: 'cash' },
        { id: 'rf2', sit: 'refund', amt: 20.03, by: me, at: at(30), ok: true, how: 'full', paid: 'cash', wait: 'train' },
        { id: 'rf3', sit: 'refund', amt: 7.5, by: me, at: at(20), ok: true, how: 'full', paid: 'cash', wait: 'count', gave: at(0), gaveBy: me },
      ];
      SSApp.save(true);
    });
    await go('#/till/out', 'staff');
    const rf = await page.locator('main input[name="refunds"]').inputValue();
    const say = flat(await page.locator('main .crfill').innerText());
    ok(rf === '19.50', 'H. Cash refunds given counts the given ones only: ' + rf);
    ok(/Not handed over yet, left out: \$20\.03 \(written down /.test(say), 'H. "Not handed over yet, left out: $20.03" (' + say.slice(-90) + ')');
  });

  await step('I', async () => {
    await go('#/away', 'staff');
    const li = page.locator('main li', { hasText: '$7.50' });
    ok(/Cash given 7:30 PM/.test(flat(await li.innerText())), 'I. "Cash given 7:30 PM", not "Written down"');
    await go('#/away/refund.rf2', 'staff');
    ok((await page.locator('main button[data-sit="refund"][aria-pressed="true"]').count()) === 1 && (await page.locator('main .awayres').count()) === 1, 'I. #/away/refund.<id> opens the refund');
    await page.evaluate(() => {
      const S = SSApp.state();
      S.till.trained = {};
      SSApp.save(true);
    });
    await go('#/away/refund.rf2', 'staff');
    const tr = page.locator('main .awayres a.trainnow');
    ok((await tr.count()) === 1 && (await tr.getAttribute('href')) === '#/cashtrain/refund.rf2', 'I. the training link carries the refund');
    await go('#/cashtrain/refund.rf2', 'staff');
    ok((await page.locator('main a[href="#/away/refund.rf2"]').count()) >= 1, 'I. the training page links back to the refund');
  });

  // ---------- J. Solved it myself ----------
  await step('J', async () => {
    await page.evaluate(() => {
      SSApp.state().tier = 'staff';
      SSApp.ownerAsk('Where is the spare tape p8?');
    });
    await go('#/needowner', 'staff');
    await page.locator('main li', { hasText: 'spare tape p8' }).locator('button.solvedme').click();
    await page.waitForTimeout(400);
    await go('#/home', 'staff');
    const bd = await page.evaluate(() => (SSApp.badges.needowner() || {}).t || '');
    ok(!/🔔/.test(bd), 'J. your own "Solved it myself" is not a new answer (' + bd + ')');
  });

  ok(!errs.length, 'no page errors ' + errs.join(' | ').slice(0, 300));
  await b.close();
  done();
})();

function done() {
  console.log(fails ? fails + ' FAILED' : 'all passed');
  process.exit(fails ? 1 : 0);
}
